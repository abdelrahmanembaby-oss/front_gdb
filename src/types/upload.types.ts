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
  error?: string;
  isWeighted?: boolean; // Track if file uses 70/30 weighted progress
}

export interface PersistedUploadState {
  phase: UploadPhase;
  uploadPct: number;
  processingPct: number; // Added: 0-100 for background tasks
  processingTasks: number[]; // Added: Task IDs from backend
  isResuming: boolean; // Added: Flag for resume feedback
  selectedFormat: string | null;
  primaryExt: string | null;
  completedGroups: string[];
  completedGroupNames: Record<string, string[]>;
  uploadMs: number | null;
  totalMs: number | null;
  fileProgresses: FileProgress[]; // Per-file progress tracking
  failedFiles?: string[]; // Filenames that failed (for partial_success retry)
  toastNotified?: boolean; // Track if completion toast was already shown (prevent duplicate on refresh)
  lastUpdated?: number; // Timestamp for auto-cleanup of stale sessions
}

export interface FormatConfig {
  label: string;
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
