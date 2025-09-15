import React, { FC } from "react";

interface SpatialFile {
    displayName: string;
    // You can add other fields as needed, e.g., url or id
}

interface TempFile extends SpatialFile {
    modified?: string | number | Date;
}

interface MapFilesPanelProps {
    mapFiles: SpatialFile[];
    tempFiles: TempFile[];
    errorTemp?: string;
    setShowPanel: (show: boolean) => void;
    openSpatial: (file: SpatialFile) => void;
    openTempFile: (file: TempFile) => void;
}

const MapFilesPanel: FC<MapFilesPanelProps> = ({
    mapFiles,
    tempFiles,
    errorTemp,
    setShowPanel,
    openSpatial,
    openTempFile,
}) => {
    return (
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-gray-200 shadow-md z-40 flex flex-col transition-all duration-300">
            <div className="flex justify-between items-center p-4 border-b">
                <h2 className="text-lg font-semibold">🗺️ Map Files</h2>
                <button
                    onClick={() => setShowPanel(false)}
                    className="text-gray-500 text-xl hover:text-gray-700"
                    title="Collapse"
                >
                    ❌
                </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
                {/* Uploaded spatial files */}
                <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">
                        Uploaded Spatial Files
                    </h3>
                    {mapFiles.length === 0 ? (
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
                    {tempFiles.length === 0 ? (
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
                                                ? `Last modified: ${file.modified}`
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
