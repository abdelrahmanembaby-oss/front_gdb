import { Button, Input } from "@heroui/react";
import React from "react";

interface ForgotPasswordFormProps {
  email: string;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({
  email,
  onEmailChange,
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

      <Button
        type="submit"
        color="primary"
        variant="solid"
        fullWidth
        isLoading={isLoading}
      >
        {isLoading ? "Please wait..." : "Send Reset Link"}
      </Button>
    </form>
  );
};

