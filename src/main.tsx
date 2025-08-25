import { HeroUIProvider } from "@heroui/react";
import { ToastProvider } from "@heroui/toast";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { AuthProvider } from "./context/AuthContext";
import "./index.css";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <HeroUIProvider>
          <ToastProvider
            toastProps={{
              color: "primary",
              variant: "flat",
              timeout: 2000,
              hideIcon: true,
              classNames: {
                closeButton:
                  "opacity-100 absolute right-4 top-1/2 -translate-y-1/2",
              },
            }}
          />
          <App />
        </HeroUIProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
