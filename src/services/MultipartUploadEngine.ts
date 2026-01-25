import api from "../axios/Axios";

interface UploadPart {
  PartNumber: number;
  ETag: string;
}

interface UploadInstruction {
  upload_id: string;
  filename: string;
  role: string;
  upload_url: string; // This is the Base URL or ID for multipart
  upload_type: string;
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
    const parts: UploadPart[] = new Array(totalParts);
    let loadedBytes = new Map<number, number>();
    
    // Create a pool of pending part indices [0, 1, 2, ...]
    const pendingParts = Array.from({ length: totalParts }, (_, i) => i + 1);
    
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
          // For GCS Signed URLs, it's a PUT. For Local API, it's POST.
          // We can detect based on URL pattern or just try PUT?
          // Local API implementation uses POST. GCS Signed uses PUT.
          // Heuristic: If URL starts with "http", and contains "/part/", it's likely our local API.
          // If it's a long GCS url, it's PUT.
          // Actually, `api.post` uses our axios instance (with baseURL). 
          // If the returned URL is absolute (GCS), we should use fetch or a clean axios call.
          // Our local API returns relative path: `/api/v1/uploads/...`
          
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
             // GCS Signed URL -> PUT (Direct, no auth headers from our App)
             // We use native fetch to avoid sending our App's Bearer token to GCS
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

          parts[partNumber - 1] = {
             PartNumber: partNumber,
             ETag: etag.replace(/"/g, "") // Strip quotes if GCS returns them
          };

        } catch (err) {
           // Simple retry logic?
           // For now, fail fast or push back to queue?
           // Let's fail fast for MVP.
           console.error(`Part ${partNumber} failed`, err);
           throw err;
        }
      }
    };

    // Start workers
    const workers = Array.from({ length: Math.min(this.concurrency, totalParts) }, () => worker());
    await Promise.all(workers);

    return parts;
  }

  private reportProgress(loadedMap: Map<number, number>) {
      const totalLoaded = Array.from(loadedMap.values()).reduce((a, b) => a + b, 0);
      this.onProgress(totalLoaded, this.file.size);
  }
}
