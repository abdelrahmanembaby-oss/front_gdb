import React, { useEffect, useState } from "react";
import api from "../axios/Axios";
import { useParams } from "react-router-dom";
import { getBasename } from "../utils/files";

interface HtmlMapPopupProps {
  filename: string;
  onClose: () => void;
}

const HtmlMapPopup: React.FC<HtmlMapPopupProps> = ({ filename, onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const [html, setHtml] = useState<string>("Loading map...");

  useEffect(() => {
    if (!sessionId || !filename) return;

    const fetchHtml = async () => {
      try {
        const response = await api.get("/visualizations/html", {
          params: { session_id: sessionId, filename },
        });

        setHtml(response.data.html || "<p>No map found.</p>");
      } catch {
        setHtml('<p class="text-red-500">⚠️ Failed to load map.</p>');
      }
    };

    fetchHtml();
  }, [sessionId, filename]);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white max-w-4xl w-full p-6 rounded-md shadow-lg relative">
        <button
          onClick={onClose}
          className="cursor-pointer absolute top-2 right-2 text-gray-500 hover:text-black text-xl"
        >
          ❌
        </button>
        <h3 className="text-md font-semibold mb-4">
          Map: {getBasename(filename)}
        </h3>
        <div
          className="border rounded p-4 max-h-[80vh] w-full overflow-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
};

export default HtmlMapPopup;
