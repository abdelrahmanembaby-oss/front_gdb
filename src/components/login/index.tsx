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
import { SessionSelection } from "./SessionSelection";
import { ToastMessage } from "./ToastMessage";
import type { LoginTab, ActiveSession } from "./types";

const PASSWORD_POLICY =
  "Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special.";
const isStrongPassword = (value: string) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

const LoginModal: React.FC = () => {
  const { isLoginOpen, closeLogin, login, requestOtp, register, loginWithGoogle, sessionLimitData, clearSessionLimit } = useAuth();

  const [tab, setTab] = useState<LoginTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  
  // State for session selection
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  
  // State for OTP (Register only)
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Sync sessionLimitData from context
  useEffect(() => {
    if (sessionLimitData) {
      setEmail(sessionLimitData.email);
      setActiveSessions(sessionLimitData.sessions);
      setTab("sessions");
    }
  }, [sessionLimitData]);

  // 🚀 Capture Referral Code from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      setReferralCode(ref);
      // Auto switch to register tab if ref is present and modal opens
      if (isLoginOpen) {
        setTab("register");
      }
    }
  }, [isLoginOpen]);

  const resetForm = useCallback(() => {
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setFirstName("");
    setLastName("");
    setReferralCode("");
    setOtp("");
    setOtpSent(false);
    setError(null);
    setToast(null);
    setTab("login");
    setActiveSessions([]);
  }, []);

  // Reset form when modal is closed (to ensure fresh state on next open)
  useEffect(() => {
    if (!isLoginOpen) {
      resetForm();
    }
  }, [isLoginOpen, resetForm]);

  const onSubmit = async (e: React.FormEvent, revokeSessionId?: string) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      const trimmedEmail = email.trim();

      // --- LOGIN LOGIC ---
      if (tab === "login" || tab === "sessions") {
        if (tab === "sessions" && sessionLimitData) {
          // 🚀 Google OAuth Path: Re-trigger Google login with revoke ID
          loginWithGoogle(revokeSessionId, referralCode);
          return; // Browser will redirect
        }
        
        await login(trimmedEmail, password, revokeSessionId);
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
             await register(trimmedEmail, password, firstName, lastName, otp, referralCode);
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
      const detail = err?.response?.data?.detail;
      
      // 🔹 Concurrency Limit Handling
      if (err.response?.status === 403 && typeof detail === 'object' && detail.code === 'CONCURRENCY_LIMIT_REACHED') {
        setActiveSessions(detail.active_sessions);
        setTab("sessions");
        return; // Don't reset busy or error, just switch tab
      }

      const errorMessage = typeof detail === 'string' ? detail : (detail?.message ?? "Something went wrong");
      
      // 🚀 Smart UX: Switch to Login tab if email is already registered
      if (tab === "register" && (errorMessage.includes("already registered") || errorMessage.includes("already linked to a Google account"))) {
          setTab("login");
          setOtpSent(false);
          setError(null);
          addToast({
            title: "Account Exists",
            description: "You already have an account. Please sign in.",
            color: "primary",
          });
          return;
      }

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
  const handleTabChange = (key: string) => {
      setTab(key as LoginTab);
      setOtp("");
      setOtpSent(false);
      setError(null);
      setToast(null);
      setActiveSessions([]);
      clearSessionLimit();
  };

  const getHeaderTitle = () => {
    if (tab === "forgot") return "Forgot Password";
    if (tab === "login") return "Welcome Back";
    if (tab === "sessions") return "Session Limit";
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

          {tab !== "forgot" && tab !== "sessions" && (
            <Tabs
              fullWidth
              selectedKey={tab}
              variant="solid"
              onSelectionChange={(key) => handleTabChange(key as string)}
              className="mb-4"
            >
              <Tab key="login" title="Login" />
              <Tab key="register" title="Register" />
            </Tabs>
          )}

          {tab === "sessions" && (
            <SessionSelection
              sessions={activeSessions}
              isLoading={busy}
              onSelect={(sessionId) => onSubmit(null as any, sessionId)}
              onBack={() => {
                setTab("login");
                clearSessionLimit();
              }}
            />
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
              onGoogleLogin={() => loginWithGoogle()}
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
              referralCode={referralCode}
              otp={otp}
              otpSent={otpSent}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onConfirmPasswordChange={setConfirmPassword}
              onFirstNameChange={setFirstName}
              onLastNameChange={setLastName}
              onReferralCodeChange={setReferralCode}
              onOtpChange={setOtp}
              onSubmit={onSubmit}
              onGoogleLogin={() => loginWithGoogle(undefined, referralCode)}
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
