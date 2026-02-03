import api from "../../../../../axios/Axios";

export const useFileDownload = () => {
  const triggerDownload = (assetId: string, sessionId?: string) => {
    const token = localStorage.getItem("access_token");
    const baseURL = api.defaults.baseURL || "";
    const params = new URLSearchParams({
      session_id: sessionId || "",
      asset_id: assetId,
      token: token || "",
    });
    const downloadUrl = `${baseURL}/files/download?${params.toString()}`;

    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.src = downloadUrl;
    document.body.appendChild(iframe);

    iframe.onload = () => {
      // Optionally remove it after some delay
      setTimeout(() => iframe.remove(), 5000);
    };
  };

  return { triggerDownload };
};