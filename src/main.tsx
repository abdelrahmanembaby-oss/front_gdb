import { HeroUIProvider } from "@heroui/react";
import { ToastProvider } from "@heroui/toast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { PersistGate } from "redux-persist/integration/react";
import App from "./App.tsx";
import { AuthProvider } from "./context/AuthContext/AuthProvider";
import "./index.css";
import store, { persistor } from "./redux/store";

// Register PMTiles protocol for MapLibre
const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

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
          <PersistGate loading={null} persistor={persistor}>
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
          </PersistGate>
        </Provider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>
);
