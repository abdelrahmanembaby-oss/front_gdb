import { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import { LLM_MODELS } from "../../../../utils/data";
import { LLMItem } from "./LLMItem";

const LLMSelectPanel = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const [selectedModel, setSelectedModel] = useState<string>(
    LLM_MODELS[0].value
  );
  const dispatch = useDispatch();

  useEffect(() => {
    if (sessionId) {
      const saved = localStorage.getItem(`llm_model_${sessionId}`);
      const exists = LLM_MODELS.some((model) => model.value === saved);
      if (saved && exists) setSelectedModel(saved);
    }
  }, [sessionId]);

  const handleSelect = (modelValue: string, disabled: boolean) => {
    if (disabled) return;
    setSelectedModel(modelValue);
    if (sessionId) localStorage.setItem(`llm_model_${sessionId}`, modelValue);
  };

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white">
        <h2 className="font-semibold text-gray-800 text-base">Select LLM</h2>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
        {LLM_MODELS.map((model) => (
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
