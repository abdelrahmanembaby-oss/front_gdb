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
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center py-3 px-4 border-b border-gray-200">
        <h2 className="font-semibold">Select LLM</h2>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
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
