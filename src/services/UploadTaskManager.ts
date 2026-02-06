import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { ParallelDirectUploadEngine } from "./ParallelDirectUploadEngine";
import type { UploadCompleteResponse } from "../types/api.types";
import { SUPPORTED_FORMATS, MAP_FILE_EXTS } from "../utils/data";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { UploadProgressCalculator } from "../utils/uploadProgress";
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
  };

  getState(sessionId: string): PersistedUploadState {
    return store.getState().upload.sessions[sessionId] ?? { ...this.defaultState };
  }

  isUploading(sessionId: string | undefined): boolean {
    if (!sessionId) return false;
    return this.inFlight.has(sessionId);
  }

  /**
   * Check if a file in the current session needs its handle reconnected (after refresh)
   */
  isHandleMissing(sessionId: string, filename: string): boolean {
    const fileMap = this.fileProgressMaps.get(sessionId);
    if (!fileMap) return true; // No handles at all for this session yet
    return !fileMap.has(filename) || !!(fileMap.get(filename) as any)?.__placeholder;
  }

  /**
   * Reconnect a specific file handle to an existing session and resume its upload
   */
  async reconnectFile(sessionId: string, file: File, primaryExt: string, selectedFormat: string) {
    console.log(`[UploadTaskManager] Reconnecting handle for ${file.name} in session ${sessionId}`);
    
    // Ensure maps exist
    if (!this.fileProgressMaps.has(sessionId)) this.fileProgressMaps.set(sessionId, new Map());
    if (!this.controllers.has(sessionId)) this.controllers.set(sessionId, new Map());

    // We don't want to call the full startUpload because that resets everything.
    // Instead, we just trigger the upload for THIS specific file.
    // This will hit /init for the single asset and resume.
    return this.startUpload(sessionId, [file], primaryExt, selectedFormat, () => {});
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

    this.setState(sessionId, {
      fileProgresses,
      uploadPct,
    });
  }

  /**
   * Unified function to update file progress from task state
   * Used by both SSE and polling to avoid duplication
   */
  private updateFileProgressFromTask(sessionId: string, task: any) {
    const taskId = task.task_id;
    const taskName = task.name;
    const status = task.status;
    const progress = getTaskProgress(task);
    const assetId = getTaskMetadata(task, "asset_id");

    if (taskName !== "preprocess_asset" || !assetId) {
      if (taskName === "preprocess_asset" && !assetId) {
        console.warn(`[UploadTaskManager] Task ${taskId} missing asset_id in metadata. Event dropped.`);
      }
      return;
    }

    const state = this.getState(sessionId);
    const fileProgresses = state.fileProgresses || [];

    // Find all files for this asset
    const assetFiles = fileProgresses.filter(fp => fp.assetId === assetId);
    if (assetFiles.length === 0) {
      console.warn(`[UploadTaskManager] Task ${taskId} for asset ${assetId} but no files found. Files may not be initialized yet.`);
      return;
    }

    // Additional safety: Skip if any file has undefined assetId
    const hasUndefinedAssetId = assetFiles.some(fp => !fp.assetId);
    if (hasUndefinedAssetId) {
      console.error(`[UploadTaskManager] Some files missing assetId! This should not happen.`);
      return;
    }

    // Update task tracking in Redux
    const newTaskProgresses = { ...state.taskProgresses, [taskId]: progress };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: status };

    // Update each file's progress
    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;

      if (status === "SUCCESS") {
        console.log(`[Task] ${fp.filename} (asset ${assetId}): Processing SUCCESS → 100%`);
        return { ...fp, status: "completed" as const, loaded: fp.size };
      } else if (["FAILURE", "CANCELLED"].includes(status)) {
        console.log(`[Task] ${fp.filename} (asset ${assetId}): Processing ${status}`);
        return { ...fp, status: "failed" as const, error: "Processing failed" };
      } else {
        // In-progress: Calculate loaded using progress calculator
        const newLoaded = UploadProgressCalculator.calculateLoaded(fp, progress, true);
        console.log(`[Task] ${fp.filename} (asset ${assetId}): Processing ${progress}% → ${newLoaded}/${fp.size}`);
        return { ...fp, status: "processing" as const, loaded: newLoaded };
      }
    });

    // Calculate overall progress
    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    const processingPct = UploadProgressCalculator.calculateProcessingProgress(
      state.processingTasks,
      newTaskProgresses,
      newTaskStatuses
    );

    // Batch update Redux
    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
      uploadPct,
      processingPct,
    });
  }

  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
    this.updateFileProgressFromTask(sessionId, event.data);
    this.checkPhaseTransition(sessionId);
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
    const completedCount = fileProgresses.filter(f => f.status === "completed" || f.status === "skipped").length;
    const failedCount = fileProgresses.filter(f => f.status === "failed").length;
    const totalCount = fileProgresses.length;

    // Check if ALL files are in a terminal state before transitioning out of processing
    const allTerminal = fileProgresses.every(f => ["completed", "failed", "cancelled", "skipped"].includes(f.status));
    
    if (allTerminal || !hasTasks) {
      if (completedCount === totalCount) {
        this.setState(sessionId, { phase: "done" });
      } else if (completedCount > 0 && failedCount > 0) {
        this.setState(sessionId, { phase: "partial_success" });
      } else if (failedCount === totalCount) {
        this.setState(sessionId, { phase: "failed" });
      } else if (allTerminal) {
        // Fallback for mixed states (e.g. some cancelled)
        this.setState(sessionId, { phase: "done" });
      }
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
        console.warn(`[UploadTaskManager] Upload already in flight for session ${sessionId}. Ignoring request.`);
        return this.inFlight.get(sessionId);
    }

    // Check for upload in OTHER tabs (via Redux state)
    if (["uploading", "processing"].includes(currentState.phase)) {
        console.warn(`[UploadTaskManager] Upload already active in another tab or window. Phase: ${currentState.phase}. This may cause conflicts!`);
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
    if (prevState.phase === "idle" && (hasOldFiles || prevState.phase !== "idle")) {
        this.setState(sessionId, {
            uploadPct: 0,
            processingPct: 0,
            processingTasks: [],
            taskProgresses: {},
            taskStatuses: {},
            fileProgresses: [] // Clear old files immediately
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

          console.log(`[UploadTaskManager] /init response for asset ${basename}:`, initRes.data);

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
        this.syncProgressToRedux(sessionId, true);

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
            this.syncProgressToRedux(sessionId, true);
            return;
          }

          const isWeighted = fp.isWeighted || false;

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

          if (instr.already_completed) {
            console.log(`[UploadTaskManager] File ${file.name} already completed. Skipping.`);
            // Create new object instead of mutating (redux-persist freezes objects)
            const currentFp = fileMap!.get(file.name)!;
            fileMap!.set(file.name, { ...currentFp, status: "skipped", loaded: currentFp.size });
            this.syncProgressToRedux(sessionId, true);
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

        // Determine final phase based on file completion status
        const completedCount = currentFileProgresses.filter(f => f.status === "completed" || f.status === "skipped").length;
        const failedCount = currentFileProgresses.filter(f => f.status === "failed").length;
        const cancelledCount = currentFileProgresses.filter(f => f.status === "cancelled").length;
        const totalCount = currentFileProgresses.length;

        const allDoneOrCanceled = currentFileProgresses.every(f => ["completed", "skipped", "cancelled"].includes(f.status));

        if (state.phase === "processing") {
          // Files uploaded but preprocessing is still running. SSE will determine final phase.
          // Processing progress now calculated in updateFileProgressFromTask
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
