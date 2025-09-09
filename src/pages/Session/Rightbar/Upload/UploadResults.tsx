import React from "react";
import { type UploadResultsProps } from "../../../../types/upload.types";
import { formatMs } from "../../../../utils/uploadUtils";

export const UploadResults: React.FC<UploadResultsProps> = ({
    phase,
    completeGroups,
    incompleteGroups,
    uploadDurationMs,
}) => {
    if (phase === "done" && completeGroups.length > 0) {
        return (
            <div className="mt-3 text-sm">
                <p className="font-medium text-green-700">✅ Upload complete:</p>
                <ul className="list-disc list-inside text-green-700">
                    {completeGroups.map((group, idx) => (
                        <li key={idx}>{group}</li>
                    ))}
                </ul>
                {uploadDurationMs !== null && (
                    <p className="mt-2 text-gray-600">
                        ⏱️ <span className="font-medium">Total time:</span>{" "}
                        <span className="font-medium">{formatMs(uploadDurationMs)}</span>
                    </p>
                )}
            </div>
        );
    }

    if (phase === "failed") {
        return (
            <div className="mt-3 text-sm">
                <p className="font-medium text-red-700">❌ Upload failed</p>
                {incompleteGroups.length > 0 && (
                    <ul className="list-disc list-inside text-red-700">
                        {incompleteGroups.map((group, idx) => (
                            <li key={idx}>{group}</li>
                        ))}
                    </ul>
                )}
            </div>
        );
    }

    return null;
};
