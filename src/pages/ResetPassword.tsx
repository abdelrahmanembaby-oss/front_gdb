import { Button, Card, CardBody, CardHeader, addToast } from "@heroui/react";
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../axios/Axios";
import { ErrorMessage } from "../components/login/ErrorMessage";
import { PasswordInput } from "../components/login/PasswordInput";
import { ToastMessage } from "../components/login/ToastMessage";

const PASSWORD_POLICY =
  "Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special.";
const isStrongPassword = (value: string) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

const ResetPassword: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Invalid or missing reset token. Please request a new password reset.");
    }
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setToast(null);

    if (!token) {
      setError("Invalid or missing reset token. Please request a new password reset.");
      return;
    }

    // Validate passwords match
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!isStrongPassword(newPassword)) {
      setError(PASSWORD_POLICY);
      return;
    }

    setIsLoading(true);

    try {
      const { data } = await api.post<{ message: string }>("/auth/reset-password", {
        token,
        new_password: newPassword,
      });

      setToast(data.message || "Password reset successful.");
      addToast({
        title: "Password Reset Successful",
        description: "Your password has been reset successfully. You can now login with your new password.",
        color: "success",
      });

      // Redirect to login after a short delay
      setTimeout(() => {
        navigate("/");
      }, 2000);
    } catch (err: any) {
      console.error(err);
      const errorMessage = err?.response?.data?.detail ?? "Failed to reset password. Please try again.";
      setError(errorMessage);
      addToast({
        title: "Error",
        description: errorMessage,
        color: "danger",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="flex flex-col gap-1 text-center">
          <h1 className="text-2xl font-bold">Reset Password</h1>
          <p className="text-sm text-gray-500">
            Enter your new password below
          </p>
        </CardHeader>
        <CardBody>
          <ToastMessage message={toast} />
          <ErrorMessage message={error} />

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <PasswordInput
              value={newPassword}
              onChange={setNewPassword}
              label="New Password"
              autoComplete="new-password"
              isRequired
              description={PASSWORD_POLICY}
            />

            <PasswordInput
              value={confirmPassword}
              onChange={setConfirmPassword}
              label="Confirm New Password"
              autoComplete="new-password"
              isRequired
            />

            <Button
              type="submit"
              color="primary"
              variant="solid"
              fullWidth
              isLoading={isLoading}
              isDisabled={!token}
            >
              {isLoading ? "Resetting Password..." : "Reset Password"}
            </Button>

            <Button
              variant="light"
              size="sm"
              fullWidth
              onPress={() => navigate("/")}
            >
              Back to Login
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
};

export default ResetPassword;
