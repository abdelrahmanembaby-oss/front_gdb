# GriidAi End-to-End Upload & Ingestion Lifecycle

This document provides a comprehensive architectural map of how geospatial data moves from a user's local machine into the GriidAi Data Catalog, including the background optimization and validation pipelines.

---

## 1. Architectural Overview

The system follows a **reactive, task-based architecture**. The frontend initiates transfers and displays progress, while the backend orchestrates a multi-stage pipeline using asynchronous workers and real-time event broadcasting (SSE).

### Core Components & File Map

| Component | Responsibility | Key Files |
| :--- | :--- | :--- |
| **Frontend UI** | Upload Panel, Progress Tracking | `UploadPanel.tsx`, `UploadProgress.tsx` |
| **State Management** | Redux sessions, Phase transitions | `uploadSlice.ts`, `uploadThunks.ts` |
| **Upload Engine** | Resumable chunked GCS uploads | `ResumableUploadEngine.ts`, `useUploadGrouping.ts` |
| **Real-time Sync** | SSE Event handling, Rehydration | `UploadSSEHandler.ts`, `uploadProgress.ts` |
| **Backend API** | Preflight, Completing, Task Status | `api/v1/uploads.py`, `api/v1/tasks.py` |
| **Asset Orchestrator** | FSM, Workflow dispatching | `services/assets/service.py`, `fsm.py` |
| **Ingest Pipeline** | Metadata extraction (Scouting) | `services/assets/scout.py`, `scout_validation.py` |
| **Workers** | Optimization (COG/Parquet/Tiling) | `preprocess_asset` (Internal Tool) |
| **Registry** | Manifest synchronization | `services/assets/manifest.py` |

---

## 2. The Lifecycle Phases

### Phase 1: Preflight & Grouping
1. **User Action:** User selects files or folders.
2. **Grouping:** `useUploadGrouping` analyzes filenames (stems/extensions). It groups sidecars (e.g., `.shp`, `.dbf`, `.shx`) into single asset logical units.
3. **Preflight Check:** Frontend calls `/uploads/preflight-check`. Backend checks user storage quota (`asset_service.enforce_quota`).

### Phase 2: Transfer (GCS Resumable)
1. **Init:** Frontend calls `/uploads/initiate-resumable-upload`. Backend creates an `Upload` record in `status="uploading"`.
2. **Chunking:** `ResumableUploadEngine` uploads files directly to GCS via Signed URLs in 5MB chunks.
3. **Progress:** Progress is calculated locally in Redux: `(bytes_loaded / total_size) * 70%`. (The first 70% of the bar is the physical transfer).

### Phase 3: Completion & Asset Creation
1. **Commit:** Once bytes are in GCS, frontend calls `/uploads/complete-resumable-upload`.
2. **Promotion:** Backend creates an `Asset` record (`status="uploading"`) and an `AssetFile` record (`purpose="original"`).
3. **Handoff:** The `Asset` status is set to `pending_ingest`.

### Phase 4: Scouting (Lightweight Metadata)
1. **Readiness Probe:** `AssetService.verify_asset_ingest_readiness` ensures the GCS object is actually readable. Status → `scouting`.
2. **Metadata Extraction:** `perform_scout` uses GDAL/Rasterio to extract bounds, CRS, and feature/band counts.
3. **State Determination:**
   - **Vector:** Usually proceeds to `processing`.
   - **Raster:** Checked for COG (Cloud Optimized GeoTIFF) validity.
   - **Tabular:** Set to `ready` if no processing needed.

### Phase 5: CRS Validation & Blocking
1. **Validation:** `scout_validation.py` checks for missing or invalid CRS (Coordinate Reference System).
2. **Blocking:** If CRS is missing (common in CSV or missing `.prj`), status → `action_required`.
3. **User Action:** The frontend UI displays a "Needs CRS" badge. User assigns a CRS.
4. **Resume:** `assign_crs_and_resume` updates metadata and pushes the asset back to `processing`.

### Phase 6: Optimization (Pre-processing)
1. **Dispatch:** `AssetService.dispatch_preprocess_if_needed` triggers a `preprocess_asset` task.
2. **Task Execution:** A background worker (Cloud Run or Celery) runs:
   - **Vector:** Converts to **GeoParquet** + generates **PMTiles** (Vector Tiles) for visualization.
   - **Raster:** Converts to **COG** + generates **PMTiles** (Raster Tiles) if needed.
3. **Progress:** The remaining 30% of the progress bar (`70% -> 100%`) is driven by the `TASK_STATE` SSE stream for this task.

### Phase 7: Result Sync & Catalog Handoff
1. **Manifest Sync:** `sync_artifacts` registers the new physical files (`AssetFile` with `purpose="data"` or `purpose="viz"`).
2. **Ready State:** `Asset` status → `ready`.
3. **Consume & Clear:** `consume_and_clear_originals` purges the original user upload from GCS to save storage space (since COG/GeoParquet are now the primary source).
4. **Notification:** SSE `ASSET_UPDATED` is sent. Frontend invalidates cache and the file appears in the Sidebar/Catalog.

---

## 3. Real-time Synchronization (SSE)

Real-time updates are critical for the "Alive" feel of the panel.

- **`TASK_STATE`:** Informs the frontend of the `preprocess_asset` progress percentage.
- **`ASSET_UPDATED`:** Informs the frontend when an asset changes status (e.g., `processing` -> `ready` or `action_required`).
- **`STORAGE_UPDATED`:** Updates the storage quota bar in the UI.

### Rehydration (Page Refresh)
When the user refreshes:
1. `rehydrateUploadSession` calls `/uploads/assets-state`.
2. It fetches all assets in `processing` or `action_required`.
3. It calls `/tasks` to find active preprocessing tasks.
4. `syncUploadTasks` merges these into Redux so the progress bar "jumps" back to its current state (e.g., 85%) instead of resetting.

---

## 4. Error Handling & Recovery

- **Zombie Cleanup:** `cleanup_zombie_tasks` runs periodically to find tasks that stopped reporting heartbeats and marks them as `failed`, which propagates to the UI.
- **Retry Logic:** `ResumableUploadEngine` implements exponential backoff for chunk uploads.
- **OOM Escalation:** If a `preprocess_asset` task fails due to Out-of-Memory, the `TaskService` automatically re-dispatches it to a higher-memory worker tier.
