export interface UploadModalProps {
    sessionId: string;
    onFilesUploaded: () => void;
    onClose: () => void;
    existingFilenames: string[];
    onDuplicateDetected: (message: string, onContinue: () => void) => void;
    setIsUploading: React.Dispatch<React.SetStateAction<boolean>>;
}

export type UploadPhase = "idle" | "uploading" | "processing" | "done" | "failed";

export interface PersistedUploadState {
    phase: UploadPhase;
    uploadPct: number;
    selectedFormat: string | null;
    primaryExt: string | null;
    completedGroups: string[];
    uploadMs: number | null;
    totalMs: number | null;
}

export interface FormatConfig {
    primaryExt: string;
    required: string[];
    optional?: string[];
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