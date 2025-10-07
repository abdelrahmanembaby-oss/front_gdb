import { FiCheck, FiX } from "react-icons/fi";
import React, { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import type { PanelType } from "../../../types/PanelType";

interface LLMModel {
  value: string;    // internal value (like "openai/gpt-4.1")
  display: string;  // display name (like "GPT 4.1")
  provider: string; // provider name, not shown
}

interface LLMSelectPanelProps {
  togglePanel: (panel: PanelType | null) => void;
  onModelSelect?: (model: string) => void;
}

const LLMSelectPanel: React.FC<LLMSelectPanelProps> = ({
  togglePanel,
  onModelSelect,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const LLM_MODELS: LLMModel[] = [
    { value: "openai/gpt-4.1", display: "GPT 4.1", provider: "openai" },
    { value: "google/gemini-2.5-pro", display: "Gemini 2.5 Pro", provider: "google" },
    { value: "ollama/gpt-oss-20b", display: "GPT OSS 20B", provider: "ollama" },
  ];

  const [selectedModel, setSelectedModel] = useState<string>(LLM_MODELS[0].value);

  // Load saved model from localStorage on mount
  useEffect(() => {
    if (sessionId) {
      const saved = localStorage.getItem(`llm_model_${sessionId}`);
      if (saved) setSelectedModel(saved);
    }
  }, [sessionId]);

  const handleSelect = (modelValue: string) => {
    setSelectedModel(modelValue);

    // Save to localStorage per session
    if (sessionId) {
      localStorage.setItem(`llm_model_${sessionId}`, modelValue);
    }

    if (onModelSelect) onModelSelect(modelValue);
  };

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center p-4 border-b">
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
            onClick={() => handleSelect(model.value)}
            className={`flex justify-between items-center cursor-pointer px-3 py-2 rounded hover:bg-gray-100 transition-colors ${
              selectedModel === model.value
                ? "bg-blue-100 text-blue-800 font-medium"
                : "text-gray-800"
            }`}
          >
            {model.display}
            {selectedModel === model.value && <FiCheck />}
          </div>
        ))}
      </div>
    </div>
  );
};

export default LLMSelectPanel;
