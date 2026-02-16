export interface UploadPanelProps {
  onClose: () => void;
}

export type UploadPhase =
  | "idle"
  | "uploading"
  | "processing"
  | "done"
  | "failed"
  | "canceled"
  | "partial_success"; // Some files succeeded, some failed - user can retry

export type FileUploadStatus = "pending" | "uploading" | "processing" | "completed" | "failed" | "cancelled" | "skipped";

export interface FileProgress {
  filename: string;
  size: number;
  loaded: number;
  status: FileUploadStatus;
  uploadId?: string; // Added: For server-side cancellation after refresh
  assetId?: string; // Added: Asset ID for task tracking (replaces filename-based lookup)
  isResumed?: boolean; // Added: To accurately show "Resuming" UI without flicker
  error?: string;
  isWeighted?: boolean; // Track if file uses 70/30 weighted progress
  role?: string; // File role: "primary", "sidecar", or specific extension for shapefiles
}

export interface PersistedUploadState {
  phase: UploadPhase;
  uploadPct: number;
  processingPct: number; // Added: 0-100 for background tasks
  processingTasks: number[]; // Added: Task IDs from backend
  taskProgresses: Record<number, number>; // Task ID -> progress percentage (moved from Map)
  taskStatuses: Record<number, string>; // Task ID -> status (SUCCESS, FAILURE, etc)
  selectedFormat: string | null;
  primaryExt: string | null;
  fileProgresses: FileProgress[]; // Per-file progress tracking
  startTime: number | null; // Added: Timestamp when upload started
  duration: number | null; // Added: Final duration in milliseconds
}

export interface FormatConfig {
  label: string;
  kind?: string;
  primaryExt: string;
  required: string[];
  optional?: string[];
  alternatePrimaryExts?: string[];
  isDirectory?: boolean;
  active?: boolean;
}

export interface UploadProgressProps {
  uploadPct: number;
  processingPct: number; // Added: 0-100 for background tasks
  phase: UploadPhase;
  fileProgresses?: FileProgress[];
}

export interface FileListProps {
  files: File[];
  missingExts: string[];
}

export interface UploadResultsProps {
  phase: UploadPhase;
  completeGroups: string[];
  incompleteGroups: string[];
  uploadDurationMs: number | null;
}

export interface FormatSelectorProps {
  selectedFormat: string;
  onFormatChange: (format: string) => void;
  supportedFormats: Record<string, FormatConfig>;
}

export interface FileInputProps {
  selectedFormat: string;
  supportedFormats: Record<string, FormatConfig>;
  onFileChange: (files: File[]) => void;
}
