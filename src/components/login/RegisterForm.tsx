import { Button, Input } from "@heroui/react";
import React from "react";
import { PasswordInput } from "./PasswordInput";

interface RegisterFormProps {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  otp: string;
  otpSent: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onOtpChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  email,
  password,
  confirmPassword,
  firstName,
  lastName,
  otp,
  otpSent,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onFirstNameChange,
  onLastNameChange,
  onOtpChange,
  onSubmit,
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
        isDisabled={otpSent}
      />

      <Input
        type="text"
        label="First Name"
        value={firstName}
        onChange={(e) => onFirstNameChange(e.target.value)}
        isRequired
        fullWidth
        isDisabled={otpSent}
      />

      <Input
        type="text"
        label="Last Name (optional)"
        value={lastName}
        onChange={(e) => onLastNameChange(e.target.value)}
        fullWidth
        isDisabled={otpSent}
      />

      <PasswordInput
        value={password}
        onChange={onPasswordChange}
        autoComplete="new-password"
        isDisabled={otpSent}
        description="Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special."
      />

      <PasswordInput
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        label="Confirm Password"
        autoComplete="new-password"
        isDisabled={otpSent}
      />

      {otpSent && (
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
      )}

      <Button
        type="submit"
        color="primary"
        variant="solid"
        fullWidth
        isLoading={isLoading}
      >
        {isLoading
          ? "Please wait..."
          : otpSent
          ? "Verify & Create Account"
          : "Send Verification Code"}
      </Button>
    </form>
  );
};
