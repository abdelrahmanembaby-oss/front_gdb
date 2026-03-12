import { createContext } from "react";

export type User = {
  id: string; // Changed from number to string (UUIDv7)
  email: string;
  first_name: string;
  last_name?: string;
  roles: string[];
};
export type User = {
  id: string; // Changed from number to string (UUIDv7)
  email: string;
  first_name: string;
  last_name?: string;
  roles: string[];
  referral_code: string;
  current_credit_balance: number;
};

// ... (other types)

export type AuthContextShape = {
  user: User | null;
  tokens: TokenPair | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isLoginOpen: boolean;
  sessionLimitData: { email: string; sessions: any[] } | null;
  hasRole: (role: string | string[]) => boolean;
  openLogin: () => void;
  openSessionLimit: (email: string, sessions: any[]) => void;
  clearSessionLimit: () => void;
  closeLogin: () => void;
  login: (email: string, password: string, revokeSessionId?: string) => Promise<void>;
  loginWithGoogle: (revokeSessionId?: string, ref?: string) => void;
  handleExternalAuth: (tokens: TokenPair) => Promise<void>;
  requestOtp: (email: string, purpose: "register") => Promise<void>;
  register: (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string,
    referral_code?: string
  ) => Promise<void>;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextShape | undefined>(
  undefined
);
