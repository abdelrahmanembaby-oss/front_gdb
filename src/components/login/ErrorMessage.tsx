import React from "react";

interface ErrorMessageProps {
  message: string | null;
}

export const ErrorMessage: React.FC<ErrorMessageProps> = ({ message }) => {
  if (!message) return null;

  return (
    <p className="mb-3 rounded-md bg-red-50 p-2 text-sm text-red-600">
      {message}
    </p>
  );
};

