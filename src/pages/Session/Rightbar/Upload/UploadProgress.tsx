import React from 'react';
import type { UploadProgressProps } from '../../../../types/upload.types';

export const UploadProgress: React.FC<UploadProgressProps> = ({
    uploadPct,
    phase,
}) => {
    const showProgressBar = phase === "uploading" && uploadPct > 0 && uploadPct < 100;

    if (!showProgressBar) return null;

    return (
        <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-gray-600">
                <span>Upload</span>
                <span>{uploadPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
                <div
                    className="h-full bg-blue-500 transition-[width]"
                    style={{ width: `${uploadPct}%` }}
                />
            </div>
        </div>
    );
};