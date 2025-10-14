import { Chip } from "@heroui/react";
import React, { useEffect, useState } from "react";
import { FiCheck, FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import type { PanelType } from "../../../types/PanelType";
import { LLM_MODELS } from "../../../utils/data";

interface LLMSelectPanelProps {
  togglePanel: (panel: PanelType | null) => void;
}

const LLMSelectPanel: React.FC<LLMSelectPanelProps> = ({ togglePanel }) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const [selectedModel, setSelectedModel] = useState<string>(
    LLM_MODELS[0].value
  );

  useEffect(() => {
    if (sessionId) {
      const saved = localStorage.getItem(`llm_model_${sessionId}`);
      // Check if saved value exists in LLM_MODELS
      const exists = LLM_MODELS.some((model) => model.value === saved);
      if (saved && exists) {
        setSelectedModel(saved);
      }
    }
  }, [sessionId]);


  const handleSelect = (modelValue: string, disabled: boolean) => {
    if (disabled) return; // prevent selecting disabled models
    setSelectedModel(modelValue);

    // Save to localStorage per session
    if (sessionId) {
      localStorage.setItem(`llm_model_${sessionId}`, modelValue);
    }
  };

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">Select LLM</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      {/* LLM List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {LLM_MODELS.map((model) => (
          <div
            key={model.value}
            onClick={() => handleSelect(model.value, !!model.disabled)}
            className={`relative flex justify-between items-center px-3 py-2 rounded transition-colors
              ${selectedModel === model.value && !model.disabled
                ? "bg-blue-100 text-blue-800 font-medium"
                : ""
              }
              ${model.disabled
                ? "text-gray-400 cursor-not-allowed"
                : "cursor-pointer hover:bg-gray-100 text-gray-800"
              }
            `}
          >
            {/* Name with truncation */}
            <span className="flex-1 truncate">{model.display}</span>

            {/* Chip + check */}
            <div className="flex items-center space-x-2 ml-2 flex-shrink-0">
              {model.isLocal && (
                <Chip size="sm" variant="bordered" color="default">
                  LOCAL
                </Chip>
              )}
              {selectedModel === model.value && !model.disabled && <FiCheck />}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default LLMSelectPanel;
