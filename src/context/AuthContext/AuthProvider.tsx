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
  // 🚀 Stale-While-Revalidate: Initialize state from localStorage immediately
  // This ensures the user stays "logged in" even if the backend is down.
  const [tokens, setTokens] = useState<TokenPair | null>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored).tokens;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored).user;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const validateSession = async () => {
      // If no tokens found initially, we are definitely not logged in
      if (!tokens?.access_token) {
        setIsLoading(false);
        return;
      }

      try {
        // Validate token and get fresh user data
        const { data: freshUser } = await api.get<User>("/auth/me");

        // Sync local state with fresh data from server
        setUser(freshUser);
        
        // Re-persist to update any changed fields (credits, roles, etc.)
        const updatedTokens = {
          ...tokens,
          access_token: localStorage.getItem("access_token") || tokens.access_token,
          refresh_token: localStorage.getItem("refresh_token") || tokens.refresh_token,
        };
        persist(updatedTokens, freshUser);
      } catch (err: any) {
        // 🔐 IMPORTANT: Only clear auth if it's explicitly an auth error (401/403)
        // This means the token is actually INVALID or EXPIRED.
        if (err.response && (err.response.status === 401 || err.response.status === 403)) {
          console.warn("Session expired or invalid, logging out.", err);
          persist(null, null);
        } else {
          // 🌐 Backend is down or network error: DO NOT LOG OUT.
          // The user will remain in the "Stale" state (last known user/tokens).
          console.warn("Backend unavailable or network error. Keeping stale session state.", err);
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

  const login = useCallback(async (email: string, password: string) => {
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
  }, [persist]);

  const loginWithGoogle = useCallback((ref?: string, invite?: string) => {
    const baseUrl = config.apiBaseUrl.replace(/\/$/, "");
    let url = `${baseUrl}/auth/google/login`;
    
    const params = new URLSearchParams();
    if (ref) params.append("ref", ref);
    if (invite) params.append("invite", invite);
    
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

  const exchangeGoogleTicket = useCallback(async (ticket: string) => {
    const { data: tokenPair } = await api.get<TokenPair>("/auth/google/exchange", {
      params: { ticket },
    });
    await handleExternalAuth(tokenPair);
  }, [handleExternalAuth]);

  const requestOtp = useCallback(async (email: string, purpose: "register", invite_code?: string) => {
    await api.post("/auth/otp/request", { email, purpose, invite_code });
  }, []);

  const register = useCallback(async (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string,
    referral_code?: string,
    invite_code?: string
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
        invite_code: invite_code || undefined,
      }
    );

    persist(data.tokens, data.user);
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
      localStorage.removeItem("griidai_pending_ref");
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
      hasRole,
      login,
      loginWithGoogle,
      handleExternalAuth,
      exchangeGoogleTicket,
      requestOtp,
      register,
      logout,
    }),
    [
      tokens, 
      user, 
      isLoading, 
      hasRole, 
      login, 
      loginWithGoogle, 
      handleExternalAuth, 
      exchangeGoogleTicket,
      requestOtp, 
      register, 
      logout
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
