import api from "../axios/Axios";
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
  private states = new Map<string, PersistedUploadState>(); // ✅ replaces sessionStorage

  private defaultState: PersistedUploadState = {
    phase: "idle",
    uploadPct: 0,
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
    
    // Notify global listeners on completion phases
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

    this.listeners.get(sessionId)?.forEach((cb) => cb({ ...this.defaultState }));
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

    let networkMs: number | null = null;

    const uploadPromise = (async () => {
      try {
        await api.post("/files", formData, {
          params: { session_id: sessionId },
          onUploadProgress: (e) => {
            if (!e.total) return;
            const pct = Math.round((e.loaded / e.total) * 100);
            if (pct === 100 && networkMs === null) {
              networkMs = performance.now() - t0;
            }
            this.setState(sessionId, {
              uploadPct: pct,
              phase: pct < 100 ? "uploading" : "processing",
              uploadMs: networkMs ?? null,
            });
          },
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });

        const totalMs = performance.now() - t0;
        this.setState(sessionId, { phase: "done", totalMs });
        onFilesUploaded();
      } catch (err) {
        if ((err as any).name === "CanceledError" || (err as any).message === "canceled") {
          this.setState(sessionId, { phase: "canceled" });
        } else {
          const totalMs = performance.now() - t0;
          this.setState(sessionId, { phase: "failed", totalMs });
        }
      } finally {
        this.inFlight.delete(sessionId);
        this.startedAt.delete(sessionId);
        this.controllers.delete(sessionId);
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
