import {
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
} from "@heroui/react";
import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import { useSSE } from "../../../hooks/useSSE";
import type { SSEMessage } from "../../../types/SSEMessage";
import type { UploadedFile } from "../../../types/UploadedFile";
import COGMap from "../ChatArea/MapDrawer/COGMap";
import Progress from "./Progress";

interface MapModalProps {
    file: UploadedFile | null;
    isOpen: boolean;
    onClose: () => void;
}

const rasterExtensions = [
    ".tif",
    ".tiff",
    ".jp2",
    ".grb",
    ".grb2",
    ".img",
    ".zarr",
];

const MapModal: React.FC<MapModalProps> = ({ file, isOpen, onClose }) => {
    const { subscribe } = useSSE();
    const { id: sessionId } = useParams<{ id: string }>();

    const [htmlContent, setHtmlContent] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [mapError, setMapError] = useState<string | null>(null);
    const [tifUrl, setTifUrl] = useState<string | null>(null);
    const [canRetry, setCanRetry] = useState(true);

    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [processingMessage, setProcessingMessage] = useState<string>("");

    const rawUrl = import.meta.env?.VITE_API_BASE_URL || "";
    const BACKEND_URL = rawUrl ? new URL(rawUrl).origin : "";

    const handleSSEMessage = useCallback(
        (msg: SSEMessage) => {
            if (
                msg.type === "TASK_STATE" &&
                msg.data.task_name === "convert_tif_to_cog" &&
                file &&
                msg.data.filename === file.name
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
                        if (msg.data.cog_url) {
                            setTifUrl(`${BACKEND_URL}${msg.data.cog_url}`);
                        } else if (file) {
                            fetchCogUrl(file.name);
                        }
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
        [file, BACKEND_URL]
    );

    useEffect(() => {
        const unsubscribe = subscribe(handleSSEMessage);
        return unsubscribe;
    }, [subscribe, handleSSEMessage]);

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
        } catch (err: any) {
            const detail = err.response?.data?.detail || {};
            const backendMessage = detail.message || "Failed to load file.";
            const retryable = detail.retryable ?? true;

            setMapError(backendMessage);
            setLoading(false);
            setIsProcessing(false);
            setProgress(null);
            setProcessingMessage("");
            setCanRetry(retryable);
        }
    };

    const loadMapData = useCallback(async () => {
        if (!file || !sessionId) return;

        setLoading(true);
        setMapError(null);
        setHtmlContent(null);
        setTifUrl(null);
        setProgress(null);
        setIsProcessing(false);
        setProcessingMessage("");

        const isRasterFile = rasterExtensions.some((ext) =>
            file.name.toLowerCase().endsWith(ext)
        );

        if (!isRasterFile) {
            try {
                const { data } = await api.get("/visualizations/rendered", {
                    params: { session_id: sessionId, filename: file.name },
                });
                setHtmlContent(data?.html || "<p>No map found.</p>");
                setLoading(false);
            } catch (error) {
                setHtmlContent("<p>⚠️ Failed to load map view.</p>");
                setMapError("Failed to load map view");
                setLoading(false);
            }
        } else {
            fetchCogUrl(file.name);
        }
    }, [file, sessionId]);

    useEffect(() => {
        if (isOpen && file) {
            loadMapData();
        } else {
            // Reset state when modal closes
            setHtmlContent(null);
            setLoading(false);
            setMapError(null);
            setTifUrl(null);
            setProgress(null);
            setIsProcessing(false);
            setProcessingMessage("");
        }
    }, [isOpen, file, loadMapData]);

    const handleRetry = () => {
        if (file) {
            loadMapData();
        }
    };

    const isRasterFile = file
        ? rasterExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))
        : false;

    return (
        <Modal scrollBehavior="inside" isOpen={isOpen} onClose={onClose}>
            <ModalContent className="max-w-5xl w-full p-3">
                <ModalHeader>
                    <h3 className="text-md font-semibold">
                        Map View: {file?.name.split("/").pop()}
                    </h3>
                </ModalHeader>
                <ModalBody>
                    {isProcessing && (
                        <Progress
                            progress={progress}
                            processingMessage={processingMessage}
                        />
                    )}

                    {loading && !isProcessing && (
                        <div className="flex flex-col items-center justify-center py-8 text-gray-500 space-y-3">
                            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                            <p className="text-sm">Loading map...</p>
                        </div>
                    )}

                    {mapError && !loading && !isProcessing && (
                        <div className="flex flex-col justify-center items-center py-8 text-red-500 space-y-3">
                            <div className="text-4xl">⚠️</div>
                            <p className="text-center font-medium">{mapError}</p>
                            {canRetry && (
                                <button
                                    onClick={handleRetry}
                                    className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                                >
                                    Try Again
                                </button>
                            )}
                        </div>
                    )}

                    {!loading && !mapError && !isProcessing && isRasterFile && tifUrl && (
                        <COGMap tifUrl={tifUrl} />
                    )}

                    {!loading && !mapError && !isProcessing && file && !isRasterFile && (
                        <div
                            className="border rounded p-4 overflow-x-auto max-h-[80vh] overflow-y-auto"
                            dangerouslySetInnerHTML={{ __html: htmlContent || "" }}
                        />
                    )}
                </ModalBody>
                <ModalFooter />
            </ModalContent>
        </Modal>
    );
};

export default MapModal;
