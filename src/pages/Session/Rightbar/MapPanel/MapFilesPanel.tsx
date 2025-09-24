import { Skeleton } from "@heroui/react";
import { type FC } from "react";
import { FiX } from "react-icons/fi";
import type { PanelType } from "../../../../types/PanelType";

interface SpatialFile {
  displayName: string;
  fullPath?: string;
}

interface TempFile extends SpatialFile {
  modified?: string | number | Date;
}

interface MapFilesPanelProps {
  mapFiles: SpatialFile[];
  tempFiles: TempFile[];
  errorTemp?: string;
  togglePanel: (panel: PanelType) => void;
  openSpatial: (file: SpatialFile) => void;
  openTempFile: (file: TempFile) => void;
  loadingMapFiles?: boolean;
  loadingTempFiles?: boolean;
}

const MapFilesPanel: FC<MapFilesPanelProps> = ({
  mapFiles,
  tempFiles,
  errorTemp,
  togglePanel
  ,
  openSpatial,
  openTempFile,
  loadingMapFiles,
  loadingTempFiles,
}) => {
  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="text-lg font-semibold">🗺️ Map Files</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          title="Collapse"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Uploaded spatial files */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Uploaded Spatial Files
          </h3>
          {loadingMapFiles ? (
            <ul className="space-y-2">
              {[1, 2, 3].map((i) => (
                <li key={i} className="flex flex-col space-y-2">
                  <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                  <Skeleton className="h-3 w-full rounded-md bg-default-200" />
                </li>
              ))}
            </ul>
          ) : mapFiles.length === 0 ? (
            <p className="text-gray-400 text-sm">No files found.</p>
          ) : (
            <ul className="space-y-2">
              {mapFiles.map((file, index) => (
                <li
                  key={`uploaded-${index}`}
                  className="flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100"
                >
                  <button
                    className="text-blue-600 text-sm break-all hover:underline text-left"
                    onClick={() => openSpatial(file)}
                  >
                    {file.displayName}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Temporary files */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Temporary Files
          </h3>
          {errorTemp && (
            <p className="text-xs text-red-500 mb-2">{errorTemp}</p>
          )}
          {loadingTempFiles ? (
            <ul className="space-y-2">
              {[1, 2, 3].map((i) => (
                <li key={i} className="flex flex-col space-y-2">
                  <Skeleton className="h-5 w-40 rounded-md bg-default-300" />
                  <Skeleton className="h-3 w-28 rounded-md bg-default-200" />
                </li>
              ))}
            </ul>
          ) : tempFiles.length === 0 ? (
            <p className="text-gray-400 text-sm">No files</p>
          ) : (
            <ul className="space-y-2">
              {tempFiles.map((file, index) => (
                <li
                  key={`temp-${index}`}
                  className="flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100"
                >
                  <button
                    className="text-blue-600 text-sm break-all hover:underline text-left"
                    onClick={() => openTempFile(file)}
                    title={
                      file.modified
                        ? `Last modified: ${new Date(
                          file.modified
                        ).toLocaleString()}`
                        : file.displayName
                    }
                  >
                    {file.displayName}
                  </button>
                  {file.modified && (
                    <span className="text-[10px] text-gray-500 ml-2 whitespace-nowrap">
                      {new Date(file.modified).toLocaleString()}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default MapFilesPanel;
