import { Button, Input, Link } from "@heroui/react";
import React from "react";
import { PasswordInput } from "./PasswordInput";

interface LoginFormProps {
  email: string;
  password: string;
  otp: string;
  otpSent: boolean;
  loginMethod: "password" | "otp";
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onOtpChange: (value: string) => void;
  onLoginMethodChange: (method: "password" | "otp") => void;
  onSubmit: (e: React.FormEvent) => void;
  onForgotPassword: () => void;
  isLoading: boolean;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  email,
  password,
  otp,
  otpSent,
  loginMethod,
  onEmailChange,
  onPasswordChange,
  onOtpChange,
  onLoginMethodChange,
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
        isDisabled={otpSent && loginMethod === "otp"}
      />

      {loginMethod === "password" ? (
        <PasswordInput
          value={password}
          onChange={onPasswordChange}
          autoComplete="current-password"
        />
      ) : (
        otpSent && (
          <Input
            type="text"
            label="Verification Code"
            placeholder="Enter 6-digit code"
            value={otp}
            onChange={(e) => onOtpChange(e.target.value)}
            isRequired
            fullWidth
            maxLength={6}
          />
        )
      )}

      <div className="flex justify-between items-center text-sm">
        <Link
          as="button"
          type="button"
          size="sm"
          onPress={() =>
            onLoginMethodChange(loginMethod === "password" ? "otp" : "password")
          }
        >
          {loginMethod === "password"
            ? "Login with Code"
            : "Login with Password"}
        </Link>

        {loginMethod === "password" && (
          <button
            type="button"
            onClick={onForgotPassword}
            className="text-gray-500 hover:text-gray-700"
          >
            Forgot password?
          </button>
        )}
      </div>

      <Button
        type="submit"
        color="primary"
        variant="solid"
        fullWidth
        isLoading={isLoading}
      >
        {isLoading
          ? "Please wait..."
          : loginMethod === "password"
          ? "Sign In"
          : otpSent
          ? "Verify & Sign In"
          : "Send Login Code"}
      </Button>
    </form>
  );
};

