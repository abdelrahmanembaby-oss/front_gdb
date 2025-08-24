import { Select, SelectItem, SelectSection } from "@heroui/react";
import React, { useEffect, useState, type ChangeEvent } from "react";
import { useParams } from "react-router-dom";

interface ModelOption {
  provider: string;
  models: string[];
}

interface LLMSelectProps {
  defaultModel?: string;
}

const LLMSelect: React.FC<LLMSelectProps> = ({
  defaultModel = "openai/gpt-4.1",
}) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const LLM_PROVIDERS: ModelOption[] = [
    { provider: "openai", models: ["gpt-4.1"] },
    { provider: "google", models: ["gemini-2.5-pro"] },
    { provider: "ollama", models: ["gpt-oss-20b"] },
  ];

  const [selectedModel, setSelectedModel] = useState<string>("");

  useEffect(() => {
    let saved: string | null = null;
    if (sessionId) {
      saved = localStorage.getItem(`llm_model_${sessionId}`);
    }

    setSelectedModel(saved || defaultModel);
  }, [sessionId, defaultModel]);

  const handleSelectionChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setSelectedModel(value);
    if (sessionId) {
      localStorage.setItem(`llm_model_${sessionId}`, value);
    }
  };

  return (
    <Select
      selectedKeys={[selectedModel]}
      onChange={handleSelectionChange}
      label="Select LLM"
      isRequired
      size="sm"
      fullWidth={false}
      variant="bordered"
    >
      {LLM_PROVIDERS.map((provider) => (
        <SelectSection key={provider.provider} title={provider.provider}>
          {provider.models.map((model) => (
            <SelectItem key={`${provider.provider}/${model}`}>
              {`${provider.provider} - ${model}`}
            </SelectItem>
          ))}
        </SelectSection>
      ))}
    </Select>
  );
};

export default LLMSelect;
