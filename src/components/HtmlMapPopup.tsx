import React, { useEffect, useState } from 'react';

interface HtmlMapPopupProps {
  sessionId: string;
  filename: string;
  onClose: () => void;
}

const HtmlMapPopup: React.FC<HtmlMapPopupProps> = ({ sessionId, filename, onClose }) => {
  const [html, setHtml] = useState<string>('Loading map...');

  useEffect(() => {
    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
    const cleanFilename = filename.replace(/^maps[\\/]/, '');


fetch(`${API_BASE_URL}/maps/html/?session_id=${sessionId}&filename=${encodeURIComponent(cleanFilename)}`)

      .then(res => res.json())
      .then(data => setHtml(data.html || '<p>No map found.</p>'))
      .catch(() => setHtml('<p class="text-red-500">⚠️ Failed to load map.</p>'));
  }, [sessionId, filename]);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white max-w-4xl w-full p-6 rounded-md shadow-lg relative">
        <button
          onClick={onClose}
          className="absolute top-2 right-2 text-gray-500 hover:text-black text-xl"
        >
          ❌
        </button>
        <h3 className="text-md font-semibold mb-4">Map: {filename.split('/').pop()}</h3>
        <div
          className="border rounded p-4 overflow-x-auto max-h-[70vh] overflow-y-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
};

export default HtmlMapPopup;
