import React, { useEffect, useState } from "react";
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

    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const value = e.target.value;
        setSelectedModel(value);
        if (sessionId) {
            localStorage.setItem(`llm_model_${sessionId}`, value);
        }
    };

    return (
        <select
            value={selectedModel}
            onChange={handleChange}
            className="border border-gray-300 rounded-md px-3 py-1 text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
            {LLM_PROVIDERS.map((provider) =>
                provider.models.map((model) => (
                    <option
                        key={`${provider.provider}/${model}`}
                        value={`${provider.provider}/${model}`}
                    >
                        {`${provider.provider.toUpperCase()} - ${model}`}
                    </option>
                ))
            )}
        </select>
    );
};

export default LLMSelect;
