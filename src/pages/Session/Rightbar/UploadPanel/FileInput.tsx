import React, { useRef } from "react";
import { Button } from "@heroui/react";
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

      <Button
        onPress={handleButtonClick}
        className="w-full mb-2"
        variant="bordered"
      >
        Choose Files
      </Button>

      {!isZarr && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleChange}
          accept={getAcceptedFileTypes(selectedFormat, supportedFormats)}
          className="hidden"
        />
      )}

      {isZarr && (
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
