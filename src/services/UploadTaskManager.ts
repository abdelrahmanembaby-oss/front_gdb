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

    // Use asset_id instead of filename for reliable task-to-file mapping
    const assetId = getTaskMetadata(task, "asset_id");

    // Handle Preprocessing (Weighted 70/30 for map files only)
    if (taskName === "preprocess_asset" && assetId) {
        const fileMap = this.fileProgressMaps.get(sessionId);

        if (!fileMap) {
            console.warn(`[UploadTaskManager] SSE event for session ${sessionId} but fileMap not initialized. Event will be dropped. Asset ID: ${assetId}`);
            return;
        }

        // Find all files belonging to this asset (primary + sidecars)
        const assetFiles = Array.from(fileMap.values()).filter(fp => fp.assetId === assetId);

        if (assetFiles.length === 0) {
            console.warn(`[UploadTaskManager] SSE event for asset ${assetId} but no files found in fileMap. Event will be dropped.`);
            return;
        }

        // Update all files in this asset
        assetFiles.forEach(fp => {
            const isWeighted = fp.isWeighted || false;

            // Create new object instead of mutating (redux-persist freezes objects)
            let updatedFp: FileProgress;
            if (status === "SUCCESS") {
                console.log(`[SSE] ${fp.filename} (asset ${assetId}): Processing SUCCESS. Setting to 100%`);
                updatedFp = { ...fp, status: "completed", loaded: fp.size };
            } else if (["FAILURE", "CANCELLED"].includes(status)) {
                console.log(`[SSE] ${fp.filename} (asset ${assetId}): Processing ${status}`);
                updatedFp = { ...fp, status: "failed", error: "Processing failed" };
            } else {
                // Only apply 70/30 rule to weighted (map) files
                if (isWeighted) {
                    // Mapping Processing (0-100%) to Visual Range (70-100%)
                    const visualPct = 70 + (0.3 * progress);
                    const newLoaded = Math.round((visualPct / 100) * fp.size);
                    console.log(`[SSE] ${fp.filename} (asset ${assetId}): Processing ${progress}% → visual ${visualPct}% → loaded ${newLoaded}/${fp.size}`);
                    updatedFp = { ...fp, status: "processing", loaded: newLoaded };
                } else {
                    // Non-map files: Upload already showed 100%, don't show processing progress
                    console.log(`[SSE] ${fp.filename} (asset ${assetId}): Processing ${progress}% (non-weighted, staying at 100%)`);
                    updatedFp = { ...fp, status: "processing", loaded: fp.size };
                }
            }
            fileMap.set(fp.filename, updatedFp);
        });

        // Batch update into Redux
        this.updateOverallProgress(sessionId);
    }

    // Existing task progress tracking for the overall processingPct
    if (taskName === "preprocess_asset") {
        const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
        sessionTasks.set(taskId, progress);
        if (["SUCCESS", "FAILURE", "CANCELLED"].includes(status)) {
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

    // Filter out duplicate tasks - only count unique task IDs
    const uniqueTaskIds = Array.from(new Set(state.processingTasks));

    let totalProgress = 0;
    let activeTasks = 0;

    uniqueTaskIds.forEach(id => {
      const taskPct = sessionTasks.has(id) ? sessionTasks.get(id)! : (doneSet.has(id) ? 100 : 0);
      totalProgress += taskPct;
      activeTasks++;
    });

    if (activeTasks === 0) {
      this.setState(sessionId, { processingPct: 0 });
      return;
    }

    const avg = Math.round(totalProgress / activeTasks);
    this.setState(sessionId, { processingPct: avg });

    if (avg === 100) {
      // All preprocessing tasks are complete. Check file statuses to determine final phase.
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (!fileMap) {
        this.setState(sessionId, { phase: "done" });
        return;
      }

      const fileStatuses = Array.from(fileMap.values());
      const completedCount = fileStatuses.filter(f => f.status === "completed").length;
      const failedCount = fileStatuses.filter(f => f.status === "failed").length;
      const totalCount = fileStatuses.length;

      // Determine final phase based on success/failure ratio
      if (completedCount === totalCount) {
        // All files completed successfully
        this.setState(sessionId, { phase: "done" });
      } else if (completedCount > 0 && failedCount > 0) {
        // Some succeeded, some failed
        this.setState(sessionId, { phase: "partial_success" });
      } else if (failedCount === totalCount) {
        // All files failed
        this.setState(sessionId, { phase: "failed" });
      } else {
        // Still processing (some files pending/uploading)
        // Don't transition yet, wait for more updates
      }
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
        console.log(`[Progress] All ${progresses.length} files completed → 100%`);
        this.setState(sessionId, {
          uploadPct: 100,
          fileProgresses: progresses
        });
        return;
    }

    const uploadPct = totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : 0;
    console.log(`[Progress] Overall: ${totalLoaded}/${totalSize} = ${uploadPct}% | Files: ${progresses.map(f => `${f.filename}:${Math.round((f.loaded/f.size)*100)}%`).join(', ')}`);

    this.setState(sessionId, {
      uploadPct,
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
        const isTerminal = ["SUCCESS", "FAILURE", "CANCELLED"].includes(t.status);
        const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
        
        if (isTerminal && !doneSet.has(t.task_id)) {
          doneSet.add(t.task_id);
          this.completedTaskIds.set(sessionId, doneSet);
          changed = true;

          // Sync individual file pills using asset_id
          const assetId = getTaskMetadata(t, "asset_id");
          if (assetId) {
            const fileMap = this.fileProgressMaps.get(sessionId);

            if (fileMap) {
              // Find all files for this asset
              const assetFiles = Array.from(fileMap.values()).filter(fp => fp.assetId === assetId);

              assetFiles.forEach(fp => {
                // Create new object instead of mutating (redux-persist freezes objects)
                const updatedFp: FileProgress = t.status === "SUCCESS"
                  ? { ...fp, status: "completed", loaded: fp.size }
                  : { ...fp, status: "failed", error: "Processing failed" };
                fileMap.set(fp.filename, updatedFp);
              });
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
    // Check both inFlight promise AND phase to prevent race conditions
    const currentState = this.getState(sessionId);
    if (this.inFlight.has(sessionId) || ["uploading", "processing"].includes(currentState.phase)) {
        console.warn(`[UploadTaskManager] Upload already in flight for session ${sessionId}. Phase: ${currentState.phase}. Ignoring request.`);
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
      // Note: fileProgresses remains empty until /init returns
    });

    const uploadPromise = (async () => {
      try {
        const cfg = SUPPORTED_FORMATS[selectedFormat];
        const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());

        // Group files by basename - each basename = one asset
        const groupsByBasename = new Map<string, File[]>();
        for (const file of files) {
          const basename = file.name.replace(/\.[^/.]+$/, ""); // Remove extension
          if (!groupsByBasename.has(basename)) {
            groupsByBasename.set(basename, []);
          }
          groupsByBasename.get(basename)!.push(file);
        }

        // Process each basename group as a separate asset
        const allInstructions: Array<{ file: File; instruction: UploadInstruction; assetId: string }> = [];

        for (const [basename, groupFiles] of groupsByBasename) {
          const filesMeta = groupFiles.map(f => {
            const ext = "." + f.name.split(".").pop()?.toLowerCase();
            let role = "primary";

            // Determine role for proper backend handling
            if (selectedFormat.includes("shapefile")) {
              role = ext === ".shp" ? "primary" : "sidecar";
            } else if (cfg && !primaryExts.includes(ext)) {
              role = "sidecar";
            }

            return { role, filename: f.name, size_bytes: f.size };
          });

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
            allInstructions.push({
              file: groupFiles[idx],
              instruction: instr,
              assetId: initRes.data.asset_id  // Store asset_id for each file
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

        allInstructions.forEach(({ file, instruction: instr, assetId }) => {
          const lowerName = file.name.toLowerCase();

          // Only apply weighting if it's a map file AND preprocessing is actually enabled on the server
          // Note: Only apply to known geospatial formats that backend always preprocesses
          const isWeighted = preprocessingEnabled && MAP_FILE_EXTS.some(ext => lowerName.endsWith(ext));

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
            assetId: assetId,  // Store asset_id for task tracking
            isResumed: (instr.completed_parts && instr.completed_parts.length > 0) || instr.already_completed,
            isWeighted,
            role: "primary" // Determined by backend
          };

          fileMap!.set(file.name, progress);
        });

        // Update Redux with the fully calculated initial state
        this.updateOverallProgress(sessionId);

        // Create a map from filename to instruction for quick lookup
        const fileToInstructionMap = new Map<string, UploadInstruction>();
        allInstructions.forEach(({ file, instruction }) => {
          fileToInstructionMap.set(file.name, instruction);
        });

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

          console.log(`[Upload] ${file.name}: /complete response:`, JSON.stringify(res.data, null, 2));

          if (res.data.processing_tasks?.length) {
            const current = this.getState(sessionId).processingTasks;
            console.log(`[Upload] ${file.name}: Upload complete, has ${res.data.processing_tasks.length} processing tasks. Staying at ${Math.round((fileMap!.get(file.name)!.loaded / fileMap!.get(file.name)!.size) * 100)}%`);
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
              // Weighted file but backend hasn't created tasks yet - wait for async task creation
              console.log(`[Upload] ${file.name}: Upload complete, NO processing tasks but file is WEIGHTED and asset_status="${res.data.asset_status}". Staying at 70%, entering processing phase for safety polling.`);
              fileMap!.set(file.name, { ...currentFp, status: "processing" });
              this.setState(sessionId, { phase: "processing" });
            } else {
              // Either non-weighted file, or backend says asset is ready (preprocessing skipped/done)
              const reason = assetReady ? `asset_status="ready" - backend skipped preprocessing` : `non-weighted file`;
              console.log(`[Upload] ${file.name}: Upload complete, NO processing tasks (${reason}). Setting to 100% (was ${Math.round((currentFp.loaded / currentFp.size) * 100)}%)`);
              fileMap!.set(file.name, { ...currentFp, status: "completed", loaded: currentFp.size });
            }
          }
          this.updateOverallProgress(sessionId);
          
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

        // Determine final phase based on file completion status
        const completedCount = currentFileProgresses.filter(f => f.status === "completed" || f.status === "skipped").length;
        const failedCount = currentFileProgresses.filter(f => f.status === "failed").length;
        const cancelledCount = currentFileProgresses.filter(f => f.status === "cancelled").length;
        const totalCount = currentFileProgresses.length;

        const allDoneOrCanceled = currentFileProgresses.every(f => ["completed", "skipped", "cancelled"].includes(f.status));

        if (state.phase === "processing") {
          // Files uploaded but preprocessing is still running. SSE will determine final phase.
          this.recalculateProcessingProgress(sessionId);
        } else if (allDoneOrCanceled) {
          // All files have reached a terminal state
          if (completedCount === totalCount) {
            // All files succeeded
            this.setState(sessionId, { phase: "done" });
            onFilesUploaded();
          } else if (completedCount > 0 && (failedCount > 0 || cancelledCount > 0)) {
            // Some succeeded, some failed/cancelled
            this.setState(sessionId, { phase: "partial_success" });
            onFilesUploaded();
          } else if (cancelledCount > 0 && failedCount === 0) {
            // Only cancelled, no failures
            this.setState(sessionId, { phase: "canceled" });
          } else if (failedCount === totalCount) {
            // All files failed
            this.setState(sessionId, { phase: "failed" });
          } else {
            // Fallback: some files are still pending (shouldn't happen here)
            console.warn("[UploadTaskManager] Unexpected state: not all files done but no processing tasks");
          }
        } else {
          // Not all files done yet (shouldn't reach here normally)
          console.warn("[UploadTaskManager] Upload loop completed but some files not in terminal state");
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
