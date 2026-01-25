/**
 * UploadQueue - Concurrent upload queue with configurable parallelism.
 *
 * Manages file uploads with:
 * - Configurable concurrency (default: 3 simultaneous uploads)
 * - Per-file status callbacks
 * - Graceful cancellation
 * - Failed file isolation (one failure doesn't block others)
 */

export interface QueuedFile<T = unknown> {
  file: File;
  context: T; // Upload instruction, metadata, etc.
}

export interface QueueResult<T = unknown> {
  file: File;
  context: T;
  success: boolean;
  error?: Error;
}

export interface UploadQueueOptions<T> {
  /** Max concurrent uploads (default: 3) */
  concurrency?: number;
  /** Called when a file starts uploading */
  onFileStart?: (file: File, context: T) => void;
  /** Called on progress update */
  onFileProgress?: (file: File, context: T, loaded: number) => void;
  /** Called when a file completes (success or failure) */
  onFileComplete?: (file: File, context: T, success: boolean, error?: Error) => void;
  /** AbortSignal for cancellation */
  signal?: AbortSignal;
}

type UploadFn<T> = (
  file: File,
  context: T,
  onProgress: (loaded: number) => void,
  signal: AbortSignal
) => Promise<void>;

export class UploadQueue<T = unknown> {
  private queue: QueuedFile<T>[] = [];
  private active = 0;
  private concurrency: number;
  private results: QueueResult<T>[] = [];
  private uploadFn: UploadFn<T>;
  private options: UploadQueueOptions<T>;
  private abortController: AbortController;
  private resolveAll?: (results: QueueResult<T>[]) => void;
  private isProcessing = false;

  constructor(uploadFn: UploadFn<T>, options: UploadQueueOptions<T> = {}) {
    this.uploadFn = uploadFn;
    this.options = options;
    this.concurrency = options.concurrency ?? 3;
    this.abortController = new AbortController();

    // Link external signal to internal controller
    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        this.abortController.abort();
      });
    }
  }

  /**
   * Add files to the queue
   */
  enqueue(items: QueuedFile<T>[]): void {
    this.queue.push(...items);
  }

  /**
   * Start processing the queue and return results when complete
   */
  async process(): Promise<QueueResult<T>[]> {
    if (this.isProcessing) {
      throw new Error("Queue is already processing");
    }

    this.isProcessing = true;
    this.results = [];

    return new Promise((resolve) => {
      this.resolveAll = resolve;
      // Kick off initial workers up to concurrency limit
      const initialWorkers = Math.min(this.concurrency, this.queue.length);
      for (let i = 0; i < initialWorkers; i++) {
        this.processNext();
      }

      // Handle empty queue
      if (this.queue.length === 0) {
        this.isProcessing = false;
        resolve([]);
      }
    });
  }

  private async processNext(): Promise<void> {
    if (this.abortController.signal.aborted) {
      this.checkCompletion();
      return;
    }

    const item = this.queue.shift();
    if (!item) {
      this.checkCompletion();
      return;
    }

    this.active++;
    const { file, context } = item;

    // Notify start
    this.options.onFileStart?.(file, context);

    try {
      await this.uploadFn(
        file,
        context,
        (loaded) => this.options.onFileProgress?.(file, context, loaded),
        this.abortController.signal
      );

      this.results.push({ file, context, success: true });
      this.options.onFileComplete?.(file, context, true);
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      const isCanceled = error.message === "Upload canceled" ||
                         error.message === "canceled" ||
                         this.abortController.signal.aborted;

      this.results.push({ file, context, success: false, error });
      this.options.onFileComplete?.(file, context, false, error);

      // If canceled, drain remaining queue
      if (isCanceled) {
        while (this.queue.length > 0) {
          const remaining = this.queue.shift()!;
          this.results.push({
            file: remaining.file,
            context: remaining.context,
            success: false,
            error: new Error("Upload canceled")
          });
        }
      }
    } finally {
      this.active--;
      // Process next item if queue isn't empty
      if (!this.abortController.signal.aborted && this.queue.length > 0) {
        this.processNext();
      } else {
        this.checkCompletion();
      }
    }
  }

  private checkCompletion(): void {
    if (this.active === 0 && this.queue.length === 0 && this.resolveAll) {
      this.isProcessing = false;
      this.resolveAll(this.results);
    }
  }

  /**
   * Cancel all pending and in-progress uploads
   */
  cancel(): void {
    this.abortController.abort();
  }

  /**
   * Get current queue status
   */
  getStatus(): { queued: number; active: number; completed: number } {
    return {
      queued: this.queue.length,
      active: this.active,
      completed: this.results.length
    };
  }
}
