import React from "react";

interface BehindThePromptToggleProps {
  showToolCalls: boolean;
  setShowToolCalls: (show: boolean) => void;
}

export const BehindThePromptToggle: React.FC<BehindThePromptToggleProps> = ({
  showToolCalls,
  setShowToolCalls,
}) => {
  return (
    <button
      type="button"
      onClick={() => setShowToolCalls(!showToolCalls)}
      className={`cursor-pointer flex items-center gap-2 rounded-full border p-3 text-xs whitespace-nowrap transition-all w-full sm:w-auto justify-center sm:justify-start ${
        showToolCalls
          ? "border-orange-200 text-gray-700 bg-orange-50 shadow-sm"
          : "border-gray-200 text-gray-500 bg-transparent hover:border-gray-300 hover:bg-gray-50"
      }`}
    >
      <div
        className={`h-2 w-2 rounded-full transition-all ${
          showToolCalls
            ? "bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]"
            : "bg-gray-300"
        }`}
      />
      Behind the Prompt
    </button>
  );
};
