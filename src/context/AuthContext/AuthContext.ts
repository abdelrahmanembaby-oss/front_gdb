import { createContext } from "react";

export type User = {
  id: number;
  email: string;
  first_name: string;
  last_name?: string;
};

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
  refresh_expires_at: string;
};

export type AuthContextShape = {
  user: User | null;
  tokens: TokenPair | null;
  isAuthenticated: boolean;
  isLoginOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  login: (email: string, password: string) => Promise<void>;
  loginWithOtp: (email: string, otp: string) => Promise<void>;
  requestOtp: (email: string, purpose: "login" | "register") => Promise<void>;
  register: (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string
  ) => Promise<void>;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextShape | undefined>(
  undefined
);
