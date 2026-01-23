import api from "../axios/Axios";
import { SSEEventType } from "../constants/sseEvents";
import { type PersistedUploadState } from "../types/upload.types";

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
  private pollingTimers = new Map<string, number>(); // sessionId -> Timer ID

  private defaultState: PersistedUploadState = {
    phase: "idle",
    uploadPct: 0,
    processingPct: 0,
    processingTasks: [],
    selectedFormat: null,
    primaryExt: null,
    completedGroups: [],
    completedGroupNames: {},
    uploadMs: null,
    totalMs: null,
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

    const formData = new FormData();
    formData.append("primary_ext", primaryExt);
    files.forEach((f) => formData.append("files", f));

    const controller = new AbortController();
    this.controllers.set(sessionId, controller);

    const uploadPromise = (async () => {
      try {
        const res = await api.post<{ processing_tasks?: number[] }>("/files", formData, {
          params: { session_id: sessionId },
          onUploadProgress: (e) => {
            if (!e.total) return;
            const pct = Math.round((e.loaded / e.total) * 100);
            this.setState(sessionId, {
              uploadPct: pct,
              phase: pct < 100 ? "uploading" : "processing",
            });
          },
          signal: controller.signal,
        });

        const tasks = res.data.processing_tasks ?? [];
        
        if (tasks.length === 0) {
          this.setState(sessionId, { phase: "done", totalMs: performance.now() - t0 });
        } else {
          // Switch to processing phase and immediately check the "Blind Stash" for progress
          this.setState(sessionId, { 
            phase: "processing", 
            processingTasks: tasks 
          });
          this.recalculateProcessingProgress(sessionId);
        }
        onFilesUploaded(); 
      } catch (err) {
        if ((err as any).name === "CanceledError" || (err as any).message === "canceled") {
          this.setState(sessionId, { phase: "canceled" });
        } else {
          this.setState(sessionId, { phase: "failed" });
        }
      } finally {
        this.inFlight.delete(sessionId);
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }

  cancelUpload(sessionId: string) {
    const controller = this.controllers.get(sessionId);
    if (controller) controller.abort();
  }
}
