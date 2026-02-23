import { Button, Input, Link } from "@heroui/react";
import React from "react";
import { FcGoogle } from "react-icons/fc";
import { PasswordInput } from "./PasswordInput";

interface LoginFormProps {
  email: string;
  password: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onForgotPassword: () => void;
  onGoogleLogin: () => void;
  isLoading: boolean;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  email,
  password,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onForgotPassword,
  onGoogleLogin,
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

      <div className="relative my-2">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200"></div>
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-gray-500">Or continue with</span>
        </div>
      </div>

      <Button
        type="button"
        variant="bordered"
        fullWidth
        onPress={onGoogleLogin}
        startContent={<FcGoogle className="h-5 w-5" />}
      >
        Sign in with Google
      </Button>
    </form>
  );
};

