import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { config } from "../../config/config";
import { AuthContext, type TokenPair, type User } from "./AuthContext";

const STORAGE_KEY = "griidai.auth";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [tokens, setTokens] = useState<TokenPair | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [sessionLimitData, setSessionLimitData] = useState<{ email: string; sessions: any[] } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const openLogin = useCallback(() => setIsLoginOpen(true), []);
  const closeLogin = useCallback(() => {
    setIsLoginOpen(false);
    setSessionLimitData(null);
  }, []);

  const openSessionLimit = useCallback((email: string, sessions: any[]) => {
    setSessionLimitData({ email, sessions });
    setIsLoginOpen(true);
  }, []);

  const clearSessionLimit = useCallback(() => {
    setSessionLimitData(null);
  }, []);

  useEffect(() => {
    const validateSession = async () => {
      // Always try to fetch user if we have a token, otherwise just stop loading
      const accessToken = localStorage.getItem("access_token");
      
      if (!accessToken) {
        setIsLoading(false);
        return;
      }

      try {
        // Validate token and get user with roles from backend
        const { data } = await api.get<{ id: string; email: string; first_name: string; last_name?: string; roles: string[] }>("/auth/me");

        const refreshToken = localStorage.getItem("refresh_token") || "";
        const tokens: TokenPair = {
          access_token: accessToken,
          refresh_token: refreshToken,
          token_type: "bearer",
          expires_at: "", // Not needed for validation
          refresh_expires_at: "", // Not needed for validation
        };

        setUser(data);
        setTokens(tokens);
      } catch (err: any) {
        // Only clear auth if it's explicitly an auth error (401/403)
        // If the backend is down (500, network error), keep the token
        if (err.response && (err.response.status === 401 || err.response.status === 403)) {
          console.warn("Session expired or invalid, logging out.", err);
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          setTokens(null);
          setUser(null);
        } else {
          console.warn("Backend unavailable or network error. Keeping session state.", err);
        }
      } finally {
        setIsLoading(false);
      }
    };

    validateSession();
  }, []);

  const persist = useCallback((tokens: TokenPair | null, user: User | null) => {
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
  }, []);

  const login = useCallback(async (email: string, password: string, revokeSessionId?: string) => {
    const body = new URLSearchParams({
      username: email,
      password,
      grant_type: "password",
    });
    if (revokeSessionId) {
      body.append("revoke_session_id", revokeSessionId);
    }
    const { data } = await api.post<{ user: User; tokens: TokenPair }>(
      "/auth/login",
      body,
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }
    );
    persist(data.tokens, data.user);
    setIsLoginOpen(false);
  }, [persist]);

  const loginWithGoogle = useCallback((revokeSessionId?: string, ref?: string) => {
    const baseUrl = config.apiBaseUrl.replace(/\/$/, "");
    let url = `${baseUrl}/auth/google/login`;
    
    const params = new URLSearchParams();
    if (revokeSessionId) params.append("revoke_session_id", revokeSessionId);
    if (ref) params.append("ref", ref);
    
    if (params.toString()) {
      url += `?${params.toString()}`;
    }
    
    console.log("[Auth] Redirecting to Google Login:", url);
    window.location.href = url;
  }, []);

  const handleExternalAuth = useCallback(async (tokenPair: TokenPair) => {
    setIsLoading(true);
    try {
      // 🔹 Bootstrap Fetch: Pass token explicitly to avoid relying on interceptor/localStorage
      const { data: userData } = await api.get<User>("/auth/me", {
        headers: { Authorization: `Bearer ${tokenPair.access_token}` },
      });

      // Unified atomic save
      persist(tokenPair, userData);
    } catch (err) {
      console.error("External auth finalization failed", err);
      persist(null, null);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [persist]);

  const requestOtp = useCallback(async (email: string, purpose: "register") => {
    await api.post("/auth/otp/request", { email, purpose });
  }, []);

  const register = useCallback(async (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string,
    referral_code?: string
  ) => {
    const { data } = await api.post<{ user: User; tokens: TokenPair }>(
      "/auth/register",
      {
        email,
        password,
        first_name,
        last_name: last_name || undefined,
        otp,
        referral_code: referral_code || undefined,
      }
    );

    persist(data.tokens, data.user);
    setIsLoginOpen(false);
  }, [persist]);

  const logout = useCallback(async () => {
    try {
      // 🔹 Server-side logout: Inform backend to revoke the session
      await api.post("/auth/logout");
    } catch (err) {
      console.warn("Backend logout failed (session may already be expired):", err);
    } finally {
      // Always clear local state regardless of server response
      persist(null, null);
      queryClient.clear();
      navigate("/", { replace: true });
    }
  }, [persist, queryClient, navigate]);

  const hasRole = useCallback((role: string | string[]): boolean => {
    if (!user || !user.roles) return false;
    const roles = Array.isArray(role) ? role : [role];
    return roles.some((r) => user.roles.includes(r));
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      tokens,
      isAuthenticated: !!tokens?.access_token,
      isLoading,
      isLoginOpen,
      sessionLimitData,
      hasRole,
      openLogin,
      openSessionLimit,
      clearSessionLimit,
      closeLogin,
      login,
      loginWithGoogle,
      handleExternalAuth,
      requestOtp,
      register,
      logout,
    }),
    [
      tokens, 
      user, 
      isLoading, 
      isLoginOpen, 
      sessionLimitData,
      hasRole, 
      openLogin,
      openSessionLimit,
      clearSessionLimit,
      closeLogin,
      login, 
      loginWithGoogle, 
      handleExternalAuth, 
      requestOtp, 
      register, 
      logout
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
