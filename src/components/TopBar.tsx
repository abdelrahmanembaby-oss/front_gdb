import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";

const LLM_OPTIONS = ["openai", "google", "ollama"];

const TopBar: React.FC = () => {
  const { isAuthenticated, email, openLogin, logout } = useAuth();

  const [selectedModel, setSelectedModel] = useState<string>(() => {
    return localStorage.getItem("llm_model") || "openai";
  });

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setSelectedModel(value);
    localStorage.setItem("llm_model", value);
  };

  return (
    <div className="flex justify-between items-center px-5 py-3 border-b border-gray-200 bg-white">
      <div className="flex items-center space-x-3">
        <img
          src="/GriidAiLogo.png"
          alt="GriidAi Logo"
          className="h-11 object-contain"
        />
        <select
          value={selectedModel}
          onChange={handleChange}
          className="border border-gray-300 rounded-md px-3 py-1 text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          {LLM_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-5 text-gray-700 text-sm">
        <span className="cursor-pointer">Help</span>
        <span className="cursor-pointer">API 🔗</span>
        {!isAuthenticated ? (
          <button
            onClick={openLogin}
            className="rounded-full bg-black px-4 py-1.5 font-medium text-white"
          >
            Login
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-gray-600">{email}</span>
            <button
              onClick={logout}
              className="rounded-full bg-gray-200 px-3 py-1.5"
            >
              Logout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopBar;
