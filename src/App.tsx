import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoadingOverlay from "./components/LoadingOverlay";
import LoginModal from "./components/login";
import GlobalUploadNotifier from "./components/GlobalUploadNotifier";
import { SSEProvider } from "./context/SSEContext/SSEProvider";
import Session from "./pages/Session";

const DevDashboardHome = lazy(() => import("./pages/DevDashboard/Home"));
const DevDashboardCodes = lazy(() => import("./pages/DevDashboard/Codes"));
const DevDashboardTools = lazy(() => import("./pages/DevDashboard/Tools"));
const DevDashboardUsage = lazy(() => import("./pages/DevDashboard/Usage"));
const DevDashboardUserUsage = lazy(
  () => import("./pages/DevDashboard/UserUsageReport")
);
const GenerateTool = lazy(() => import("./pages/GenerateTool"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));

const App = () => {
  return (
    <>
      <Suspense fallback={<LoadingOverlay />}>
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
          <Route path="/devdashboard" element={<DevDashboardHome />} />
          <Route path="/devdashboard/codes" element={<DevDashboardCodes />} />
          <Route path="/devdashboard/tools" element={<DevDashboardTools />} />
          <Route path="/devdashboard/usage" element={<DevDashboardUsage />} />
          <Route
            path="/devdashboard/usage/:userId"
            element={<DevDashboardUserUsage />}
          />
          <Route path="/devdashboard/generate-tool" element={<GenerateTool />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Routes>
      </Suspense>
      <LoginModal />
      <GlobalUploadNotifier />
    </>
  );
};

export default App;
