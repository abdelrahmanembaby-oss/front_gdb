import React from "react";
import { type FileListProps } from "../../../../types/upload.types";

export const FileList: React.FC<FileListProps> = ({ files, missingExts }) => {
    if (files.length === 0) return null;

    return (
        <div>
            <ul className="text-sm list-disc pl-5 mt-2 text-gray-800">
                {files.map((file, idx) => (
                    <li key={idx}>📄 {file.name}</li>
                ))}
            </ul>

            {missingExts.length > 0 && (
                <p className="mt-2 text-sm text-red-600">
                    ⚠️ Missing: {missingExts.join(", ")}
                </p>
            )}
        </div>
    );
};
