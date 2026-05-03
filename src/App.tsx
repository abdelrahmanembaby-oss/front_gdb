import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoadingOverlay from "./components/LoadingOverlay";
import GlobalUploadNotifier from "./components/GlobalUploadNotifier";
import ProtectedRoute from "./components/ProtectedRoute";
import { SSEProvider } from "./context/SSEContext/SSEProvider";

const Session = lazy(() => import("./pages/Session"));
const AdminDashboardHome = lazy(() => import("./pages/AdminDashboard/Home"));
const AdminDashboardCodes = lazy(() => import("./pages/AdminDashboard/Codes"));
const AdminDashboardTools = lazy(() => import("./pages/AdminDashboard/Tools"));
const AdminDashboardJobs = lazy(() => import("./pages/AdminDashboard/Jobs"));
const AdminDashboardUsage = lazy(() => import("./pages/AdminDashboard/Usage"));
const AdminDashboardPerformance = lazy(() => import("./pages/AdminDashboard/Performance"));
const AdminDashboardThirdPartyGovernanceHub = lazy(() => import("./pages/AdminDashboard/ThirdPartyGovernanceHub"));
const AdminDashboardSettings = lazy(() => import("./pages/AdminDashboard/Settings"));
const DevUsageHierarchy = lazy(() => import("./pages/AdminDashboard/DevUsageHierarchy"));
const AdminDashboardUserUsage = lazy(
  () => import("./pages/AdminDashboard/UserUsageReport")
);
const AdminDashboardUserManagement = lazy(
  () => import("./pages/AdminDashboard/UserManagement")
);
const AdminDashboardOnboarding = lazy(
  () => import("./pages/AdminDashboard/Onboarding")
);
const AdminDashboardPrompts = lazy(
  () => import("./pages/AdminDashboard/Prompts")
);
const AdminDashboardCostReport = lazy(
  () => import("./pages/AdminDashboard/CostReport")
);

const GenerateTool = lazy(() => import("./pages/GenerateTool"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Profile = lazy(() => import("./pages/Profile"));
// const Referrals = lazy(() => import("./pages/Referrals"));
const Signup = lazy(() => import("./pages/Signup"));
const NotFound = lazy(() => import("./pages/NotFound"));
const EarthExplorer = lazy(() => import("./pages/EarthExplorer"));
const OsmDownloader = lazy(() => import("./pages/OsmDownloader"));

const App = () => {
  // 🚀 Global Referral & OAuth Capture
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      localStorage.setItem("griidai_pending_ref", ref);
    }
  }, []);

  return (
    <SSEProvider>
      <Suspense fallback={<LoadingOverlay />}>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Session />
              </ProtectedRoute>
            }
          />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          {/* <Route
            path="/referrals"
            element={
              <ProtectedRoute>
                <Referrals />
              </ProtectedRoute>
            }
          /> */}
          <Route path="/session" element={<Navigate to="/" replace />} />
          <Route
            path="/session/:id"
            element={
              <ProtectedRoute>
                <Session />
              </ProtectedRoute>
            }
          />
          <Route
            path="/earth-explorer"
            element={
              <ProtectedRoute>
                <EarthExplorer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/osm-explorer"
            element={
              <ProtectedRoute>
                <OsmDownloader />
              </ProtectedRoute>
            }
          />
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Navigate to="/signup?tab=login" replace />} />
          <Route
            path="/admindashboard"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/codes"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardCodes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/tools"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardTools />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/jobs"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardJobs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/usage"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <AdminDashboardUsage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/prompts"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <AdminDashboardPrompts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/cost-report"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardCostReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/usage-hierarchy"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <DevUsageHierarchy />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/performance"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardPerformance />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/third-party-governance"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin", "developer"]}>
                <AdminDashboardThirdPartyGovernanceHub />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/settings"
            element={
              <ProtectedRoute allowedRoles={["super_admin"]}>
                <AdminDashboardSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/usage/:userId"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <AdminDashboardUserUsage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/user-management"
            element={
              <ProtectedRoute allowedRoles={["super_admin"]}>
                <AdminDashboardUserManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/onboarding"
            element={
              <ProtectedRoute allowedRoles={["admin", "super_admin"]}>
                <AdminDashboardOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admindashboard/generate-tool"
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
      <GlobalUploadNotifier />
    </SSEProvider>
  );
};

export default App;
