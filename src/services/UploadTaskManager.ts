import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { MultipartUploadEngine } from "./MultipartUploadEngine";
import { type UploadCompleteResponse } from "../types/api.types";
import { SUPPORTED_FORMATS } from "../utils/data";

/** Upload instruction from backend */
interface UploadInstruction {
  upload_id: string;
  filename: string;
  upload_url: string;
  upload_type: string;
  already_completed?: boolean;
}

type Listener = (state: PersistedUploadState) => void;
type GlobalListener = (sessionId: string, state: PersistedUploadState) => void;

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, Map<string, AbortController>>(); // sessionId -> filename -> controller
  private uploadIds = new Map<string, Map<string, string>>(); // sessionId -> filename -> uploadId
  private listeners = new Map<string, Set<Listener>>();
  private globalListeners = new Set<GlobalListener>();
  private startedAt = new Map<string, number>();
  private states = new Map<string, PersistedUploadState>();
  private taskProgresses = new Map<string, Map<number, number>>();
  private completedTaskIds = new Map<string, Set<number>>();
  private pollingTimers = new Map<string, number>();
  
  /** Tracks per-file progress across sessions to support weighted rules */
  private fileProgressMaps = new Map<string, Map<string, FileProgress>>();

  private defaultState: PersistedUploadState = {
    phase: "idle",
    uploadPct: 0,
    processingPct: 0,
    processingTasks: [],
    isResuming: false,
    selectedFormat: null,
    primaryExt: null,
    completedGroups: [],
    completedGroupNames: {},
    uploadMs: null,
    totalMs: null,
    fileProgresses: [],
  };

  getState(sessionId: string): PersistedUploadState {
    return this.states.get(sessionId) ?? { ...this.defaultState };
  }

  private setState(sessionId: string, patch: Partial<PersistedUploadState>) {
    const prev = this.getState(sessionId);
    const next = { ...prev, ...patch };
    this.states.set(sessionId, next);
    this.listeners.get(sessionId)?.forEach((cb) => cb(next));
    
    const isTerminal = ["done", "failed", "canceled"].includes(next.phase);
    if (isTerminal && next.phase !== prev.phase) {
      this.globalListeners.forEach((cb) => cb(sessionId, next));
    }
  }

  subscribe(sessionId: string, fn: Listener) {
    const set = this.listeners.get(sessionId) ?? new Set<Listener>();
    set.add(fn);
    this.listeners.set(sessionId, set);
    fn(this.getState(sessionId));
    return () => {
      const s = this.listeners.get(sessionId);
      if (s) {
        s.delete(fn);
        if (!s.size) this.listeners.delete(sessionId);
      }
    };
  }

  subscribeGlobal(fn: GlobalListener) {
    this.globalListeners.add(fn);
    return () => this.globalListeners.delete(fn);
  }

  clear(sessionId: string) {
    this.cancelSession(sessionId);
    this.inFlight.delete(sessionId);
    this.startedAt.delete(sessionId);
    this.states.delete(sessionId);
    this.taskProgresses.delete(sessionId);
    this.completedTaskIds.delete(sessionId);
    this.fileProgressMaps.delete(sessionId);
    this.serverToLocalFilenameMap.delete(sessionId);
    this.uploadIds.delete(sessionId);
    this.stopSafetyPolling(sessionId);
    this.listeners.get(sessionId)?.forEach((cb) => cb({ ...this.defaultState }));
  }

  /** Maps server-side filenames to local progress object keys */
  private serverToLocalFilenameMap = new Map<string, Map<string, string>>();

  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
    
    const taskId = event.data.task_id;
    const taskName = event.data.name;
    const status = event.data.status;
    const payload = event.data.payload || {};
    
    // Support both new progress_percent and legacy progress fields
    const rawProgress = event.data.progress_percent ?? event.data.progress;
    const progress = rawProgress !== undefined ? rawProgress : (["SUCCESS", "FAILURE", "REVOKED"].includes(status) ? 100 : 0);
    
    // Rigorous filename extraction: Check direct data, then details, then payload
    const serverFilename = event.data.filename || event.data.details?.filename || payload.filename;

    // Handle Standardization (Weighted 70/30)
    if (taskName === "standardize_raster" && serverFilename) {
        const sessionMap = this.serverToLocalFilenameMap.get(sessionId);
        const localFilename = sessionMap?.get(serverFilename) || serverFilename;
        
        const fileMap = this.fileProgressMaps.get(sessionId);
        const fp = fileMap?.get(localFilename);
        
        if (fp) {
            if (status === "SUCCESS") {
                fp.status = "completed";
                fp.loaded = fp.size;
            } else if (["FAILURE", "REVOKED"].includes(status)) {
                fp.status = "failed";
                fp.error = "Processing failed";
            } else {
                // Mapping Processing (0-100%) to Visual Range (70-100%)
                const visualPct = 70 + (0.3 * progress);
                fp.loaded = Math.round((visualPct / 100) * fp.size);
                fp.status = "processing";
            }
            this.updateOverallProgress(sessionId);
        }
    }

    // Existing task progress tracking for the overall processingPct
    if (taskName === "standardize_raster") {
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
      this.stopSafetyPolling(sessionId);
      return;
    }

    const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
    const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
    
    let totalProgress = 0;
    state.processingTasks.forEach(id => {
      const taskPct = sessionTasks.has(id) ? sessionTasks.get(id)! : (doneSet.has(id) ? 100 : 0);
      totalProgress += taskPct;
    });
    
    const avg = Math.round(totalProgress / state.processingTasks.length);
    this.setState(sessionId, { processingPct: avg });

    if (avg === 100) {
      // CRITICAL: Do not transition to 'done' if we are still physically uploading other files
      // We check if all files in fileProgressMaps are 'completed'
      const fileMap = this.fileProgressMaps.get(sessionId);
      const allFilesDone = fileMap ? Array.from(fileMap.values()).every(f => f.status === "completed") : true;

      if (!allFilesDone) {
        return;
      }

      this.stopSafetyPolling(sessionId);
      const t0 = this.startedAt.get(sessionId) ?? performance.now();
      this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0 });
    } else {
      this.startSafetyPolling(sessionId);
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

  private startSafetyPolling(sessionId: string) {
    if (this.pollingTimers.has(sessionId)) return;
    const timerId = window.setInterval(async () => {
      const state = this.getState(sessionId);
      if (state.phase !== "processing") {
        this.stopSafetyPolling(sessionId);
        return;
      }
      try {
        const res = await api.get<any[]>(`/tasks`, { params: { session_id: sessionId, is_toolcall: false } });
        const tasks = res.data || [];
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
              const serverFilename = t.filename || t.details?.filename;
              if (serverFilename) {
                const sessionMap = this.serverToLocalFilenameMap.get(sessionId);
                const localFilename = sessionMap?.get(serverFilename) || serverFilename;
                const fileMap = this.fileProgressMaps.get(sessionId);
                const fp = fileMap?.get(localFilename);
                
                if (fp) {
                  if (t.status === "SUCCESS") {
                    fp.status = "completed";
                    fp.loaded = fp.size;
                  } else {
                    fp.status = "failed";
                    fp.error = "Processing failed";
                  }
                }
              }
            }
          }
        });
        
        if (changed) {
          this.updateOverallProgress(sessionId);
          this.recalculateProcessingProgress(sessionId);
        }
      } catch (e) {
        console.warn("Safety polling failed", e);
      }
    }, 10000);
    this.pollingTimers.set(sessionId, timerId);
  }

  private stopSafetyPolling(sessionId: string) {
    const timerId = this.pollingTimers.get(sessionId);
    if (timerId) {
      window.clearInterval(timerId);
      this.pollingTimers.delete(sessionId);
    }
  }

  async startUpload(
    sessionId: string,
    files: File[],
    primaryExt: string,
    selectedFormat: string,
    completedGroups: string[],
    completedGroupNames: Record<string, string[]>,
    onFilesUploaded: () => void
  ) {
    // Only clear global state if this is a fresh start, not a retry
    // But for simplicity, we assume startUpload is called for a BATCH.
    // Retry calls will likely come through a different method or just call this with one file.
    // If calling with one file (retry), we shouldn't wipe the other files' progress.
    
    // We check if we already have progress for this session
    let fileMap = this.fileProgressMaps.get(sessionId);
    if (!fileMap) {
        fileMap = new Map<string, FileProgress>();
        this.fileProgressMaps.set(sessionId, fileMap);
    }
    
    // Initialize/Reset progress for ONLY the files being uploaded now
    files.forEach(f => fileMap!.set(f.name, { filename: f.name, size: f.size, loaded: 0, status: "pending" }));
    
    const t0 = performance.now();
    this.startedAt.set(sessionId, t0);
    
    // Initialize controller maps
    if (!this.controllers.has(sessionId)) {
        this.controllers.set(sessionId, new Map());
    }
    if (!this.uploadIds.has(sessionId)) {
        this.uploadIds.set(sessionId, new Map());
    }

    this.setState(sessionId, {
      phase: "uploading",
      // Recalculate based on ALL files (existing + new)
      ...this.calculateStateFromFiles(sessionId),
      isResuming: false,
      primaryExt,
      selectedFormat,
      completedGroups,
      completedGroupNames,
      uploadMs: null,
      totalMs: null,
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
          
          return { role, filename: f.name, size_bytes: f.size, upload_type: "single" };
        });

        const initRes = await api.post<{
          asset_id: string;
          files: UploadInstruction[];
        }>("/uploads/init", {
          session_id: sessionId,
          name: files[0].name.replace(/\.[^/.]+$/, ""),
          asset_type: selectedFormat,
          files: filesMeta
        }); // Note: No global signal here, we manage per file

        const instructions = initRes.data.files;
        
        // Check if we are resuming (any file)
        const hasAlreadyCompleted = instructions.some(i => i.already_completed);
        if (hasAlreadyCompleted) {
          this.setState(sessionId, { isResuming: true });
        }

        // Track server-side renaming for progress tracking
        let serverMap = this.serverToLocalFilenameMap.get(sessionId);
        if (!serverMap) {
            serverMap = new Map<string, string>();
            this.serverToLocalFilenameMap.set(sessionId, serverMap);
        }
        instructions.forEach((instr, idx) => {
          serverMap!.set(instr.filename, files[idx].name);
          // Store Upload ID for cancellation
          this.uploadIds.get(sessionId)?.set(files[idx].name, instr.upload_id);
        });

        const uploadFile = async (file: File, instr: UploadInstruction) => {
          const fp = fileMap!.get(file.name)!;
          
          // Create per-file AbortController
          const fileController = new AbortController();
          this.controllers.get(sessionId)?.set(file.name, fileController);

          if (instr.already_completed) {
            console.log(`[UploadTaskManager] File ${file.name} already completed on server. Skipping.`);
            fp.status = "completed";
            fp.loaded = fp.size;
            this.updateOverallProgress(sessionId);
            return;
          }

          const isWeighted = file.name.toLowerCase().endsWith(".tif") || file.name.toLowerCase().endsWith(".tiff");
          
          fp.status = "uploading";
          this.setState(sessionId, { fileProgresses: Array.from(fileMap!.values()) });

          const onProgress = (loaded: number) => {
            if (isWeighted) {
              // 70/30 Rule: Scale upload to 70%
              fp.loaded = Math.round(loaded * 0.7);
            } else {
              fp.loaded = loaded;
            }
            this.updateOverallProgress(sessionId);
          };

          let parts: any[] | undefined;
          if (instr.upload_type === "multipart") {
            const engine = new MultipartUploadEngine(file, instr.upload_id, {
              signal: fileController.signal,
              onProgress: (loaded) => onProgress(loaded)
            });
            parts = await engine.run();
          } else {
            await api.post(instr.upload_url, file, {
              headers: { "Content-Type": file.type || "application/octet-stream" },
              signal: fileController.signal,
              onUploadProgress: (e) => onProgress(e.loaded)
            });
          }

          const res = await api.post<UploadCompleteResponse>(`/uploads/${instr.upload_id}/complete`, { parts }, { signal: fileController.signal });
          
          if (res.data.processing_tasks?.length) {
            const current = this.getState(sessionId).processingTasks;
            this.setState(sessionId, { 
                processingTasks: Array.from(new Set([...current, ...res.data.processing_tasks])),
                phase: "processing"
            });
            // weighted file stays at 70% until SSE finishes it
          } else {
            fp.status = "completed";
            fp.loaded = fp.size;
          }
          this.updateOverallProgress(sessionId);
          
          // Cleanup controller
          this.controllers.get(sessionId)?.delete(file.name);
        };

        const pool = [...files];
        const workers = Array.from({ length: 3 }, async () => {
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
              const fp = fileMap!.get(file.name)!;
              const isCancel = err.name === "CanceledError" || err.message === "canceled" || err.message === "Upload canceled";
              
              if (isCancel) {
                  fp.status = "failed"; // Or "canceled" if we add that status
                  fp.error = "Canceled";
              } else {
                  fp.status = "failed";
                  fp.error = err.message || "Failed";
              }
              this.updateOverallProgress(sessionId);
              // Don't re-throw, just let other workers continue
            }
          }
        });

        await Promise.all(workers);

        const state = this.getState(sessionId);
        
        // Check if ANY file failed
        const anyFailed = Array.from(fileMap!.values()).some(f => f.status === "failed");
        if (anyFailed) {
             this.setState(sessionId, { phase: "partial_success" });
             // We don't trigger onFilesUploaded yet if things failed, user might retry
             // Or we do trigger it so at least the good files show up?
             // Let's trigger it.
             onFilesUploaded();
        } else if (state.phase === "processing") {
          // Stay in processing phase. SSE will trigger 'done'
          this.recalculateProcessingProgress(sessionId);
        } else {
          // No background tasks, we are truly done
          this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0 });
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
      
      // Call Backend DELETE
      const uploadId = this.uploadIds.get(sessionId)?.get(filename);
      if (uploadId) {
          try {
              await api.delete(`/uploads/${uploadId}`);
          } catch (e) {
              console.warn("Failed to delete upload on server", e);
          }
      }
      
      // Update State
      const fileMap = this.fileProgressMaps.get(sessionId);
      const fp = fileMap?.get(filename);
      if (fp) {
          fp.status = "failed";
          fp.error = "Canceled";
          fp.loaded = 0;
          this.updateOverallProgress(sessionId);
      }
  }

  cancelSession(sessionId: string) {
    const sessionControllers = this.controllers.get(sessionId);
    if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
    }
    // Ideally we should call DELETE for all files, but this is usually called on unmount/clear
    // where we might not want to wait for network.
  }

  /**
   * Cancel upload - can cancel specific files or entire session.
   * This is the method called from UploadPanel.
   */
  async cancelUpload(sessionId: string, files?: File[]) {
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

        // Call backend to mark as cancelled
        const uploadId = this.uploadIds.get(sessionId)?.get(file.name);
        if (uploadId && uploadId !== "already_completed") {
          try {
            await api.delete(`/uploads/${uploadId}`);
          } catch (e) {
            console.warn(`Failed to cancel upload ${uploadId} on server:`, e);
          }
        }

        // Update file progress state
        const fileMap = this.fileProgressMaps.get(sessionId);
        const fp = fileMap?.get(file.name);
        if (fp) {
          fp.status = "cancelled";
          fp.error = "Cancelled by user";
          fp.loaded = 0;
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
      const uploadIdMap = this.uploadIds.get(sessionId);
      if (uploadIdMap) {
        for (const [filename, uploadId] of uploadIdMap.entries()) {
          if (uploadId && uploadId !== "already_completed") {
            try {
              await api.delete(`/uploads/${uploadId}`);
            } catch (e) {
              console.warn(`Failed to cancel upload ${uploadId} on server:`, e);
            }
          }
        }
      }

      // Mark all files as cancelled
      const fileMap = this.fileProgressMaps.get(sessionId);
      if (fileMap) {
        for (const fp of fileMap.values()) {
          if (fp.status !== "completed") {
            fp.status = "cancelled";
            fp.error = "Cancelled by user";
          }
        }
      }
    }

    this.setState(sessionId, { phase: "canceled" });
    this.stopSafetyPolling(sessionId);
  }
}
