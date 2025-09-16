import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../axios/Axios";
import type { TokenPair } from "../types/Token";
import { AuthContext } from "./AuthContext";

const STORAGE_KEY = "griidai.auth";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tokens, setTokens] = useState<TokenPair | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setTokens(parsed.tokens ?? null);
        setEmail(parsed.email ?? null);
      } catch (err) {
        console.error("Failed to parse auth from localStorage", err);
      }
    }
  }, []);

  const persist = (t: TokenPair | null, e: string | null) => {
    setTokens(t);
    setEmail(e);
    if (t) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tokens: t, email: e }));
      localStorage.setItem("access_token", t.access_token || "");
      localStorage.setItem("refresh_token", t.refresh_token || "");
    } else {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
    }
  };

  const login = async (username: string, password: string) => {
    const body = new URLSearchParams({
      username,
      password,
      grant_type: "password",
    });
    const { data } = await api.post<TokenPair>("/auth/login", body, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    persist(data, username);
    setIsLoginOpen(false);
  };

  const register = async (userEmail: string, password: string) => {
    const { data } = await api.post<TokenPair>("/auth/register", {
      email: userEmail,
      password,
    });
    if (data?.access_token) {
      persist(data, userEmail);
      setIsLoginOpen(false);
    } else {
      await login(userEmail, password);
    }
  };

  const logout = () => {
    persist(null, null);
    queryClient.clear();
    navigate("/", { replace: true });
  };

  const value = useMemo(
    () => ({
      tokens,
      email,
      isAuthenticated: !!tokens?.access_token,
      isLoginOpen,
      openLogin: () => setIsLoginOpen(true),
      closeLogin: () => setIsLoginOpen(false),
      login,
      register,
      logout,
    }),
    [tokens, email, isLoginOpen]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
