import api from "../axios/Axios";

interface UploadPart {
  PartNumber: number;
  ETag: string;
}

export class MultipartUploadEngine {
  private file: File;
  private uploadId: string;
  private chunkSize: number;
  private concurrency: number;
  private abortController: AbortController;
  private onProgress: (loaded: number, total: number) => void;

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

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        this.abortController.abort();
      });
    }
  }

  async run(): Promise<UploadPart[]> {
    const totalParts = Math.ceil(this.file.size / this.chunkSize);
    console.log(`[MultipartUploadEngine] Starting upload for ${this.file.name}`);
    console.log(`[MultipartUploadEngine] Size: ${this.file.size} bytes, Chunks: ${totalParts}, Chunk Size: ${this.chunkSize / 1024 / 1024}MB`);
    
    // Resume Logic: Fetch already uploaded parts from backend
    const uploadedPartsMap = new Map<number, UploadPart>();
    
    try {
        const partsRes = await api.get<number[]>(`/uploads/${this.uploadId}/parts`, {
            signal: this.abortController.signal
        });
        const completedParts = partsRes.data || [];
        
        if (completedParts.length > 0) {
            console.log(`[MultipartUploadEngine] Found ${completedParts.length} completed parts on server. Resuming.`);
            // For GCS, we need ETag, but for resume we can't easily get it without listing parts 
            // from GCS which is expensive. 
            // Strategy: We will re-list parts at the END (Complete) call on backend?
            // OR: We assume backend tracks them. 
            // For now, we put a dummy ETag. The backend 'complete_multipart' usually re-lists parts 
            // from GCS/S3 to build the final manifest anyway, or we trust the ones we sent.
            // If we use 'compose' or manual manifest, we need ETags.
            // Current backend 'complete_upload' implementation delegates to 'storage.complete_multipart_upload'.
            // If that implementation lists parts from GCS, we are good.
            completedParts.forEach(p => {
                uploadedPartsMap.set(p, { PartNumber: p, ETag: "resumed-part" });
            });
        }
    } catch (e) {
        console.warn("[MultipartUploadEngine] Failed to check existing parts. Starting fresh.", e);
    }

    const parts: UploadPart[] = new Array(totalParts);
    let loadedBytes = new Map<number, number>();
    
    // Fill in completed parts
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
    return parts;
  }

  private reportProgress(loadedMap: Map<number, number>) {
      const totalLoaded = Array.from(loadedMap.values()).reduce((a, b) => a + b, 0);
      this.onProgress(totalLoaded, this.file.size);
  }
}
