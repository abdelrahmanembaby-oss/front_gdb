import { Eye, EyeOff,  CheckSquare, Square, CloudUpload, Loader2, CheckCircle2, XCircle } from "lucide-react";
import type { OsmLayer } from "../../types/osm";

interface ExportState {
  status: 'idle' | 'processing' | 'success' | 'error';
  message?: string;
}

interface OsmLayerListProps {
  layers: OsmLayer[];
  onToggleVisibility: (id: string) => void;
  onToggleSelection: (id: string) => void;
  onDownloadLayer: (id: string) => void;
  onExportLayer?: (id: string) => void;
  exportStates?: Record<string, ExportState>;
  clipActive: boolean;
  canExportToGriidAi?: boolean;
}

export function OsmLayerList({
  layers,
  onToggleVisibility,
  onToggleSelection,
  onExportLayer,
  exportStates = {},
  canExportToGriidAi = false,
}: OsmLayerListProps) {
  const selectedCount = layers.filter((l) => l.selected).length;
  const visibleExportState =
    Object.values(exportStates).find((state) => state.status === "processing") ||
    Object.values(exportStates).find((state) => state.status === "success") ||
    Object.values(exportStates).find((state) => state.status === "error");

  const getExportIcon = (layerId: string) => {
    const state = exportStates[layerId];
    if (!state || state.status === 'idle') {
      return <CloudUpload className="h-3.5 w-3.5" />;
    }
    if (state.status === 'processing') {
      return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
    }
    if (state.status === 'success') {
      return <CheckCircle2 className="h-3.5 w-3.5" />;
    }
    if (state.status === 'error') {
      return <XCircle className="h-3.5 w-3.5" />;
    }
    return <CloudUpload className="h-3.5 w-3.5" />;
  };

  const getExportButtonClass = (layerId: string) => {
    const state = exportStates[layerId];
    if (!state || state.status === 'idle') {
      return "text-muted-foreground hover:bg-primary/10 hover:text-primary";
    }
    if (state.status === 'processing') {
      return "text-amber-500 cursor-wait";
    }
    if (state.status === 'success') {
      return "text-emerald-500";
    }
    if (state.status === 'error') {
      return "text-destructive";
    }
    return "text-muted-foreground hover:bg-primary/10 hover:text-primary";
  };

  return (
    <div className="flex flex-col h-full bg-white border border-[#e5e7eb] rounded-[14px] overflow-hidden min-h-0">
      <div className="px-[14px] py-3 border-b border-[#f3f4f6] flex items-center justify-between shrink-0">
        <div className="text-xs font-bold text-[#111827] tracking-[0.01em]">Available Layers</div>
        <div className="text-[10px] text-[#9ca3af] font-mono">{layers.length} layers</div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5 scrollbar-thin">
        {layers.map((layer) => {
          const exportState = exportStates[layer.id];
          const isExporting = exportState?.status === 'processing';
          const isExportDisabled = !canExportToGriidAi || isExporting;

          return (
            <div
              key={layer.id}
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] border border-transparent hover:bg-[#f9fafb] hover:border-[#f3f4f6] transition-colors group"
            >
              {/* Selection Checkbox */}
              <button
                onClick={() => onToggleSelection(layer.id)}
                className="h-[17px] w-[17px] rounded-[5px] border border-[#d1d5db] bg-white flex items-center justify-center text-transparent hover:border-[#9ca3af] transition-colors shrink-0"
              >
                {layer.selected ? (
                  <CheckSquare className="h-3.5 w-3.5 text-[#1db8a0]" />
                ) : (
                  <Square className="h-3.5 w-3.5 text-transparent" />
                )}
              </button>

              {/* Color Indicator */}
              <div
                className="w-7 h-7 rounded-[7px] shrink-0 grid place-items-center"
                style={{ backgroundColor: `${layer.color}22` }}
              />

              {/* Name */}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-[#111827] truncate">{layer.name}</div>
                <div className="text-[9px] font-mono text-[#9ca3af] uppercase tracking-[0.04em]">{layer.id}</div>
              </div>

              {/* Visibility Toggle */}
              <button
                onClick={() => onToggleVisibility(layer.id)}
                className={`p-1 rounded-[7px] opacity-0 group-hover:opacity-100 transition-opacity ${
                  layer.visible ? "text-[#1db8a0] hover:bg-[#d0f2ee]" : "text-[#9ca3af] hover:bg-[#f3f4f6]"
                }`}
              >
                {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>



              {/* Export to GriidAi */}
              {onExportLayer && (
                <button
                  onClick={() => !isExportDisabled && onExportLayer(layer.id)}
                  disabled={isExportDisabled}
                  className={`p-1 rounded transition-all ${
                    isExporting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  } ${getExportButtonClass(layer.id)}`}
                  title={
                    !canExportToGriidAi
                      ? 'Load Vector Layers and wait until data appears on the map first'
                      : exportState?.status === 'processing'
                      ? exportState.message || 'Processing...'
                      : exportState?.status === 'success'
                      ? 'Exported to GriidAi!'
                      : exportState?.status === 'error'
                      ? exportState.message || 'Export failed'
                      : 'Use in GriidAi'
                  }
                >
                  {getExportIcon(layer.id)}
                </button>
              )}
            </div>
          );
        })}
        {layers.length === 0 && (
          <div className="text-center py-6 text-xs text-[#9ca3af]">
            Search for a location and load layers to see them here.
          </div>
        )}
      </div>

      {layers.length > 0 && (
        <div className="px-2 py-2 border-t border-[#f3f4f6] space-y-1.5 shrink-0">
          {onExportLayer && (
            <button
              onClick={() => {
                const selectedLayers = layers.filter(l => l.selected);
                selectedLayers.forEach(l => onExportLayer(l.id));
              }}
              disabled={selectedCount === 0 || !canExportToGriidAi}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-[9px] text-[11.5px] font-bold text-white bg-[linear-gradient(135deg,#111827_0%,#1DB8A0_100%)] hover:opacity-90 disabled:opacity-50 transition-all"
              title={!canExportToGriidAi ? "Load Vector Layers and wait until data appears on the map first" : "Use selected layers in GriidAi"}
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Use in GriidAi ({selectedCount})
            </button>
          )}
          {visibleExportState?.message && (
            <div
              className={`rounded-[8px] px-2.5 py-2 text-[11px] leading-snug ${
                visibleExportState.status === "success"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                  : visibleExportState.status === "error"
                  ? "bg-rose-50 text-rose-700 border border-rose-100"
                  : "bg-amber-50 text-amber-700 border border-amber-100"
              }`}
            >
              {visibleExportState.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
