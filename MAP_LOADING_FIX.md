# Map Tile Loading UX Fix

## Problem

The tile server (Cloud Run) has `min-instances = 0`. Cold boots take several seconds. The map's top-left spinner was not showing in most user scenarios, making the map look broken while tiles loaded silently.

### Broken scenarios

| Scenario | Issue |
|---|---|
| Eye icon → 2nd+ vector layer | Spinner suppressed — `tileServicesWarmed.vector` one-shot flag already set |
| Eye icon → raster layer (cold boot tile phase) | Token phase showed spinner, tile phase didn't |
| FileItemActions → "Zoom to Layer" | No spinner at all |
| Table toolbar → "Zoom to selected features" | No spinner at all |

### Root causes

1. **Session-level warmup flag** — `TileServiceWarmupMonitor` was gated on `!tileServicesWarmed.vector`, a flag set once per session after the first ever tile load. All subsequent loads skipped the monitor.
2. **Race condition** — when the monitor re-armed, it called `map.areTilesLoaded()` synchronously before the `<Source>` component had even mounted into MapLibre (still in token-fetch phase). It saw "no pending tiles" and deactivated immediately, missing the actual cold-boot tile fetch.

---

## Fix

### Core change — intent-driven `mapTileLoading` flag

Added `mapTileLoading: boolean` to Redux (`mapSlice`). Set to `true` by any user action that expects tiles to appear. Cleared to `false` when the warmup monitor reports tiles settled.

**WarmupMonitor re-armed when intent flag is set:**
```ts
isActive={isExpanded && hasTileLayers && (mapTileLoading || !tileServicesWarmed.vector)}
```

**Initial tile-state check deferred one animation frame** to let newly-added `<Source>` components register with MapLibre before evaluating `areTilesLoaded()`.

---

## Files Changed

| File | Change |
|---|---|
| `src/redux/slices/mapSlice.ts` | Added `mapTileLoading` state, `setMapTileLoading` action, `selectMapTileLoading` selector |
| `src/pages/Session/MainPanel/MapSection/MapDrawer.tsx` | Consumes `mapTileLoading` in spinner condition; re-arms `TileServiceWarmupMonitor` when flag is true; clears flag on tile settle; includes thematic layers in `hasTileLayers` |
| `src/hooks/useZoomToLayer.ts` | Dispatches `setMapTileLoading(true)` on every zoom intent (covers Zoom to Layer + Zoom to selected features) |
| `src/pages/Session/Rightbar/FilePanel/FileItem.tsx` | Dispatches `setMapTileLoading(true)` when eye icon adds a layer |
| `src/pages/Session/MainPanel/MapSection/TileServiceWarmupMonitor.tsx` | Wraps initial `areTilesLoaded()` check in `requestAnimationFrame` to fix race condition |
