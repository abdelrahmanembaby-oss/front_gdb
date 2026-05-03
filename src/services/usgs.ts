import api from '../axios/axios';
import type { SearchFilters, USGSSearchResponse } from '@/types/imagery';

export async function searchImagery(filters: SearchFilters): Promise<USGSSearchResponse> {
  const res = await api.post('/imagery/search', filters);
  return res.data;
}

export interface DownloadItem {
  url: string;
  productName: string;
  filesize?: number;
  headers?: Record<string, string>;   // auth headers for Copernicus
}

export interface DownloadResponse {
  downloads: DownloadItem[];
  error?: string;
}

export async function downloadScene(
  entityId: string,
  dataset: string,
  provider: string = 'usgs',
): Promise<DownloadResponse> {
  const res = await api.post('/imagery/download', { entityId, dataset, provider });
  return res.data;
}

export interface CopernicusBandInfo {
  name: string;
  fullName: string;
  resolution: string;
  nodePath: string;
  size: number;
}

export interface CopernicusBandsResponse {
  productId: string;
  productName: string;
  bands: CopernicusBandInfo[];
  error?: string;
}

export async function fetchCopernicusBands(productId: string): Promise<CopernicusBandsResponse> {
  const res = await api.get(`/imagery/copernicus/bands/${productId}`);
  return res.data;
}

export interface GcsBandInfo {
  name: string;
  fullName: string;
  resolution: string;
  downloadUrl: string;
  size: number;
  gcsPath: string;
}

export interface GcsBandsResponse {
  sceneId: string;
  productId: string;
  baseUrl: string;
  bands: GcsBandInfo[];
}

export async function fetchGcsLandsatBands(sceneId: string): Promise<GcsBandsResponse> {
  const res = await api.get(`/imagery/gcs/bands/${sceneId}`);
  return res.data;
}
