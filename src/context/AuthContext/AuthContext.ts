import { createContext } from "react";

export type User = {
  id: string; // Changed from number to string (UUIDv7)
  email: string;
  first_name: string;
  last_name?: string;
  roles: string[];
  referral_code: string;
  current_credit_balance: number;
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
  isLoading: boolean;
  hasRole: (role: string | string[]) => boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (ref?: string, invite?: string) => void;
  handleExternalAuth: (tokens: TokenPair) => Promise<void>;
  exchangeGoogleTicket: (ticket: string) => Promise<void>;
  requestOtp: (email: string, purpose: "register", invite_code?: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    first_name: string,
    last_name?: string,
    otp?: string,
    referral_code?: string,
    invite_code?: string
  ) => Promise<void>;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextShape | undefined>(
  undefined
);
