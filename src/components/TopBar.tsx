import { Button } from "@heroui/react";
import React from "react";
import { useAuth } from "../hooks/useAuth";
import LLMSelect from "./LLMSelect";

const TopBar: React.FC = () => {
  const { isAuthenticated, email, openLogin, logout } = useAuth();

  return (
    <div className="sticky top-0 z-20 shadow-sm flex justify-between items-center px-5 py-3 border-gray-200">
      <div className="flex items-center space-x-3">
        <div>
          <img
            src="/logo-text.png"
            alt="GriidAi Logo"
            className="h-11 object-contain"
          />
        </div>
        <LLMSelect />
      </div>

      <div className="flex items-center gap-5 text-gray-700 text-sm">
        <span className="cursor-pointer">Help</span>
        <span className="cursor-pointer">API 🔗</span>
        {!isAuthenticated ? (
          <Button onPress={openLogin} variant="flat" color="success">
            Login
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-gray-600">{email}</span>
            <Button variant="flat" onPress={logout} color="danger">
              Logout
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopBar;
