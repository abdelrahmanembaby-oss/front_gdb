import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type UploadSessionState, type FileProgress, type FormatConfig } from "../types/upload.types";
import { ResumableUploadEngine } from "./ResumableUploadEngine";
import type { UploadCompleteResponse } from "../types/api.types";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { UploadProgressCalculator } from "../utils/uploadProgress";
import store from "../redux/store";
import { setSessionState, clearSession } from "../redux/slices/uploadSlice";

/** Upload instruction from backend */
interface UploadInstruction {
  upload_id: string;
  filename: string;
  file_format: string;      // "shp", "tif", etc.
  upload_url: string;       // GCS resumable session URI
  upload_type: string;
  resume_offset?: number;   // Bytes already received by GCS
  already_completed?: boolean;
}

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  
  // Up to 4 files upload in parallel; chunks within each file are sequential (resumable protocol)
  private static readonly MAX_PARALLEL_FILES = 4;

  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  // Minimal internal state - only what can't be persisted
  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, Map<string, AbortController>>();
  private fileProgressMaps = new Map<string, Map<string, FileProgress>>(); // Temp storage during upload
  private _safetyTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private defaultState: UploadSessionState = {
    phase: "idle",
    uploadPct: 0,
    processingPct: 0,
    processingTasks: [],
    taskProgresses: {},
    taskStatuses: {},
    selectedFormat: null,
    primaryExt: null,
    fileProgresses: [],
    startTime: null,
    duration: null,
  };

  getState(sessionId: string): UploadSessionState {
    return store.getState().upload.sessions[sessionId] ?? { ...this.defaultState };
  }

  isUploading(sessionId: string | undefined): boolean {
    if (!sessionId) return false;
    return this.inFlight.has(sessionId);
  }

  private setState(sessionId: string, patch: Partial<UploadSessionState>) {
    store.dispatch(setSessionState({ sessionId, patch }));
  }

  private getTaskFailureInfo(task: any): { message: string; code?: string | null; details?: any | null } {
    const result = task?.result || {};
    const errorDetails = result?.error_details || task?.error_details || task?.errorDetails || null;
    const message =
      errorDetails?.user_message ||
      result?.message ||
      task?.message ||
      task?.progress_message ||
      "Processing failed";
    const code =
      result?.failure_code ||
      task?.failure_code ||
      errorDetails?.code ||
      null;
    return { message, code, details: errorDetails };
  }

  subscribe(sessionId: string, fn: (state: UploadSessionState) => void) {
    return () => {};
  }

  subscribeGlobal(fn: (sessionId: string, state: UploadSessionState) => void) {
    return () => {};
  }

  clear(sessionId: string) {
    this.cancelSession(sessionId);
    this.inFlight.delete(sessionId);
    this.controllers.delete(sessionId);
    this.fileProgressMaps.delete(sessionId);
    this.clearSafetyTimer(sessionId);
    store.dispatch(clearSession(sessionId));
  }

  private armSafetyTimer(sessionId: string) {
    this.clearSafetyTimer(sessionId);
    const timer = setTimeout(() => {
      this.checkPhaseTransition(sessionId);
    }, 30_000);
    this._safetyTimers.set(sessionId, timer);
  }

  private clearSafetyTimer(sessionId: string) {
    const t = this._safetyTimers.get(sessionId);
    if (t) { clearTimeout(t); this._safetyTimers.delete(sessionId); }
  }

  /**
   * Sync file progress from internal Map to Redux (throttled for performance)
   * Only call on important state transitions, not every progress tick
   */
  private syncProgressToRedux(sessionId: string, force: boolean = false) {
    const fileMap = this.fileProgressMaps.get(sessionId);
    if (!fileMap) return;

    // Protect terminal file states already in Redux from being overwritten by stale fileMap entries
    const currentState = this.getState(sessionId);
    const terminalByFilename = new Map(
      (currentState.fileProgresses || [])
        .filter(f => ["completed", "failed", "cancelled"].includes(f.status))
        .map(f => [f.filename, f])
    );
    const fileProgresses = Array.from(fileMap.values()).map(fp =>
      terminalByFilename.has(fp.filename) ? terminalByFilename.get(fp.filename)! : fp
    );
    const uploadPct = UploadProgressCalculator.calculateOverallProgress(fileProgresses);

    // Throttle updates: only sync every 500ms unless forced
    const now = Date.now();
    const lastSync = (this as any)._lastSync?.[sessionId] || 0;

    if (!force && now - lastSync < 500) return;

    (this as any)._lastSync = { ...(this as any)._lastSync, [sessionId]: now };

    // Get current phase to ensure we don't overwrite it with a stale one if it changed recently
    const currentPhase = this.getState(sessionId).phase;

    this.setState(sessionId, {
      fileProgresses,
      uploadPct,
      phase: currentPhase, // Always include current phase to avoid reversions
    });
  }

  /**
   * Unified function to update file progress from task state
   * Used by both SSE and polling to avoid duplication
   */
  handleSSEEvent(sessionId: string, event: { event_type: string; data: any }) {
    if (event.event_type !== SSEEventType.TASK_STATE) return;
    const task = event.data;
    this.updateFileProgressFromTask(sessionId, event.data);
    this.checkPhaseTransition(sessionId);
  }

  /**
   * Unified function to update file progress from task state
   * Used by both SSE and polling to avoid duplication
   */
  private updateFileProgressFromTask(sessionId: string, task: any) {
    const taskId = task.task_id || task.id;
    const taskName = task.name;
    const status = task.status;
    const progress = getTaskProgress(task);
    const assetId = getTaskMetadata(task, "asset_id");

    const state = this.getState(sessionId);
    
    // 🔹 AUTO-ADOPT escalated or related preprocessing tasks
    // If we see a preprocess_asset task for this session that we aren't tracking, add it.
    let currentProcessingTasks = state.processingTasks || [];
    if (taskName === "preprocess_asset" && !currentProcessingTasks.includes(taskId)) {
       currentProcessingTasks = [...currentProcessingTasks, taskId];
    }

    const fileProgresses = state.fileProgresses || [];
    const isEscalating =
      task?.progress_message?.toLowerCase().includes("escalating") ||
      task?.retry_count > 0 ||
      task?.escalated_from_id != null;

    if (taskName !== "preprocess_asset" || !assetId) {
      if (currentProcessingTasks.length !== (state.processingTasks || []).length) {
          this.setState(sessionId, { processingTasks: currentProcessingTasks });
      }
      return;
    }

    // Find all files for this asset
    const assetFiles = fileProgresses.filter(fp => fp.assetId === assetId);
    if (assetFiles.length === 0) {
      if (currentProcessingTasks.length !== (state.processingTasks || []).length) {
          this.setState(sessionId, { processingTasks: currentProcessingTasks });
      }
      return;
    }

    // Update internal Map (Source of Truth) to prevent sync overwrites
    const fileMap = this.fileProgressMaps.get(sessionId);
    
    // Update each file's progress
    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;

      let updatedFp: FileProgress;
      if (status === "SUCCESS") {
        updatedFp = { ...fp, status: "completed" as const, loaded: fp.size };
      } else if (["FAILURE", "CANCELLED"].includes(status)) {
        // 🔹 INDUSTRIAL ESCALATION GUARD:
        // If the backend is escalating (OOM retry), do NOT mark as failed.
        // Instead, stay in 'processing' and reset visual to 70% (the start of processing).
        if (isEscalating) {
           const baseLoaded = UploadProgressCalculator.calculateLoaded(fp, 0, true);
           updatedFp = { ...fp, status: "processing" as const, loaded: baseLoaded };
        } else {
           const failure = this.getTaskFailureInfo(task);
           updatedFp = { ...fp, status: "failed" as const, error: failure.message };
        }
      } else {
        const newLoaded = UploadProgressCalculator.calculateLoaded(fp, progress, true);
        updatedFp = { ...fp, status: "processing" as const, loaded: newLoaded };
      }

      // Sync back to internal Map if it exists
      if (fileMap && fileMap.has(fp.filename)) {
        fileMap.set(fp.filename, updatedFp);
      }
      
      return updatedFp;
    });

    // Calculate overall progress from the updated set
    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    
    const newTaskProgresses = { ...state.taskProgresses, [taskId]: progress };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: status };
    const processingPct = UploadProgressCalculator.calculateProcessingProgress(
      currentProcessingTasks,
      newTaskProgresses,
      newTaskStatuses
    );

    // Batch update Redux
    const failureInfo = status === "FAILURE" && !isEscalating ? this.getTaskFailureInfo(task) : null;
    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
      processingTasks: currentProcessingTasks,
      uploadPct,
      processingPct,
      ...(failureInfo ? {
        errorMessage: failureInfo.message,
        errorCode: failureInfo.code ?? "PROCESSING_FAILED",
        errorDetails: failureInfo.details ?? null,
      } : {}),
    });
  }

  /**
   * Check if processing is complete and transition phase
   */
  private checkPhaseTransition(sessionId: string) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing") return;

    const processingPct = state.processingPct || 0;
    const hasTasks = state.processingTasks.length > 0;

    if (processingPct < 100 && hasTasks) return;

    // All preprocessing done or no tasks - determine final phase from file statuses
    const fileProgresses = state.fileProgresses || [];
    const completedCount = fileProgresses.filter(f => f.status === "completed").length;
    const failedCount = fileProgresses.filter(f => f.status === "failed").length;
    const totalCount = fileProgresses.length;

    // Check if ALL files are in a terminal state before transitioning out of processing
    const allTerminal = fileProgresses.every(f => ["completed", "failed", "cancelled"].includes(f.status));
    
    if (allTerminal || !hasTasks) {
      let finalPhase: UploadSessionState["phase"] = "done";
      if (completedCount === totalCount) {
        finalPhase = "done";
      } else if (completedCount > 0 && failedCount > 0) {
        finalPhase = "partial_success";
      } else if (failedCount === totalCount) {
        finalPhase = "failed";
      } else if (allTerminal) {
        finalPhase = "done";
      }

      this.clearSafetyTimer(sessionId);
      const duration = state.startTime ? Date.now() - state.startTime : null;
      this.setState(sessionId, { phase: finalPhase, duration });
    }
  }

  syncTasks(sessionId: string, tasks: any[]) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing" || !state.processingTasks.length) return;

    // Update from all preprocessing tasks
    tasks.forEach(task => {
      if (state.processingTasks.includes(task.task_id) && task.name === "preprocess_asset") {
        this.updateFileProgressFromTask(sessionId, task);
      }
    });

    this.checkPhaseTransition(sessionId);
  }

  async startUpload(
    sessionId: string,
    files: File[],
    primaryExt: string,
    selectedFormat: string,
    supportedFormats: Record<string, FormatConfig>, // 🚀 Use dynamic formats passed from UI
    onFilesUploaded: () => void
  ) {
    // 0. Concurrency Guard: Don't start if already in flight
    const currentState = this.getState(sessionId);

    if (this.inFlight.has(sessionId)) {
        return this.inFlight.get(sessionId);
    }

    this.fileProgressMaps.delete(sessionId);

    // Always reset task tracking state before a new upload so stale task IDs from
    // previous uploads don't dilute processingPct calculations and prevent phase transitions.
    this.setState(sessionId, {
        uploadPct: 0,
        processingPct: 0,
        processingTasks: [],
        taskProgresses: {},
        taskStatuses: {},
        fileProgresses: [],
        errorMessage: undefined,
        errorCode: undefined,
        errorDetails: undefined,
    });

    if (!this.controllers.has(sessionId)) {
        this.controllers.set(sessionId, new Map());
    }
    if (!this.fileProgressMaps.has(sessionId)) {
        this.fileProgressMaps.set(sessionId, new Map());
    }

    this.setState(sessionId, {
      phase: "preparing",
      primaryExt,
      selectedFormat,
      startTime: Date.now(),
      duration: null,
    });

    const uploadPromise = (async () => {
      try {
        const cfg = supportedFormats[selectedFormat];
        const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());

        const groupsByBasename = new Map<string, { files: File[]; filenameOverrides: Map<File, string> }>();

        for (const file of files) {
          const basename = file.name.replace(/\.[^/.]+$/, "");
          const key = basename.toLowerCase();
          if (!groupsByBasename.has(key)) {
            groupsByBasename.set(key, { files: [], filenameOverrides: new Map() });
          }
          groupsByBasename.get(key)!.files.push(file);
        }

        const allInstructions: Array<{ file: File; instruction: UploadInstruction; assetId: string; isPrimary: boolean }> = [];

        for (const [basename, group] of groupsByBasename) {
          const { files: groupFiles, filenameOverrides } = group;
          const filesMeta = groupFiles.map(f => ({
            filename: filenameOverrides.get(f) ?? f.name,
            size_bytes: f.size,
          }));

          const initRes = await api.post<{
            asset_id: string;
            files: UploadInstruction[];
          }>("/uploads/init", {
            session_id: sessionId,
            name: basename,
            files: filesMeta,
            ingestion_type: selectedFormat // 🚀 Pass selected format ID to backend
          });

          initRes.data.files.forEach((instr, idx) => {
            const file = groupFiles[idx];
            const ext = "." + file.name.split(".").pop()?.toLowerCase();
            let isPrimary = true;

            if (selectedFormat.includes("shapefile")) {
              isPrimary = ext === ".shp";
            } else if (cfg && !primaryExts.includes(ext)) {
              isPrimary = false;
            }

            allInstructions.push({
              file,
              instruction: instr,
              assetId: initRes.data.asset_id,
              isPrimary
            });
          });
        }

        let fileMap = this.fileProgressMaps.get(sessionId);
        if (!fileMap) {
            fileMap = new Map<string, FileProgress>();
            this.fileProgressMaps.set(sessionId, fileMap);
        }

        allInstructions.forEach(({ file, instruction: instr, assetId, isPrimary }) => {
          const isWeighted = isPrimary; // Always weight primary files

          let initialLoaded = instr.resume_offset || 0;
          if (isWeighted) initialLoaded = Math.round(initialLoaded * 0.7);

          const progress: FileProgress = {
            filename: file.name,
            size: file.size,
            loaded: initialLoaded,
            status: "pending",
            uploadId: instr.upload_id,
            assetId: assetId,
            isResumed: (instr.resume_offset != null && instr.resume_offset > 0),
            isWeighted,
            file_format: instr.file_format as any || "raw"
          };

          fileMap!.set(file.name, progress);
        });

        // 🚀 Transition to uploading phase
        this.setState(sessionId, { phase: "uploading" });
        this.syncProgressToRedux(sessionId, true);

        const fileToInstructionMap = new Map<string, UploadInstruction>();
        allInstructions.forEach(({ file, instruction }) => {
          fileToInstructionMap.set(file.name, instruction);
        });

        const fileConcurrency = Math.min(files.length, UploadTaskManager.MAX_PARALLEL_FILES);

        const uploadFile = async (file: File, instr: UploadInstruction) => {
          const fp = fileMap!.get(file.name)!;
          const isWeighted = fp.isWeighted || false;

          if (instr.already_completed) {
            fileMap!.set(file.name, { ...fp, status: "completed", loaded: fp.size });
            this.syncProgressToRedux(sessionId, true);
            return;
          }
          
          const fileController = new AbortController();
          this.controllers.get(sessionId)?.set(file.name, fileController);

          const updatedFp = { ...fp, status: "uploading" as const, isWeighted };
          fileMap!.set(file.name, updatedFp);
          this.syncProgressToRedux(sessionId, true);

          const onProgress = (loaded: number) => {
            const currentFp = fileMap!.get(file.name)!;
            const newLoaded = isWeighted ? Math.round(loaded * 0.7) : loaded;
            fileMap!.set(file.name, { ...currentFp, loaded: newLoaded });
            this.syncProgressToRedux(sessionId, true);
          };

          const engine = new ResumableUploadEngine(file, instr.upload_url, {
            signal: fileController.signal,
            resumeOffset: instr.resume_offset || 0,
            onProgress: (loaded) => onProgress(loaded),
          });
          
          await engine.run();

          const res = await api.post<UploadCompleteResponse>(
            `/uploads/${instr.upload_id}/complete`,
            {},
            { signal: fileController.signal }
          );

          if (res.data.processing_tasks?.length) {
            const current = this.getState(sessionId).processingTasks;
            this.setState(sessionId, {
                processingTasks: Array.from(new Set([...current, ...res.data.processing_tasks])),
                phase: "processing"
            });
            // Safety: SSE FAILURE may have already arrived before phase="processing" was set.
            // checkPhaseTransition guards on phase==="processing", so re-check immediately here.
            this.checkPhaseTransition(sessionId);
            // Arm a 30s safety timer in case SSE is dropped entirely.
            this.armSafetyTimer(sessionId);
          } else {
            const currentFp = fileMap!.get(file.name)!;
            const assetReady = res.data.asset_status === "ready";

            if (isWeighted && !assetReady) {
              fileMap!.set(file.name, { ...currentFp, status: "processing" });
              this.setState(sessionId, { phase: "processing" });
            } else {
              fileMap!.set(file.name, { ...currentFp, status: "completed", loaded: currentFp.size });
            }
          }
          this.syncProgressToRedux(sessionId, true);
          this.controllers.get(sessionId)?.delete(file.name);
        };

        const pool = [...files];
        const workers = Array.from({ length: fileConcurrency }, async () => {
          while (pool.length > 0) {
            const file = pool.shift()!;
            const instr = fileToInstructionMap.get(file.name);
            if (!instr) continue;
            try {
              if (this.controllers.get(sessionId)?.get(file.name)?.signal.aborted) {
                  throw new Error("canceled");
              }
              await uploadFile(file, instr);
            } catch (err: any) {
              const fp = fileMap!.get(file.name);
              if (!fp) continue;
              const isCancel = err.name === "CanceledError" || err.message === "canceled" || err.message === "Upload canceled" || err.message === "Part upload canceled";
              const updatedFp: FileProgress = isCancel
                ? { ...fp, status: "cancelled", error: "Canceled" }
                : { ...fp, status: "failed", error: err.message || "Failed" };
              fileMap!.set(file.name, updatedFp);
              this.syncProgressToRedux(sessionId, true);
            }
          }
        });

        await Promise.all(workers);

        const state = this.getState(sessionId);
        const currentFileProgresses = Array.from(fileMap!.values());

        const completedCount = currentFileProgresses.filter(f => f.status === "completed").length;
        const failedCount = currentFileProgresses.filter(f => f.status === "failed").length;
        const cancelledCount = currentFileProgresses.filter(f => f.status === "cancelled").length;
        const totalCount = currentFileProgresses.length;

        const allDoneOrCanceled = totalCount > 0 && currentFileProgresses.every(f => ["completed", "cancelled", "failed"].includes(f.status));

        if (state.phase === "processing") {
          // continue
        } else if (allDoneOrCanceled) {
          let finalPhase: UploadSessionState["phase"] = "done";
          if (completedCount === totalCount) {
            finalPhase = "done";
            onFilesUploaded();
          } else if (completedCount > 0 && (failedCount > 0 || cancelledCount > 0)) {
            finalPhase = "partial_success";
            onFilesUploaded();
          } else if (cancelledCount > 0 && failedCount === 0) {
            finalPhase = "canceled";
          } else if (failedCount > 0 && failedCount === totalCount) {
            finalPhase = "failed";
          }
          const duration = state.startTime ? Date.now() - state.startTime : null;
          this.setState(sessionId, { phase: finalPhase, duration });
        }

      } catch (err: any) {
        console.error("[Upload] Critical failure:", err);
        
        const detail = err?.response?.data?.detail;
        const errorCode = typeof detail === 'object' ? detail.code : null;
        const errorMessage = typeof detail === 'object' ? detail.message : (typeof detail === 'string' ? detail : "Upload failed");
        
        this.setState(sessionId, { 
          phase: "failed",
          errorCode,
          errorMessage,
          errorDetails: detail
        });
      } finally {
        this.inFlight.delete(sessionId);
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }
  
  async cancelFile(sessionId: string, filename: string) {
      const sessionControllers = this.controllers.get(sessionId);
      const controller = sessionControllers?.get(filename);
      if (controller) {
          controller.abort();
          sessionControllers?.delete(filename);
      }
      const state = this.getState(sessionId);
      const fp = state.fileProgresses.find(f => f.filename === filename);
      if (fp?.uploadId) {
          try { await api.delete(`/uploads/${fp.uploadId}`); } catch (e) {}
      }
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (fp && fileMap) {
          fileMap.set(filename, { ...fp, status: "cancelled", error: "Canceled", loaded: 0 });
          this.syncProgressToRedux(sessionId, true);
      }
  }

  cancelSession(sessionId: string) {
    const state = this.getState(sessionId);
    if (["done", "failed", "canceled"].includes(state.phase)) return;
    const sessionControllers = this.controllers.get(sessionId);
    if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
    }
  }

  async cancelUpload(sessionId: string, files?: File[]) {
    const state = this.getState(sessionId);
    if (["done", "failed", "canceled"].includes(state.phase)) return;
    const sessionControllers = this.controllers.get(sessionId);

    if (files && files.length > 0 && sessionControllers) {
      for (const file of files) {
        const controller = sessionControllers.get(file.name);
        if (controller) {
          controller.abort();
          sessionControllers.delete(file.name);
        }
        const fp = state.fileProgresses.find(f => f.filename === file.name);
        if (fp?.uploadId) {
          try { await api.delete(`/uploads/${fp.uploadId}`); } catch (e) {}
        }
        const fileMap = this.fileProgressMaps.get(sessionId);
        const localFp = fileMap?.get(file.name);
        if (localFp && fileMap) {
          fileMap.set(file.name, { ...localFp, status: "cancelled", error: "Cancelled by user", loaded: 0 });
        }
      }
      this.syncProgressToRedux(sessionId, true);
    } else {
      if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
      }
      for (const fp of state.fileProgresses) {
        if (fp.uploadId) {
          try { await api.delete(`/uploads/${fp.uploadId}`); } catch (e) {}
        }
      }
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (fileMap) {
        for (const [filename, fp] of fileMap.entries()) {
          fileMap.set(filename, { ...fp, status: "cancelled", error: "Cancelled by user" });
        }
      }
    }
    this.setState(sessionId, { phase: "canceled" });
  }
}
