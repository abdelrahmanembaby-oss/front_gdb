import React from "react";
import { type FileInputProps } from "../../../../types/upload.types";
import { getAcceptedFileTypes } from "../../../../utils/uploadUtils";

export const FileInput: React.FC<FileInputProps> = ({
  selectedFormat,
  supportedFormats,
  onFileChange,
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    onFileChange(selected);
  };

  if (!selectedFormat) return null;

  const config = supportedFormats[selectedFormat];
  const requiredFiles = [config.primaryExt, ...config.required];

  const isZarr = config.primaryExt?.toLowerCase() === ".zarr";

  return (
    <div>
      {!isZarr && (
        <p className="text-sm text-gray-700 mb-2">
          Required files: <strong>{requiredFiles.join(", ")}</strong>
        </p>
      )}

      {isZarr && (
        <p className="text-sm text-gray-700 mb-2">
          Select a <strong>.zarr</strong> folder (directory upload)
        </p>
      )}

      {!isZarr && (
        <input
          type="file"
          multiple
          onChange={handleChange}
          accept={getAcceptedFileTypes(selectedFormat, supportedFormats)}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-black file:text-white hover:file:bg-gray-800"
        />
      )}

      {isZarr && (
        <input
          type="file"
          multiple
          // @ts-expect-error Non-standard but supported in Chromium/Edge/Safari
          webkitdirectory="true"
          onChange={handleChange}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-black file:text-white hover:file:bg-gray-800"
        />
      )}
    </div>
  );
};
