import api from "../axios/Axios";

export interface ImageryIngestBandItem {
  nodePath: string;
  bandName?: string;
}

export interface ImageryIngestParams {
  sessionId: string;
  productId: string;
  productName: string;
  dataset: string;
  provider: string;
  mode: "full" | "band" | "batch";
  nodePath?: string;
  bandName?: string;
  bands?: ImageryIngestBandItem[];
}

export interface ImageryIngestResult {
  asset_id?: string;
  asset_ids?: string[];
  status: string;
  message: string;
}

/**
 * Send an Earth Explorer imagery product to the backend for download,
 * COG conversion, and registration as an Asset in the user's session.
 */
export async function ingestImagery(
  params: ImageryIngestParams
): Promise<ImageryIngestResult> {
  const { data } = await api.post<ImageryIngestResult>("/imagery/ingest", {
    session_id: params.sessionId,
    product_id: params.productId,
    product_name: params.productName,
    dataset: params.dataset,
    provider: params.provider,
    mode: params.mode,
    node_path: params.nodePath,
    band_name: params.bandName,
    bands: params.bands ? params.bands.map(b => ({
      node_path: b.nodePath,
      band_name: b.bandName
    })) : undefined,
  });
  return data;
}

export interface IngestStatusResult {
  asset_id: string;
  ingest_status: string;
  asset_status: string;
  progress: number;
}

/**
 * Poll the ingest status of an asset. Returns progress (0-100) and
 * human-readable status message for the UI progress bar.
 */
export async function pollIngestStatus(
  assetId: string
): Promise<IngestStatusResult> {
  const { data } = await api.get<IngestStatusResult>(
    `/imagery/ingest/status/${assetId}`
  );
  return data;
}
