import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { useImagerySearch } from '@/hooks/useImagerySearch';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/utils/queryKeys';
import { fetchAwsLandsatBands, fetchAwsSentinelBands } from '@/services/usgs';
import { ingestImagery, pollIngestStatus, type IngestStatusResult } from '@/services/imageryIngestApi';
import {
  Search, MapPin, Calendar, Cloud, Satellite, Loader2,
  ChevronDown, ChevronLeft, ChevronRight, X, AlertCircle, ImageIcon, Map as MapIcon, ArrowLeft, Upload
} from 'lucide-react';
import type { GeocodingResult } from '@/types/imagery';
import type { BBox } from '@/components/MapSelector';

const MapSelector = lazy(() => import('@/components/MapSelector'));
const APP_LOGO_SRC = '/logo.png';
import './EarthExplorer.css';

/* ── Provider + Dataset config ── */
type Provider = 'usgs' | 'aws';
type SensorType = 'landsat' | 'sentinel';
type IngestBandInfo = {
  name: string;
  fullName: string;
  resolution: string;
  nodePath: string;
  size: number;
};

const SATELLITE_OPTIONS: Array<{
  value: string;
  label: string;
  provider: Provider;
  sensor: SensorType;
  dataset: string;
  collection?: string;
}> = [
  // AWS / STAC - Sentinel-2
  {
    value: 'SENTINEL-2',
    label: 'Sentinel-2 (AWS COG L2A)',
    provider: 'aws',
    sensor: 'sentinel',
    dataset: 'sentinel-2-l2a',
    collection: 'sentinel-2-l2a',
  },
  // AWS / STAC - Landsat Collection 2
  { value: 'LANDSAT-9', label: 'USGS Landsat 9 (C2 L2)', provider: 'aws', sensor: 'landsat', dataset: 'LANDSAT-9' },
  { value: 'LANDSAT-8', label: 'USGS Landsat 8 (C2 L2)', provider: 'aws', sensor: 'landsat', dataset: 'LANDSAT-8' },
  { value: 'LANDSAT-7', label: 'USGS Landsat 7 (C2 L2)', provider: 'aws', sensor: 'landsat', dataset: 'LANDSAT-7' },
  { value: 'LANDSAT-5', label: 'USGS Landsat 5 (C2 L2)', provider: 'aws', sensor: 'landsat', dataset: 'LANDSAT-5' },
  { value: 'LANDSAT-4', label: 'USGS Landsat 4 (C2 L2)', provider: 'aws', sensor: 'landsat', dataset: 'LANDSAT-4' },
];

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS_SHORT = ["Su","Mo","Tu","We","Th","Fr","Sa"];
const MIN_IMAGERY_YEAR = 1982;
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_RANGE = Array.from(
  { length: CURRENT_YEAR - MIN_IMAGERY_YEAR + 1 },
  (_, i) => MIN_IMAGERY_YEAR + i
);

const UI = {
  tealDark: "#1a7a6e",
  tealMid: "#2a9d8f",
  tealPale: "#e8f5f3",
  tealFaint: "#f2faf9",
  textDark: "#1c2b2a",
  textMid: "#4a6360",
  textMuted: "#8aa8a4",
  border: "#d0e8e4",
  white: "#ffffff",
};

function sameDay(a: Date | null, b: Date | null) {
  return !!a && !!b &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function isBetween(d: Date, start: Date | null, end: Date | null) {
  return !!start && !!end && d > start && d < end;
}

function formatDateUi(d: Date | null) {
  if (!d) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function toApiDate(d: Date) {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromApiDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date();
  }
  return parsed;
}

function FieldLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize: 8.5,
      fontWeight: 700,
      color: UI.textMuted,
      letterSpacing: ".8px",
      textTransform: "uppercase",
      display: "flex",
      alignItems: "center",
      gap: 4,
      marginBottom: 4,
    }}>
      {icon}
      {children}
    </div>
  );
}

function CalendarPopup({
  selected,
  rangeStart,
  rangeEnd,
  onSelect,
  onClose,
}: {
  selected: Date | null;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  onSelect: (date: Date) => void;
  onClose: () => void;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [view, setView] = useState({
    y: selected?.getFullYear() ?? today.getFullYear(),
    m: selected?.getMonth() ?? today.getMonth(),
  });
  const [yearOpen, setYearOpen] = useState(false);

  const firstDay = new Date(view.y, view.m, 1).getDay();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();

  const nav = (dir: number) => {
    setView((v) => {
      let m = v.m + dir;
      let y = v.y;
      if (m > 11) {
        m = 0;
        y++;
      }
      if (m < 0) {
        m = 11;
        y--;
      }
      return { y, m };
    });
  };

  const cells: Array<Date | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(view.y, view.m, d));

  return (
    <div style={{
      position: "absolute",
      top: "calc(100% + 6px)",
      left: 0,
      zIndex: 999,
      background: UI.white,
      border: `1px solid ${UI.border}`,
      borderRadius: 12,
      padding: 14,
      width: 248,
      boxShadow: "0 8px 24px rgba(0,0,0,.10)",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <button onClick={() => nav(-1)} style={{ display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 7, border: `1px solid ${UI.border}`, background: "none", cursor: "pointer", color: UI.textMid }}>
          <ChevronLeft size={12} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: UI.textDark }}>{MONTHS[view.m]}</span>
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setYearOpen((o) => !o)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                fontSize: 13,
                fontWeight: 600,
                color: yearOpen ? UI.tealDark : UI.textDark,
                background: yearOpen ? UI.tealPale : "transparent",
                border: `1px solid ${yearOpen ? UI.tealMid : "transparent"}`,
                borderRadius: 6,
                padding: "2px 6px",
                cursor: "pointer",
              }}
            >
              {view.y}
              <ChevronDown size={10} />
            </button>
            {yearOpen && (
              <div style={{
                position: "absolute",
                top: "calc(100% + 4px)",
                left: "50%",
                transform: "translateX(-50%)",
                background: UI.white,
                border: `1px solid ${UI.border}`,
                borderRadius: 10,
                padding: "6px 4px",
                boxShadow: "0 6px 20px rgba(0,0,0,.12)",
                zIndex: 10,
                width: 90,
                maxHeight: 200,
                overflowY: "auto",
              }}>
                {YEAR_RANGE.map((y) => (
                  <div
                    key={y}
                    onClick={() => {
                      setView((v) => ({ ...v, y }));
                      setYearOpen(false);
                    }}
                    style={{
                      padding: "6px 10px",
                      fontSize: 12,
                      fontWeight: y === view.y ? 600 : 400,
                      color: y === view.y ? UI.tealDark : UI.textDark,
                      background: y === view.y ? UI.tealPale : "transparent",
                      borderRadius: 6,
                      cursor: "pointer",
                      textAlign: "center",
                    }}
                  >
                    {y}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <button onClick={() => nav(1)} style={{ display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 7, border: `1px solid ${UI.border}`, background: "none", cursor: "pointer", color: UI.textMid }}>
          <ChevronRight size={12} />
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2, marginBottom: 4 }}>
        {DAYS_SHORT.map((d) => (
          <div key={d} style={{ fontSize: 10, fontWeight: 600, color: UI.textMuted, textAlign: "center", padding: "3px 0", letterSpacing: ".4px" }}>
            {d}
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const isSel = sameDay(day, selected);
          const isStart = sameDay(day, rangeStart);
          const isEnd = sameDay(day, rangeEnd);
          const inRange = isBetween(day, rangeStart, rangeEnd);
          const isToday = sameDay(day, today);
          const isEdge = isStart || isEnd;

          let bg = "transparent";
          let color = UI.textDark;
          let br = 6;
          let border = "none";
          if (isSel || isEdge) {
            bg = UI.tealDark;
            color = "#fff";
          } else if (inRange) {
            bg = "rgba(42,157,143,.12)";
            color = UI.tealDark;
            br = 0;
          }
          if (isToday && !isSel && !isEdge) {
            border = `1px solid ${UI.tealMid}`;
            color = UI.tealDark;
          }

          return (
            <div
              key={`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`}
              onClick={() => onSelect(day)}
              style={{
                width: 30,
                height: 30,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                cursor: "pointer",
                margin: "0 auto",
                background: bg,
                color,
                borderRadius: br,
                border,
                fontWeight: isSel || isEdge ? 600 : 400,
              }}
            >
              {day.getDate()}
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end", gap: 6 }}>
        <button onClick={onClose} style={{ fontSize: 11, padding: "5px 10px", borderRadius: 7, border: `1px solid ${UI.border}`, background: "none", cursor: "pointer", color: UI.textMid }}>
          Cancel
        </button>
        <button onClick={onClose} style={{ fontSize: 11, padding: "5px 12px", borderRadius: 7, border: "none", background: UI.tealDark, color: "#fff", cursor: "pointer", fontWeight: 600 }}>
          Apply
        </button>
      </div>
    </div>
  );
}

function DateField({
  label,
  value,
  onChange,
  rangeStart,
  rangeEnd,
}: {
  label: string;
  value: Date;
  onChange: (value: Date) => void;
  rangeStart: Date | null;
  rangeEnd: Date | null;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <FieldLabel icon={<Calendar size={9} />}>{label}</FieldLabel>
      <div
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          padding: "7px 12px",
          border: `1.5px solid ${open ? UI.tealMid : UI.border}`,
          borderRadius: 9,
          background: UI.tealFaint,
          cursor: "pointer",
          width: 155,
          boxShadow: open ? `0 0 0 3px rgba(42,157,143,.12)` : "none",
          transition: "all .15s",
        }}
      >
        <Calendar size={13} color={UI.tealMid} />
        <span style={{ fontSize: 12.5, fontWeight: 500, color: UI.textDark, flex: 1 }}>{formatDateUi(value)}</span>
        <ChevronDown size={10} />
      </div>
      {open && (
        <CalendarPopup
          selected={value}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          onSelect={(d) => {
            onChange(d);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default function EarthExplorerPage() {
  const {
    geocodingResults, imageryResults, totalHits,
    isGeocoding, isSearching, isLoadingMore, error, selectedLocation,
    handleGeocode, handleSelectLocation, handleSearch, handleLoadMore,
  } = useImagerySearch();

  /* ── form state ── */
  const [locationQuery, setLocationQuery] = useState('');
  const [startDate, setStartDate] = useState<Date>(fromApiDate('2024-01-01'));
  const [endDate, setEndDate] = useState<Date>(fromApiDate('2024-12-31'));
  const [maxCloudCover, setMaxCloudCover] = useState(20);
  const [selectedSatellite, setSelectedSatellite] = useState(SATELLITE_OPTIONS[0].value);
  const [hasSearched, setHasSearched] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showSatelliteDropdown, setShowSatelliteDropdown] = useState(false);

  // Ingest to GriidAi state
  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [ingestSuccessMap, setIngestSuccessMap] = useState<Record<string, string | undefined>>({});
  const [ingestErrorMap, setIngestErrorMap] = useState<Record<string, string | undefined>>({});

  // Live ingest progress tracking: entityId → { assetIds, status per asset }
  const [ingestProgressMap, setIngestProgressMap] = useState<Record<string, {
    assetIds: string[];
    statuses: Record<string, IngestStatusResult>;
  }>>({});

  // Polling effect for active ingests
  useEffect(() => {
    const activeEntities = Object.entries(ingestProgressMap).filter(
      ([, v]) => v.assetIds.some(id => {
        const s = v.statuses[id];
        return !s || (s.progress < 100);
      })
    );
    if (activeEntities.length === 0) return;

    const interval = setInterval(async () => {
      for (const [entityId, tracker] of activeEntities) {
        for (const assetId of tracker.assetIds) {
          const current = tracker.statuses[assetId];
          if (current && current.progress >= 100) continue;
          try {
            const result = await pollIngestStatus(assetId);
            setIngestProgressMap(prev => ({
              ...prev,
              [entityId]: {
                ...prev[entityId],
                statuses: { ...prev[entityId].statuses, [assetId]: result },
              },
            }));
          } catch {
            // Ignore polling errors silently
          }
        }
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [ingestProgressMap]);
  const queryClient = useQueryClient();

  // Bands State
  const [activeBandsCardIndex, setActiveBandsCardIndex] = useState<number | null>(null);
  const [bandInfos, setBandInfos] = useState<IngestBandInfo[]>([]);
  const [isFetchingBands, setIsFetchingBands] = useState(false);
  const [selectedBands, setSelectedBands] = useState<Set<string>>(new Set());

  // Map selector state
  const [isMapOpen, setIsMapOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const satelliteDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
      if (satelliteDropdownRef.current && !satelliteDropdownRef.current.contains(e.target as Node)) {
        setShowSatelliteDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Debounced live geocoding
  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      const selectedQuery = selectedLocation ? selectedLocation.displayName.split(',').slice(0, 2).join(',') : '';
      if (locationQuery.trim() && locationQuery !== selectedQuery) {
        handleGeocode(locationQuery);
        setShowDropdown(true);
      }
    }, 500);

    return () => clearTimeout(debounceTimer);
  }, [locationQuery, handleGeocode]);

  /* ── handlers ── */
  const onLocationKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && locationQuery.trim()) {
      setShowDropdown(true);
      await handleGeocode(locationQuery);
    }
  };

  const pickLocation = (loc: GeocodingResult) => {
    handleSelectLocation(loc);
    setLocationQuery(loc.displayName.split(',').slice(0, 2).join(','));
    setShowDropdown(false);
  };

  const onMapConfirm = (bbox: BBox) => {
    const mockLocation: GeocodingResult = {
      displayName: `Map Selection (${bbox.south.toFixed(2)}°, ${bbox.west.toFixed(2)}° → ${bbox.north.toFixed(2)}°, ${bbox.east.toFixed(2)}°)`,
      lat: (bbox.south + bbox.north) / 2,
      lon: (bbox.west + bbox.east) / 2,
      boundingBox: [bbox.south, bbox.north, bbox.west, bbox.east],
    };
    pickLocation(mockLocation);
    setIsMapOpen(false);
  };

  const onSearch = async () => {
    setHasSearched(true);
    const selectedOpt = SATELLITE_OPTIONS.find(o => o.value === selectedSatellite);
    const currentProvider = selectedOpt?.provider || 'usgs';

    if (currentProvider === 'aws') {
      await handleSearch({
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
        maxCloudCover,
        dataset: selectedOpt?.dataset || selectedSatellite,
        provider: currentProvider,
        collection: selectedOpt?.collection || '',
        sensor: selectedOpt?.sensor || 'landsat',
        satellite: selectedOpt?.sensor || 'landsat',
      });
    } else {
      await handleSearch({
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
        maxCloudCover,
        dataset: selectedSatellite,
        provider: currentProvider,
      });
    }
  };

  const searchParams = new URLSearchParams(window.location.search);
  const sessionId = searchParams.get("sessionId");
  const backUrl = sessionId ? `/session/${sessionId}` : "/";

  /* ── render ── */
  return (
    <div className="explorer-page">
      {/* ═══ Header ═══ */}
      <header style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 20px", height: 52, background: "#fff", borderBottom: `1px solid ${UI.border}`, flexShrink: 0 }}>
        <div className="flex items-center gap-3">
          <Link
            to={backUrl}
            style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 8, border: `1px solid ${UI.border}`, color: UI.textMid }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="sr-only">Back to Dashboard</span>
          </Link>
          <div className="flex items-center gap-2">
            <div style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 9, background: "#fff", border: `1px solid ${UI.border}` }}>
              <img
                src={APP_LOGO_SRC}
                alt="GriidAi Logo"
                style={{ width: 18, height: 18, objectFit: "contain" }}
              />
            </div>
            <div>
              <h1 style={{ fontWeight: 600, fontSize: 14, color: UI.textDark, letterSpacing: "-.2px", lineHeight: 1.2 }}>GriidAi</h1>
              <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 9, color: UI.textMuted, letterSpacing: ".6px", textTransform: "uppercase", marginTop: 2, lineHeight: 1.1 }}>Earth Explorer</p>
            </div>
          </div>
        </div>
        {totalHits > 0 && (
          <span className="explorer-badge">Showing {imageryResults.length} of {totalHits} scenes</span>
        )}
      </header>

      {/* ═══ Filter Bar ═══ */}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, rowGap: 8, padding: "10px 20px", background: "#fff", borderBottom: `1px solid ${UI.border}`, flexWrap: "wrap", flexShrink: 0 }}>


        {/* Location */}
        <div className="explorer-filter-group explorer-filter-group--location" ref={dropdownRef} style={{ flex: "1 1 300px", minWidth: 260, maxWidth: 420 }}>
          <FieldLabel icon={<MapPin size={9} />}>Location</FieldLabel>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <div style={{ position: "relative", display: "flex", alignItems: "center", flex: 1, width: "100%", background: UI.tealFaint, border: `1.5px solid ${UI.border}`, borderRadius: 9, overflow: "hidden" }}>
              <input
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                onKeyDown={onLocationKeyDown}
                placeholder="Search city or region…"
                style={{ flex: 1, border: "none", background: "transparent", padding: "7px 10px", fontSize: 12.5, color: UI.textDark, outline: "none", minWidth: 0 }}
              />
              {isGeocoding && <Loader2 size={14} className="explorer-spin" style={{ position: "absolute", right: 40, color: UI.tealMid }} />}
            </div>
            <button
              onClick={() => setIsMapOpen(true)}
              title="Select area on map"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: '32px', height: '32px', minWidth: '32px',
                border: 'none', borderRadius: '9px',
                background: `linear-gradient(135deg, ${UI.tealDark}, ${UI.tealMid})`,
                color: '#fff', cursor: 'pointer', transition: 'all 0.2s',
              }}
            >
              <MapIcon size={13} />
            </button>
          </div>

          {showDropdown && geocodingResults.length > 0 && (
            <div className="explorer-dropdown">
              {geocodingResults.map((r, i) => (
                <button key={i} className="explorer-dropdown-item" onClick={() => pickLocation(r)}>
                  <MapPin size={13} />
                  <span>{r.displayName}</span>
                </button>
              ))}
            </div>
          )}

          {selectedLocation && (
            <div className="explorer-selected-pill">
              <MapPin size={11} />
              <span>{selectedLocation.displayName.split(',').slice(0, 2).join(',')}</span>
              <button onClick={() => { handleSelectLocation(null as any); setLocationQuery(''); }}>
                <X size={11} />
              </button>
            </div>
          )}
        </div>

        {/* Dates */}
        <div style={{ width: 1, height: 34, background: UI.border, margin: "0 1px", alignSelf: "flex-end" }} />
        <DateField
          label="Start Date"
          value={startDate}
          onChange={(d) => {
            setStartDate(d);
            if (d > endDate) setEndDate(d);
          }}
          rangeStart={startDate}
          rangeEnd={endDate}
        />
        <DateField
          label="End Date"
          value={endDate}
          onChange={(d) => {
            setEndDate(d);
            if (d < startDate) setStartDate(d);
          }}
          rangeStart={startDate}
          rangeEnd={endDate}
        />
        <div style={{ width: 1, height: 34, background: UI.border, margin: "0 1px", alignSelf: "flex-end" }} />

        {/* Cloud Cover */}
        <div className="explorer-filter-group" style={{ flex: "0 0 170px" }}>
          <FieldLabel icon={<Cloud size={9} />}>Cloud ≤</FieldLabel>
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: UI.tealFaint, border: `1.5px solid ${UI.border}`, borderRadius: 9, padding: "0 10px", height: 32, width: "100%" }}>
            <Cloud size={12} />
            <input
              type="range"
              min={0}
              max={100}
              value={maxCloudCover}
              step={1}
              onChange={(e) => setMaxCloudCover(Number(e.target.value))}
              className="explorer-slider"
              style={{ minWidth: 72, background: `linear-gradient(to right, ${UI.tealMid} ${maxCloudCover}%, ${UI.border} ${maxCloudCover}%)` }}
            />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, fontWeight: 700, color: UI.tealDark, width: 34, textAlign: "right", flexShrink: 0 }}>{maxCloudCover}%</span>
          </div>
        </div>

        {/* Satellite Imagery */}
        <div className="explorer-filter-group" style={{ flex: "1 1 240px", minWidth: 220, maxWidth: 320 }} ref={satelliteDropdownRef}>
          <FieldLabel icon={<Satellite size={9} />}>Satellite Imagery</FieldLabel>
          <div style={{ position: "relative", width: "100%" }}>
            <button
              type="button"
              onClick={() => setShowSatelliteDropdown((o) => !o)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: UI.tealFaint,
                border: `1.5px solid ${showSatelliteDropdown ? UI.tealMid : UI.border}`,
                borderRadius: 9,
                padding: "0 10px",
                height: 32,
                width: "100%",
                fontSize: 12,
                color: UI.textDark,
                cursor: "pointer",
                boxShadow: showSatelliteDropdown ? `0 0 0 3px rgba(42,157,143,.10)` : "none",
              }}
            >
              <span style={{ flex: 1, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {SATELLITE_OPTIONS.find((d) => d.value === selectedSatellite)?.label || "Select satellite"}
              </span>
              <ChevronDown size={10} style={{ transform: showSatelliteDropdown ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .15s" }} />
            </button>

            {showSatelliteDropdown && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  left: 0,
                  right: 0,
                  background: "#fff",
                  border: `1px solid ${UI.border}`,
                  borderRadius: 10,
                  boxShadow: "0 10px 24px rgba(16, 24, 40, 0.14)",
                  overflow: "hidden",
                  zIndex: 200,
                  maxHeight: 230,
                  overflowY: "auto",
                }}
              >
                {SATELLITE_OPTIONS.map((d) => {
                  const isActive = d.value === selectedSatellite;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => {
                        setSelectedSatellite(d.value);
                        setShowSatelliteDropdown(false);
                      }}
                      style={{
                        width: "100%",
                        height: 36,
                        border: "none",
                        borderBottom: `1px solid ${UI.tealPale}`,
                        background: isActive ? UI.tealPale : "#fff",
                        color: isActive ? UI.tealDark : UI.textDark,
                        fontSize: 12.5,
                        fontWeight: isActive ? 600 : 500,
                        textAlign: "left",
                        padding: "0 12px",
                        cursor: "pointer",
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Search button */}
        <button className="explorer-search-btn" style={{ height: 32, minWidth: 92, padding: "0 12px", borderRadius: 9, marginLeft: 0, alignSelf: "flex-end", fontSize: 12.5, flexShrink: 0 }} onClick={onSearch} disabled={isSearching || !selectedLocation}>
          {isSearching ? <Loader2 size={13} className="explorer-spin" /> : <Search size={13} />}
          <span>{isSearching ? 'Searching…' : 'Search'}</span>
        </button>
      </div>

      {/* ═══ Error ═══ */}
      {error && (
        <div className="explorer-error">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      {/* ═══ Results Grid ═══ */}
      <div className="explorer-results">
        {!hasSearched && imageryResults.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "calc(100vh - 220px)", gap: 14 }}>
            <div className="ee-empty-icon-wrap">
              <div className="ee-empty-icon-ring" />
              <div className="ee-empty-icon-core">
                <img
                  src={APP_LOGO_SRC}
                  alt="GriidAi Logo"
                  style={{ width: 42, height: 42, objectFit: "contain" }}
                />
              </div>
            </div>
            <h2 style={{ fontSize: 17, fontWeight: 600, color: UI.textMid, letterSpacing: "-.3px", margin: 0 }}>Search for Satellite Imagery</h2>
            <p style={{ fontSize: 13, color: UI.textMuted, textAlign: "center", maxWidth: 320, lineHeight: 1.6, margin: 0 }}>
              Select a satellite imagery option, enter a location, set your filters, and hit search.
            </p>
          </div>
        )}

        {hasSearched && !isSearching && imageryResults.length === 0 && !error && (
          <div className="explorer-empty">
            <ImageIcon size={48} strokeWidth={1.2} />
            <h2>No Results Found</h2>
            <p>Try adjusting your filters or choosing a different location.</p>
          </div>
        )}

        {isSearching && (
          <div className="explorer-empty">
            <Loader2 size={48} className="explorer-spin" strokeWidth={1.5} />
            <h2>Searching…</h2>
            <p>This may take a few seconds.</p>
          </div>
        )}

        {imageryResults.length > 0 && (
          <div className="explorer-grid">
            {imageryResults.map((img, idx) => {
              const cardKey = `${img.entityId}-${idx}`;
              const isCardOpen = activeBandsCardIndex === idx;
              return (
              <div key={cardKey} className="explorer-card">
                <div className="explorer-card-img">
                  {img.browseUrl ? (
                    <img
                      src={img.browseUrl}
                      alt={img.displayId}
                      loading="lazy"
                      onError={(e) => {
                        // Hide broken image and show fallback
                        const target = e.currentTarget;
                        target.style.display = 'none';
                        const fallback = target.nextElementSibling as HTMLElement;
                        if (fallback) fallback.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <div className="explorer-card-noimg" style={{ display: img.browseUrl ? 'none' : 'flex' }}>
                    <ImageIcon size={28} />
                  </div>
                  <span className="explorer-card-cloud">
                    <Cloud size={11} /> {img.cloudCover.toFixed(1)}%
                  </span>
                  {/* Provider badge */}
                  <span style={{
                    position: 'absolute', top: '8px', left: '8px',
                    background: 'linear-gradient(135deg, #0d9488, #14b8a6)',
                    color: '#fff', fontSize: '10px', fontWeight: 700,
                    padding: '2px 8px', borderRadius: '6px',
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                  }}>
                    {img.provider === 'aws'
                      ? (img.sensor?.toUpperCase().includes('SENTINEL') ? 'Sentinel AWS' : 'Landsat AWS')
                      : 'Landsat'}
                  </span>
                </div>
                <div className="explorer-card-body">
                  <p className="explorer-card-id">{img.displayId}</p>
                  <div className="explorer-card-meta">
                    <span><Calendar size={11} /> {img.acquisitionDate}</span>
                    <span><Satellite size={11} /> {img.sensor}</span>
                  </div>
                  <div className="explorer-card-bounds">
                    N {img.spatialBounds.north.toFixed(2)}°,
                    S {img.spatialBounds.south.toFixed(2)}°,
                    E {img.spatialBounds.east.toFixed(2)}°,
                    W {img.spatialBounds.west.toFixed(2)}°
                  </div>
                  {/* Ingest Options Toggle */}
                  {img.provider === 'aws' && (
                    <div style={{ position: 'relative' }}>
                      <button
                        className="explorer-download-btn"
                        onClick={async () => {
                          if (isCardOpen) {
                            setActiveBandsCardIndex(null);
                          } else {
                            setActiveBandsCardIndex(idx);
                            setSelectedBands(new Set());
                            setIsFetchingBands(true);
                            setBandInfos([]);
                            try {
                              const isSentinel = img.sensor?.toUpperCase().includes('SENTINEL') || img.dataset?.includes('sentinel');
                              const result = isSentinel
                                ? await fetchAwsSentinelBands(img.entityId)
                                : await fetchAwsLandsatBands(img.entityId);
                              if (result.bands) {
                                setBandInfos(result.bands.map(b => ({
                                  name: b.name,
                                  fullName: b.fullName,
                                  resolution: b.resolution,
                                  nodePath: b.s3Key,   // s3Key used by ingest task (Requester Pays)
                                  size: b.size
                                })));
                              }
                            } catch (e) {
                              console.error(e);
                            } finally {
                              setIsFetchingBands(false);
                            }
                          }
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '6px',
                          width: '100%', marginTop: '8px', padding: '8px 12px',
                          border: 'none', borderRadius: '8px', cursor: 'pointer',
                          background: 'linear-gradient(135deg, #0d9488, #14b8a6)',
                          color: '#fff', fontSize: '12px', fontWeight: 600,
                          transition: 'all 0.2s',
                        }}
                      >
                        {isFetchingBands && isCardOpen
                          ? <Loader2 size={14} className="explorer-spin" />
                          : <ChevronDown size={14} style={{ transform: isCardOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                        }
                        <span>{isCardOpen ? 'Hide Ingest Options' : 'View Ingest Options'}</span>
                      </button>

                      {sessionId && isCardOpen && (
                        <div style={{
                          marginTop: '8px',
                          padding: '10px',
                          background: '#f8fafc',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          width: '100%',
                          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                        }}>
                          <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>Select files to ingest:</div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px', marginBottom: '12px' }}>
                            {isFetchingBands ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#64748b', padding: '4px' }}>
                                <Loader2 size={12} className="explorer-spin" /> Fetching available bands...
                              </div>
                            ) : bandInfos.map((b, i) => (
                              <label key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', cursor: 'pointer', background: '#fff', padding: '4px 6px', border: '1px solid #e2e8f0', borderRadius: '4px' }}>
                                <input
                                  type="checkbox"
                                  checked={selectedBands.has(b.nodePath)}
                                  onChange={(e) => {
                                    const next = new Set(selectedBands);
                                    if (e.target.checked) next.add(b.nodePath);
                                    else next.delete(b.nodePath);
                                    setSelectedBands(next);
                                  }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                                  <span style={{ fontWeight: 500, color: '#334155' }}>{b.name} <span style={{ color: '#64748b', fontWeight: 400 }}>({b.resolution})</span></span>
                                  {b.size > 0 && <span style={{ color: '#64748b' }}>{(b.size / 1024 / 1024).toFixed(1)} MB</span>}
                                </div>
                              </label>
                            ))}
                          </div>

                          <button
                            disabled={ingestingId === img.entityId || selectedBands.size === 0}
                            onClick={async () => {
                              setIngestingId(img.entityId);
                              setIngestErrorMap(prev => ({ ...prev, [img.entityId]: undefined }));
                              setIngestSuccessMap(prev => ({ ...prev, [img.entityId]: undefined }));
                              try {
                                const bandsPayload = Array.from(selectedBands).map(path => {
                                  if (path === 'full') return { nodePath: 'full', bandName: 'Full Product' };
                                  const bandInfo = bandInfos.find(b => b.nodePath === path);
                                  return { nodePath: path, bandName: `${img.displayId} - ${bandInfo?.name || 'Band'}` };
                                });

                                const res = await ingestImagery({
                                  sessionId: sessionId!,
                                  productId: img.entityId,
                                  productName: img.displayId,
                                  dataset: img.dataset,
                                  provider: img.provider,
                                  mode: 'batch',
                                  bands: bandsPayload,
                                });
                                queryClient.invalidateQueries({ queryKey: queryKeys.catalogFiles(sessionId!) });
                                queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId!) });
                                // Start polling for progress on submitted assets
                                const ids = res.asset_ids || (res.asset_id ? [res.asset_id] : []);
                                if (ids.length > 0) {
                                  setIngestProgressMap(prev => ({
                                    ...prev,
                                    [img.entityId]: {
                                      assetIds: ids,
                                      statuses: Object.fromEntries(ids.map(id => [id, { asset_id: id, ingest_status: 'Starting...', asset_status: 'pending_ingest', progress: 5 }])),
                                    },
                                  }));
                                }
                                setIngestSuccessMap(prev => ({ ...prev, [img.entityId]: res.message }));
                                setActiveBandsCardIndex(null);
                              } catch (e: any) {
                                setIngestErrorMap(prev => ({ ...prev, [img.entityId]: e?.response?.data?.detail || e.message }));
                              } finally {
                                setIngestingId(null);
                              }
                            }}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                              width: '100%', padding: '8px 12px',
                              border: 'none', borderRadius: '6px', cursor: selectedBands.size > 0 ? 'pointer' : 'not-allowed',
                              background: selectedBands.size > 0 ? 'linear-gradient(135deg, #0d9488, #14b8a6)' : '#cbd5e1',
                              color: '#fff', fontSize: '12px', fontWeight: 600,
                              transition: 'all 0.2s', opacity: ingestingId === img.entityId ? 0.7 : 1,
                            }}
                          >
                            {ingestingId === img.entityId
                              ? <Loader2 size={14} className="explorer-spin" />
                              : <Upload size={14} />}
                            <span>{ingestingId === img.entityId ? 'Sending Batch…' : `Use in GriidAi (${selectedBands.size} selected)`}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ══ Use in GriidAi UI ══ */}
                  {sessionId && (
                    <>
                      {img.provider === 'aws' ? null : (
                        /* USGS: ingest full product directly (USGS does not have bands currently in our system) */
                        <button
                          disabled={ingestingId === img.entityId}
                          onClick={async () => {
                            setIngestingId(img.entityId);
                            setIngestErrorMap(prev => ({ ...prev, [img.entityId]: undefined }));
                            setIngestSuccessMap(prev => ({ ...prev, [img.entityId]: undefined }));
                            try {
                              const res = await ingestImagery({
                                sessionId: sessionId!,
                                productId: img.entityId,
                                productName: img.displayId,
                                dataset: img.dataset,
                                provider: img.provider,
                                mode: 'full',
                              });
                              queryClient.invalidateQueries({ queryKey: queryKeys.catalogFiles(sessionId!) });
                              queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId!) });
                              setIngestSuccessMap(prev => ({ ...prev, [img.entityId]: res.message }));
                            } catch (e: any) {
                              setIngestErrorMap(prev => ({ ...prev, [img.entityId]: e?.response?.data?.detail || e.message }));
                            } finally {
                              setIngestingId(null);
                            }
                          }}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '6px',
                            width: '100%', marginTop: '6px', padding: '8px 12px',
                            border: 'none', borderRadius: '8px', cursor: 'pointer',
                            background: 'linear-gradient(135deg, #0d9488, #14b8a6)',
                            color: '#fff', fontSize: '12px', fontWeight: 600,
                            transition: 'all 0.2s', opacity: ingestingId === img.entityId ? 0.7 : 1,
                          }}
                        >
                          {ingestingId === img.entityId
                            ? <Loader2 size={14} className="explorer-spin" />
                            : <Upload size={14} />}
                          <span>{ingestingId === img.entityId ? 'Sending…' : 'Use in GriidAi'}</span>
                        </button>
                      )}

                      {/* ── Live Ingest Progress Bar ── */}
                      {ingestProgressMap[img.entityId] && (() => {
                        const tracker = ingestProgressMap[img.entityId];
                        const allStatuses = Object.values(tracker.statuses);
                        const avgProgress = allStatuses.length > 0
                          ? Math.round(allStatuses.reduce((sum, s) => sum + s.progress, 0) / allStatuses.length)
                          : 0;
                        const latestStatus = allStatuses.length > 0
                          ? allStatuses.reduce((a, b) => a.progress <= b.progress ? a : b).ingest_status
                          : 'Starting...';
                        const isDone = avgProgress >= 100;
                        const isFailed = allStatuses.some(s => s.asset_status === 'failed');

                        return (
                          <div style={{
                            marginTop: '8px', padding: '10px 12px',
                            background: isFailed ? '#fef2f2' : isDone ? '#f0fdf4' : '#f0f9ff',
                            borderRadius: '8px',
                            border: `1px solid ${isFailed ? '#fecaca' : isDone ? '#bbf7d0' : '#bae6fd'}`,
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                              <span style={{
                                fontSize: '11px', fontWeight: 600,
                                color: isFailed ? '#dc2626' : isDone ? '#16a34a' : '#0369a1',
                              }}>
                                {isFailed ? '❌ Failed' : isDone ? '✅ Complete' : `⏳ ${latestStatus}`}
                              </span>
                              <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748b' }}>
                                {avgProgress}%
                              </span>
                            </div>
                            <div style={{
                              width: '100%', height: '6px',
                              background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden',
                            }}>
                              <div style={{
                                width: `${avgProgress}%`,
                                height: '100%',
                                borderRadius: '3px',
                                background: isFailed
                                  ? 'linear-gradient(90deg, #ef4444, #dc2626)'
                                  : isDone
                                    ? 'linear-gradient(90deg, #22c55e, #16a34a)'
                                    : 'linear-gradient(90deg, #0ea5e9, #0284c7)',
                                transition: 'width 0.5s ease-in-out',
                              }} />
                            </div>
                            {allStatuses.length > 1 && (
                              <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                                {allStatuses.filter(s => s.progress >= 100).length}/{allStatuses.length} bands complete
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {ingestSuccessMap[img.entityId] && ingestingId !== img.entityId && !ingestProgressMap[img.entityId] && (
                        <p style={{ color: '#16a34a', fontSize: '11px', marginTop: '8px', fontWeight: 500 }}>✅ {ingestSuccessMap[img.entityId]}</p>
                      )}
                      {ingestErrorMap[img.entityId] && ingestingId !== img.entityId && (
                        <p style={{ color: '#ef4444', fontSize: '11px', marginTop: '8px' }}>❌ {ingestErrorMap[img.entityId]}</p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )})}
          </div>
        )}

        {hasSearched && imageryResults.length > 0 && imageryResults.length < totalHits && (
          <div className="explorer-load-more" style={{ display: 'flex', justifyContent: 'center', padding: '24px 0 48px' }}>
            <button
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="explorer-search-btn"
              style={{ padding: '10px 24px', borderRadius: '999px' }}
            >
              {isLoadingMore ? <Loader2 size={16} className="explorer-spin" /> : <ChevronDown size={16} />}
              <span>{isLoadingMore ? 'Loading More…' : `Load More (${totalHits - imageryResults.length} remaining)`}</span>
            </button>
          </div>
        )}
      </div>

      {/* ═══ Map Selector Modal ═══ */}
      {isMapOpen && (
        <Suspense fallback={<div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader2 size={32} className="explorer-spin" color="#fff" /></div>}>
          <MapSelector
            onConfirm={onMapConfirm}
            onClose={() => setIsMapOpen(false)}
            initialBounds={selectedLocation ? {
              south: selectedLocation.boundingBox[0],
              north: selectedLocation.boundingBox[1],
              west: selectedLocation.boundingBox[2],
              east: selectedLocation.boundingBox[3],
            } : null}
          />
        </Suspense>
      )}
    </div>
  );
}
