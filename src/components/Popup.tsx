import React from 'react';

interface PopupProps {
  message: string;
  onClose: () => void;
}

const Popup: React.FC<PopupProps> = ({ message, onClose }) => {
  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
      <div className="bg-white rounded-md p-6 shadow-lg w-full max-w-sm text-center border border-gray-300">
        <p className="text-gray-800 text-sm mb-4">{message}</p>
        <button
          className="bg-black text-white px-3 py-0.5 rounded hover:bg-gray-800"
          onClick={onClose}
        >
          OK
        </button>
      </div>
    </div>
  );
};

export default Popup;
