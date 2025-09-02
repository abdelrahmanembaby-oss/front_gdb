import { useQueryClient } from "@tanstack/react-query";
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import api from "../axios/Axios";

type Token = { access_token: string; token_type: string; expires_at?: string };

type AuthContextShape = {
  token: Token | null;
  email: string | null;
  isAuthenticated: boolean;
  isLoginOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextShape | undefined>(undefined);

const STORAGE_KEY = "griidai.auth";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [token, setToken] = useState<Token | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setToken(parsed.token ?? null);
        setEmail(parsed.email ?? null);
      } catch (err) {
        console.error("Failed to parse auth from localStorage", err);
      }
    }
  }, []);

  const persist = (t: Token | null, e: string | null) => {
    setToken(t);
    setEmail(e);
    if (t) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: t, email: e }));
      localStorage.setItem("access_token", t.access_token || "");
    } else {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("access_token");
    }
  };

  const login = async (username: string, password: string) => {
    const body = new URLSearchParams({
      username,
      password,
      grant_type: "password",
    });
    const { data } = await api.post<Token>("/auth/login", body, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    persist(data, username);
    setIsLoginOpen(false);
  };

  const register = async (userEmail: string, password: string) => {
    const { data } = await api.post<{ token?: Token }>("/auth/register", {
      email: userEmail,
      password,
    });
    if (data?.token?.access_token) {
      persist(data.token, userEmail);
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
      token,
      email,
      isAuthenticated: !!token?.access_token,
      isLoginOpen,
      openLogin: () => setIsLoginOpen(true),
      closeLogin: () => setIsLoginOpen(false),
      login,
      register,
      logout,
    }),
    [token, email, isLoginOpen]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
