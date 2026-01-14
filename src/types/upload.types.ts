export interface UploadPanelProps {
  onClose: () => void;
}

export type UploadPhase =
  | "idle"
  | "uploading"
  | "processing"
  | "done"
  | "failed"
  | "canceled";

export interface PersistedUploadState {
  phase: UploadPhase;
  uploadPct: number;
  selectedFormat: string | null;
  primaryExt: string | null;
  completedGroups: string[];
  completedGroupNames: Record<string, string[]>;
  uploadMs: number | null;
  totalMs: number | null;
}

export interface FormatConfig {
  primaryExt: string;
  required: string[];
  optional?: string[];
  alternatePrimaryExts?: string[];
  isDirectory?: boolean;
  active?: boolean;
}

export interface UploadProgressProps {
  uploadPct: number;
  phase: UploadPhase;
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
