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
import React, { useState } from "react";
import api from "../../axios/Axios";
import { useAuth } from "../../hooks/useAuth";
import { ErrorMessage } from "./ErrorMessage";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import { ToastMessage } from "./ToastMessage";
import type { LoginTab } from "./types";

const COMPANY_EMAIL_DOMAIN = "@techg-x.com";

const isCompanyEmail = (value: string) =>
  value.trim().toLowerCase().endsWith(COMPANY_EMAIL_DOMAIN);

const LoginModal: React.FC = () => {
  const { isLoginOpen, closeLogin, login, register } = useAuth();

  const [tab, setTab] = useState<LoginTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const resetForm = () => {
    setEmail("");
    setPassword("");
    setFirstName("");
    setLastName("");
    setError(null);
    setToast(null);
  };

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
      if (tab === "login") {
        await login(trimmedEmail, password);
        closeLogin();
      } else if (tab === "register") {
        await register(trimmedEmail, password, firstName, lastName);
        closeLogin();
      } else if (tab === "forgot") {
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
    } finally {
      setBusy(false);
    }
  };

  const closeHandler = () => {
    resetForm();
    setTab("login");
    closeLogin();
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
              onSelectionChange={(key) => setTab(key as "login" | "register")}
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
              onForgotPassword={() => setTab("forgot")}
              isLoading={busy}
            />
          )}

          {tab === "register" && (
            <RegisterForm
              email={email}
              password={password}
              firstName={firstName}
              lastName={lastName}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onFirstNameChange={setFirstName}
              onLastNameChange={setLastName}
              onSubmit={onSubmit}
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
            <Button variant="light" size="sm" onPress={() => setTab("login")}>
              Back to Login
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default LoginModal;
