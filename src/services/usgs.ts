import api from '../axios/Axios';
import type { SearchFilters, USGSSearchResponse } from '@/types/imagery';

export async function searchImagery(filters: SearchFilters): Promise<USGSSearchResponse> {
  const res = await api.post('/imagery/search', filters);
  return res.data;
}

export interface DownloadItem {
  url: string;
  productName: string;
  filesize?: number;
  headers?: Record<string, string>;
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

export interface AwsBandInfo {
  name: string;
  fullName: string;
  resolution: string;
  s3Key: string;   // used by backend proxy: GET /imagery/s3/download?s3_key=...
  size: number;
}

export interface AwsBandsResponse {
  sceneId: string;
  productId: string;
  bands: AwsBandInfo[];
}

export async function fetchAwsLandsatBands(sceneId: string): Promise<AwsBandsResponse> {
  const res = await api.get(`/imagery/aws/bands/${sceneId}`);
  return res.data;
}

export async function fetchAwsSentinelBands(sceneId: string): Promise<AwsBandsResponse> {
  const res = await api.get(`/imagery/aws/sentinel-bands/${sceneId}`);
  return res.data;
}
