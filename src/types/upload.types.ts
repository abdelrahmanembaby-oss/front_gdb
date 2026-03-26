export interface UploadPanelProps {
  onClose: () => void;
}

export type UploadPhase =
  | "idle"
  | "preparing"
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
  file_format?: string; // File format: "geoparquet", "cog", etc.
}

export interface UploadSessionState {
  phase: UploadPhase;
  uploadPct: number;
  processingPct: number; // Added: 0-100 for background tasks
  processingTasks: string[]; // Changed from number[] to string[] (Task UUIDs)
  taskProgresses: Record<string, number>; // Changed from number to string key
  taskStatuses: Record<string, string>; // Changed from number to string key
  taskMeta?: Record<string, {
    assetId?: string;
    name?: string;
    suggestedStatus?: string | null;
    alreadyOptimized?: boolean | null;
  }>;
  selectedFormat: string | null;
  primaryExt: string | null;
  fileProgresses: FileProgress[]; // Per-file progress tracking
  startTime: number | null; // Added: Timestamp when upload started
  duration: number | null; // Added: Final duration in milliseconds
  errorCode?: string | null; // e.g. "STORAGE_QUOTA_EXCEEDED"
  errorMessage?: string | null;
  errorDetails?: any | null;
}

export interface FormatConfig {
  label: string;
  kind?: string;
  primaryExt: string;
  required: string[];
  optional?: string[];
  compound?: string[];           // appended to full filename (e.g. ".aux.xml" for GeoTIFF)
  alternatePrimaryExts?: string[];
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
