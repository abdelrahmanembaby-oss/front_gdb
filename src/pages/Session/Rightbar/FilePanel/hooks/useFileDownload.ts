import { useState } from "react";
import type { AxiosProgressEvent } from "axios";
import api from "../../../../../axios/Axios";

export const useFileDownload = () => {
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number | null>
  >({});

  const triggerDownload = async (filename: string, sessionId?: string) => {
    setDownloadProgress((prev) => ({ ...prev, [filename]: 0 }));
    try {
      const response = await api.get("/files/download", {
        params: { session_id: sessionId, filename },
        responseType: "blob",
        onDownloadProgress: (e: AxiosProgressEvent) => {
          if (typeof e.total === "number" && e.total > 0) {
            const total = e.total;
            setDownloadProgress((prev) => ({
              ...prev,
              [filename]: Math.round((e.loaded * 100) / total),
            }));
          }
        },
      });

      let downloadFilename = filename;
      const contentDisposition = response.headers["content-disposition"];
      if (contentDisposition) {
        const match = contentDisposition.match(
          /filename\*?=(?:UTF-8'')?"?([^"]+)"?/i
        );
        if (match && match[1]) {
          downloadFilename = decodeURIComponent(match[1]);
        }
      }

      const blobUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = downloadFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(
        () => setDownloadProgress((prev) => ({ ...prev, [filename]: null })),
        500
      );
    }
  };

  const clearProgress = (filename: string) => {
    setDownloadProgress((prev) => {
      const copy = { ...prev };
      delete copy[filename];
      return copy;
    });
  };

  return { downloadProgress, triggerDownload, clearProgress };
};
