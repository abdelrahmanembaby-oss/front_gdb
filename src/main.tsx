import { HeroUIProvider } from "@heroui/react";
import { ToastProvider } from "@heroui/toast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { AuthProvider } from "./context/AuthContext/AuthProvider";
import "./index.css";
import store from "./redux/store";

const CHUNK_RELOAD_KEY = "griidai_chunk_reload_once";

const isChunkLoadFailure = (message: string): boolean => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("failed to fetch dynamically imported module") ||
    normalized.includes("importing a module script failed") ||
    normalized.includes("chunkloaderror") ||
    normalized.includes("loading chunk")
  );
};

const reloadForChunkFailureOnce = (): void => {
  if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === "1") return;
  sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
  window.location.reload();
};

window.addEventListener("error", (event) => {
  const message = String(event.error?.message || event.message || "");
  if (isChunkLoadFailure(message)) {
    reloadForChunkFailureOnce();
  }
});

window.addEventListener("unhandledrejection", (event) => {
  const message = String(event.reason?.message || event.reason || "");
  if (isChunkLoadFailure(message)) {
    reloadForChunkFailureOnce();
  }
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 3,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <Provider store={store}>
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
        </Provider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>
);
