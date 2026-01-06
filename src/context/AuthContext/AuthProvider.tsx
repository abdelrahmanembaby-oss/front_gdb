import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { AuthContext, type TokenPair, type User } from "./AuthContext";

const STORAGE_KEY = "griidai.auth";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [tokens, setTokens] = useState<TokenPair | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setTokens(parsed.tokens ?? null);
        setUser(parsed.user ?? null);
      } catch (err) {
        console.error("Failed to parse auth from localStorage", err);
      }
    }
  }, []);

  const persist = (tokens: TokenPair | null, user: User | null) => {
    setTokens(tokens);
    setUser(user);
    if (tokens && user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tokens, user }));
      localStorage.setItem("access_token", tokens.access_token);
      localStorage.setItem("refresh_token", tokens.refresh_token);
    } else {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
    }
  };

  const login = async (email: string, password: string) => {
    const body = new URLSearchParams({
      username: email,
      password,
      grant_type: "password",
    });
    const { data } = await api.post<{ user: User; tokens: TokenPair }>(
      "/auth/login",
      body,
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }
    );
    persist(data.tokens, data.user);
    setIsLoginOpen(false);
  };

  const loginWithOtp = async (email: string, otp: string) => {
    const { data } = await api.post<{ user: User; tokens: TokenPair }>(
      "/auth/otp/login",
      { email, otp, purpose: "login" }
    );
    persist(data.tokens, data.user);
    setIsLoginOpen(false);
  };

  const requestOtp = async (email: string, purpose: "login" | "register") => {
    await api.post("/auth/otp/request", { email, purpose });
  };

  const register = async (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string
  ) => {
    const { data } = await api.post<{ user: User; tokens: TokenPair }>(
      "/auth/register",
      {
        email,
        password,
        first_name,
        last_name: last_name || undefined,
        otp,
      }
    );

    persist(data.tokens, data.user);
    setIsLoginOpen(false);
  };

  const logout = () => {
    persist(null, null);
    queryClient.clear();
    navigate("/", { replace: true });
  };

  const value = useMemo(
    () => ({
      user,
      tokens,
      isAuthenticated: !!tokens?.access_token,
      isLoginOpen,
      openLogin: () => setIsLoginOpen(true),
      closeLogin: () => setIsLoginOpen(false),
      login,
      loginWithOtp,
      requestOtp,
      register,
      logout,
    }),
    [tokens, user, isLoginOpen]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
