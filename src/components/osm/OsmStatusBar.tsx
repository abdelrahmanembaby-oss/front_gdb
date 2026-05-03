import { AlertCircle, FileJson, Loader2 } from "lucide-react";

interface OsmStatusBarProps {
  error: string | null;
  isFetching: boolean;
  totalFeatures: number;
  layerCount: number;
}

export function OsmStatusBar({ error, isFetching, totalFeatures, layerCount }: OsmStatusBarProps) {
  return (
    <div className="h-[34px] shrink-0 border-t border-[#e5e7eb] bg-white/95 backdrop-blur-sm px-4 flex items-center justify-between text-xs">
      <div className="flex items-center gap-4">
        {error ? (
          <div className="flex items-center gap-2 text-rose-600 font-medium">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>{error}</span>
          </div>
        ) : isFetching ? (
          <div className="flex items-center gap-2 text-[#9ca3af] animate-pulse font-mono text-[9.5px] tracking-[0.05em]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1db8a0]" />
            <span>Downloading objects from OSM...</span>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-[#9ca3af] font-mono text-[9.5px] tracking-[0.05em]">
            <div className="flex items-center gap-1.5">
              
            </div>
            
            {layerCount > 0 && (
              <div className="flex items-center gap-1.5 border-l border-[#e5e7eb] pl-3">
                <FileJson className="h-3.5 w-3.5" />
                <span><strong className="text-[#374151] font-medium">{totalFeatures.toLocaleString()}</strong> features loaded</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 text-[#9ca3af] font-mono text-[9.5px] tracking-[0.05em]">
        <span className="flex items-center gap-1">
          Powered by <strong className="text-[#374151] font-medium">Overpass API</strong>
        </span>
        <span className="w-px h-3 bg-[#e5e7eb]" />
       </div>
    </div>
  );
}
