import React, { useRef } from "react";
import { FiUpload, FiFolder } from "react-icons/fi";
import { type FileInputProps } from "../../../../types/upload.types";
import { getAcceptedFileTypes } from "../../../../utils/uploadUtils";

export const FileInput: React.FC<FileInputProps> = ({
  selectedFormat,
  supportedFormats,
  onFileChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    onFileChange(selected);
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  if (!selectedFormat) return null;

  const config = supportedFormats[selectedFormat];
  const primaryExts = [config.primaryExt, ...(config.alternatePrimaryExts || [])];
  const primaryLabel = primaryExts.length > 1 ? primaryExts.join(" or ") : primaryExts[0];
  const requiredFiles = primaryLabel ? [primaryLabel, ...config.required] : [...config.required];

  const isZarr = config.primaryExt?.toLowerCase() === ".zarr";
  // GDB directories need the folder picker (same mechanism as Zarr)
  const isDirectoryFormat = isZarr || (config as any).isDirectory === true;
  const dirLabel = isZarr ? ".zarr" : config.primaryExt ?? ".gdb";

  return (
    <div>
      {/* Requirements info */}
      <div className="mb-3 p-2.5 bg-gray-50 border border-gray-200 rounded-lg">
        {!isDirectoryFormat ? (
          <div className="text-xs text-gray-600">
            <span className="text-gray-500">Required:</span>{" "}
            <span className="font-medium text-gray-700">{requiredFiles.join(", ")}</span>
          </div>
        ) : (
          <div className="text-xs text-gray-600">
            <span className="text-gray-500">Select a</span>{" "}
            <span className="font-medium text-gray-700">{dirLabel}</span>{" "}
            <span className="text-gray-500">folder or a <strong>.zip</strong> archive containing it</span>
          </div>
        )}
      </div>

      {/* File picker button */}
      <button
        onClick={handleButtonClick}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-600 hover:border-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
      >
        {isDirectoryFormat ? (
          <>
            <FiFolder size={16} />
            <span>Select Folder</span>
          </>
        ) : (
          <>
            <FiUpload size={16} />
            <span>Choose Files</span>
          </>
        )}
      </button>

      {!isDirectoryFormat && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleChange}
          accept={getAcceptedFileTypes(selectedFormat, supportedFormats)}
          className="hidden"
        />
      )}

      {isDirectoryFormat && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          // @ts-expect-error Non-standard but supported in Chromium/Edge/Safari
          webkitdirectory="true"
          onChange={handleChange}
          className="hidden"
        />
      )}
    </div>
  );
};
