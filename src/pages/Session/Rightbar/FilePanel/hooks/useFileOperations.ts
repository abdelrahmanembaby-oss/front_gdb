import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import api from "../../../../../axios/Axios";
import {
    setIsExpanded,
    setSelectedLayers,
} from "../../../../../redux/slices/mapSlice";
import type { MapLayer } from "../../../../../types/map.types";
import type { UploadedFile } from "../../../../../types/UploadedFile";
import { getBasename } from "../../../../../utils/files";

export const useFileOperations = (
    sessionId: string | undefined,
    selectedLayers: MapLayer[],
    onFileListUpdate: (files: UploadedFile[]) => void
) => {
    const queryClient = useQueryClient();
    const dispatch = useDispatch();

    const handleDelete = async (filename: string, isTemp = false) => {
        try {
            await api.delete("/files", {
                params: { session_id: sessionId, filename },
            });

            const wasSelected = selectedLayers.some((f) => f.name === filename);
            if (wasSelected) {
                const newSelectedLayers = selectedLayers.filter(
                    (f) => f.name !== filename
                );
                dispatch(setSelectedLayers(newSelectedLayers));
                dispatch(setIsExpanded(!!newSelectedLayers.length));
            }

            if (isTemp) {
                queryClient.setQueryData<UploadedFile[]>(
                    ["tempFiles", sessionId],
                    (old) => (old ? old.filter((f) => f.name !== filename) : [])
                );
            } else {
                queryClient.setQueryData<UploadedFile[]>(
                    ["files", sessionId],
                    (old) => {
                        const updated = old?.filter((f) => f.name !== filename) || [];
                        onFileListUpdate(updated);
                        return updated;
                    }
                );
            }

            queryClient.removeQueries({
                predicate: (query) => {
                    const key = query.queryKey as string[];
                    const typeMatch = key[0] === "raster" || key[0] === "vector";
                    const nameMatch = key[1] === filename;
                    const sessionMatch = key[2] === sessionId;
                    return typeMatch && nameMatch && sessionMatch;
                },
            });

            addToast({ title: "File Deleted", color: "success" });
        } catch (err) {
            console.error(err);
            addToast({ title: "Failed to delete file", color: "danger" });
        }
    };

    const handleMakePermanent = async (file: UploadedFile) => {
        try {
            const res = await api.post(
                "/files/tmp/move",
                { filename: file.name },
                { params: { session_id: sessionId } }
            );

            const { moved, skipped } = res.data;

            if (moved && moved.includes(file.name)) {
                addToast({
                    title: `${getBasename(file.name)} made permanent`,
                    color: "success",
                });

                queryClient.invalidateQueries({ queryKey: ["files", sessionId] });
                queryClient.invalidateQueries({ queryKey: ["tempFiles", sessionId] });
            }

            if (skipped && skipped.includes(file.name)) {
                addToast({
                    title: `Failed to move ${file.name}`,
                    color: "danger",
                });
            }
        } catch (err) {
            console.error(err);
            addToast({ title: `Failed to move ${file.name}`, color: "danger" });
        }
    };

    return { handleDelete, handleMakePermanent };
};
