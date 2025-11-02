import React from "react";
import { Chip } from "@heroui/react";
import { FiCheck } from "react-icons/fi";

interface LLMItemProps {
  model: {
    value: string;
    display: string;
    disabled?: boolean;
    isLocal?: boolean;
  };
  selectedModel: string;
  onSelect: (value: string, disabled: boolean) => void;
}

export const LLMItem: React.FC<LLMItemProps> = ({
  model,
  selectedModel,
  onSelect,
}) => {
  const disabled = !!model.disabled;
  const isSelected = selectedModel === model.value && !disabled;

  return (
    <div
      onClick={() => onSelect(model.value, disabled)}
      className={`relative flex justify-between items-center px-3 py-2 rounded transition-colors
        ${isSelected ? "bg-blue-100 text-blue-800 font-medium" : ""}
        ${disabled ? "text-gray-400 cursor-not-allowed" : "cursor-pointer hover:bg-gray-100 text-gray-800"}
      `}
    >
      <span className="flex-1 truncate text-sm">{model.display}</span>
      <div className="flex items-center space-x-2 ml-2 flex-shrink-0">
        {model.isLocal && (
          <Chip size="sm" variant="bordered" color="default">
            LOCAL
          </Chip>
        )}
        {isSelected && <FiCheck />}
      </div>
    </div>
  );
};
