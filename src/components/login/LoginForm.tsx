import { Button, Input, Link } from "@heroui/react";
import React from "react";
import { PasswordInput } from "./PasswordInput";

interface LoginFormProps {
  email: string;
  password: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onForgotPassword: () => void;
  isLoading: boolean;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  email,
  password,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onForgotPassword,
  isLoading,
}) => {
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <Input
        type="email"
        label="Email"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        isRequired
        fullWidth
        autoComplete="username"
      />

      <PasswordInput
        value={password}
        onChange={onPasswordChange}
        autoComplete="current-password"
      />

      <div className="flex justify-end items-center text-sm">
        <button
          type="button"
          onClick={onForgotPassword}
          className="text-gray-500 hover:text-gray-700"
        >
          Forgot password?
        </button>
      </div>

      <Button
        type="submit"
        color="primary"
        variant="solid"
        fullWidth
        isLoading={isLoading}
      >
        {isLoading ? "Please wait..." : "Sign In"}
      </Button>
    </form>
  );
};

