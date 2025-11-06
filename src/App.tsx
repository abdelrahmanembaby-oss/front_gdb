import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoadingOverlay from "./components/LoadingOverlay";
import LoginModal from "./components/login";
import { SSEProvider } from "./context/SSEContext/SSEProvider";
import Session from "./pages/Session";

const DevDashboard = lazy(() => import("./pages/DevDashboard"));

const App = () => {

  return (
    <>
      <Suspense fallback={
        <LoadingOverlay />
      }>
        <Routes>
          <Route
            path="/"
            element={
              <SSEProvider>
                <Session />
              </SSEProvider>
            }
          />
          <Route path="/session" element={<Navigate to="/" replace />} />
          <Route
            path="/session/:id"
            element={
              <SSEProvider>
                <Session />
              </SSEProvider>
            }
          />
          <Route path="/devdashboard" element={<DevDashboard />} />
        </Routes>
      </Suspense>
      <LoginModal />
    </>
  );
};

export default App;
