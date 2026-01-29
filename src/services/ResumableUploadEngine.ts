import api from "../axios/Axios";

export class ResumableUploadEngine {
  private file: File;
  private sessionUri: string; // The GCS Resumable Session URI
  private chunkSize: number;
  private abortController: AbortController;
  private onProgress: (loaded: number, total: number) => void;

  constructor(
    file: File,
    sessionUri: string,
    options: {
      chunkSize?: number; // Default 256MB
      signal?: AbortSignal;
      onProgress?: (loaded: number, total: number) => void;
    }
  ) {
    this.file = file;
    this.sessionUri = sessionUri;
    this.chunkSize = options.chunkSize || 256 * 1024 * 1024;
    this.abortController = new AbortController();
    this.onProgress = options.onProgress || (() => {});

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        this.abortController.abort();
      });
    }
  }

  async run(): Promise<any[]> {
    console.log(`[ResumableUploadEngine] Starting upload for ${this.file.name}`);
    
    // 1. Check current offset (Resume logic)
    let currentOffset = 0;
    try {
        const headers: Record<string, string> = {
            'Content-Range': `bytes */${this.file.size}`
        };

        // Add Auth Token if it's an internal proxy request
        if (!this.sessionUri.includes("storage.googleapis.com")) {
            const token = localStorage.getItem("access_token");
            if (token) {
                headers["Authorization"] = `Bearer ${token}`;
            }
        }

        const checkRes = await fetch(this.sessionUri, {
            method: 'PUT',
            mode: 'cors',
            credentials: 'omit',
            headers: headers
        });
        
        if (checkRes.status === 308) {
            const range = checkRes.headers.get('Range');
            if (range) {
                currentOffset = parseInt(range.split('-')[1]) + 1;
                console.log(`[ResumableUploadEngine] Resuming from offset: ${currentOffset}`);
            }
        } else if (checkRes.status === 200 || checkRes.status === 201) {
            console.log(`[ResumableUploadEngine] File already fully uploaded.`);
            return [];
        }
    } catch (e) {
        console.warn("[ResumableUploadEngine] Failed to check status, starting from 0", e);
    }

    // 2. Sequential Chunk Loop
    while (currentOffset < this.file.size) {
        if (this.abortController.signal.aborted) {
            throw new Error("Upload canceled");
        }

        const end = Math.min(currentOffset + this.chunkSize, this.file.size);
        const chunk = this.file.slice(currentOffset, end);
        const contentRange = `bytes ${currentOffset}-${end - 1}/${this.file.size}`;

        try {
            console.log(`[ResumableUploadEngine] Uploading: ${contentRange}`);
            
            const xhr = new XMLHttpRequest();
            await new Promise<void>((resolve, reject) => {
                const abortHandler = () => {
                    xhr.abort();
                    reject(new Error("Upload canceled"));
                };
                this.abortController.signal.addEventListener("abort", abortHandler);

                xhr.open("PUT", this.sessionUri);
                xhr.setRequestHeader("Content-Range", contentRange);
                xhr.setRequestHeader("Content-Type", "application/octet-stream");
                
                // Add Auth Token if it's an internal proxy request
                if (!this.sessionUri.includes("storage.googleapis.com")) {
                    const token = localStorage.getItem("access_token");
                    if (token) {
                        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
                    }
                }

                xhr.upload.onprogress = (e) => {
                    if (e.lengthComputable) {
                        this.onProgress(currentOffset + e.loaded, this.file.size);
                    }
                };

                xhr.onload = () => {
                    this.abortController.signal.removeEventListener("abort", abortHandler);
                    if (xhr.status === 308 || xhr.status === 200 || xhr.status === 201) {
                        resolve();
                    } else {
                        reject(new Error(`Upload failed with status ${xhr.status}: ${xhr.statusText}`));
                    }
                };

                xhr.onerror = () => {
                    this.abortController.signal.removeEventListener("abort", abortHandler);
                    reject(new Error("Network Error"));
                };

                xhr.send(chunk);
            });

            currentOffset = end;
            this.onProgress(currentOffset, this.file.size);

        } catch (err) {
            console.error(`[ResumableUploadEngine] FAILED at offset ${currentOffset}:`, err);
            throw err;
        }
    }

    console.log(`[ResumableUploadEngine] Finished ${this.file.name}.`);
    return []; // Return empty list to match previous interface
  }
}
