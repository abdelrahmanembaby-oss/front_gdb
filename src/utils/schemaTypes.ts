const FRIENDLY_SCHEMA_TYPE_LABELS: Record<string, string> = {
  BOOLEAN: "True/False",
  TINYINT: "Integer",
  SMALLINT: "Integer",
  INTEGER: "Integer",
  BIGINT: "Integer",
  UTINYINT: "Integer",
  USMALLINT: "Integer",
  UINTEGER: "Integer",
  UBIGINT: "Integer",
  HUGEINT: "Integer",
  UHUGEINT: "Integer",
  REAL: "Decimal Number",
  DOUBLE: "Decimal Number",
  DECIMAL: "Decimal Number",
  VARCHAR: "Text",
  BLOB: "Binary",
  DATE: "Date",
  TIME: "Time",
  TIMESTAMP: "Date & Time",
  INTERVAL: "Duration",
  GEOMETRY: "Geometry",
  OBJECT: "JSON/Object",
  JSON: "JSON/Object",
};

function normalizeSchemaType(type?: string | null): string {
  return (type || "").trim().toUpperCase();
}

export function getFriendlySchemaTypeLabel(type?: string | null): string {
  const normalized = normalizeSchemaType(type);
  if (!normalized) return "Unknown";

  if (normalized.startsWith("STRUCT")) return "Struct/Object";
  if (normalized.startsWith("LIST")) return "List";
  if (normalized.startsWith("MAP")) return "Map";
  if (normalized.startsWith("UNION")) return "Union";

  return FRIENDLY_SCHEMA_TYPE_LABELS[normalized] || normalized;
}
