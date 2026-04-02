/**
 * Centralized query key factory.
 * Use these instead of inline string arrays to prevent silent cache mismatches.
 */
export const queryKeys = {
  // Files
  allFiles: (sessionId: string) =>
    ["allFiles", sessionId] as const,
  catalogFiles: (sessionId: string) =>
    ["catalogFiles", sessionId] as const,
  // Backward-compatible alias while older call sites are being cleaned up.
  allFilesWithAction: (sessionId: string) =>
    ["catalogFiles", sessionId] as const,

  // Storage
  storageUsage: () => ["storageUsage"] as const,

  // Sessions
  sessions: () => ["sessions"] as const,
  agentMessages: (sessionId: string) =>
    ["agent-messages", sessionId] as const,

  // Map / visualization
  thematicMaps: (sessionId: string) =>
    ["thematicMaps", sessionId] as const,
  raster: (assetId: string, sessionId: string) =>
    ["raster", assetId, sessionId] as const,
  tableRows: (sessionId: string) =>
    ["tableRows", sessionId] as const,

  // CRS picker
  crsSearch: (query: string) => ["crs-search", query] as const,
};
