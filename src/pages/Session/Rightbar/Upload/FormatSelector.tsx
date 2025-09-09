import React from 'react';
import { type FormatSelectorProps } from '../../../../types/upload.types';

export const FormatSelector: React.FC<FormatSelectorProps> = ({
    selectedFormat,
    onFormatChange,
    supportedFormats,
}) => {
    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        onFormatChange(e.target.value);
    };

    return (
        <div>
            <label className="block text-sm font-medium mb-1">
                Select Primary Format
            </label>
            <select
                value={selectedFormat}
                onChange={handleChange}
                className="w-full mb-4 border px-3 py-2 rounded"
            >
                <option value="" disabled>
                    Select a format
                </option>
                {Object.keys(supportedFormats).map((format) => (
                    <option key={format} value={format}>
                        {format}
                    </option>
                ))}
            </select>
        </div>
    );
};