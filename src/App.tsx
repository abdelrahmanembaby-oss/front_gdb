import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoadingOverlay from "./components/LoadingOverlay";
import LoginModal from "./components/login";
import GlobalUploadNotifier from "./components/GlobalUploadNotifier";
import ProtectedRoute from "./components/ProtectedRoute";
import { SSEProvider } from "./context/SSEContext/SSEProvider";

const Session = lazy(() => import("./pages/Session"));
const DevDashboardHome = lazy(() => import("./pages/DevDashboard/Home"));
const DevDashboardCodes = lazy(() => import("./pages/DevDashboard/Codes"));
const DevDashboardTools = lazy(() => import("./pages/DevDashboard/Tools"));
const DevDashboardJobs = lazy(() => import("./pages/DevDashboard/Jobs"));
const DevDashboardUsage = lazy(() => import("./pages/DevDashboard/Usage"));
const DevDashboardPerformance = lazy(() => import("./pages/DevDashboard/Performance"));
const DevDashboardThirdPartyGovernanceHub = lazy(() => import("./pages/DevDashboard/ThirdPartyGovernanceHub"));
const DevDashboardSettings = lazy(() => import("./pages/DevDashboard/Settings"));
const DevDashboardUserUsage = lazy(
  () => import("./pages/DevDashboard/UserUsageReport")
);
const DevDashboardUserManagement = lazy(
  () => import("./pages/DevDashboard/UserManagement")
);
const DevDashboardMapUsage = lazy(
  () => import("./pages/DevDashboard/MapUsageReport")
);
const DevDashboardPrompts = lazy(
  () => import("./pages/DevDashboard/Prompts")
);
const DevDashboardUserPerformance = lazy(
  () => import("./pages/DevDashboard/UserPerformance")
);
const GenerateTool = lazy(() => import("./pages/GenerateTool"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Profile = lazy(() => import("./pages/Profile"));
const Referrals = lazy(() => import("./pages/Referrals"));
const Signup = lazy(() => import("./pages/Signup"));
const NotFound = lazy(() => import("./pages/NotFound"));

const App = () => {
  // 🚀 Global Referral & OAuth Capture
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      localStorage.setItem("griidai_pending_ref", ref);
      console.log("Referral code captured:", ref);
    }
  }, []);

  return (
    <SSEProvider>
      <Suspense fallback={<LoadingOverlay />}>
        <Routes>
          <Route path="/" element={<Session />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/referrals"
            element={
              <ProtectedRoute>
                <Referrals />
              </ProtectedRoute>
            }
          />
          <Route path="/session" element={<Navigate to="/" replace />} />
          <Route path="/session/:id" element={<Session />} />
          <Route path="/signup" element={<Signup />} />
          <Route
            path="/devdashboard"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/codes"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardCodes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/tools"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardTools />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/jobs"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardJobs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/usage"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <DevDashboardUsage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/map-usage"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <DevDashboardMapUsage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/prompts"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <DevDashboardPrompts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/user-performance"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardUserPerformance />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/performance"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardPerformance />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/third-party-governance"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <DevDashboardThirdPartyGovernanceHub />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/settings"
            element={
              <ProtectedRoute allowedRoles={["super_admin"]}>
                <DevDashboardSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/usage/:userId"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <DevDashboardUserUsage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/user-management"
            element={
              <ProtectedRoute allowedRoles={["super_admin"]}>
                <DevDashboardUserManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devdashboard/generate-tool"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <GenerateTool />
              </ProtectedRoute>
            }
          />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <LoginModal />
      <GlobalUploadNotifier />
    </SSEProvider>
  );
};

export default App;
