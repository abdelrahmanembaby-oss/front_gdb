import { useEffect, useState, useRef } from "react";
import { Search, MapPin, Loader2, MountainSnow, X } from "lucide-react";
import type { OsmGeocodingResult } from "../../services/geocoding";
import type { BoundingBox } from "../../types/osm";

interface OsmSearchPanelProps {
  onGeocode: (query: string) => Promise<void>;
  onSelectLocation: (location: OsmGeocodingResult) => void;
  onFetchLayers: () => void;
  geocodingResults: OsmGeocodingResult[];
  isGeocoding: boolean;
  isFetching: boolean;
  bbox: BoundingBox | null;
}

export function OsmSearchPanel({
  onGeocode,
  onSelectLocation,
  onFetchLayers,
  geocodingResults,
  isGeocoding,
  isFetching,
  bbox
}: OsmSearchPanelProps) {
  const APP_LOGO_SRC = "/logo.png";
  const [query, setQuery] = useState("");
  const debounceRef = useRef<any>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [isResultsOpen, setIsResultsOpen] = useState(true);

  useEffect(() => {
    if (geocodingResults.length > 0) {
      setIsResultsOpen(true);
    }
  }, [geocodingResults]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current && !panelRef.current.contains(target)) {
        setIsResultsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (val.trim().length >= 3) {
      debounceRef.current = setTimeout(() => onGeocode(val), 500);
    }
  };

  return (
    <div className="bg-white border border-[#e5e7eb] rounded-[14px] p-[14px] space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="h-[38px] w-[38px] rounded-[10px] bg-white border border-[#d0e8e4] flex items-center justify-center shrink-0 shadow-sm">
          <img src={APP_LOGO_SRC} alt="GriidAi Logo" className="h-[20px] w-[20px] object-contain" />
        </div>
        <div>
          <h2 className="text-[13px] font-bold tracking-tight text-[#111827]">Vector Downloader</h2>
        </div>
      </div>

      <div className="space-y-2 relative" ref={panelRef}>
        <div  className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9ca3af]" />
          <input 
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="City, neighborhood, address..."
            className="w-full h-8 rounded-[8px] border border-[#e5e7eb] bg-[#f9fafb] pl-8 pr-8 text-xs text-[#111827] placeholder:text-[#d1d5db] outline-none transition-all focus:bg-white focus:border-[#1db8a0] focus:shadow-[0_0_0_3px_rgba(29,184,160,0.1)]"
          />
          {isGeocoding && (
            <Loader2 
             className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-[#9ca3af]" />
          )}
        </div>

        {geocodingResults.length > 0 && Array.isArray(geocodingResults) && isResultsOpen && (
          <div  className="absolute top-full left-0 right-0 mt-1 bg-white text-[#111827] border border-[#e5e7eb] rounded-[10px] shadow-md z-50 overflow-hidden">
            <div className="flex items-center justify-end px-2 py-1 border-b border-[#f3f4f6]">
              <button
                type="button"
                onClick={() => setIsResultsOpen(false)}
                className="h-5 w-5 rounded hover:bg-[#f3f4f6] inline-flex items-center justify-center text-[#9ca3af] hover:text-[#374151] transition-colors"
                aria-label="Close search results"
                title="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {geocodingResults.map((result) => (
              <button
                key={result.placeId}
                onClick={() => {
                  onSelectLocation(result);
                  setIsResultsOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-[#f9fafb] flex items-start gap-2 border-b border-[#f3f4f6] last:border-0"
              >
                <MapPin className="h-3.5 w-3.5 mt-0.5 text-[#9ca3af] shrink-0" />
                <span className="line-clamp-2">{result.displayName}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="pt-0.5">
        <button
          onClick={() => onFetchLayers()}
          disabled={!bbox || isFetching}
          className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-[8px] font-bold text-xs tracking-[0.02em] text-white bg-[linear-gradient(135deg,#111827_0%,#1DB8A0_100%)] disabled:opacity-50 disabled:pointer-events-none hover:opacity-90 transition-all"
        >
          {isFetching ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Fetching Data...
            </>
          ) : (
            <>
              <MountainSnow className="h-3.5 w-3.5" />
              Load Vector Layers
            </>
          )}
        </button>
      </div>
    </div>
  );
}
