import React from "react";
import { useAuth } from "../context/AuthContext";
import LLMSelect from "./LLMSelect";


const TopBar: React.FC = () => {
  const { isAuthenticated, email, openLogin, logout } = useAuth();

  return (
    <div className="flex justify-between items-center px-5 py-3 border-b border-gray-200 bg-white">
      <div className="flex items-center space-x-3">
        <img
          src="/GriidAiLogo.png"
          alt="GriidAi Logo"
          className="h-11 object-contain"
        />

        <LLMSelect />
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
