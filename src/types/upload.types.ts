export interface UploadPanelProps {
  onClose: () => void;
}

export type UploadPhase =
  | "idle"
  | "preparing"
  | "uploading"
  | "processing"
  | "action_required"
  | "done"
  | "failed"
  | "canceled"
  | "partial_success";

/**
 * Local-only phase: what the client knows about the upload session.
 * We now consolidate all phases into the Redux store to act as the single source of truth.
 */
export type LocalPhase = UploadPhase;

export type FileUploadStatus =
  | "pending"
  | "uploading"
  | "processing"
  | "action_required"
  | "completed"
  | "failed"
  | "cancelled"
  | "skipped";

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
  localPhase: LocalPhase;
  assetIds: string[]; // Asset IDs known after /uploads/init — drives server-derived phase
  uploadPct: number;
  processingPct: number; // Added: 0-100 for background tasks
  processingTasks: string[]; // Changed from number[] to string[] (Task UUIDs)
  taskProgresses: Record<string, number>; // Changed from number to string key
  taskStatuses: Record<string, string>; // Changed from number to string key
  taskMeta?: Record<string, {
    assetId?: string;
    name?: string;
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
