import { useEffect, useState } from "react";
import { FiX, FiDatabase } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import {
  selectAvailableModels,
  selectModelsError,
  selectModelsStatus,
  setActivePanel,
} from "../../../../redux/slices/sessionSlice";
import { LLMItem } from "./LLMItem";

const LLMSelectPanel = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const availableModels = useSelector(selectAvailableModels);
  const modelsStatus = useSelector(selectModelsStatus);
  const modelsError = useSelector(selectModelsError);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const dispatch = useDispatch();

  useEffect(() => {
    if (!availableModels.length) return;
    if (sessionId) {
      const saved = localStorage.getItem(`llm_model_${sessionId}`);
      const exists = availableModels.some((model) => model.value === saved);
      const nextModel = saved && exists ? saved : availableModels[0].value;
      setSelectedModel(nextModel);
      if (nextModel && nextModel !== saved) {
        localStorage.setItem(`llm_model_${sessionId}`, nextModel);
      }
    }
  }, [sessionId, availableModels]);

  const handleSelect = (modelValue: string, disabled: boolean) => {
    if (disabled) return;
    setSelectedModel(modelValue);
    if (sessionId) localStorage.setItem(`llm_model_${sessionId}`, modelValue);
  };

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiDatabase className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Select AI Model</h2>
        </div>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
        {modelsStatus === "loading" && (
          <div className="text-xs text-gray-500">Loading models...</div>
        )}
        {modelsStatus === "error" && (
          <div className="text-xs text-red-600">
            {modelsError || "Unable to load models."}
          </div>
        )}
        {modelsStatus === "ready" && availableModels.length === 0 && (
          <div className="text-xs text-gray-500">No models available.</div>
        )}
        {availableModels.map((model) => (
          <LLMItem
            key={model.value}
            model={model}
            selectedModel={selectedModel}
            onSelect={handleSelect}
          />
        ))}
      </div>
    </div>
  );
};

export default LLMSelectPanel;
