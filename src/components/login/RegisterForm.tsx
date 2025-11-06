import { Button, Input } from "@heroui/react";
import React from "react";
import { PasswordInput } from "./PasswordInput";

interface RegisterFormProps {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  email,
  password,
  firstName,
  lastName,
  onEmailChange,
  onPasswordChange,
  onFirstNameChange,
  onLastNameChange,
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
      />

      <Input
        type="text"
        label="First Name"
        value={firstName}
        onChange={(e) => onFirstNameChange(e.target.value)}
        isRequired
        fullWidth
      />

      <Input
        type="text"
        label="Last Name (optional)"
        value={lastName}
        onChange={(e) => onLastNameChange(e.target.value)}
        fullWidth
      />

      <PasswordInput
        value={password}
        onChange={onPasswordChange}
        autoComplete="new-password"
      />

      <Button
        type="submit"
        color="primary"
        variant="solid"
        fullWidth
        isLoading={isLoading}
      >
        {isLoading ? "Please wait..." : "Create Account"}
      </Button>
    </form>
  );
};

