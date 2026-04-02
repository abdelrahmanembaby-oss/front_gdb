import React from "react";

interface ToastMessageProps {
  message: string | null;
}

export const ToastMessage: React.FC<ToastMessageProps> = ({ message }) => {
  if (!message) return null;

  return (
    <p className="mb-3 rounded-md bg-green-50 p-2 text-sm text-green-700">
      {message}
    </p>
  );
};

