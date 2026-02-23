import { addToast } from "@heroui/react";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Tab,
  Tabs,
} from "@heroui/react";
import React, { useCallback, useEffect, useState } from "react";
import api from "../../axios/Axios";
import { useAuth } from "../../hooks/useAuth";
import { ErrorMessage } from "./ErrorMessage";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import { ToastMessage } from "./ToastMessage";
import type { LoginTab } from "./types";

const COMPANY_EMAIL_DOMAIN = "@techg-x.com";
const PASSWORD_POLICY =
  "Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special.";
const isStrongPassword = (value: string) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

const isCompanyEmail = (value: string) =>
  value.trim().toLowerCase().endsWith(COMPANY_EMAIL_DOMAIN);

const LoginModal: React.FC = () => {
  const { isLoginOpen, closeLogin, login, requestOtp, register, loginWithGoogle } = useAuth();

  const [tab, setTab] = useState<LoginTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  
  // State for OTP (Register only)
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setFirstName("");
    setLastName("");
    setOtp("");
    setOtpSent(false);
    setError(null);
    setToast(null);
    setTab("login");
  }, []);

  // Reset form when modal is closed (to ensure fresh state on next open)
  useEffect(() => {
    if (!isLoginOpen) {
      resetForm();
    }
  }, [isLoginOpen, resetForm]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      const trimmedEmail = email.trim();
      if (
        (tab === "login" || tab === "register") &&
        !isCompanyEmail(trimmedEmail)
      ) {
        const restrictedMessage =
          "Login is limited to approved email domains.";
        setToast(restrictedMessage);
        addToast({
          title: "Domain restricted",
          description: restrictedMessage,
          color: "danger",
        });
        setBusy(false);
        return;
      }

      // --- LOGIN LOGIC ---
      if (tab === "login") {
        await login(trimmedEmail, password);
        closeLogin();
      } 
      
      // --- REGISTER LOGIC ---
      else if (tab === "register") {
        if (!otpSent) {
             // Step 1: Request OTP for registration
             // Basic validation before sending OTP
             if (!password || !firstName || !confirmPassword) {
                 setError("Please fill in all required fields.");
                 setBusy(false);
                 return;
             }
             if (!isStrongPassword(password)) {
                 setError(PASSWORD_POLICY);
                 setBusy(false);
                 return;
             }
             if (password !== confirmPassword) {
                 setError("Passwords do not match.");
                 setBusy(false);
                 return;
             }
             await requestOtp(trimmedEmail, "register");
             setOtpSent(true);
             setToast("OTP sent to your email.");
        } else {
             // Step 2: Register with OTP
             await register(trimmedEmail, password, firstName, lastName, otp);
             closeLogin();
        }
      } 
      
      // --- FORGOT PASSWORD LOGIC ---
      else if (tab === "forgot") {
        const { data } = await api.post<{ message: string }>("/auth/forgot-password", {
          email,
        });
        setToast(data.message || "If an account exists with this email, a password reset email has been sent.");
        addToast({
          title: "Password Reset Email Sent",
          description: data.message || "If an account exists with this email, a password reset email has been sent.",
          color: "success",
        });
        // Clear email after successful submission
        setEmail("");
      }
    } catch (err: any) {
      console.error(err);
      const errorMessage = err?.response?.data?.detail ?? "Something went wrong";
      setError(errorMessage);
      addToast({
        title: "Error",
        description: errorMessage,
        color: "danger",
      });
      // Explicitly reset busy state on error if not handled by finally block (redundant safety)
      setBusy(false);
    } finally {
      // Always reset busy state
      setBusy(false);
    }
  };

  const closeHandler = () => {
    resetForm();
    setTab("login");
    closeLogin();
  };

  // Reset OTP state and toast when switching tabs
  const handleTabChange = (key: "login" | "register") => {
      setTab(key);
      setOtp("");
      setOtpSent(false);
      setError(null);
      setToast(null);
  };

  const getHeaderTitle = () => {
    if (tab === "forgot") return "Forgot Password";
    if (tab === "login") return "Welcome Back";
    return "Create Account";
  };

  if (!isLoginOpen) return null;

  return (
    <Modal
      isOpen={isLoginOpen}
      onClose={closeHandler}
      size="md"
      placement="center"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1 text-center">
          {getHeaderTitle()}
        </ModalHeader>

        <ModalBody className="px-6 pb-4">
          <ToastMessage message={toast} />
          <ErrorMessage message={error} />

          {tab !== "forgot" && (
            <Tabs
              fullWidth
              selectedKey={tab}
              variant="solid"
              onSelectionChange={(key) => handleTabChange(key as "login" | "register")}
              className="mb-4"
            >
              <Tab key="login" title="Login" />
              <Tab key="register" title="Register" />
            </Tabs>
          )}

          {tab === "login" && (
            <LoginForm
              email={email}
              password={password}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onSubmit={onSubmit}
              onForgotPassword={() => {
                  setTab("forgot");
                  setToast(null);
                  setError(null);
              }}
              onGoogleLogin={loginWithGoogle}
              isLoading={busy}
            />
          )}

          {tab === "register" && (
            <RegisterForm
              email={email}
              password={password}
              confirmPassword={confirmPassword}
              firstName={firstName}
              lastName={lastName}
              otp={otp}
              otpSent={otpSent}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onConfirmPasswordChange={setConfirmPassword}
              onFirstNameChange={setFirstName}
              onLastNameChange={setLastName}
              onOtpChange={setOtp}
              onSubmit={onSubmit}
              onGoogleLogin={loginWithGoogle}
              isLoading={busy}
            />
          )}

          {tab === "forgot" && (
            <ForgotPasswordForm
              email={email}
              onEmailChange={setEmail}
              onSubmit={onSubmit}
              isLoading={busy}
            />
          )}
        </ModalBody>

        <ModalFooter className="justify-center">
          {tab === "forgot" && (
            <Button variant="light" size="sm" onPress={() => {
                setTab("login");
                setToast(null);
                setError(null);
            }}>
              Back to Login
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default LoginModal;
