import api from "../axios/Axios";

interface UploadPart {
  PartNumber: number;
  ETag: string;
}

interface StoredUploadState {
  uploadId: string;
  parts: UploadPart[];
  updatedAt: number;
}

export class MultipartUploadEngine {
  private file: File;
  private uploadId: string;
  private chunkSize: number;
  private concurrency: number;
  private abortController: AbortController;
  private onProgress: (loaded: number, total: number) => void;
  private onResumed: () => void;
  private storageKey: string;

  constructor(
    file: File,
    uploadId: string,
    options: {
      chunkSize?: number; // Default 50MB
      concurrency?: number; // Default 4
      signal?: AbortSignal;
      onProgress?: (loaded: number, total: number) => void;
      onResumed?: () => void;
    }
  ) {
    this.file = file;
    this.uploadId = uploadId;
    this.chunkSize = options.chunkSize || 50 * 1024 * 1024;
    this.concurrency = options.concurrency || 4;
    this.abortController = new AbortController();
    this.onProgress = options.onProgress || (() => {});
    this.onResumed = options.onResumed || (() => {});
    
    // Unique key for localStorage: filename + size + session (if we had it, but name+size is decent)
    // Actually, we should probably scope it to the uploadId provided by backend, 
    // BUT the whole point is we might not have the OLD uploadId if we refreshed.
    // The caller (UploadTaskManager) needs to help us find the old uploadId.
    // For this engine, we assume the caller provided the CORRECT uploadId (either new or resumed).
    // We just track parts for THIS uploadId.
    this.storageKey = `multipart_upload_${uploadId}`;

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        this.abortController.abort();
      });
    }
  }

  private loadState(): StoredUploadState | null {
    try {
      const item = localStorage.getItem(this.storageKey);
      if (!item) return null;
      return JSON.parse(item);
    } catch (e) {
      return null;
    }
  }

  private savePart(part: UploadPart) {
    const state = this.loadState() || { uploadId: this.uploadId, parts: [], updatedAt: Date.now() };
    // Update or add part
    const existingIdx = state.parts.findIndex(p => p.PartNumber === part.PartNumber);
    if (existingIdx >= 0) {
        state.parts[existingIdx] = part;
    } else {
        state.parts.push(part);
    }
    state.updatedAt = Date.now();
    localStorage.setItem(this.storageKey, JSON.stringify(state));
  }
  
  public clearState() {
      localStorage.removeItem(this.storageKey);
  }

  async run(): Promise<UploadPart[]> {
    const totalParts = Math.ceil(this.file.size / this.chunkSize);
    console.log(`[MultipartUploadEngine] Starting upload for ${this.file.name}`);
    console.log(`[MultipartUploadEngine] Size: ${this.file.size} bytes, Chunks: ${totalParts}, Chunk Size: ${this.chunkSize / 1024 / 1024}MB`);
    
    // Resume Logic: Only resume if the saved uploadId matches our current one exactly
    const savedState = this.loadState();
    const uploadedPartsMap = new Map<number, UploadPart>();
    
    if (savedState) {
        if (savedState.uploadId === this.uploadId) {
            console.log(`[MultipartUploadEngine] Found matching state for ${this.uploadId}. Resuming from ${savedState.parts.length} parts.`);
            this.onResumed();
            savedState.parts.forEach(p => uploadedPartsMap.set(p.PartNumber, p));
        } else {
            console.warn(`[MultipartUploadEngine] Stale state found (ID: ${savedState.uploadId}). Manager gave us fresh ID: ${this.uploadId}. Clearing old state.`);
            this.clearState();
        }
    }

    const parts: UploadPart[] = new Array(totalParts);
    let loadedBytes = new Map<number, number>();
    
    uploadedPartsMap.forEach((part) => {
        const start = (part.PartNumber - 1) * this.chunkSize;
        const end = Math.min(start + this.chunkSize, this.file.size);
        const size = end - start;
        loadedBytes.set(part.PartNumber, size);
        parts[part.PartNumber - 1] = part;
    });
    this.reportProgress(loadedBytes);

    const pendingParts = Array.from({ length: totalParts }, (_, i) => i + 1)
        .filter(p => !uploadedPartsMap.has(p));
    
    console.log(`[MultipartUploadEngine] Pending parts to upload: ${pendingParts.length}`);
    
    const worker = async () => {
      while (pendingParts.length > 0) {
        if (this.abortController.signal.aborted) {
            console.warn(`[MultipartUploadEngine] Abort detected. Stopping worker.`);
            throw new Error("Upload canceled");
        }

        const partNumber = pendingParts.shift()!;
        const start = (partNumber - 1) * this.chunkSize;
        const end = Math.min(start + this.chunkSize, this.file.size);
        const chunk = this.file.slice(start, end);

        try {
          console.debug(`[MultipartUploadEngine] Fetching signed URL for Part #${partNumber}`);
          const signRes = await api.get<{ upload_url: string; provider: string }>(
            `/uploads/${this.uploadId}/sign-part`,
            {
              params: { partNumber },
              signal: this.abortController.signal
            }
          );
          
          const uploadUrl = signRes.data.upload_url;
          const provider = signRes.data.provider; // "local" or "gcs"
          const isLocal = provider === "local";

          console.log(`[MultipartUploadEngine] Uploading Part #${partNumber} (${(chunk.size / 1024 / 1024).toFixed(2)}MB) to ${provider.toUpperCase()}`);

          let etag = "local-etag";
          
          if (isLocal) {
             await api.post(uploadUrl, chunk, {
                headers: { "Content-Type": "application/octet-stream" },
                signal: this.abortController.signal,
                onUploadProgress: (e) => {
                    loadedBytes.set(partNumber, e.loaded);
                    this.reportProgress(loadedBytes);
                }
             });
          } else {
             const xhr = new XMLHttpRequest();
             await new Promise<void>((resolve, reject) => {
                 // Handle abort signal for GCS uploads
                 const abortHandler = () => {
                     xhr.abort();
                     reject(new Error("Upload canceled"));
                 };
                 this.abortController.signal.addEventListener("abort", abortHandler);

                 xhr.open("PUT", uploadUrl);
                 xhr.upload.onprogress = (e) => {
                     if (e.lengthComputable) {
                        loadedBytes.set(partNumber, e.loaded);
                        this.reportProgress(loadedBytes);
                     }
                 };
                 xhr.onload = () => {
                     this.abortController.signal.removeEventListener("abort", abortHandler);
                     if (xhr.status >= 200 && xhr.status < 300) {
                         etag = xhr.getResponseHeader("ETag") || "etag";
                         resolve();
                     } else {
                         reject(new Error(`Upload failed: ${xhr.statusText}`));
                     }
                 };
                 xhr.onerror = () => {
                     this.abortController.signal.removeEventListener("abort", abortHandler);
                     reject(new Error("Network Error"));
                 };
                 xhr.onabort = () => {
                     this.abortController.signal.removeEventListener("abort", abortHandler);
                     reject(new Error("Upload canceled"));
                 };
                 xhr.send(chunk);
             });
          }

          const partResult = {
             PartNumber: partNumber,
             ETag: etag.replace(/"/g, "")
          };
          
          parts[partNumber - 1] = partResult;
          this.savePart(partResult);
          console.log(`[MultipartUploadEngine] Part #${partNumber} completed successfully.`);

        } catch (err) {
           console.error(`[MultipartUploadEngine] Part #${partNumber} FAILED:`, err);
           throw err;
        }
      }
    };

    const workers = Array.from({ length: Math.min(this.concurrency, pendingParts.length || 1) }, () => worker());
    await Promise.all(workers);

    console.log(`[MultipartUploadEngine] All parts finished for ${this.file.name}.`);
    this.clearState();
    return parts;
  }

  private reportProgress(loadedMap: Map<number, number>) {
      const totalLoaded = Array.from(loadedMap.values()).reduce((a, b) => a + b, 0);
      this.onProgress(totalLoaded, this.file.size);
  }
}
