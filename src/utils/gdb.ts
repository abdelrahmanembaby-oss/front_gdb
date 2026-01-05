const GDB_LAYER_MARKER = "::";
const LEGACY_GDB_MARKER = ".gdb::";

export const encodeGdbLayerName = (gdbPath: string, layer: string): string =>
  `${gdbPath}${GDB_LAYER_MARKER}${layer}`;

export const parseGdbLayerName = (
  name: string
): { gdbPath: string; layer: string } | null => {
  const markerIndex = name.indexOf(GDB_LAYER_MARKER);
  const legacyIndex = name.indexOf(LEGACY_GDB_MARKER);
  const indexToUse =
    markerIndex !== -1 ? markerIndex : legacyIndex !== -1 ? legacyIndex : -1;
  const markerLength =
    markerIndex !== -1 ? GDB_LAYER_MARKER.length : LEGACY_GDB_MARKER.length;

  if (indexToUse === -1) return null;
  const gdbPath = name.slice(0, indexToUse);
  const layer = name.slice(indexToUse + markerLength);
  if (!gdbPath || !layer) return null;
  if (!gdbPath.toLowerCase().endsWith(".gdb")) return null;
  return { gdbPath, layer };
};

export const isGdbLayerName = (name: string): boolean =>
  parseGdbLayerName(name) !== null;
