import api from "../axios/Axios";
import { uploadProgressDB } from "../utils/uploadProgressDB";

export interface ParallelDirectUploadOptions {
  chunkSize?: number; // Default 32MB
  concurrency?: number; // Default 4
  signal?: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
}

export class ParallelDirectUploadEngine {
  private file: File;
  private uploadId: string;
  private totalParts: number;
  private chunkSize: number;
  private concurrency: number;
  private abortController: AbortController;
  private onProgress: (loaded: number, total: number) => void;
  private partProgress: Map<number, number>; // partNumber -> loadedBytes
  private urlCache: Map<number, string>; // partNumber -> signedUrl
  private partEtags: Map<number, string>; // partNumber -> ETag
  private prefetchPromise: Promise<void> | null = null;
  private inFlightParts: Set<number> = new Set(); // Track parts currently being uploaded
  private activeXHRs: Map<number, XMLHttpRequest> = new Map(); // Track active XHR requests for cleanup

  constructor(
    file: File,
    uploadId: string,
    totalParts: number,
    options: ParallelDirectUploadOptions = {}
  ) {
    this.file = file;
    this.uploadId = uploadId;
    this.totalParts = totalParts;
    this.chunkSize = options.chunkSize || 64 * 1024 * 1024;
    this.concurrency = options.concurrency || 3;
    this.abortController = new AbortController();
    this.onProgress = options.onProgress || (() => {});
    this.partProgress = new Map();
    this.urlCache = new Map();
    this.partEtags = new Map();
    this.inFlightParts = new Set();
    this.activeXHRs = new Map();

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        this.abortController.abort();
      });
    }
  }

  async run(): Promise<void> {
    console.log(`[ParallelDirectUploadEngine] Starting parallel upload for ${this.file.name} (${this.totalParts} parts)`);

    // 1. Check for already completed parts (Resume logic)
    let completedInfo: { part_number: number; etag: string }[] = [];

    // Try to restore from IndexedDB first (survives browser crashes)
    const cachedProgress = await uploadProgressDB.loadProgress(this.uploadId);
    if (cachedProgress && cachedProgress.completedParts.length > 0) {
        console.log(`[ParallelDirectUploadEngine] Restored ${cachedProgress.completedParts.length} parts from IndexedDB`);
        cachedProgress.completedParts.forEach(([partNumber, etag]) => {
            this.partEtags.set(partNumber, etag);
            const start = (partNumber - 1) * this.chunkSize;
            const end = Math.min(partNumber * this.chunkSize, this.file.size);
            this.partProgress.set(partNumber, end - start);
        });
        completedInfo = cachedProgress.completedParts.map(([part_number, etag]) => ({ part_number, etag }));
    }

    // Also check server-side status (may have newer info)
    try {
        const checkRes = await api.get<{ part_number: number; etag: string }[]>(`/uploads/${this.uploadId}/parts`);
        if (checkRes.data && checkRes.data.length > 0) {
            console.log(`[ParallelDirectUploadEngine] Server reports ${checkRes.data.length} completed parts`);

            // Merge server data (server is source of truth)
            checkRes.data.forEach(item => {
                if (!this.partEtags.has(item.part_number)) {
                    this.partEtags.set(item.part_number, item.etag);
                    const start = (item.part_number - 1) * this.chunkSize;
                    const end = Math.min(item.part_number * this.chunkSize, this.file.size);
                    this.partProgress.set(item.part_number, end - start);
                }
            });

            completedInfo = Array.from(this.partEtags.entries()).map(([part_number, etag]) => ({ part_number, etag }));
        }
    } catch (e) {
        console.warn("[ParallelDirectUploadEngine] Failed to check server status, using cached data", e);
    }

    if (completedInfo.length > 0) {
        console.log(`[ParallelDirectUploadEngine] Resuming with ${completedInfo.length} completed parts`);
    }

    const allParts = Array.from({ length: this.totalParts }, (_, i) => i + 1);
    const completedNums = completedInfo.map(i => i.part_number);
    const pendingParts = allParts.filter(p => !completedNums.includes(p));
    
    this.reportTotalProgress();

    const pool = [...pendingParts];
    const workers = Array.from({ length: this.concurrency }, () => this.worker(pool));

    try {
      await Promise.all(workers);
      console.log(`[ParallelDirectUploadEngine] Finished all parts for ${this.file.name}`);

      // Cleanup IndexedDB after successful upload
      await uploadProgressDB.deleteProgress(this.uploadId).catch(err =>
        console.warn('[ParallelDirectUploadEngine] Failed to cleanup IndexedDB:', err)
      );

      // Return collected ETags for the /complete call
      return Array.from(this.partEtags.entries())
        .map(([part_number, etag]) => ({ part_number, etag }))
        .sort((a, b) => a.part_number - b.part_number);
    } catch (err: any) {
      const isCancel = this.abortController.signal.aborted || err.name === "AbortError" || err.message === "Part upload canceled";
      if (isCancel) {
          console.info(`[ParallelDirectUploadEngine] Upload canceled for ${this.file.name}`);
          // Cleanup: Abort all active XHR requests
          this.activeXHRs.forEach((xhr, partNumber) => {
            console.log(`[ParallelDirectUploadEngine] Aborting in-flight XHR for part ${partNumber}`);
            xhr.abort();
          });
          this.activeXHRs.clear();
          this.inFlightParts.clear();
      } else {
          console.error(`[ParallelDirectUploadEngine] Upload failed for ${this.file.name}:`, err);
      }
      throw err;
    }
  }

  private async fetchBatchUrls(partNumbers: number[]): Promise<void> {
    if (partNumbers.length === 0) return;
    
    console.log(`[ParallelDirectUploadEngine] Fetching batch URLs for parts: ${partNumbers.join(", ")}`);
    const res = await api.post<{ urls: Record<number, string> }>(
      `/uploads/${this.uploadId}/sign-batch`,
      { part_numbers: partNumbers },
      { signal: this.abortController.signal }
    );

    Object.entries(res.data.urls).forEach(([num, url]) => {
      this.urlCache.set(parseInt(num), url);
    });
  }

  private async worker(pool: number[]): Promise<void> {
    while (pool.length > 0) {
      if (this.abortController.signal.aborted) return;

      // 1. PIPELINE CHECK: If cache is getting low, trigger background prefetch
      // We check if the next 'concurrency * 2' parts are already signed.
      const peekAhead = pool.slice(0, this.concurrency * 2);
      const missingInCache = peekAhead.filter(p => !this.urlCache.has(p));
      
      if (missingInCache.length > 0 && !this.prefetchPromise) {
          // Trigger background fetch for the next batch (min 10)
          const batchSize = Math.max(10, this.concurrency * 2);
          const nextBatch = pool.filter(p => !this.urlCache.has(p)).slice(0, batchSize);
          
          if (nextBatch.length > 0) {
              this.prefetchPromise = this.fetchBatchUrls(nextBatch).finally(() => {
                  this.prefetchPromise = null;
              });
          }
      }

      const partNumber = pool.shift();
      if (partNumber === undefined) break;

      // 2. IDEMPOTENCY CHECK: Skip if this part is already in-flight or completed
      if (this.inFlightParts.has(partNumber) || this.partEtags.has(partNumber)) {
        console.log(`[ParallelDirectUploadEngine] Skipping part ${partNumber} (already in-flight or completed)`);
        continue;
      }

      // 3. CACHE HIT CHECK: If the current part isn't cached yet, we must wait
      if (!this.urlCache.has(partNumber)) {
          if (this.prefetchPromise) {
              await this.prefetchPromise;
          }
          // If still not in cache (e.g. wasn't in the background batch), do a final blocking fetch
          if (!this.urlCache.has(partNumber)) {
              try {
                  await this.fetchBatchUrls([partNumber, ...pool.slice(0, 9)]);
              } catch (err) {
                  console.error("[ParallelDirectUploadEngine] Failed to fetch URLs", err);
                  pool.unshift(partNumber);
                  throw err;
              }
          }
      }

      // Mark part as in-flight before starting upload
      this.inFlightParts.add(partNumber);

      const maxRetries = 5;
      let attempt = 0;
      let success = false;
      let lastError: any = null;

      while (attempt <= maxRetries && !success) {
        try {
          await this.uploadPart(partNumber);
          success = true;
          // Clear in-flight tracking on success
          this.inFlightParts.delete(partNumber);
        } catch (err: any) {
          // Abort: Stop immediately
          if (this.abortController.signal.aborted || err.name === "AbortError" || err.message === "Part upload canceled") {
             console.log(`[ParallelDirectUploadEngine] Part ${partNumber} canceled.`);
             this.inFlightParts.delete(partNumber);
             throw err;
          }

          lastError = err;
          attempt++;

          // Classify error
          const status = this.extractHttpStatus(err);
          const isClientError = status >= 400 && status < 500;
          const isServerError = status >= 500 || status === 0; // 0 = network error

          // Don't retry client errors (4xx)
          if (isClientError) {
            console.error(`[ParallelDirectUploadEngine] Part ${partNumber} failed with client error ${status}. Not retrying.`);
            this.inFlightParts.delete(partNumber);
            throw new Error(`Part ${partNumber} failed with client error ${status}: ${err.message}`);
          }

          // Last attempt failed
          if (attempt > maxRetries) {
            console.error(`[ParallelDirectUploadEngine] Part ${partNumber} failed after ${maxRetries} retries.`);
            this.inFlightParts.delete(partNumber);
            throw lastError || new Error(`Part ${partNumber} failed after ${maxRetries} retries`);
          }

          // Exponential backoff with jitter (only for 5xx or network errors)
          const baseDelay = 1000; // 1s
          const maxDelay = 30000; // 30s
          const exponentialDelay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);
          const jitter = Math.random() * 0.3 * exponentialDelay; // ±30% jitter
          const delay = Math.floor(exponentialDelay + jitter);

          console.warn(
            `[ParallelDirectUploadEngine] Part ${partNumber} failed (attempt ${attempt}/${maxRetries}). ` +
            `Status: ${status}. Retrying in ${delay}ms...`,
            err
          );

          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
  }

  private async uploadPart(partNumber: number): Promise<void> {
    const start = (partNumber - 1) * this.chunkSize;
    const end = Math.min(partNumber * this.chunkSize, this.file.size);
    const chunk = this.file.slice(start, end);

    // 1. Get Cached Signed URL
    const signedUrl = this.urlCache.get(partNumber);
    if (!signedUrl) {
        throw new Error(`No signed URL cached for part ${partNumber}`);
    }

    // 2. PUT directly to GCS
    const etag = await new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      // Track this XHR for cleanup on abort
      this.activeXHRs.set(partNumber, xhr);

      const abortHandler = () => {
        xhr.abort();
        this.activeXHRs.delete(partNumber);
        reject(new Error("Part upload canceled"));
      };
      this.abortController.signal.addEventListener("abort", abortHandler);

      xhr.open("PUT", signedUrl);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          this.partProgress.set(partNumber, e.loaded);
          this.reportTotalProgress();
        }
      };

      xhr.onload = () => {
        this.abortController.signal.removeEventListener("abort", abortHandler);
        this.activeXHRs.delete(partNumber);
        if (xhr.status >= 200 && xhr.status < 300) {
          // XML Multipart requires the ETag header to be sent back in the complete call
          const rawEtag = xhr.getResponseHeader("ETag");
          if (!rawEtag) {
              reject(new Error(`Part ${partNumber} succeeded but returned no ETag header`));
              return;
          }
          // Remove quotes from ETag if present: "abcd" -> abcd
          resolve(rawEtag.replace(/['"]/g, ''));
        } else {
          reject(new Error(`Part ${partNumber} failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => {
        this.abortController.signal.removeEventListener("abort", abortHandler);
        this.activeXHRs.delete(partNumber);
        reject(new Error(`Network error on part ${partNumber}`));
      };

      xhr.send(chunk);
    });

    // Success - store ETag and mark progress
    this.partEtags.set(partNumber, etag);
    this.partProgress.set(partNumber, chunk.size);
    this.reportTotalProgress();

    // Persist progress to IndexedDB (async, don't block)
    const totalLoaded = Array.from(this.partProgress.values()).reduce((a, b) => a + b, 0);
    uploadProgressDB.saveProgress(
      this.uploadId,
      this.partEtags,
      this.totalParts,
      totalLoaded
    ).catch(err => console.warn('[ParallelDirectUploadEngine] Failed to persist progress:', err));
  }

  private reportTotalProgress() {
    const totalLoaded = Array.from(this.partProgress.values()).reduce((a, b) => a + b, 0);
    this.onProgress(totalLoaded, this.file.size);
  }

  private extractHttpStatus(err: any): number {
    // Try to extract HTTP status from various error formats
    if (err.status) return err.status;
    if (err.response?.status) return err.response.status;
    if (err.message?.includes("status")) {
      const match = err.message.match(/status (\d+)/);
      if (match) return parseInt(match[1]);
    }
    // Network errors typically have no status
    return 0;
  }
}
