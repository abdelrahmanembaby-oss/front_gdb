import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { MultipartUploadEngine } from "./MultipartUploadEngine";
import { type UploadCompleteResponse } from "../types/api.types";
import { UploadQueue } from "./UploadQueue";

/** Upload instruction from backend */
interface UploadInstruction {
  upload_id: string;
  filename: string;
  upload_url: string;
  upload_type: string;
}

/** Wrapper for cached upload instruction with timestamp for staleness check */
interface CachedUploadInstruction {
  instruction: UploadInstruction;
  cachedAt: number;
}

/** Context passed through the queue for each file */
interface FileUploadContext {
  instruction: UploadInstruction;
}

/** Configurable concurrency for parallel file uploads (default: 5) */
const UPLOAD_CONCURRENCY = 5;

/** TTL for cached upload instructions (24 hours in milliseconds) */
const UPLOAD_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Prefix for upload instruction cache keys */
const UPLOAD_INSTR_PREFIX = "upload_instr_";

/** Prefix for multipart upload state keys */
const MULTIPART_PREFIX = "multipart_upload_";

type Listener = (state: PersistedUploadState) => void;
type GlobalListener = (sessionId: string, state: PersistedUploadState) => void;

/** Generate session-scoped storage key to prevent collision across sessions */
const getUploadInstrKey = (sessionId: string, filename: string, size: number) =>
  `upload_instr_${sessionId}_${filename}_${size}`;

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  static get instance() {
    if (!this._instance) {
      this._instance = new UploadTaskManager();
      this._instance.cleanupStaleCache();
    }
    return this._instance;
  }

  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, AbortController>();
  private listeners = new Map<string, Set<Listener>>();
  private globalListeners = new Set<GlobalListener>();
  private startedAt = new Map<string, number>();
  private states = new Map<string, PersistedUploadState>();
  private taskProgresses = new Map<string, Map<number, number>>();
  private completedTaskIds = new Map<string, Set<number>>();
  private pollingTimers = new Map<string, number>(); // sessionId -> Timer ID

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
    const next = { ...this.getState(sessionId), ...patch };
    this.states.set(sessionId, next);
    this.listeners.get(sessionId)?.forEach((cb) => cb(next));
    
    if (["done", "failed", "canceled"].includes(next.phase)) {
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
      if (!s) return;
      s.delete(fn);
      if (!s.size) this.listeners.delete(sessionId);
    };
  }

  subscribeGlobal(fn: GlobalListener) {
    this.globalListeners.add(fn);
    return () => {
      this.globalListeners.delete(fn);
    };
  }

  clear(sessionId: string) {
    this.inFlight.delete(sessionId);
    this.startedAt.delete(sessionId);
    this.controllers.delete(sessionId);
    this.states.delete(sessionId);
    this.taskProgresses.delete(sessionId);
    this.completedTaskIds.delete(sessionId);
    this.stopSafetyPolling(sessionId);

    this.listeners.get(sessionId)?.forEach((cb) => cb({ ...this.defaultState }));
  }

  /**
   * Cleans up stale localStorage entries for abandoned uploads.
   * Removes upload instruction cache and multipart state older than 24 hours.
   */
  private cleanupStaleCache() {
    const now = Date.now();
    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      // Check upload instruction cache
      if (key.startsWith(UPLOAD_INSTR_PREFIX)) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;

          const cached = JSON.parse(raw);
          // Handle both old format (no timestamp) and new format (with timestamp)
          const cachedAt = cached.cachedAt ?? cached.instruction?.cachedAt ?? 0;

          if (cachedAt === 0 || now - cachedAt > UPLOAD_CACHE_TTL_MS) {
            keysToRemove.push(key);
          }
        } catch {
          // Invalid JSON, remove it
          keysToRemove.push(key);
        }
      }

      // Check multipart upload state
      if (key.startsWith(MULTIPART_PREFIX)) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;

          const state = JSON.parse(raw);
          const updatedAt = state.updatedAt ?? 0;

          if (updatedAt === 0 || now - updatedAt > UPLOAD_CACHE_TTL_MS) {
            keysToRemove.push(key);
          }
        } catch {
          // Invalid JSON, remove it
          keysToRemove.push(key);
        }
      }
    }

    // Remove stale entries
    keysToRemove.forEach(key => {
      localStorage.removeItem(key);
      console.debug(`[UploadTaskManager] Cleaned up stale cache: ${key}`);
    });

    if (keysToRemove.length > 0) {
      console.log(`[UploadTaskManager] Cleaned up ${keysToRemove.length} stale upload cache entries`);
    }
  }

  /**
   * SSE listener: Records progress for standardization tasks.
   * Simple "Blind Stash" handles race conditions.
   */
  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
    if (event.data.name !== "standardize_raster") return;

    const taskId = event.data.task_id;
    const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
    
    let pct = 0;
    const isDone = ["SUCCESS", "FAILURE", "REVOKED"].includes(event.data.status);
    
    if (isDone) {
      pct = 100;
      const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
      doneSet.add(taskId);
      this.completedTaskIds.set(sessionId, doneSet);
    } else if (event.data.progress !== undefined) {
      pct = event.data.progress;
    } else {
      // If we got a message but no explicit progress, don't reset to 0
      return;
    }

    sessionTasks.set(taskId, pct);
    this.taskProgresses.set(sessionId, sessionTasks);
    
    this.recalculateProcessingProgress(sessionId);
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
      // Prioritize the taskProgresses map for smooth movement, 
      // fallback to 100 if the doneSet has it.
      const taskPct = sessionTasks.has(id) ? sessionTasks.get(id)! : (doneSet.has(id) ? 100 : 0);
      totalProgress += taskPct;
    });
    
    const avg = Math.round(totalProgress / state.processingTasks.length);
    this.setState(sessionId, { processingPct: avg });

    if (avg === 100) {
      this.stopSafetyPolling(sessionId);
      const t0 = this.startedAt.get(sessionId) ?? performance.now();
      this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0 });
    } else {
      this.startSafetyPolling(sessionId);
    }
  }

  /**
   * Periodically checks task status via API if SSE is silent.
   * This prevents the bar from getting stuck if connection drops.
   */
  private startSafetyPolling(sessionId: string) {
    if (this.pollingTimers.has(sessionId)) return;

    const timerId = window.setInterval(async () => {
      const state = this.getState(sessionId);
      if (state.phase !== "processing") {
        this.stopSafetyPolling(sessionId);
        return;
      }

      try {
        const res = await api.get<any[]>(`/tasks`, {
          params: { session_id: sessionId, is_toolcall: false }
        });
        
        const tasks = res.data || [];
        let changed = false;
        
        tasks.forEach(t => {
          if (state.processingTasks.includes(t.task_id)) {
            if (["SUCCESS", "FAILURE", "REVOKED"].includes(t.status)) {
              const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
              if (!doneSet.has(t.task_id)) {
                doneSet.add(t.task_id);
                this.completedTaskIds.set(sessionId, doneSet);
                changed = true;
              }
            }
          }
        });

        if (changed) this.recalculateProcessingProgress(sessionId);
      } catch (e) {
        console.warn("Safety polling failed", e);
      }
    }, 10000); // Check every 10s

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
    if (this.inFlight.has(sessionId)) return this.inFlight.get(sessionId)!;

    const t0 = performance.now();
    this.startedAt.set(sessionId, t0);
    this.setState(sessionId, {
      phase: "uploading",
      uploadPct: 0,
      processingPct: 0,
      processingTasks: [],
      primaryExt,
      selectedFormat,
      completedGroups,
      completedGroupNames,
      uploadMs: null,
      totalMs: null,
    });

    const controller = new AbortController();
    this.controllers.set(sessionId, controller);

    const uploadPromise = (async () => {
      try {
        // 1. Prepare Metadata for Init
        const primaryFile = files.find(f => f.name.toLowerCase().endsWith(primaryExt.toLowerCase())) || files[0];
        const assetName = primaryFile.name.replace(/\.[^/.]+$/, ""); // strip extension

        const filesMeta = files.map(f => {
            const ext = "." + f.name.split(".").pop()?.toLowerCase();
            let role = "other";
            
            if (ext === primaryExt.toLowerCase()) {
                role = "primary";
            } else if (selectedFormat === "Shapefile") {
                 role = ext.replace(".", ""); // shp, shx, dbf
            } else {
                 role = "primary"; 
            }

            return {
                role,
                filename: f.name,
                size_bytes: f.size,
                upload_type: "single" 
            };
        });

        // 2. Init Upload Session (or Resume)
        const instructions = await Promise.all(files.map(async (file) => {
            const storageKey = getUploadInstrKey(sessionId, file.name, file.size);
            const cached = localStorage.getItem(storageKey);

            if (cached) {
                try {
                    const parsed = JSON.parse(cached);
                    // Handle new format with timestamp wrapper
                    if (parsed.instruction && parsed.cachedAt) {
                        const age = Date.now() - parsed.cachedAt;
                        if (age < UPLOAD_CACHE_TTL_MS) {
                            return parsed.instruction as UploadInstruction;
                        }
                        // Stale, remove it
                        localStorage.removeItem(storageKey);
                        return null;
                    }
                    // Handle old format (direct instruction) - treat as valid but will be upgraded on next cache
                    return parsed as UploadInstruction;
                } catch (e) {
                    localStorage.removeItem(storageKey);
                }
            }
            return null;
        }));

        const filesToInit = files.filter((_, i) => !instructions[i]);

        // Set isResuming flag if we found cached instructions
        const cachedCount = instructions.filter(i => i !== null).length;
        if (cachedCount > 0) {
            this.setState(sessionId, { isResuming: true });
        }
        
        if (filesToInit.length > 0) {
            const filesMeta = filesToInit.map(f => {
                const ext = "." + f.name.split(".").pop()?.toLowerCase();
                let role = "other";
                if (ext === primaryExt.toLowerCase()) role = "primary";
                else if (selectedFormat === "Shapefile") role = ext.replace(".", "");
                else role = "primary";

                return {
                    role,
                    filename: f.name,
                    size_bytes: f.size,
                    upload_type: "single" 
                };
            });

            const initRes = await api.post<{
                asset_id: string;
                files: Array<{ upload_id: string; filename: string; upload_url: string; upload_type: string }>;
            }>("/uploads/init", {
                session_id: sessionId,
                name: assetName,
                asset_type: selectedFormat.toLowerCase().replace(/ /g, "_"), 
                files: filesMeta
            }, { signal: controller.signal });
            
            // Merge new instructions with cached ones
            initRes.data.files.forEach(instr => {
                const idx = files.findIndex(f => f.name === instr.filename);
                if (idx >= 0) {
                    instructions[idx] = instr;
                    // Cache it with session-scoped key and timestamp for staleness check
                    const cacheEntry: CachedUploadInstruction = {
                        instruction: instr,
                        cachedAt: Date.now()
                    };
                    localStorage.setItem(getUploadInstrKey(sessionId, files[idx].name, files[idx].size), JSON.stringify(cacheEntry));
                }
            });
        }

        const validInstructions = instructions.filter((i): i is NonNullable<typeof i> => !!i);
        if (validInstructions.length !== files.length) {
             throw new Error("Failed to initialize upload sessions");
        }

        const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

        // Initialize per-file progress tracking
        const fileProgressMap = new Map<string, FileProgress>();
        files.forEach(f => {
            fileProgressMap.set(f.name, {
                filename: f.name,
                size: f.size,
                loaded: 0,
                status: "pending"
            });
        });
        this.setState(sessionId, { fileProgresses: Array.from(fileProgressMap.values()) });

        // Progress tracking with per-file updates
        const updateProgress = (filename: string, loaded: number, status?: FileProgress["status"]) => {
            const fp = fileProgressMap.get(filename);
            if (fp) {
                fp.loaded = loaded;
                if (status) fp.status = status;
                else if (loaded > 0 && fp.status === "pending") fp.status = "uploading";
                fileProgressMap.set(filename, fp);
            }
            const totalLoaded = Array.from(fileProgressMap.values()).reduce((a, b) => a + b.loaded, 0);
            const pct = Math.round((totalLoaded / totalBytes) * 100);
            this.setState(sessionId, {
                uploadPct: pct,
                fileProgresses: Array.from(fileProgressMap.values())
            });
        };

        const markFileStatus = (filename: string, status: FileProgress["status"], error?: string) => {
            const fp = fileProgressMap.get(filename);
            if (fp) {
                fp.status = status;
                if (status === "completed") fp.loaded = fp.size;
                if (error) fp.error = error;
                fileProgressMap.set(filename, fp);
                this.setState(sessionId, { fileProgresses: Array.from(fileProgressMap.values()) });
            }
        };

        // Retry helper with exponential backoff
        const withRetry = async <T>(
            fn: () => Promise<T>,
            maxRetries = 3,
            baseDelayMs = 1000
        ): Promise<T> => {
            let lastError: Error | null = null;
            for (let attempt = 0; attempt <= maxRetries; attempt++) {
                try {
                    return await fn();
                } catch (err: any) {
                    lastError = err;
                    // Don't retry on cancel, 4xx client errors (except 429), or if signal aborted
                    const status = err.response?.status;
                    const isClientError = status >= 400 && status < 500 && status !== 429;
                    const isCanceled = err.name === "CanceledError" || controller.signal.aborted;
                    if (isCanceled || isClientError) throw err;

                    if (attempt < maxRetries) {
                        const delay = baseDelayMs * Math.pow(2, attempt); // 1s, 2s, 4s
                        console.log(`[UploadTaskManager] Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`);
                        await new Promise(r => setTimeout(r, delay));
                    }
                }
            }
            throw lastError;
        };

        // 3. Upload Files via Queue with Concurrency Control
        const uploadFn = async (
            file: File,
            context: FileUploadContext,
            onProgress: (loaded: number) => void,
            signal: AbortSignal
        ): Promise<void> => {
            const { instruction: instr } = context;
            let parts: Array<{ PartNumber: number; ETag: string }> | undefined = undefined;

            if (instr.upload_type === "multipart") {
                const engine = new MultipartUploadEngine(file, instr.upload_id, {
                    signal,
                    onProgress: (loaded) => onProgress(loaded)
                });
                parts = await engine.run();
            } else {
                await withRetry(() => api.post(instr.upload_url, file, {
                    headers: { "Content-Type": file.type || "application/octet-stream" },
                    signal,
                    onUploadProgress: (e) => onProgress(e.loaded)
                }));
            }

            // Complete with retry
            const res = await withRetry(() => api.post<UploadCompleteResponse>(`/uploads/${instr.upload_id}/complete`, {
                parts: parts
            }));

            // Track processing tasks
            if (res.data.processing_tasks && res.data.processing_tasks.length > 0) {
                const currentTasks = this.getState(sessionId).processingTasks || [];
                const newTasks = [...currentTasks, ...res.data.processing_tasks];
                const uniqueTasks = Array.from(new Set(newTasks));
                this.setState(sessionId, { processingTasks: uniqueTasks });
            }
        };

        // Build queue items
        const queueItems = files.map(file => {
            const instr = validInstructions.find(i => i.filename === file.name);
            if (!instr) throw new Error(`Missing instruction for ${file.name}`);
            return { file, context: { instruction: instr } };
        });

        // Create queue with concurrency control
        const queue = new UploadQueue<FileUploadContext>(uploadFn, {
            concurrency: UPLOAD_CONCURRENCY,
            signal: controller.signal,
            onFileStart: (file) => {
                markFileStatus(file.name, "uploading");
            },
            onFileProgress: (file, _ctx, loaded) => {
                updateProgress(file.name, loaded);
            },
            onFileComplete: (file, ctx, success, error) => {
                if (success) {
                    markFileStatus(file.name, "completed");
                } else {
                    // If 404 (Upload ID not found/expired), clear cache so retry works
                    if ((error as any)?.response?.status === 404) {
                        localStorage.removeItem(getUploadInstrKey(sessionId, file.name, file.size));
                    }
                    markFileStatus(file.name, "failed", error?.message || "Upload failed");
                }
            }
        });

        queue.enqueue(queueItems);
        const results = await queue.process();

        // Check results for partial success
        const successResults = results.filter(r => r.success);
        const failedResults = results.filter(r => !r.success && r.error?.message !== "Upload canceled");
        const canceledResults = results.filter(r => !r.success && r.error?.message === "Upload canceled");

        // If user canceled, mark as canceled
        if (controller.signal.aborted || canceledResults.length > 0) {
            this.setState(sessionId, { phase: "canceled", isResuming: false });
            return;
        }

        // Partial success: some succeeded, some failed
        if (failedResults.length > 0 && successResults.length > 0) {
            const failedFileNames = failedResults.map(r => r.file.name);
            console.warn(`[UploadTaskManager] Partial success: ${successResults.length} succeeded, ${failedResults.length} failed`);
            this.setState(sessionId, {
                phase: "partial_success",
                isResuming: false,
                failedFiles: failedFileNames
            });
            // Still call onFilesUploaded so UI refreshes the file list
            onFilesUploaded();
            return;
        }

        // All failed
        if (failedResults.length > 0 && successResults.length === 0) {
            const failedFileNames = failedResults.map(r => r.file.name);
            console.error(`[UploadTaskManager] All uploads failed`);
            this.setState(sessionId, {
                phase: "failed",
                isResuming: false,
                failedFiles: failedFileNames
            });
            return;
        }

        // All succeeded - proceed to processing or done
        const state = this.getState(sessionId);
        if (state.processingTasks && state.processingTasks.length > 0) {
             this.setState(sessionId, { phase: "processing", isResuming: false, failedFiles: undefined });
             this.recalculateProcessingProgress(sessionId);
        } else {
             this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0, uploadPct: 100, isResuming: false, failedFiles: undefined });
        }

        onFilesUploaded();

      } catch (err) {
        if ((err as any).name === "CanceledError" || (err as any).message === "canceled") {
          this.setState(sessionId, { phase: "canceled", isResuming: false });
        } else {
          console.error("Upload failed", err);
          this.setState(sessionId, { phase: "failed", isResuming: false });
        }
      } finally {
        this.inFlight.delete(sessionId);
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }

  cancelUpload(sessionId: string, files?: File[]) {
    const controller = this.controllers.get(sessionId);
    if (controller) {
        controller.abort();

        // When user explicitly cancels, clear the resume cache so they start fresh
        if (files) {
            files.forEach(file => {
                localStorage.removeItem(getUploadInstrKey(sessionId, file.name, file.size));
            });
        }
    }
  }
}
