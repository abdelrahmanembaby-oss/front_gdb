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
  const [isZipMode, setIsZipMode] = React.useState(false);

  // Reset zip mode when format changes
  React.useEffect(() => {
    setIsZipMode(false);
  }, [selectedFormat]);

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
          <div className="flex flex-col gap-2">
            <div className="text-xs text-gray-600">
              <span className="text-gray-500">Select a</span>{" "}
              <span className="font-medium text-gray-700">{dirLabel}</span>{" "}
              <span className="text-gray-500">
                {isZipMode ? "compressed .zip archive" : "folder from your computer"}
              </span>
            </div>
            <button 
              onClick={() => setIsZipMode(!isZipMode)}
              className="text-[10px] text-blue-600 hover:underline w-fit font-medium"
            >
              Switch to {isZipMode ? "Folder Upload" : "Zip Upload"}
            </button>
          </div>
        )}
      </div>

      {/* File picker button */}
      <button
        onClick={handleButtonClick}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-600 hover:border-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
      >
        {isDirectoryFormat && !isZipMode ? (
          <>
            <FiFolder size={16} />
            <span>Select Folder</span>
          </>
        ) : (
          <>
            <FiUpload size={16} />
            <span>Choose {isZipMode ? ".zip file" : "Files"}</span>
          </>
        )}
      </button>

      {/* 🚀 Fix: Render standard file input if NOT in directory mode or if in ZIP mode */}
      {(!isDirectoryFormat || isZipMode) && (
        <input
          ref={fileInputRef}
          type="file"
          multiple={!isZipMode}
          onChange={handleChange}
          accept={isZipMode ? ".zip" : getAcceptedFileTypes(selectedFormat, supportedFormats)}
          className="hidden"
        />
      )}

      {/* 🚀 Render directory input ONLY for Folder mode */}
      {isDirectoryFormat && !isZipMode && (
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
