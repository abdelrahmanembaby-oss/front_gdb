import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { ParallelDirectUploadEngine } from "./ParallelDirectUploadEngine";
import type { UploadCompleteResponse } from "../types/api.types";
import { SUPPORTED_FORMATS, MAP_FILE_EXTS } from "../utils/data";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import store from "../redux/store";
import { setSessionState, clearSession } from "../redux/slices/uploadSlice";

/** Upload instruction from backend */
interface UploadInstruction {
  upload_id: string;
  filename: string;
  upload_url: string;
  upload_type: string;
  total_parts?: number;
  already_completed?: boolean;
  completed_parts?: { part_number: number; etag: string }[];
}

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  
  // Concurrency Limits (Browser connection budget)
  private static readonly TOTAL_CONNECTION_BUDGET = 6;
  private static readonly MAX_PARALLEL_FILES = 2;

  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, Map<string, AbortController>>(); // sessionId -> filename -> controller
  private taskProgresses = new Map<string, Map<number, number>>();
  private completedTaskIds = new Map<string, Set<number>>();
  
  /** Tracks per-file progress across sessions to support weighted rules */
  private fileProgressMaps = new Map<string, Map<string, FileProgress>>();

  private defaultState: PersistedUploadState = {
    phase: "idle",
    uploadPct: 0,
    processingPct: 0,
    processingTasks: [],
    selectedFormat: null,
    primaryExt: null,
    fileProgresses: [],
  };

  getState(sessionId: string): PersistedUploadState {
    return store.getState().upload.sessions[sessionId] ?? { ...this.defaultState };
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
    this.taskProgresses.delete(sessionId);
    this.completedTaskIds.delete(sessionId);
    this.fileProgressMaps.delete(sessionId);
    store.dispatch(clearSession(sessionId));
  }

  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
    
    const task = event.data;
    const taskId = task.task_id;
    const taskName = task.name;
    const status = task.status;
    const progress = getTaskProgress(task);
    
    // Use utility to extract filename from any nested depth
    const filename = getTaskMetadata(task, "filename");

    // Handle Preprocessing (Weighted 70/30 for map files only)
    if (taskName === "preprocess_asset" && filename) {
        const fileMap = this.fileProgressMaps.get(sessionId);
        const fp = fileMap?.get(filename);

        if (fp) {
            const isWeighted = (fp as any).isWeighted || false;

            // Create new object instead of mutating (redux-persist freezes objects)
            let updatedFp: FileProgress;
            if (status === "SUCCESS") {
                updatedFp = { ...fp, status: "completed", loaded: fp.size };
            } else if (["FAILURE", "REVOKED"].includes(status)) {
                updatedFp = { ...fp, status: "failed", error: "Processing failed" };
            } else {
                // Only apply 70/30 rule to weighted (map) files
                if (isWeighted) {
                    // Mapping Processing (0-100%) to Visual Range (70-100%)
                    const visualPct = 70 + (0.3 * progress);
                    updatedFp = { ...fp, status: "processing", loaded: Math.round((visualPct / 100) * fp.size) };
                } else {
                    // Non-map files: Upload already showed 100%, don't show processing progress
                    updatedFp = { ...fp, status: "processing", loaded: fp.size };
                }
            }
            fileMap.set(filename, updatedFp);
            // Batch update into Redux
            this.updateOverallProgress(sessionId);
        }
    }

    // Existing task progress tracking for the overall processingPct
    if (taskName === "preprocess_asset") {
        const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
        sessionTasks.set(taskId, progress);
        if (["SUCCESS", "FAILURE", "REVOKED"].includes(status)) {
            const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
            doneSet.add(taskId);
            this.completedTaskIds.set(sessionId, doneSet);
        }
        this.taskProgresses.set(sessionId, sessionTasks);
        this.recalculateProcessingProgress(sessionId);
    }
  }

  private recalculateProcessingProgress(sessionId: string) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing" || !state.processingTasks.length) {
      return;
    }

    const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
    const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
    
    // Check for failures first
    // We need to know if ANY of the processing tasks failed
    let anyFailed = false;
    let totalProgress = 0;

    state.processingTasks.forEach(id => {
      const taskPct = sessionTasks.has(id) ? sessionTasks.get(id)! : (doneSet.has(id) ? 100 : 0);
      totalProgress += taskPct;
      
      // If task is in doneSet but progress is 0 or we have other metadata about failure
      // Actually, handleSSEEvent should have set fp.status = "failed"
    });

    const fileMap = this.fileProgressMaps.get(sessionId);
    anyFailed = fileMap ? Array.from(fileMap.values()).some(f => f.status === "failed") : false;

    if (anyFailed) {
        this.setState(sessionId, { phase: "failed" });
        return;
    }
    
    const avg = Math.round(totalProgress / state.processingTasks.length);
    this.setState(sessionId, { processingPct: avg });

    if (avg === 100) {
      // CRITICAL: Do not transition to 'done' if we are still physically uploading other files
      const allFilesDone = fileMap ? Array.from(fileMap.values()).every(f => f.status === "completed") : true;

      if (!allFilesDone) {
        return;
      }

      this.setState(sessionId, { phase: "done" });
    }
  }

  private updateOverallProgress(sessionId: string) {
    const fileMap = this.fileProgressMaps.get(sessionId);
    if (!fileMap) return;

    const progresses = Array.from(fileMap.values());
    const totalLoaded = progresses.reduce((a, b) => a + b.loaded, 0);
    const totalSize = progresses.reduce((a, b) => a + b.size, 0);
    
    const allCompleted = progresses.every(f => f.status === "completed");
    
    // If all files are uploaded/processed, ensuring we hit 100%
    if (allCompleted) {
        this.setState(sessionId, {
          uploadPct: 100,
          fileProgresses: progresses
        });
        return;
    }

    this.setState(sessionId, {
      uploadPct: totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : 0,
      fileProgresses: progresses
    });
  }

  syncTasks(sessionId: string, tasks: any[]) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing" || !state.processingTasks.length) {
      return;
    }

    let changed = false;
    tasks.forEach(t => {
      if (state.processingTasks.includes(t.task_id)) {
        const isTerminal = ["SUCCESS", "FAILURE", "REVOKED"].includes(t.status);
        const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
        
        if (isTerminal && !doneSet.has(t.task_id)) {
          doneSet.add(t.task_id);
          this.completedTaskIds.set(sessionId, doneSet);
          changed = true;

          // Sync individual file pill
          const filename = t.filename || t.details?.filename;
          if (filename) {
            const fileMap = this.fileProgressMaps.get(sessionId);
            const fp = fileMap?.get(filename);
            
            if (fp) {
              // Create new object instead of mutating (redux-persist freezes objects)
              const updatedFp: FileProgress = t.status === "SUCCESS"
                ? { ...fp, status: "completed", loaded: fp.size }
                : { ...fp, status: "failed", error: "Processing failed" };
              fileMap?.set(fp.filename, updatedFp);
            }
          }
        }
      }
    });
    
    if (changed) {
      this.updateOverallProgress(sessionId);
      this.recalculateProcessingProgress(sessionId);
    }
  }

  async startUpload(
    sessionId: string,
    files: File[],
    primaryExt: string,
    selectedFormat: string,
    onFilesUploaded: () => void
  ) {
    // 0. Concurrency Guard: Don't start if already in flight
    // The finally block ensures inFlight is cleaned up on success or error
    if (this.inFlight.has(sessionId)) {
        console.warn(`[UploadTaskManager] Upload already in flight for session ${sessionId}. Ignoring request.`);
        return this.inFlight.get(sessionId);
    }

    // 1. Clear previous batch if it reached a terminal state
    const prevState = this.getState(sessionId);
    const isTerminal = ["done", "failed", "partial_success", "canceled"].includes(prevState.phase);
    
    if (isTerminal) {
        this.fileProgressMaps.delete(sessionId);
        this.taskProgresses.delete(sessionId);
        this.completedTaskIds.delete(sessionId);
        // Reset percentages for fresh start
        this.setState(sessionId, { 
            uploadPct: 0, 
            processingPct: 0, 
            processingTasks: [],
            fileProgresses: [] // Clear UI immediately
        });
    }

    // Initialize controller maps
    if (!this.controllers.has(sessionId)) {
        this.controllers.set(sessionId, new Map());
    }

    this.setState(sessionId, {
      phase: "uploading",
      primaryExt,
      selectedFormat,
      // Note: fileProgresses remains empty until /init returns
    });

    const uploadPromise = (async () => {
      try {
        const cfg = SUPPORTED_FORMATS[selectedFormat];
        const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());

        const filesMeta = files.map(f => {
          const ext = "." + f.name.split(".").pop()?.toLowerCase();
          let role = "primary";
          
          if (selectedFormat.includes("shapefile")) {
            role = ext.replace(".", "");
          } else if (cfg && !primaryExts.includes(ext)) {
            role = ext.replace(".", "") || "sidecar";
          }
          
          return { role, filename: f.name, size_bytes: f.size };
        });

        const initRes = await api.post<{
          asset_id: string;
          files: UploadInstruction[];
        }>("/uploads/init", {
          session_id: sessionId,
          name: files[0].name.replace(/\.[^/.]+$/, ""),
          asset_type: selectedFormat,
          files: filesMeta
        });

        const instructions = initRes.data.files;
        const preprocessingEnabled = (initRes.data as any).preprocessing_enabled !== false;
        
        // 2. CONSOLIDATED INITIALIZATION: Populate Redux state once with backend data
        let fileMap = this.fileProgressMaps.get(sessionId);
        if (!fileMap) {
            fileMap = new Map<string, FileProgress>();
            this.fileProgressMaps.set(sessionId, fileMap);
        }

        instructions.forEach((instr, idx) => {
          const file = files[idx];
          const lowerName = file.name.toLowerCase();
          
          // Only apply weighting if it's a map file AND preprocessing is actually enabled on the server
          const isWeighted = preprocessingEnabled && (MAP_FILE_EXTS.some(ext => lowerName.endsWith(ext)) || lowerName.endsWith(".parquet"));
          
          // Calculate initial loaded bytes from completed parts
          const chunkSize = 64 * 1024 * 1024;
          let initialLoaded = 0;
          if (instr.completed_parts) {
            instr.completed_parts.forEach(p => {
                const start = (p.part_number - 1) * chunkSize;
                const end = Math.min(p.part_number * chunkSize, file.size);
                initialLoaded += (end - start);
            });
          }
          
          if (isWeighted) initialLoaded = Math.round(initialLoaded * 0.7);

          const initialStatus = instr.already_completed ? "completed" : "pending";
          if (instr.already_completed) initialLoaded = file.size;

          const progress: FileProgress = {
            filename: file.name,
            size: file.size,
            loaded: initialLoaded,
            status: initialStatus,
            uploadId: instr.upload_id,
            isResumed: (instr.completed_parts && instr.completed_parts.length > 0) || instr.already_completed,
            isWeighted
          };

          fileMap!.set(file.name, progress);
        });

        // Update Redux with the fully calculated initial state
        this.updateOverallProgress(sessionId);

        // Adaptive Concurrency Calculation
        const fileConcurrency = Math.min(files.length, UploadTaskManager.MAX_PARALLEL_FILES);
        const partsConcurrency = Math.floor(UploadTaskManager.TOTAL_CONNECTION_BUDGET / fileConcurrency);

        const uploadFile = async (file: File, instr: UploadInstruction) => {
          const fp = fileMap!.get(file.name)!;
          
          // Create per-file AbortController
          const fileController = new AbortController();
          this.controllers.get(sessionId)?.set(file.name, fileController);

          if (instr.already_completed) {
            console.log(`[UploadTaskManager] File ${file.name} already completed on server. Skipping.`);
            // Create new object instead of mutating (redux-persist freezes objects)
            fileMap!.set(file.name, { ...fp, status: "completed", loaded: fp.size });
            this.updateOverallProgress(sessionId);
            return;
          }

          const isWeighted = fp.isWeighted || false;

          // Store weighted status in FileProgress for later use and update status
          const updatedFp = { ...fp, status: "uploading" as const, isWeighted };
          fileMap!.set(file.name, updatedFp);
          this.updateOverallProgress(sessionId);

          const onProgress = (loaded: number) => {
            const currentFp = fileMap!.get(file.name)!;
            const newLoaded = isWeighted ? Math.round(loaded * 0.7) : loaded;
            // Create new object instead of mutating (redux-persist freezes objects)
            fileMap!.set(file.name, { ...currentFp, loaded: newLoaded });
            this.updateOverallProgress(sessionId);
          };

          if (instr.already_completed) {
            console.log(`[UploadTaskManager] File ${file.name} already completed. Skipping.`);
            // Create new object instead of mutating (redux-persist freezes objects)
            const currentFp = fileMap!.get(file.name)!;
            fileMap!.set(file.name, { ...currentFp, status: "skipped", loaded: currentFp.size });
            this.updateOverallProgress(sessionId);
            return;
          }

          const engine = new ParallelDirectUploadEngine(file, instr.upload_id, instr.total_parts || 1, {
            signal: fileController.signal,
            concurrency: partsConcurrency,
            onProgress: (loaded) => onProgress(loaded),
            completedParts: instr.completed_parts
          });
          const etags = await engine.run();

          const res = await api.post<UploadCompleteResponse>(
            `/uploads/${instr.upload_id}/complete`, 
            { parts: etags }, 
            { signal: fileController.signal }
          );
          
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
            fileMap!.set(file.name, { ...currentFp, status: "completed", loaded: currentFp.size });
          }
          this.updateOverallProgress(sessionId);
          
          // Cleanup controller
          this.controllers.get(sessionId)?.delete(file.name);
        };

        const pool = [...files];
        const workers = Array.from({ length: fileConcurrency }, async () => {
          while (pool.length > 0) {
            const file = pool.shift()!;
            const index = files.indexOf(file);
            const instr = instructions[index];
            try {
              // Check if canceled before starting
              if (this.controllers.get(sessionId)?.get(file.name)?.signal.aborted) {
                  throw new Error("canceled");
              }
              await uploadFile(file, instr);
            } catch (err: any) {
              const fp = fileMap!.get(file.name);
              if (!fp) continue;

              const isCancel = err.name === "CanceledError" || err.message === "canceled" || err.message === "Upload canceled" || err.message === "Part upload canceled";

              // Create new object instead of mutating (redux-persist freezes objects)
              const updatedFp: FileProgress = isCancel
                ? { ...fp, status: "cancelled", error: "Canceled" }
                : { ...fp, status: "failed", error: err.message || "Failed" };
              fileMap!.set(file.name, updatedFp);
              this.updateOverallProgress(sessionId);
              // Don't re-throw, just let other workers continue
            }
          }
        });

        await Promise.all(workers);

        const state = this.getState(sessionId);
        const currentFileProgresses = Array.from(fileMap!.values());
        
        // Determine final phase
        const anyFailed = currentFileProgresses.some(f => f.status === "failed");
        const anyCanceled = currentFileProgresses.some(f => f.status === "cancelled");
        const allDoneOrCanceled = currentFileProgresses.every(f => ["completed", "skipped", "cancelled"].includes(f.status));

        if (anyFailed) {
             this.setState(sessionId, { phase: "partial_success" });
             onFilesUploaded();
        } else if (allDoneOrCanceled && anyCanceled) {
            // If nothing "failed" but some were "canceled", it's a clean cancellation
            this.setState(sessionId, { phase: "canceled" });
        } else if (state.phase === "processing") {
          // Stay in processing phase. SSE will trigger 'done'
          this.recalculateProcessingProgress(sessionId);
        } else {
          // No background tasks, we are truly done
          this.setState(sessionId, { phase: "done" });
          onFilesUploaded();
        }

      } catch (err: any) {
        console.error("[UploadTaskManager] Init failed:", err);
        this.setState(sessionId, { phase: "failed" });
      } finally {
        this.inFlight.delete(sessionId);
        // clean up happens in clear()
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }
  
  private calculateStateFromFiles(sessionId: string): Partial<PersistedUploadState> {
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (!fileMap) return {};
      const progresses = Array.from(fileMap.values());
      const totalLoaded = progresses.reduce((a, b) => a + b.loaded, 0);
      const totalSize = progresses.reduce((a, b) => a + b.size, 0);
      return {
          uploadPct: totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : 0,
          fileProgresses: progresses
      };
  }

  async cancelFile(sessionId: string, filename: string) {
      console.log(`[UploadTaskManager] Canceling file: ${filename}`);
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
          this.updateOverallProgress(sessionId);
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
      this.updateOverallProgress(sessionId);
    } else {
      // Cancel entire session
      if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
      }

      // Cancel all uploads on backend
      for (const fp of state.fileProgresses) {
        if (fp.uploadId && fp.status !== "completed") {
          try {
            await api.delete(`/uploads/${fp.uploadId}`);
          } catch (e) {
            console.warn(`Failed to cancel upload ${fp.uploadId} on server:`, e);
          }
        }
      }

      // Mark all files as cancelled
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (fileMap) {
        for (const [filename, fp] of fileMap.entries()) {
          if (fp.status !== "completed") {
             fileMap.set(filename, { ...fp, status: "cancelled", error: "Cancelled by user" });
          }
        }
      }
    }

    this.setState(sessionId, { phase: "canceled" });
  }
}
