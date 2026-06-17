import type { SessionFile } from "@/types/session.types";

export const CATALOG_FILE_DRAG_MIME = "application/x-griidai-catalog-file";

export type CatalogFileReferencePayload = {
  asset_id: string;
  name: string;
  display_name?: string;
  kind?: string;
  file_format?: string;
};

export const getCatalogFileLabel = (
  file: Pick<SessionFile, "name" | "display_name">
) => file.display_name || file.name;

export const isCatalogSystemMetadataFile = (file: Pick<SessionFile, "name" | "display_name" | "metadata">) => {
  const metadata = file.metadata || {};
  const sourceName = String(
    metadata.source_layer_name || getCatalogFileLabel(file) || ""
  );

  return (
    metadata.gdb_item_type === "system_table" ||
    metadata.processing_error_code === "filegdb_internal_metadata" ||
    (metadata.processing_capability === "metadata_only" &&
      sourceName.toUpperCase().startsWith("GDB_"))
  );
};

export const isCatalogFileReferenceable = (
  file: Pick<SessionFile, "name" | "display_name" | "metadata" | "status">
) => {
  const metadata = file.metadata || {};
  const isMetadataOnly = metadata.processing_capability === "metadata_only";
  const isProcessing = ["processing", "pending_ingest", "scouting"].includes(file.status || "");

  return !isMetadataOnly && !isProcessing && !isCatalogSystemMetadataFile(file);
};

export const buildCatalogFileReference = (name: string) => `file:${name}`;

export const serializeCatalogFileReferencePayload = (file: SessionFile) =>
  JSON.stringify({
    asset_id: file.asset_id,
    name: file.name,
    display_name: file.display_name,
    kind: file.kind,
    file_format: file.file_format,
  } satisfies CatalogFileReferencePayload);

export const parseCatalogFileReferencePayload = (
  value: string
): CatalogFileReferencePayload | null => {
  try {
    const parsed = JSON.parse(value) as CatalogFileReferencePayload;
    if (!parsed || !parsed.asset_id || !parsed.name) return null;
    return parsed;
  } catch {
    return null;
  }
};
