import { ConfirmationModal } from "@/components/ConfirmationModal";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import api from "../../../axios/Axios";

const UserCard = () => {
  const { isAuthenticated, openLogin, user, logout } = useAuth();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  // Storage usage query
  const { data: storageUsage, isLoading: isLoadingStorage } = useQuery<{
    total_bytes: number;
    total_size: string;
    temporary_files_bytes: number;
    temporary_files_size: string;
    permanent_files_bytes: number;
    permanent_files_size: string;
    session_count: number;
    max_storage_gb: number;
  }>({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage");
      return data;
    },
    enabled: isAuthenticated,
    refetchOnWindowFocus: false,
    staleTime: 30000, // Cache for 30 seconds
  });

  // Calculate storage percentages
  const STORAGE_LIMIT_GB = storageUsage?.max_storage_gb || 10;
  const STORAGE_LIMIT_BYTES = STORAGE_LIMIT_GB * 1024 * 1024 * 1024;
  const permanentPercentage = storageUsage
    ? (storageUsage.permanent_files_bytes / STORAGE_LIMIT_BYTES) * 100
    : 0;
  const temporaryPercentage = storageUsage
    ? (storageUsage.temporary_files_bytes / STORAGE_LIMIT_BYTES) * 100
    : 0;
  const isStorageExceeded = storageUsage
    ? storageUsage.total_bytes >= STORAGE_LIMIT_BYTES
    : false;

  // Logout logic
  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);

  return (
    <div className="sticky bottom-0 border-t border-gray-200 bg-white z-10">
      {/* Storage Usage Indicator */}
      {isAuthenticated && !isLoadingStorage && storageUsage && (
        <div
          className={`border-b p-3 transition-all duration-300 ${
            isStorageExceeded
              ? "border-red-200 bg-white" // subtle — no red background
              : "border-gray-200 bg-gray-50"
          }`}
        >
          {isStorageExceeded && (
            <div className="mb-2 p-2 border border-red-300 rounded-md bg-white">
              <p className="text-xs font-semibold text-red-700">
                ⚠️ Storage limit exceeded
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Please delete unused files or upgrade your storage.
              </p>
            </div>
          )}

          <div className="mb-1.5 flex justify-between items-center">
            <span
              className={`text-xs font-medium ${
                isStorageExceeded ? "text-red-700" : "text-gray-700"
              }`}
            >
              Storage
            </span>
            <span
              className={`text-xs ${
                isStorageExceeded
                  ? "text-red-700 font-semibold"
                  : "text-gray-600"
              }`}
            >
              {storageUsage.total_size} of {STORAGE_LIMIT_GB} GB used
            </span>
          </div>

          {/* Split Progress Bar */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 relative mb-2">
            {/* Permanent files (base layer) */}
            {permanentPercentage > 0 && (
              <div
                className="h-full bg-blue-500 transition-all duration-300 absolute left-0"
                style={{ width: `${Math.min(permanentPercentage, 100)}%` }}
              />
            )}
            {/* Temporary files (on top, starting after permanent) */}
            {temporaryPercentage > 0 && (
              <div
                className="h-full bg-orange-500 transition-all duration-300 absolute"
                style={{
                  left: `${Math.min(permanentPercentage, 100)}%`,
                  width: `${Math.min(
                    temporaryPercentage,
                    Math.max(0, 100 - permanentPercentage)
                  )}%`,
                }}
              />
            )}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-blue-500" />
              <span className="text-gray-600">Permanent</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-orange-500" />
              <span className="text-gray-600">Temporary</span>
            </div>
          </div>
        </div>
      )}

      {/* Auth Buttons */}
      <div className="p-3 flex items-center justify-between text-center">
        {!isAuthenticated ? (
          <Button
            variant="flat"
            color="success"
            onPress={openLogin}
            size="sm"
            className="w-full"
          >
            Login / Signup
          </Button>
        ) : (
          <>
            <p className="text-sm text-gray-700 truncate">
              {`${user?.first_name ?? ""} ${user?.last_name ?? ""}`}
            </p>
            <Button
              variant="flat"
              color="danger"
              onPress={handleLogoutClick}
              size="sm"
              className="mt-2"
            >
              Logout
            </Button>
          </>
        )}
      </div>

      {/* Logout Confirmation Modal */}
      <ConfirmationModal
        isOpen={isLogoutModalOpen}
        onClose={cancelLogout}
        onConfirm={confirmLogout}
        title="Confirm Logout"
        message="Are you sure you want to logout? You will need to login again to continue."
        confirmLabel="Logout"
        cancelLabel="Cancel"
        confirmColor="danger"
      />
    </div>
  );
};

export default UserCard;
