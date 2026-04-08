// GCS recommends minimizing chunks to reduce round trips and offset query costs.
// 100MB (400 × 256KB) is within GCS limits and halves round trips vs 32MB for large files.
// Small files upload in a single chunk regardless (while loop runs once).
const CHUNK_SIZE = 100 * 1024 * 1024; // 100MB — multiple of 256KB (GCS requirement)

export class ResumableUploadEngine {
  constructor(
    private file: File,
    private resumableUri: string,
    private options: {
      signal?: AbortSignal;
      onProgress?: (loaded: number, total: number) => void;
      resumeOffset?: number;
    } = {}
  ) {}

  async run(): Promise<void> {
    let offset = this.options.resumeOffset || 0;
    const total = this.file.size;

    while (offset < total) {
      if (this.options.signal?.aborted) throw new Error("Upload canceled");

      const end = Math.min(offset + CHUNK_SIZE, total);
      const chunk = this.file.slice(offset, end);

      try {
        await this.uploadChunk(chunk, offset, total);
        offset = end;
        this.options.onProgress?.(offset, total);
      } catch (err: any) {
        if (this.options.signal?.aborted || err.message === "Upload canceled") throw err;

        // Query GCS for confirmed offset, retry from there
        const confirmedOffset = await this.queryOffset();
        if (confirmedOffset >= total) return; // Already complete
        offset = confirmedOffset;
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }

  private uploadChunk(chunk: Blob, start: number, total: number): Promise<void> {
    const end = start + chunk.size - 1;
    const contentRange = `bytes ${start}-${end}/${total}`;

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", this.resumableUri);
      xhr.setRequestHeader("Content-Range", contentRange);

      if (this.options.signal) {
        const onAbort = () => {
          xhr.abort();
          reject(new Error("Upload canceled"));
        };
        this.options.signal.addEventListener("abort", onAbort);
        xhr.addEventListener("loadend", () =>
          this.options.signal!.removeEventListener("abort", onAbort)
        );
      }

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          this.options.onProgress?.(start + e.loaded, total);
        }
      };

      xhr.onload = () => {
        // 200/201 = complete, 308 = chunk accepted, continue
        if ((xhr.status >= 200 && xhr.status < 300) || xhr.status === 308) {
          resolve();
        } else {
          reject(new Error(`Chunk upload failed: ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error("Network error during chunk upload"));
      xhr.send(chunk);
    });
  }

  private queryOffset(): Promise<number> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", this.resumableUri);
      xhr.setRequestHeader("Content-Range", `bytes */${this.file.size}`);
      xhr.onload = () => {
        if (xhr.status === 308) {
          const range = xhr.getResponseHeader("Range");
          resolve(range ? parseInt(range.split("-")[1]) + 1 : 0);
        } else if (xhr.status >= 200 && xhr.status < 300) {
          resolve(this.file.size); // Already complete
        } else {
          resolve(0);
        }
      };
      xhr.onerror = () => resolve(0);
      xhr.send();
    });
  }
}
