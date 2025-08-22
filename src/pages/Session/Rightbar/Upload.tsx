import React, { useEffect, useMemo, useState } from "react";
import api from "../../../api/Axios";

interface UploadModalProps {
  sessionId: string;
  onFilesUploaded: () => void;
  onClose: () => void;
  existingFilenames: string[];
  onDuplicateDetected: (message: string, onContinue: () => void) => void;
  setIsUploading: React.Dispatch<React.SetStateAction<boolean>>;
}

const SUPPORTED_FORMATS: Record<
  string,
  { primaryExt: string; required: string[]; optional?: string[] }
> = {
  Shapefile: {
    primaryExt: ".shp",
    required: [".shx", ".dbf", ".prj"],
    optional: [
      ".sbn",
      ".sbx",
      ".fbn",
      ".fbx",
      ".ain",
      ".aih",
      ".atx",
      ".ixs",
      ".mxs",
      ".xml",
      ".cpg",
    ],
  },
  GeoJSON: {
    primaryExt: ".geojson",
    required: [],
  },
  KML: {
    primaryExt: ".kml",
    required: [],
  },
  GPKG: {
    primaryExt: ".gpkg",
    required: [],
  },
  "Raster (GeoTIFF)": {
    primaryExt: ".tif",
    required: [],
    optional: [".tfw"],
  },
  NetCDF: {
    primaryExt: ".nc",
    required: [],
  },
  ZARR: {
    primaryExt: ".zarr",
    required: [],
  },
  Parquet: {
    primaryExt: ".parquet",
    required: [],
  },
  CSV: {
    primaryExt: ".csv",
    required: [],
  },
  XYZ: {
    primaryExt: ".xyz",
    required: [],
  },
};

type UploadPhase = "idle" | "uploading" | "processing" | "done" | "failed";

interface PersistedUploadState {
  phase: UploadPhase;
  uploadPct: number;
  selectedFormat: string | null;
  primaryExt: string | null;
  completedGroups: string[];
  uploadMs: number | null;
}

type Listener = (state: PersistedUploadState) => void;

class UploadTaskManager {
  private static _instance: UploadTaskManager;
  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  private inFlight = new Map<string, Promise<void>>();
  private listeners = new Map<string, Set<Listener>>();
  private startedAt = new Map<string, number>();
  private key(sessionId: string) {
    return `upload_state:${sessionId}`;
  }
  getState(sessionId: string): PersistedUploadState {
    const raw = sessionStorage.getItem(this.key(sessionId));
    if (!raw)
      return {
        phase: "idle",
        uploadPct: 0,
        selectedFormat: null,
        primaryExt: null,
        completedGroups: [],
        uploadMs: null,
      };
    try {
      return JSON.parse(raw) as PersistedUploadState;
    } catch {
      return {
        phase: "idle",
        uploadPct: 0,
        selectedFormat: null,
        primaryExt: null,
        completedGroups: [],
        uploadMs: null,
      };
    }
  }
  private setState(sessionId: string, patch: Partial<PersistedUploadState>) {
    const next = { ...this.getState(sessionId), ...patch };
    sessionStorage.setItem(this.key(sessionId), JSON.stringify(next));
    this.listeners.get(sessionId)?.forEach((cb) => cb(next));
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
  clear(sessionId: string) {
    this.inFlight.delete(sessionId);
    this.startedAt.delete(sessionId);
    sessionStorage.removeItem(this.key(sessionId));
    const base: PersistedUploadState = {
      phase: "idle",
      uploadPct: 0,
      selectedFormat: null,
      primaryExt: null,
      completedGroups: [],
      uploadMs: null,
    };
    this.listeners.get(sessionId)?.forEach((cb) => cb(base));
  }

  async startUpload(
    sessionId: string,
    files: File[],
    primaryExt: string,
    selectedFormat: string,
    completedGroups: string[],
    onFilesUploaded: () => void
  ) {
    if (this.inFlight.has(sessionId)) return this.inFlight.get(sessionId)!;

    this.startedAt.set(sessionId, performance.now());
    this.setState(sessionId, {
      phase: "uploading",
      uploadPct: 0,
      primaryExt,
      selectedFormat,
      completedGroups,
      uploadMs: null,
    });

    const formData = new FormData();
    formData.append("primary_ext", primaryExt);
    files.forEach((f) => formData.append("files", f));

    const uploadPromise = (async () => {
      try {
        await api.post("/files", formData, {
          params: { session_id: sessionId },
          onUploadProgress: (e) => {
            if (!e.total) return;

            const pct = Math.round((e.loaded / e.total) * 100);
            const prev = this.getState(sessionId);
            let uploadMs = prev.uploadMs;

            if (pct === 100 && uploadMs === null) {
              const start = this.startedAt.get(sessionId) ?? performance.now();
              uploadMs = performance.now() - start;
            }

            this.setState(sessionId, {
              uploadPct: pct,
              phase: pct < 100 ? "uploading" : "processing",
              uploadMs: uploadMs ?? null,
            });
          },
          headers: { Accept: "application/json" },
        });

        this.setState(sessionId, { phase: "done" });
        onFilesUploaded();
      } catch {
        this.setState(sessionId, { phase: "failed" });
      } finally {
        this.inFlight.delete(sessionId);
        this.startedAt.delete(sessionId);
      }
    })();

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }
}

const UploadModal: React.FC<UploadModalProps> = ({
  sessionId,
  onFilesUploaded,
  onClose,
  existingFilenames,
  onDuplicateDetected,
  setIsUploading,
}) => {
  const mgr = useMemo(() => UploadTaskManager.instance, []);
  const [selectedFormat, setSelectedFormat] = useState("");
  const [primaryExt, setPrimaryExt] = useState("");
  const [requiredFiles, setRequiredFiles] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [completeGroups, setCompleteGroups] = useState<string[]>([]);
  const [incompleteGroups, setIncompleteGroups] = useState<string[]>([]);
  const [missingExts, setMissingExts] = useState<string[]>([]);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadDurationMs, setUploadDurationMs] = useState<number | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [uploadPct, setUploadPct] = useState(0);
  const busy = phase === "uploading" || phase === "processing";
  useEffect(() => setIsUploading(busy), [busy, setIsUploading]);
  useEffect(() => {
    const unsub = mgr.subscribe(sessionId, (s) => {
      setPhase(s.phase);
      setUploadPct(s.uploadPct);
      if (!selectedFormat && s.selectedFormat)
        setSelectedFormat(s.selectedFormat);
      if (!primaryExt && s.primaryExt) {
        setPrimaryExt(s.primaryExt);
        const fmt = Object.entries(SUPPORTED_FORMATS).find(
          ([, v]) => v.primaryExt === s.primaryExt
        )?.[0];
        if (fmt)
          setRequiredFiles([
            SUPPORTED_FORMATS[fmt].primaryExt,
            ...SUPPORTED_FORMATS[fmt].required,
          ]);
      }
      if (s.completedGroups.length && completeGroups.length === 0)
        setCompleteGroups(s.completedGroups);
      if (s.uploadMs !== null && uploadDurationMs === null)
        setUploadDurationMs(s.uploadMs);
      if (s.phase === "done") setUploadSuccess(true);
    });
    return () => {
      unsub();
    };
  }, [
    mgr,
    sessionId,
    selectedFormat,
    primaryExt,
    completeGroups.length,
    uploadDurationMs,
  ]);
  const formatMs = (ms: number) => {
    const s = ms / 1000;
    return s < 60
      ? `${s.toFixed(2)} s`
      : `${Math.floor(s / 60)}m ${(s % 60).toFixed(0)}s`;
  };
  const resetLocal = () => {
    setSelectedFormat("");
    setPrimaryExt("");
    setRequiredFiles([]);
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setUploadSuccess(false);
    setUploadDurationMs(null);
    setPhase("idle");
    setUploadPct(0);
    setIsUploading(false);
  };
  const handlePanelClose = () => {
    const s = mgr.getState(sessionId);
    if (s.phase === "done") {
      mgr.clear(sessionId);
      resetLocal();
    }
    onClose();
  };
  const handleFormatSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const format = e.target.value;
    setSelectedFormat(format);
    const cfg = SUPPORTED_FORMATS[format];
    if (cfg) {
      setPrimaryExt(cfg.primaryExt);
      setRequiredFiles([cfg.primaryExt, ...cfg.required]);
    }
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setUploadSuccess(false);
    setUploadDurationMs(null);
    setUploadPct(0);
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    setFiles(selected);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setUploadSuccess(false);
    setUploadDurationMs(null);
    setUploadPct(0);
  };
  const handleUpload = () => {
    const existingBaseNames = new Set(
      existingFilenames.map((name) =>
        name.split("/").pop()?.split(".")[0].toLowerCase()
      )
    );
    const fileGroups: Record<string, File[]> = {};
    files.forEach((file) => {
      const parts = file.name.split(".");
      parts.pop();
      const base = parts.join(".");
      if (!fileGroups[base]) fileGroups[base] = [];
      fileGroups[base].push(file);
    });
    const renamedFiles: File[] = [];
    const renameMessages: string[] = [];
    Object.entries(fileGroups).forEach(([base, fileList]) => {
      let newBase = base;
      let count = 1;
      if (existingBaseNames.has(base.toLowerCase())) {
        do {
          newBase = `${base} (${count++})`;
        } while (existingBaseNames.has(newBase.toLowerCase()));
        renameMessages.push(
          ...fileList.map(
            (file) => `${file.name} ➜ ${newBase}.${file.name.split(".").pop()}`
          )
        );
        fileList.forEach((file) => {
          const ext = file.name.split(".").pop();
          const newName = `${newBase}.${ext}`;
          renamedFiles.push(new File([file], newName, { type: file.type }));
        });
        existingBaseNames.add(newBase.toLowerCase());
      } else {
        renamedFiles.push(...fileList);
      }
    });
    if (renameMessages.length > 0) {
      const message =
        `⚠️ The following files already exist:\n` +
        `${renameMessages.join("\n")}\n\n` +
        `They will be saved with these new names. Do you want to continue?`;
      const proceed = () => validateAndStart(renamedFiles);
      onDuplicateDetected(message, proceed);
    } else {
      validateAndStart(renamedFiles);
    }
  };
  const validateAndStart = (filesToUpload: File[]) => {
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      return;
    }
    const groupedExts: Record<string, string[]> = {};
    filesToUpload.forEach((file) => {
      const baseName = file.name.replace(/\.[^.]+$/, "").toLowerCase();
      const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
      if (!groupedExts[baseName]) groupedExts[baseName] = [];
      groupedExts[baseName].push(ext);
    });
    const completed: string[] = [];
    const failed: string[] = [];
    Object.entries(groupedExts).forEach(([baseName, exts]) => {
      const missing = requiredFiles.filter((ext) => !exts.includes(ext));
      if (missing.length === 0) completed.push(baseName);
      else failed.push(`${baseName} (missing: ${missing.join(", ")})`);
    });
    if (completed.length === 0) {
      setCompleteGroups([]);
      setIncompleteGroups(failed);
      setUploadSuccess(false);
      return;
    }
    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setUploadSuccess(false);
    const validFiles = filesToUpload.filter((file) => {
      const baseName = file.name.replace(/\.[^.]+$/, "").toLowerCase();
      return completed.includes(baseName);
    });
    mgr.startUpload(
      sessionId,
      validFiles,
      primaryExt,
      selectedFormat,
      completed,
      onFilesUploaded
    );
  };
  const showUploadBar =
    phase === "uploading" && uploadPct > 0 && uploadPct < 100;
  return (
    <div className="absolute right-0 top-0 bottom-0 w-[22rem] bg-white border-l border-gray-200 shadow-lg z-40 flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="text-lg font-semibold">📁 Upload Geospatial File</h2>
        <button
          onClick={handlePanelClose}
          className="text-pink-600 text-xl hover:text-pink-800"
        >
          ❌
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <label className="block text-sm font-medium mb-1">
          Select Primary Format
        </label>
        <select
          value={selectedFormat}
          onChange={handleFormatSelect}
          className="w-full mb-4 border px-3 py-2 rounded"
        >
          <option value="" disabled>
            Select a format
          </option>
          {Object.keys(SUPPORTED_FORMATS).map((format) => (
            <option key={format} value={format}>
              {format}
            </option>
          ))}
        </select>
        {selectedFormat && (
          <>
            <p className="text-sm text-gray-700 mb-2">
              Required files: <strong>{requiredFiles.join(", ")}</strong>
            </p>
            <input
              type="file"
              multiple
              onChange={handleFileChange}
              accept={
                selectedFormat
                  ? [
                    SUPPORTED_FORMATS[selectedFormat].primaryExt,
                    ...SUPPORTED_FORMATS[selectedFormat].required,
                    ...(SUPPORTED_FORMATS[selectedFormat].optional || []),
                  ].join(",")
                  : undefined
              }
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-black file:text-white hover:file:bg-gray-800"
            />
            {files.length > 0 && (
              <ul className="text-sm list-disc pl-5 mt-2 text-gray-800">
                {files.map((file, idx) => (
                  <li key={idx}>📄 {file.name}</li>
                ))}
              </ul>
            )}
            {missingExts.length > 0 && (
              <p className="mt-2 text-sm text-red-600">
                ⚠️ Missing: {missingExts.join(", ")}
              </p>
            )}
            <button
              onClick={handleUpload}
              disabled={busy}
              className={`mt-4 w-full px-4 py-2 rounded text-white ${busy
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-black hover:bg-gray-800"
                }`}
            >
              {busy ? "Uploading…" : "Upload"}
            </button>
            {showUploadBar && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-gray-600">
                  <span>Upload</span>
                  <span>{uploadPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
                  <div
                    className="h-full bg-blue-500 transition-[width]"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
              </div>
            )}
          </>
        )}
        {(uploadSuccess ||
          (completeGroups.length > 0 && phase !== "uploading")) && (
            <div className="mt-3 text-sm">
              {completeGroups.length > 0 && (
                <div className="mb-2">
                  <p className="font-medium text-green-700">
                    ✅ Upload complete:
                  </p>
                  <ul className="list-disc list-inside text-green-700">
                    {completeGroups.map((group, idx) => (
                      <li key={idx}>{group}</li>
                    ))}
                  </ul>
                  {uploadDurationMs !== null && (
                    <p className="mt-2 text-gray-600">
                      ⏱️ Upload time:{" "}
                      <span className="font-medium">
                        {(() => {
                          const s = uploadDurationMs / 1000;
                          return s < 60
                            ? `${s.toFixed(2)} s`
                            : `${Math.floor(s / 60)}m ${(s % 60).toFixed(0)}s`;
                        })()}
                      </span>
                    </p>
                  )}
                </div>
              )}
              {incompleteGroups.length > 0 && (
                <div>
                  <p className="font-medium text-red-700">❌ Upload failed:</p>
                  <ul className="list-disc list-inside text-red-700">
                    {incompleteGroups.map((group, idx) => (
                      <li key={idx}>{group}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
      </div>
    </div>
  );
};

export default UploadModal;
