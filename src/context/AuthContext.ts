import { createContext } from "react";
import type { Token } from "../types/Token";

export type AuthContextShape = {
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

export const AuthContext = createContext<AuthContextShape | undefined>(
  undefined
);
