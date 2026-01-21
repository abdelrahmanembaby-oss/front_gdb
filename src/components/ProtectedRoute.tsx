import React, { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Card, CardBody, Spinner } from "@heroui/react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
  redirectTo?: string;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles = [],
  redirectTo = "/",
}) => {
  const { isAuthenticated, isLoading, hasRole, openLogin } = useAuth();

  // Open login modal if not authenticated (as a side effect)
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      openLogin();
    }
  }, [isAuthenticated, isLoading, openLogin]);

  // Show loading spinner while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  // Not authenticated - redirect to login
  if (!isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  // Check role permissions if roles are specified
  if (allowedRoles.length > 0 && !hasRole(allowedRoles)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <Card className="max-w-md border border-red-200">
          <CardBody className="text-center p-12">
            <div className="text-red-600 text-6xl mb-4">🚫</div>
            <h1 className="text-3xl font-bold text-slate-800 mb-4">
              Access Denied
            </h1>
            <p className="text-slate-600 mb-6">
              You don't have permission to access this page. Admin access is
              required.
            </p>
            <a
              href="/"
              className="inline-block px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors"
            >
              Go to Home
            </a>
          </CardBody>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
