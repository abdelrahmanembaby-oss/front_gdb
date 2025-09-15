import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import "leaflet/dist/leaflet.css";
import React, { useCallback, useEffect, useState } from "react";
import api from "../../../../axios/Axios";
import HtmlMapPopup from "../../../../components/HtmlMapPopup";
import { useSSE } from "../../../../hooks/useSSE";
import type { WSMessage } from "../../../../types/WSMessage";
import CogMap from "./CogMap";
import MapFilesPanel from "./MapFilesPanel";
import Progress from "./Progress";

interface MapFile {
  fullPath: string;
  displayName: string;
  modified?: string;
}

interface MapPanelProps {
  sessionId: string;
}

type FilesPayloadItem =
  | string
  | { name: string; modified?: string;[k: string]: any };
type FilesApiShape = { files: FilesPayloadItem[] } | FilesPayloadItem[];

const MapPanel: React.FC<MapPanelProps> = ({ sessionId }) => {
  const { subscribe } = useSSE();

  const [showPanel, setShowPanel] = useState(true);
  const [mapFiles, setMapFiles] = useState<MapFile[]>([]);
  const [tempFiles, setTempFiles] = useState<MapFile[]>([]);
  const [errorTemp, setErrorTemp] = useState<string | null>(null);

  const [selectedHtmlFile, setSelectedHtmlFile] = useState<MapFile | null>(
    null
  );
  const [selectedSpatialFile, setSelectedSpatialFile] =
    useState<MapFile | null>(null);

  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [tifUrl, setTifUrl] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [processingMessage, setProcessingMessage] = useState<string>("");

  const BACKEND_URL = import.meta.env?.VITE_BACKEND_URL || "";

  const toArray = (payload: FilesApiShape | any): FilesPayloadItem[] => {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload as FilesPayloadItem[];
    if (Array.isArray(payload.files))
      return payload.files as FilesPayloadItem[];
    return [];
  };

  const toName = (item: FilesPayloadItem): string =>
    typeof item === "string" ? item : item?.name;

  const toModified = (item: FilesPayloadItem): string | undefined =>
    typeof item === "string" ? undefined : item?.modified;

  const handleSSEMessage = useCallback(
    (msg: WSMessage) => {
      if (
        msg.type === "TASK_STATE" &&
        msg.data.task_name === "convert_tif_to_cog" &&
        selectedSpatialFile &&
        msg.data.filename === selectedSpatialFile.fullPath
      ) {
        switch (msg.data.status) {
          case "PROGRESS":
            setIsProcessing(true);
            setLoading(false);
            setProgress(msg.data.progress ?? 0);
            setProcessingMessage(
              `Preparing for visualization: ${msg.data.progress || 0}%`
            );
            break;

          case "SUCCESS":
            setProgress(100);
            setIsProcessing(false);
            setProcessingMessage("Conversion completed! Loading map...");
            msg.data.cog_url
              ? setTifUrl(`${BACKEND_URL}${msg.data.cog_url}`)
              : fetchCogUrl(selectedSpatialFile.fullPath);
            break;

          case "FAILURE":
            setProgress(null);
            setIsProcessing(false);
            setLoading(false);
            setMapError("File conversion failed. Please try again.");
            setProcessingMessage("");
            break;
        }
      }
    },
    [selectedSpatialFile]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  // Fetch uploaded spatial files
  useEffect(() => {
    if (!showPanel || !sessionId) return;

    const fetchMapFiles = async () => {
      try {
        const { data } = await api.get("/files", {
          params: { session_id: sessionId },
        });
        const files = toArray(data)
          .map(toName)
          .filter((n): n is string => !!n)
          .filter((n) =>
            [".geojson", ".shp", ".gpkg", ".zarr", ".xyz", ".nc", ".tif"].some(
              (ext) => n.toLowerCase().endsWith(ext)
            )
          )
          .map(
            (name): MapFile => ({
              fullPath: name,
              displayName: name.split("/").pop() || name,
            })
          );
        setMapFiles(files);
      } catch {
        setMapFiles([]);
      }
    };

    fetchMapFiles();
  }, [showPanel, sessionId]);

  // Fetch temporary files
  useEffect(() => {
    if (!showPanel || !sessionId) return;

    const fetchTempFiles = async () => {
      try {
        const { data } = await api.get("/visualizations/files", {
          params: { session_id: sessionId },
        });

        const files = toArray(data)
          .map((it): MapFile | null => {
            const name = toName(it);
            if (!name) return null;
            return {
              fullPath: name,
              displayName: name.split("/").pop() || name,
              modified: toModified(it),
            };
          })
          .filter((x): x is MapFile => !!x)
          .sort((a, b) => {
            if (a.modified && b.modified) {
              return (
                new Date(b.modified).getTime() - new Date(a.modified).getTime()
              );
            }
            return a.displayName.localeCompare(b.displayName);
          });

        setTempFiles(files);
        setErrorTemp(null);
      } catch (e) {
        setTempFiles([]);
        setErrorTemp(
          `Failed to load temporary files: ${e instanceof Error ? e.message : "Unknown error"
          }`
        );
      }
    };

    fetchTempFiles();
  }, [showPanel, sessionId]);

  // Fetch COG URL (called once, no polling)
  const fetchCogUrl = async (filename: string) => {
    try {
      const { data } = await api.get("/visualizations/cog", {
        params: { filename, session_id: sessionId },
      });

      if (data.is_processing) {
        setIsProcessing(true);
        setLoading(false);
        setProcessingMessage("File is being converted. Please wait...");
        setProgress(0);
      } else if (data.url) {
        const cogUrl = `${BACKEND_URL}${data.url}`;
        setTifUrl(cogUrl);
        setMapError(null);
        setLoading(false);
        setIsProcessing(false);
        setProgress(100);
        setProcessingMessage("");
      }
    } catch (error) {
      setMapError("Failed to load file. Please try again.");
      setLoading(false);
      setIsProcessing(false);
      setProgress(null);
      setProcessingMessage("");
    }
  };

  const openSpatial = (file: MapFile) => {
    setSelectedSpatialFile(file);
    setIsModalOpen(true);
    setHtmlContent(null);
    setLoading(true);
    setMapError(null);
    setTifUrl(null);
    setProgress(null);
    setIsProcessing(false);
    setProcessingMessage("");

    const isTifFile = file.fullPath.toLowerCase().endsWith(".tif");

    if (!isTifFile) {
      // Handle non-TIF files (GeoJSON, SHP, etc.)
      api
        .get("/visualizations/rendered", {
          params: { session_id: sessionId, filename: file.fullPath },
        })
        .then(({ data }) => {
          setHtmlContent(data?.html || "<p>No map found.</p>");
          setLoading(false);
        })
        .catch(() => {
          setHtmlContent("<p>⚠️ Failed to load map view.</p>");
          setMapError("Failed to load map view");
          setLoading(false);
        });
    } else {
      // Handle TIF files - fetch COG URL once
      fetchCogUrl(file.fullPath);
    }
  };

  const openTempFile = (file: MapFile) => {
    setSelectedHtmlFile(file);
  };

  const closeModal = () => {
    setSelectedSpatialFile(null);
    setSelectedHtmlFile(null);
    setHtmlContent(null);
    setLoading(false);
    setIsModalOpen(false);
    setMapError(null);
    setTifUrl(null);
    setProgress(null);
    setIsProcessing(false);
    setProcessingMessage("");
  };

  const isTifFile = selectedSpatialFile?.fullPath
    .toLowerCase()
    .endsWith(".tif");

  return (
    <>
      {showPanel && (
        <MapFilesPanel
          mapFiles={mapFiles}
          tempFiles={tempFiles}
          errorTemp={errorTemp}
          setShowPanel={setShowPanel}
          openSpatial={openSpatial}
          openTempFile={openTempFile}
        />
      )}

      {/* HTML Popup */}
      {selectedHtmlFile && (
        <HtmlMapPopup
          sessionId={sessionId}
          filename={selectedHtmlFile.fullPath}
          onClose={() => setSelectedHtmlFile(null)}
        />
      )}

      <Modal scrollBehavior="inside" isOpen={isModalOpen} onClose={closeModal}>
        <ModalContent className="max-w-5xl w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">
              Map View: {selectedSpatialFile?.displayName}
            </h3>
          </ModalHeader>
          <ModalBody>
            {/* Processing State with Real-time Progress */}
            {isProcessing && (
              <Progress
                progress={progress}
                processingMessage={processingMessage}
              />
            )}

            {/* Loading State */}
            {loading && !isProcessing && (
              <div className="flex flex-col items-center justify-center py-8 text-gray-500 space-y-3">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-sm">Loading map...</p>
              </div>
            )}

            {/* Error State */}
            {mapError && !loading && !isProcessing && (
              <div className="flex flex-col justify-center items-center py-8 text-red-500 space-y-3">
                <div className="text-4xl">⚠️</div>
                <p className="text-center font-medium">{mapError}</p>
                <button
                  onClick={() =>
                    selectedSpatialFile && openSpatial(selectedSpatialFile)
                  }
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* TIF Map Display */}
            {!loading && !mapError && !isProcessing && isTifFile && tifUrl && (
              <CogMap tifUrl={tifUrl} />
            )}

            {/* Non-TIF File Display */}
            {!loading &&
              !mapError &&
              !isProcessing &&
              selectedSpatialFile &&
              !isTifFile && (
                <div
                  className="border rounded p-4 overflow-x-auto max-h-[80vh] overflow-y-auto"
                  dangerouslySetInnerHTML={{ __html: htmlContent || "" }}
                />
              )}
          </ModalBody>
          <ModalFooter />
        </ModalContent>
      </Modal>
    </>
  );
};

export default MapPanel;
