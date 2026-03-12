import { Button, Input } from "@heroui/react";
import React from "react";
import { FcGoogle } from "react-icons/fc";
import { PasswordInput } from "./PasswordInput";

interface RegisterFormProps {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  referralCode: string;
  otp: string;
  otpSent: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onReferralCodeChange: (value: string) => void;
  onOtpChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleLogin: () => void;
  isLoading: boolean;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  email,
  password,
  confirmPassword,
  firstName,
  lastName,
  referralCode,
  otp,
  otpSent,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onFirstNameChange,
  onLastNameChange,
  onReferralCodeChange,
  onOtpChange,
  onSubmit,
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
        isDisabled={otpSent}
      />

      <div className="flex gap-3">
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
          label="Last Name"
          value={lastName}
          onChange={(e) => onLastNameChange(e.target.value)}
          fullWidth
          isDisabled={otpSent}
        />
      </div>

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

      <Input
        type="text"
        label="Referral Code (Optional)"
        placeholder="GRIID-XXXXXX"
        value={referralCode}
        onChange={(e) => onReferralCodeChange(e.target.value)}
        fullWidth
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

      {!otpSent && (
        <>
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
            Sign up with Google
          </Button>
        </>
      )}
    </form>
  );
};
