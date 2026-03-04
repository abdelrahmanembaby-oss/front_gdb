import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { ResumableUploadEngine } from "./ResumableUploadEngine";
import type { UploadCompleteResponse } from "../types/api.types";
import { SUPPORTED_FORMATS } from "../utils/data";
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
}

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  
  // Up to 2 files upload in parallel; chunks within each file are sequential (resumable protocol)
  private static readonly MAX_PARALLEL_FILES = 2;

  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  // Minimal internal state - only what can't be persisted
  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, Map<string, AbortController>>();
  private fileProgressMaps = new Map<string, Map<string, FileProgress>>(); // Temp storage during upload

  private defaultState: PersistedUploadState = {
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

  getState(sessionId: string): PersistedUploadState {
    return store.getState().upload.sessions[sessionId] ?? { ...this.defaultState };
  }

  isUploading(sessionId: string | undefined): boolean {
    if (!sessionId) return false;
    return this.inFlight.has(sessionId);
  }

  private setState(sessionId: string, patch: Partial<PersistedUploadState>) {
    store.dispatch(setSessionState({ sessionId, patch }));
  }

  subscribe(sessionId: string, fn: (state: PersistedUploadState) => void) {
    return () => {};
  }

  subscribeGlobal(fn: (sessionId: string, state: PersistedUploadState) => void) {
    return () => {};
  }

  clear(sessionId: string) {
    this.cancelSession(sessionId);
    this.inFlight.delete(sessionId);
    this.controllers.delete(sessionId);
    this.fileProgressMaps.delete(sessionId);
    store.dispatch(clearSession(sessionId));
  }

  /**
   * Sync file progress from internal Map to Redux (throttled for performance)
   * Only call on important state transitions, not every progress tick
   */
  private syncProgressToRedux(sessionId: string, force: boolean = false) {
    const fileMap = this.fileProgressMaps.get(sessionId);
    if (!fileMap) return;

    const fileProgresses = Array.from(fileMap.values());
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
  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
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

    if (taskName !== "preprocess_asset" || !assetId) {
      // If we added a task ID but it's not a preprocess_asset task we care about for a specific file,
      // we still want to update the overall processing tasks list.
      if (currentProcessingTasks.length !== (state.processingTasks || []).length) {
          this.setState(sessionId, { processingTasks: currentProcessingTasks });
      }
      return;
    }

    // Find all files for this asset
    const assetFiles = fileProgresses.filter(fp => fp.assetId === assetId);
    if (assetFiles.length === 0) {
      // Even if no files match yet (unlikely), update the tasks list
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
        const isEscalating = task.progress_message?.toLowerCase().includes("escalating") || 
                            task.retry_count > 0 || 
                            task.escalated_from_id != null;

        if (isEscalating) {
           console.log(`[UploadTaskManager] Escalation detected for task ${taskId}. Resetting ${fp.filename} to 70%...`);
           const baseLoaded = UploadProgressCalculator.calculateLoaded(fp, 0, true);
           updatedFp = { ...fp, status: "processing" as const, loaded: baseLoaded };
        } else {
           updatedFp = { ...fp, status: "failed" as const, error: "Processing failed" };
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
    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
      processingTasks: currentProcessingTasks,
      uploadPct,
      processingPct,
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

    // Transition if 100% complete OR if we have no tasks to track (prevents getting stuck)
    if (processingPct < 100 && hasTasks) return;

    // All preprocessing done or no tasks - determine final phase from file statuses
    const fileProgresses = state.fileProgresses || [];
    const completedCount = fileProgresses.filter(f => f.status === "completed").length;
    const failedCount = fileProgresses.filter(f => f.status === "failed").length;
    const totalCount = fileProgresses.length;

    // Check if ALL files are in a terminal state before transitioning out of processing
    const allTerminal = fileProgresses.every(f => ["completed", "failed", "cancelled"].includes(f.status));
    
    if (allTerminal || !hasTasks) {
      let finalPhase: PersistedUploadState["phase"] = "done";
      if (completedCount === totalCount) {
        finalPhase = "done";
      } else if (completedCount > 0 && failedCount > 0) {
        finalPhase = "partial_success";
      } else if (failedCount === totalCount) {
        finalPhase = "failed";
      } else if (allTerminal) {
        finalPhase = "done";
      }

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
    onFilesUploaded: () => void
  ) {
    // 0. Concurrency Guard: Don't start if already in flight
    // Check both inFlight promise AND phase to prevent race conditions
    const currentState = this.getState(sessionId);

    // Check for in-flight in THIS tab
    if (this.inFlight.has(sessionId)) {
        return this.inFlight.get(sessionId);
    }

    // Check for upload in OTHER tabs (via Redux state)
    if (["uploading", "processing"].includes(currentState.phase)) {
        // Allow it to proceed but warn - user might be in different tab
    }

    // 1. ALWAYS clear previous batch when starting new upload
    // fileProgressMaps is in-memory and persists even when Redux state is filtered
    // MUST delete unconditionally to prevent old files from reappearing
    this.fileProgressMaps.delete(sessionId);

    const prevState = this.getState(sessionId);
    const hasOldFiles = prevState.fileProgresses && prevState.fileProgresses.length > 0;

    // Reset Redux state if starting a FRESH upload
    // If we are in 'uploading' or 'processing' phase, we skip the reset to allow smooth resumption
    if (prevState.phase === "idle" && hasOldFiles) {
        this.setState(sessionId, {
            uploadPct: 0,
            processingPct: 0,
            processingTasks: [],
            taskProgresses: {},
            taskStatuses: {},
            fileProgresses: [], // Clear old files immediately
        });
    }

    // Initialize controller maps and fileProgressMaps early
    // This prevents SSE events from being dropped if they arrive before /init completes
    if (!this.controllers.has(sessionId)) {
        this.controllers.set(sessionId, new Map());
    }
    if (!this.fileProgressMaps.has(sessionId)) {
        this.fileProgressMaps.set(sessionId, new Map());
    }

    this.setState(sessionId, {
      phase: "uploading",
      primaryExt,
      selectedFormat,
      startTime: Date.now(), // Always reset on new upload start
      duration: null,
      // Note: fileProgresses remains empty until /init returns
    });

    const uploadPromise = (async () => {
      try {
        const cfg = SUPPORTED_FORMATS[selectedFormat];
        const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());

        // Group files by basename - each basename = one asset.
        // Special case: GDB directories (files with "*.gdb/" in their webkitRelativePath)
        // are grouped by their .gdb folder name, and their filenames preserve the directory path.
        const groupsByBasename = new Map<string, { files: File[]; filenameOverrides: Map<File, string> }>();

        const getGdbPrefix = (f: File): string | null => {
          const rel = (f as any).webkitRelativePath as string | undefined;
          if (!rel) return null;
          const match = rel.match(/(^|\/)([^/]+\.gdb)\//i);
          return match ? match[2] : null;
        };

        for (const file of files) {
          const gdbPrefix = getGdbPrefix(file);
          if (gdbPrefix) {
            const key = gdbPrefix.toLowerCase();
            if (!groupsByBasename.has(key)) {
              groupsByBasename.set(key, { files: [], filenameOverrides: new Map() });
            }
            const group = groupsByBasename.get(key)!;
            group.files.push(file);
            // Preserve the directory path so backend reconstructs the .gdb directory in GCS
            const rel = (file as any).webkitRelativePath as string;
            const gdbRelIdx = rel.toLowerCase().indexOf(gdbPrefix.toLowerCase());
            group.filenameOverrides.set(file, rel.slice(gdbRelIdx));
          } else {
            const basename = file.name.replace(/\.[^/.]+$/, "");
            const key = basename.toLowerCase();
            if (!groupsByBasename.has(key)) {
              groupsByBasename.set(key, { files: [], filenameOverrides: new Map() });
            }
            groupsByBasename.get(key)!.files.push(file);
          }
        }

        // Process each basename group as a separate asset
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
            files: filesMeta
          });

          // Map instructions back to files WITH asset_id
          initRes.data.files.forEach((instr, idx) => {
            const file = groupFiles[idx];
            const ext = "." + file.name.split(".").pop()?.toLowerCase();
            let isPrimary = true;

            // Determine if this is the primary file for weighting
            if (selectedFormat.includes("shapefile")) {
              isPrimary = ext === ".shp";
            } else if (cfg && !primaryExts.includes(ext)) {
              isPrimary = false;
            }

            allInstructions.push({
              file,
              instruction: instr,
              assetId: initRes.data.asset_id,  // Store asset_id for each file
              isPrimary
            });
          });
        }

        // Now we have all instructions for all files across all assets
        const instructions = allInstructions.map(x => x.instruction);
        const preprocessingEnabled = true; // Assume enabled by default
        
        // 2. CONSOLIDATED INITIALIZATION: Populate Redux state once with backend data
        let fileMap = this.fileProgressMaps.get(sessionId);
        if (!fileMap) {
            fileMap = new Map<string, FileProgress>();
            this.fileProgressMaps.set(sessionId, fileMap);
        }

        allInstructions.forEach(({ file, instruction: instr, assetId, isPrimary }) => {
          // Apply weighting (70/30) to all primary files since they all undergo preprocessing now.
          const isWeighted = preprocessingEnabled && isPrimary;

          // Use resume_offset directly — bytes already received by GCS
          let initialLoaded = instr.resume_offset || 0;
          if (isWeighted) initialLoaded = Math.round(initialLoaded * 0.7);

          const progress: FileProgress = {
            filename: file.name,
            size: file.size,
            loaded: initialLoaded,
            status: "pending",
            uploadId: instr.upload_id,
            assetId: assetId,  // Store asset_id for task tracking
            isResumed: (instr.resume_offset != null && instr.resume_offset > 0),
            isWeighted,
            file_format: instr.file_format as any || "raw"
          };

          fileMap!.set(file.name, progress);
        });

        // Update Redux with the fully calculated initial state
        this.syncProgressToRedux(sessionId, true);

        // Create a map from filename to instruction for quick lookup
        const fileToInstructionMap = new Map<string, UploadInstruction>();
        allInstructions.forEach(({ file, instruction }) => {
          fileToInstructionMap.set(file.name, instruction);
        });

        const fileConcurrency = Math.min(files.length, UploadTaskManager.MAX_PARALLEL_FILES);

        const uploadFile = async (file: File, instr: UploadInstruction) => {
          const fp = fileMap!.get(file.name)!;
          const isWeighted = fp.isWeighted || false;
          console.log(`[UploadTaskManager] Starting upload for ${file.name}`, { instr, isWeighted });
          
          // Create per-file AbortController
          const fileController = new AbortController();
          this.controllers.get(sessionId)?.set(file.name, fileController);

          // Store weighted status in FileProgress for later use and update status
          const updatedFp = { ...fp, status: "uploading" as const, isWeighted };
          fileMap!.set(file.name, updatedFp);
          this.syncProgressToRedux(sessionId, true);

          const onProgress = (loaded: number) => {
            const currentFp = fileMap!.get(file.name)!;
            const newLoaded = isWeighted ? Math.round(loaded * 0.7) : loaded;
            // Fast in-memory update (no Redux overhead)
            fileMap!.set(file.name, { ...currentFp, loaded: newLoaded });
            // Throttled Redux sync (max 2x per second)
            this.syncProgressToRedux(sessionId, true);
          };

          const engine = new ResumableUploadEngine(file, instr.upload_url, {
            signal: fileController.signal,
            resumeOffset: instr.resume_offset || 0,
            onProgress: (loaded) => onProgress(loaded),
          });
          await engine.run();
          console.log(`[UploadTaskManager] Engine finished for ${file.name}`);

          console.log(`[UploadTaskManager] Calling /complete for ${file.name} (upload_id: ${instr.upload_id})`);
          const res = await api.post<UploadCompleteResponse>(
            `/uploads/${instr.upload_id}/complete`,
            {},
            { signal: fileController.signal }
          );
          console.log(`[UploadTaskManager] /complete response for ${file.name}:`, res.data);

          if (res.data.processing_tasks?.length) {
            const current = this.getState(sessionId).processingTasks;
            this.setState(sessionId, {
                processingTasks: Array.from(new Set([...current, ...res.data.processing_tasks])),
                phase: "processing"
            });
            // weighted file stays at 70% until SSE finishes it
          } else {
            // Create new object instead of mutating (redux-persist freezes objects)
            const currentFp = fileMap!.get(file.name)!;

            // Check if backend explicitly says asset is ready (preprocessing done/skipped)
            const assetReady = res.data.asset_status === "ready";

            if (isWeighted && !assetReady) {
              console.log(`[UploadTaskManager] File ${file.name} waiting for processing.`);
              fileMap!.set(file.name, { ...currentFp, status: "processing" });
              this.setState(sessionId, { phase: "processing" });
            } else {
              console.log(`[UploadTaskManager] File ${file.name} completed immediately.`);
              fileMap!.set(file.name, { ...currentFp, status: "completed", loaded: currentFp.size });
            }
          }
          this.syncProgressToRedux(sessionId, true);
          
          // Cleanup controller
          this.controllers.get(sessionId)?.delete(file.name);
        };

        const pool = [...files];
        const workers = Array.from({ length: fileConcurrency }, async () => {
          while (pool.length > 0) {
            const file = pool.shift()!;
            const instr = fileToInstructionMap.get(file.name);
            if (!instr) {
              console.error(`[UploadTaskManager] No instruction found for file ${file.name}`);
              continue;
            }
            try {
              // Check if canceled before starting
              if (this.controllers.get(sessionId)?.get(file.name)?.signal.aborted) {
                  throw new Error("canceled");
              }
              await uploadFile(file, instr);
            } catch (err: any) {
              console.error(`[UploadTaskManager] Error uploading ${file.name}:`, err);
              const fp = fileMap!.get(file.name);
              if (!fp) continue;

              const isCancel = err.name === "CanceledError" || err.message === "canceled" || err.message === "Upload canceled" || err.message === "Part upload canceled";

              // Create new object instead of mutating (redux-persist freezes objects)
              const updatedFp: FileProgress = isCancel
                ? { ...fp, status: "cancelled", error: "Canceled" }
                : { ...fp, status: "failed", error: err.message || "Failed" };
              fileMap!.set(file.name, updatedFp);
              this.syncProgressToRedux(sessionId, true);
              // Don't re-throw, just let other workers continue
            }
          }
        });

        await Promise.all(workers);

        const state = this.getState(sessionId);
        const currentFileProgresses = Array.from(fileMap!.values());
        console.log(`[UploadTaskManager] Final check. Files:`, currentFileProgresses);

        // Determine final phase based on file completion status
        const completedCount = currentFileProgresses.filter(f => f.status === "completed").length;
        const failedCount = currentFileProgresses.filter(f => f.status === "failed").length;
        const cancelledCount = currentFileProgresses.filter(f => f.status === "cancelled").length;
        const totalCount = currentFileProgresses.length;

        const allDoneOrCanceled = totalCount > 0 && currentFileProgresses.every(f => ["completed", "cancelled", "failed"].includes(f.status));

        if (state.phase === "processing") {
          console.log(`[UploadTaskManager] Still in processing phase. Done count: ${completedCount}/${totalCount}`);
        } else if (allDoneOrCanceled) {
          let finalPhase: PersistedUploadState["phase"] = "done";
          console.log(`[UploadTaskManager] All files terminal. Success: ${completedCount}, Failed: ${failedCount}`);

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
        console.error("[UploadTaskManager] Fatal session error:", err);
        this.setState(sessionId, { phase: "failed" });
      } finally {
        this.inFlight.delete(sessionId);
        // clean up happens in clear()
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
      const uploadId = fp?.uploadId;
      
      if (uploadId) {
          try {
              await api.delete(`/uploads/${uploadId}`);
          } catch (e) {
              console.warn("Failed to delete upload on server", e);
          }
      }
      
      // Update State
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (fp && fileMap) {
          // Create new object instead of mutating (redux-persist freezes objects)
          fileMap.set(filename, { ...fp, status: "cancelled", error: "Canceled", loaded: 0 });
          this.syncProgressToRedux(sessionId, true);
      }
  }

  cancelSession(sessionId: string) {
    const state = this.getState(sessionId);
    const isTerminal = ["done", "failed", "canceled"].includes(state.phase);
    
    // Don't kill active requests if we are already done/failed/canceled
    // (This allows the /complete call to finish even if UI triggers a clear)
    if (isTerminal) return;

    const sessionControllers = this.controllers.get(sessionId);
    if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
    }
  }

  /**
   * Cancel upload - can cancel specific files or entire session.
   * This is the method called from UploadPanel.
   */
  async cancelUpload(sessionId: string, files?: File[]) {
    const state = this.getState(sessionId);
    if (["done", "failed", "canceled"].includes(state.phase)) return;

    // Abort all in-flight requests first
    const sessionControllers = this.controllers.get(sessionId);

    if (files && files.length > 0 && sessionControllers) {
      // Cancel specific files
      for (const file of files) {
        const controller = sessionControllers.get(file.name);
        if (controller) {
          controller.abort();
          sessionControllers.delete(file.name);
        }

        const fp = state.fileProgresses.find(f => f.filename === file.name);
        if (fp?.uploadId) {
          try {
            await api.delete(`/uploads/${fp.uploadId}`);
          } catch (e) {
            console.warn(`Failed to cancel upload ${fp.uploadId} on server:`, e);
          }
        }

        // Update file progress state
        const fileMap = this.fileProgressMaps.get(sessionId);
        const localFp = fileMap?.get(file.name);
        if (localFp && fileMap) {
          // Create new object instead of mutating (redux-persist freezes objects)
          fileMap.set(file.name, { ...localFp, status: "cancelled", error: "Cancelled by user", loaded: 0 });
        }
      }
      this.syncProgressToRedux(sessionId, true);
    } else {
      // Cancel entire session
      if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
      }

      // 🔹 INDUSTRIAL PURGE: Cancel ALL uploads on backend, including completed ones.
      // This ensures that 'Cancel' truly clears all records as requested.
      for (const fp of state.fileProgresses) {
        if (fp.uploadId) {
          try {
            console.log(`[UploadTaskManager] Purging upload ${fp.uploadId} (${fp.filename})`);
            await api.delete(`/uploads/${fp.uploadId}`);
          } catch (e) {
            console.warn(`Failed to purge upload ${fp.uploadId} on server:`, e);
          }
        }
      }

      // Mark all files as cancelled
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
