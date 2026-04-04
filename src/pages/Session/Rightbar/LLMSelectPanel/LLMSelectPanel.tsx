import { FiX, FiCheck } from "react-icons/fi";
import { FaMagic } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { setActivePanel, setSelectedProvider, selectSelectedProvider } from "../../../../redux/slices/sessionSlice";
import { Chip } from "@heroui/react";

const LLM_PROVIDERS = [
  {
    id: "openai",
    name: "OpenAI",
    description: "Industry standard models like GPT-4.1 and GPT-5.2.",
    models: ["GPT-4.1 Mini", "GPT-4o", "GPT-4.1", "GPT-5.2"],
  },
  {
    id: "google_genai",
    name: "Gemini",
    description: "Google's latest Gemini 2.0 and 2.5 Flash/Pro models.",
    models: ["Gemini 2.0 Flash", "Gemini 2.5 Flash", "Gemini 2.5 Pro"],
  },
];

const LLMSelectPanel = () => {
  const dispatch = useDispatch();
  const selectedProvider = useSelector(selectSelectedProvider);

  const handleSelect = (providerId: string) => {
    dispatch(setSelectedProvider(providerId));
  };

  return (
    <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FaMagic className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Model Routing</h2>
        </div>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 text-sm text-gray-700">
        <div className="space-y-2">
          <p className="font-medium text-gray-900">Routing Policy</p>
          <p className="text-xs text-gray-500 leading-relaxed">
            GriidAI automatically selects the best model per turn based on task complexity. 
            Choose your preferred provider family below.
          </p>
        </div>

        <div className="space-y-3">
          {LLM_PROVIDERS.map((provider) => {
            const isSelected = selectedProvider === provider.id || (!selectedProvider && provider.id === "openai");
            return (
              <div
                key={provider.id}
                onClick={() => handleSelect(provider.id)}
                className={`
                  relative cursor-pointer rounded-xl border-2 p-4 transition-all duration-200
                  ${isSelected 
                    ? "border-primary-500 bg-primary-50/30 ring-1 ring-primary-100" 
                    : "border-gray-100 hover:border-gray-200 bg-white"}
                `}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className={`font-semibold ${isSelected ? "text-primary-700" : "text-gray-800"}`}>
                    {provider.name}
                  </span>
                  {isSelected && <FiCheck className="text-primary-600 mt-0.5" size={16} />}
                </div>
                <p className="text-[11px] text-gray-500 mb-3 leading-snug">
                  {provider.description}
                </p>
                <div className="flex flex-wrap gap-1">
                  {provider.models.map((m) => (
                    <Chip 
                      key={m} 
                      size="sm" 
                      variant="flat" 
                      className="h-5 text-[9px] bg-gray-100 text-gray-600 border-none"
                    >
                      {m}
                    </Chip>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-2">
          <p className="text-[10px] text-gray-400 italic leading-relaxed">
            The specific model used for each message is displayed in the badge next to the assistant name.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LLMSelectPanel;
