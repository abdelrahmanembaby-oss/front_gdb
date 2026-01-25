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
  private storageKey: string;

  constructor(
    file: File,
    uploadId: string,
    options: {
      chunkSize?: number; // Default 50MB
      concurrency?: number; // Default 4
      signal?: AbortSignal;
      onProgress?: (loaded: number, total: number) => void;
    }
  ) {
    this.file = file;
    this.uploadId = uploadId;
    this.chunkSize = options.chunkSize || 50 * 1024 * 1024;
    this.concurrency = options.concurrency || 4;
    this.abortController = new AbortController();
    this.onProgress = options.onProgress || (() => {});
    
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
    
    // Resume Logic
    const savedState = this.loadState();
    const uploadedPartsMap = new Map<number, UploadPart>();
    
    if (savedState && savedState.uploadId === this.uploadId) {
        savedState.parts.forEach(p => uploadedPartsMap.set(p.PartNumber, p));
    }

    const parts: UploadPart[] = new Array(totalParts);
    let loadedBytes = new Map<number, number>();
    
    // Mark already uploaded parts as 'complete' in our local progress map
    // so the progress bar starts at X% instead of 0%
    uploadedPartsMap.forEach((part) => {
        // Assume full chunk size for progress calculation
        // For the last chunk, we need accurate size.
        const start = (part.PartNumber - 1) * this.chunkSize;
        const end = Math.min(start + this.chunkSize, this.file.size);
        const size = end - start;
        loadedBytes.set(part.PartNumber, size);
        
        parts[part.PartNumber - 1] = part;
    });
    this.reportProgress(loadedBytes);

    // Create pool of PENDING parts (exclude already uploaded)
    const pendingParts = Array.from({ length: totalParts }, (_, i) => i + 1)
        .filter(p => !uploadedPartsMap.has(p));
    
    // Worker function: grabs next part from queue
    const worker = async () => {
      while (pendingParts.length > 0) {
        if (this.abortController.signal.aborted) throw new Error("Upload canceled");

        const partNumber = pendingParts.shift()!;
        const start = (partNumber - 1) * this.chunkSize;
        const end = Math.min(start + this.chunkSize, this.file.size);
        const chunk = this.file.slice(start, end);

        try {
          // 1. Get Signed URL / Local URL
          const signRes = await api.get<{ upload_url: string }>(
            `/uploads/${this.uploadId}/sign-part`,
            {
              params: { partNumber },
              signal: this.abortController.signal
            }
          );
          
          const uploadUrl = signRes.data.upload_url;

          // 2. Upload Chunk
          let etag = "local-etag";
          
          if (uploadUrl.startsWith("/") || uploadUrl.includes("/api/v1/")) {
             // Local API -> POST
             await api.post(uploadUrl, chunk, {
                headers: { "Content-Type": "application/octet-stream" },
                signal: this.abortController.signal,
                onUploadProgress: (e) => {
                    loadedBytes.set(partNumber, e.loaded);
                    this.reportProgress(loadedBytes);
                }
             });
          } else {
             // GCS Signed URL -> PUT
             const xhr = new XMLHttpRequest();
             await new Promise<void>((resolve, reject) => {
                 xhr.open("PUT", uploadUrl);
                 xhr.upload.onprogress = (e) => {
                     if (e.lengthComputable) {
                        loadedBytes.set(partNumber, e.loaded);
                        this.reportProgress(loadedBytes);
                     }
                 };
                 xhr.onload = () => {
                     if (xhr.status >= 200 && xhr.status < 300) {
                         etag = xhr.getResponseHeader("ETag") || "etag";
                         resolve();
                     } else {
                         reject(new Error(`Upload failed: ${xhr.statusText}`));
                     }
                 };
                 xhr.onerror = () => reject(new Error("Network Error"));
                 xhr.send(chunk);
             });
          }

          const partResult = {
             PartNumber: partNumber,
             ETag: etag.replace(/"/g, "")
          };
          
          parts[partNumber - 1] = partResult;
          this.savePart(partResult); // Save progress

        } catch (err) {
           console.error(`Part ${partNumber} failed`, err);
           // Put back in queue? Or fail fast?
           // For robust resume, we fail fast, user retries, we resume.
           throw err;
        }
      }
    };

    // Start workers
    const workers = Array.from({ length: Math.min(this.concurrency, pendingParts.length || 1) }, () => worker());
    await Promise.all(workers);

    // Done
    this.clearState();
    return parts;
  }

  private reportProgress(loadedMap: Map<number, number>) {
      const totalLoaded = Array.from(loadedMap.values()).reduce((a, b) => a + b, 0);
      this.onProgress(totalLoaded, this.file.size);
  }
}
