# Logical-View Frontend Architecture

## Overview
The frontend architecture for Logical Views enables a **"Zero-Materialization"** user experience. It allows the UI to render filtered, joined, or computed datasets instantly by reusing parent geometries and overlaying dynamic analytical data.

---

## 📂 1. Hierarchical Data Catalog (The Tree)

To represent the recursive "Views on Views" nature of the backend, the File Panel has been upgraded from a flat list to a **Recursive Tree**.

### Technical Components:
- **`src/utils/tree.ts` (`buildFileTree`)**: 
  - A utility that transforms the flat `SessionFile[]` array from the API into a `FileTreeNode` hierarchy.
  - It uses `metadata.parent_asset_id` to establish child-parent links.
  - It recursively calculates `depth` for indentation.
- **`FileList.tsx`**: 
  - Manages the global `expandedNodes` state (Set of asset IDs).
  - Recursively renders nodes. If a parent is expanded, its children are rendered immediately below.
- **`FileItem.tsx`**: 
  - Displays indentation based on `depth`.
  - Renders visual "elbow" connectors (└──) for nested items.
  - Replaces "File Size" with a **"Virtual"** label for logical layers.

---

## 💉 2. Dynamic Data Injection (The Auto-Injector)

Since logical views often contain "Virtual Columns" (e.g., `PortCallCostFixed / Draft`) that don't exist in the physical PMTiles, we use a dynamic injection strategy.

### The `useLogicalLayerData` Hook:
Located in `src/pages/Session/MainPanel/MapSection/hooks/useLogicalLayerData.ts`, this hook:
1.  **Detection:** Automatically scans the `maplibre_filter` string for any `feature-state` references.
2.  **Fetching:** Calls the `/visualizations/asset/{id}/column/{name}` endpoint to get a mapping of `{ fid: value }`.
3.  **Casting:** Converts stringified JSON keys back to **Numeric IDs** to match MapLibre's internal feature identification.
4.  **Injection:** Uses `map.setFeatureState()` to "paint" the analytical values onto the existing shapes.
5.  **Persistence:** Listens for the `sourcedata` event to re-inject data if tiles reload or the map re-tessellates.

---

## 👻 3. Ghost Filtering (GPU Opacity Logic)

MapLibre's native `filter` property is rigid and cannot access the dynamic `feature-state`. To support logical filtering without backend tiling, we use **Ghost Filtering**.

### Implementation in `VectorLayer.tsx`:
- **Detection:** It checks if the `maplibre_filter` metadata contains the string `"feature-state"`.
- **Map Filter:** If it's a state-based filter, the standard MapLibre `filter` prop is set to `undefined` (omitted) to prevent crashes.
- **Paint Logic:** The filter expression is wrapped into the **Opacity** property:
  ```json
  "fill-opacity": ["case", ["your-filter-expression"], 0.7, 0]
  ```
- **Result:** Matching features are shown; non-matching features are set to 0 opacity (invisible). To the user, it appears as a real filter.

---

## 🛡️ 4. Bulletproof Zooming

Map zooming has been hardened to handle the asynchronous nature of logical metadata.

- **Fast Path:** If the `zoomToLayer` request already contains pre-resolved bounds, the map zooms instantly.
- **Slow Path:** If bounds are missing, the map waits for the Redux metadata to populate.
- **Validation:** The `parseBounds` utility now includes a **Strict Latitude Guard** (must be within [-90, 90]). If invalid coordinates are detected (due to backend desync or projected systems), the zoom is safely rejected to prevent a total UI crash.

---

## 💎 UX Principles
-   **Instant Feedback:** New layers appear the moment the AI finishes the tool call.
-   **Clear Lineage:** The tree structure and 🔗 icon make it obvious where data came from.
-   **Synchronized Truth:** The Table View (DuckDB) and the Map (Ghost Filter) always show the same subset of data because they share the same SQL-derived instructions.
