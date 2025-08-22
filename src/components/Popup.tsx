import React from "react";

interface PopupProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const Popup: React.FC<PopupProps> = ({ message, onConfirm, onCancel }) => (
  <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
    <div className="bg-white rounded-md p-6 shadow-lg w-full max-w-sm text-center border border-gray-300">
      <p className="text-gray-800 text-sm mb-6 whitespace-pre-line">
        {message}
      </p>
      <div className="flex justify-center gap-4">
        <button
          onClick={onConfirm}
          className="bg-black text-white px-4 py-1 rounded hover:bg-gray-800"
        >
          Continue
        </button>
        <button
          onClick={onCancel}
          className="bg-gray-300 text-black px-4 py-1 rounded hover:bg-gray-400"
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
);

export default Popup;
