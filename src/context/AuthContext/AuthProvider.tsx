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
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const validateSession = async () => {
      const accessToken = localStorage.getItem("access_token");
      const refreshToken = localStorage.getItem("refresh_token");

      if (!accessToken || !refreshToken) {
        setIsLoading(false);
        return;
      }

      try {
        // Validate token and get user with roles from backend
        const { data } = await api.get<{ id: number; email: string; first_name: string; last_name?: string; roles: string[] }>("/auth/me");

        const tokens: TokenPair = {
          access_token: accessToken,
          refresh_token: refreshToken,
          token_type: "bearer",
          expires_at: "", // Not needed for validation
          refresh_expires_at: "", // Not needed for validation
        };

        setUser(data);
        setTokens(tokens);
      } catch (err) {
        // Token invalid or expired, clear auth
        console.error("Session validation failed", err);
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
      } finally {
        setIsLoading(false);
      }
    };

    validateSession();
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

  const requestOtp = async (email: string, purpose: "register") => {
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

  const hasRole = useMemo(() => {
    return (role: string | string[]): boolean => {
      if (!user || !user.roles) return false;
      const roles = Array.isArray(role) ? role : [role];
      return roles.some((r) => user.roles.includes(r));
    };
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      tokens,
      isAuthenticated: !!tokens?.access_token,
      isLoading,
      isLoginOpen,
      hasRole,
      openLogin: () => setIsLoginOpen(true),
      closeLogin: () => setIsLoginOpen(false),
      login,
      requestOtp,
      register,
      logout,
    }),
    [tokens, user, isLoading, isLoginOpen, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
