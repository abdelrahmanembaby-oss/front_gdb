import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState, type FileProgress } from "../types/upload.types";
import { MultipartUploadEngine } from "./MultipartUploadEngine";
import { type UploadCompleteResponse } from "../types/api.types";

/** Upload instruction from backend */
interface UploadInstruction {
  upload_id: string;
  filename: string;
  upload_url: string;
  upload_type: string;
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
  private controllers = new Map<string, AbortController>();
  private listeners = new Map<string, Set<Listener>>();
  private globalListeners = new Set<GlobalListener>();
  private startedAt = new Map<string, number>();
  private states = new Map<string, PersistedUploadState>();
  private taskProgresses = new Map<string, Map<number, number>>();
  private completedTaskIds = new Map<string, Set<number>>();
  private pollingTimers = new Map<string, number>();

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
    this.cancelUpload(sessionId);
    this.inFlight.delete(sessionId);
    this.startedAt.delete(sessionId);
    this.states.delete(sessionId);
    this.taskProgresses.delete(sessionId);
    this.completedTaskIds.delete(sessionId);
    this.stopSafetyPolling(sessionId);
    this.listeners.get(sessionId)?.forEach((cb) => cb({ ...this.defaultState }));
  }

  handleSSEEvent(sessionId: string, event: { type: string; data: any }) {
    if (event.type !== SSEEventType.TASK_STATE) return;
    if (event.data.name !== "standardize_raster") return;

    const taskId = event.data.task_id;
    const sessionTasks = this.taskProgresses.get(sessionId) ?? new Map<number, number>();
    
    if (["SUCCESS", "FAILURE", "REVOKED"].includes(event.data.status)) {
      const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
      doneSet.add(taskId);
      this.completedTaskIds.set(sessionId, doneSet);
      sessionTasks.set(taskId, 100);
    } else if (event.data.progress !== undefined) {
      sessionTasks.set(taskId, event.data.progress);
    } else {
      return;
    }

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
          if (state.processingTasks.includes(t.task_id) && ["SUCCESS", "FAILURE", "REVOKED"].includes(t.status)) {
            const doneSet = this.completedTaskIds.get(sessionId) ?? new Set<number>();
            if (!doneSet.has(t.task_id)) {
              doneSet.add(t.task_id);
              this.completedTaskIds.set(sessionId, doneSet);
              changed = true;
            }
          }
        });
        if (changed) this.recalculateProcessingProgress(sessionId);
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
    this.cancelUpload(sessionId);
    
    const t0 = performance.now();
    this.startedAt.set(sessionId, t0);
    
    const controller = new AbortController();
    this.controllers.set(sessionId, controller);

    const fileProgressMap = new Map<string, FileProgress>();
    files.forEach(f => fileProgressMap.set(f.name, { filename: f.name, size: f.size, loaded: 0, status: "pending" }));

    this.setState(sessionId, {
      phase: "uploading",
      uploadPct: 0,
      processingPct: 0,
      processingTasks: [],
      isResuming: false,
      primaryExt,
      selectedFormat,
      completedGroups,
      completedGroupNames,
      uploadMs: null,
      totalMs: null,
      fileProgresses: Array.from(fileProgressMap.values()),
    });

    const uploadPromise = (async () => {
      try {
        const filesMeta = files.map(f => {
          const ext = "." + f.name.split(".").pop()?.toLowerCase();
          let role = "primary";
          if (selectedFormat === "Shapefile") role = ext.replace(".", "");
          return { role, filename: f.name, size_bytes: f.size, upload_type: "single" };
        });

        const initRes = await api.post<{
          asset_id: string;
          files: UploadInstruction[];
        }>("/uploads/init", {
          session_id: sessionId,
          name: files[0].name.replace(/\.[^/.]+$/, ""),
          asset_type: selectedFormat.toLowerCase().replace(/ /g, "_"),
          files: filesMeta
        }, { signal: controller.signal });

        const instructions = initRes.data.files;
        const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

        const updateOverallProgress = () => {
          const totalLoaded = Array.from(fileProgressMap.values()).reduce((a, b) => a + b.loaded, 0);
          this.setState(sessionId, {
            uploadPct: Math.round((totalLoaded / totalBytes) * 100),
            fileProgresses: Array.from(fileProgressMap.values())
          });
        };

        // Sequential or parallel? Let's do small-batch parallel (concurrency 3)
        const uploadFile = async (file: File, instr: UploadInstruction) => {
          const fp = fileProgressMap.get(file.name)!;
          fp.status = "uploading";
          this.setState(sessionId, { fileProgresses: Array.from(fileProgressMap.values()) });

          let parts: any[] | undefined;
          if (instr.upload_type === "multipart") {
            const engine = new MultipartUploadEngine(file, instr.upload_id, {
              signal: controller.signal,
              onProgress: (loaded) => {
                fp.loaded = loaded;
                updateOverallProgress();
              }
            });
            parts = await engine.run();
          } else {
            await api.post(instr.upload_url, file, {
              headers: { "Content-Type": file.type || "application/octet-stream" },
              signal: controller.signal,
              onUploadProgress: (e) => {
                fp.loaded = e.loaded;
                updateOverallProgress();
              }
            });
          }

          const res = await api.post<UploadCompleteResponse>(`/uploads/${instr.upload_id}/complete`, { parts }, { signal: controller.signal });
          
          fp.status = "completed";
          fp.loaded = fp.size;
          
          if (res.data.processing_tasks?.length) {
            const current = this.getState(sessionId).processingTasks;
            this.setState(sessionId, { processingTasks: Array.from(new Set([...current, ...res.data.processing_tasks])) });
          }
          updateOverallProgress();
        };

        // Simple parallel with concurrency 3
        const pool = [...files];
        const workers = Array.from({ length: 3 }, async () => {
          while (pool.length > 0 && !controller.signal.aborted) {
            const index = files.length - pool.length;
            const file = pool.shift()!;
            const instr = instructions[index];
            try {
              await uploadFile(file, instr);
            } catch (err: any) {
              const fp = fileProgressMap.get(file.name)!;
              fp.status = "failed";
              fp.error = err.message || "Failed";
              this.setState(sessionId, { fileProgresses: Array.from(fileProgressMap.values()) });
              throw err;
            }
          }
        });

        await Promise.all(workers);

        if (controller.signal.aborted) throw new Error("canceled");

        const state = this.getState(sessionId);
        if (state.processingTasks.length) {
          this.setState(sessionId, { phase: "processing" });
          this.recalculateProcessingProgress(sessionId);
        } else {
          this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0 });
        }
        onFilesUploaded();

      } catch (err: any) {
        const isCancel = err.name === "CanceledError" || err.message === "canceled" || controller.signal.aborted;
        this.setState(sessionId, { phase: isCancel ? "canceled" : "failed" });
      } finally {
        this.inFlight.delete(sessionId);
        this.controllers.delete(sessionId);
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }

  cancelUpload(sessionId: string) {
    this.controllers.get(sessionId)?.abort();
    this.controllers.delete(sessionId);
  }
}