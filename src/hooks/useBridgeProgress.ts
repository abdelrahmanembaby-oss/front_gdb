import { useMemo } from "react";
import type { FileProgress } from "../types/upload.types";
import { deriveDatasetLabel } from "../utils/uploadUtils";
import { getFileDisplayPct } from "../utils/uploadProgress";

export type AssetGroup = {
  assetId: string;
  label: string;
  files: FileProgress[];
  loaded: number;
  size: number;
  status: FileProgress["status"];
  displayPct: number;
};

const statusRank: Record<FileProgress["status"], number> = {
  failed: 8,
  action_required: 7,
  cancelled: 6,
  processing: 5,
  uploading: 4,
  pending: 3,
  completed: 2,
  skipped: 1,
};

const buildAssetGroupsRaw = (fileProgresses: FileProgress[]): Omit<AssetGroup, "displayPct">[] => {
  const grouped = new Map<string, FileProgress[]>();

  fileProgresses.forEach((file) => {
    const key = file.assetId || `file:${file.filename}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(file);
  });

  return Array.from(grouped.entries()).map(([assetId, files]) => {
    const lead = files.find((f) => f.isPrimary) || files[0];
    const loaded = files.reduce((sum, f) => sum + f.loaded, 0);
    const size = files.reduce((sum, f) => sum + f.size, 0);
    const status = files.reduce((current, file) => {
      return statusRank[file.status] > statusRank[current] ? file.status : current;
    }, files[0]?.status || "pending");

    return {
      assetId,
      label: deriveDatasetLabel(lead),
      files,
      loaded,
      size,
      status,
    };
  });
};

export function useBridgeProgress({
  fileProgresses,
  taskMeta,
  taskProgresses,
  taskStatuses,
}: {
  fileProgresses: FileProgress[];
  taskMeta: Record<string, { assetId?: string; name?: string }>;
  taskProgresses: Record<string, number>;
  taskStatuses: Record<string, string>;
  isProcessing: boolean;
}): { displayedAssetGroups: AssetGroup[]; displayPctByFile: Record<string, number> } {
  const assetGroupsRaw = useMemo(() => buildAssetGroupsRaw(fileProgresses), [fileProgresses]);

  // Best task progress per asset across all preprocess_asset tasks
  const taskProgressByAsset = useMemo(() => {
    const result: Record<string, number> = {};
    Object.entries(taskMeta).forEach(([taskId, meta]) => {
      if (meta?.name !== "preprocess_asset" || !meta.assetId) return;
      const status = taskStatuses[taskId];
      const progress = status === "SUCCESS" ? 100 : (taskProgresses[taskId] ?? 0);
      if ((result[meta.assetId] ?? -1) < progress) result[meta.assetId] = progress;
    });
    return result;
  }, [taskMeta, taskProgresses, taskStatuses]);

  const displayPctByFile = useMemo(() => {
    const result: Record<string, number> = {};
    fileProgresses.forEach((file) => {
      const taskProgress = file.assetId != null ? (taskProgressByAsset[file.assetId] ?? null) : null;
      const key = file.assetId ? `${file.assetId}:${file.filename}` : file.filename;
      result[key] = getFileDisplayPct(file, taskProgress);
    });
    return result;
  }, [fileProgresses, taskProgressByAsset]);

  const displayedAssetGroups: AssetGroup[] = useMemo(() => {
    return assetGroupsRaw.map((group) => {
      const primaryFile = group.files.find((f) => f.isPrimary) || group.files[0];
      const taskProgress = taskProgressByAsset[group.assetId] ?? null;
      const displayPct = primaryFile ? getFileDisplayPct(primaryFile, taskProgress) : 0;
      return { ...group, displayPct };
    });
  }, [assetGroupsRaw, taskProgressByAsset]);

  return { displayedAssetGroups, displayPctByFile };
}
