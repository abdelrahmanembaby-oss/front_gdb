import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

interface UploadProgressData {
  uploadId: string;
  completedParts: Array<[number, string]>; // [partNumber, etag]
  totalParts: number;
  bytesUploaded: number;
  timestamp: number;
}

interface UploadProgressDBSchema extends DBSchema {
  'upload-progress': {
    key: string;
    value: UploadProgressData;
  };
}

class UploadProgressDB {
  private dbPromise: Promise<IDBPDatabase<UploadProgressDBSchema>> | null = null;
  private readonly DB_NAME = 'griidai-upload-cache';
  private readonly DB_VERSION = 1;
  private readonly STORE_NAME = 'upload-progress';
  private readonly TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

  private async getDB(): Promise<IDBPDatabase<UploadProgressDBSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<UploadProgressDBSchema>(this.DB_NAME, this.DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('upload-progress')) {
            db.createObjectStore('upload-progress', { keyPath: 'uploadId' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async saveProgress(
    uploadId: string,
    completedParts: Map<number, string>,
    totalParts: number,
    bytesUploaded: number
  ): Promise<void> {
    try {
      const db = await this.getDB();
      const data: UploadProgressData = {
        uploadId,
        completedParts: Array.from(completedParts.entries()),
        totalParts,
        bytesUploaded,
        timestamp: Date.now(),
      };
      await db.put(this.STORE_NAME, data);
      console.log(`[UploadProgressDB] Saved progress for ${uploadId}: ${completedParts.size}/${totalParts} parts`);
    } catch (error) {
      console.error('[UploadProgressDB] Failed to save progress:', error);
    }
  }

  async loadProgress(uploadId: string): Promise<UploadProgressData | null> {
    try {
      const db = await this.getDB();
      const data = await db.get(this.STORE_NAME, uploadId);

      if (!data) {
        return null;
      }

      // Check TTL
      const age = Date.now() - data.timestamp;
      if (age > this.TTL_MS) {
        console.log(`[UploadProgressDB] Progress for ${uploadId} expired (${Math.round(age / 1000 / 60)} minutes old)`);
        await this.deleteProgress(uploadId);
        return null;
      }

      console.log(`[UploadProgressDB] Loaded progress for ${uploadId}: ${data.completedParts.length}/${data.totalParts} parts`);
      return data;
    } catch (error) {
      console.error('[UploadProgressDB] Failed to load progress:', error);
      return null;
    }
  }

  async deleteProgress(uploadId: string): Promise<void> {
    try {
      const db = await this.getDB();
      await db.delete(this.STORE_NAME, uploadId);
      console.log(`[UploadProgressDB] Deleted progress for ${uploadId}`);
    } catch (error) {
      console.error('[UploadProgressDB] Failed to delete progress:', error);
    }
  }

  async clearExpired(): Promise<void> {
    try {
      const db = await this.getDB();
      const tx = db.transaction(this.STORE_NAME, 'readwrite');
      const store = tx.objectStore(this.STORE_NAME);
      const allKeys = await store.getAllKeys();

      const now = Date.now();
      let deletedCount = 0;

      for (const key of allKeys) {
        const data = await store.get(key);
        if (data && (now - data.timestamp) > this.TTL_MS) {
          await store.delete(key);
          deletedCount++;
        }
      }

      await tx.done;
      console.log(`[UploadProgressDB] Cleared ${deletedCount} expired entries`);
    } catch (error) {
      console.error('[UploadProgressDB] Failed to clear expired entries:', error);
    }
  }
}

export const uploadProgressDB = new UploadProgressDB();
