import { ConfirmationModal } from "@/components/ConfirmationModal";
import { useAuth } from "@/hooks/useAuth";
import {
  Avatar,
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FaSignOutAlt } from "react-icons/fa";
import { IoSettingsOutline, IoPersonOutline } from "react-icons/io5"; // Added person icon
import { useNavigate } from "react-router-dom"; // Added navigate
import api from "../../../axios/Axios";

const UserCard = () => {
  const { isAuthenticated, user, logout, openLogin } = useAuth();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const navigate = useNavigate();

  // --- Storage Logic ---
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
    staleTime: 30000,
  });

  const STORAGE_LIMIT_GB = storageUsage?.max_storage_gb || 50;
  const STORAGE_LIMIT_BYTES = STORAGE_LIMIT_GB * 1024 * 1024 * 1024;

  const permanentPercentage = storageUsage
    ? (storageUsage.permanent_files_bytes / STORAGE_LIMIT_BYTES) * 100
    : 0;
  const temporaryPercentage = storageUsage
    ? (storageUsage.temporary_files_bytes / STORAGE_LIMIT_BYTES) * 100
    : 0;

  const fullName = user
    ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
    : "User";

  // --- Logout Handlers ---
  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);

  return (
    <div className="w-full bg-white p-4">
      {!isAuthenticated ? (
        // --- Logged Out State ---
        <Button
          variant="flat"
          color="primary"
          // Note: Used 'primary' to match the Teal theme, or stick to 'success' as before if preferred.
          className="w-full font-medium bg-[#2C798C]/10 text-[#2C798C]"
          onPress={openLogin}
        >
          Login / Signup
        </Button>
      ) : (
        // --- Logged In State (New UI) ---
        <>
          {/* --- Storage Section --- */}
          {!isLoadingStorage && storageUsage && (
            <div className="mb-6">
              <div className="flex justify-between items-end mb-2">
                <span className="text-[#2C798C] text-xs">Storage</span>
                <span className="text-[#2C798C] text-xs">

                  {storageUsage.total_size} {" "}

                  of {STORAGE_LIMIT_GB} GB
                </span>
              </div>

              {/* Progress Bar */}
              <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100 relative mb-3">
                {/* Permanent (Cyan #2C798C) */}
                <div
                  className="h-full absolute left-0 top-0 transition-all duration-300 rounded-full"
                  style={{
                    width: `${Math.min(
                      permanentPercentage + temporaryPercentage,
                      100
                    )}%`,
                    backgroundColor: "#2C798C",
                    zIndex: 10,
                  }}
                />
              </div>

              {/* Legend */}
              <div className="flex items-center gap-6 text-xs">
                <div className="flex items-center gap-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: "#2C798C" }}
                  />
                  <span className="text-[#2C798C] font-medium">Permanent</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-orange-400" />
                  <span className="text-[#2C798C] font-medium">Temporary</span>
                </div>
              </div>
            </div>
          )}

          {/* Separator Line */}
          <hr className="border-gray-100 mb-4" />

          {/* --- User Profile & Settings Section --- */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Avatar Circle */}
              <Avatar 
                src={(user as any)?.profile_picture}
                name={user?.first_name}
                showFallback
                className="w-10 h-10 text-xs font-bold"
              />

              {/* Name & Plan */}
              <div className="flex flex-col">
                <span className="font-semibold text-sm leading-tight text-gray-800">
                  {fullName}
                </span>
                <span className="text-[#2C798C] text-xs mt-0.5">Free Plan</span>
              </div>
            </div>

            {/* Dropdown Gear Icon */}
            <Dropdown placement="bottom-end">
              <DropdownTrigger>
                <button
                  className="p-1.5 rounded-md text-red-500 hover:text-red-600 hover:bg-gray-100 transition-colors outline-none cursor-pointer"
                  aria-label="Settings"
                >
                  <IoSettingsOutline size={18} strokeWidth={2} />
                </button>
              </DropdownTrigger>
              <DropdownMenu aria-label="User Actions" variant="flat">
                {/* <DropdownItem
                  key="profile"
                  startContent={<IoPersonOutline />}
                  onPress={() => navigate("/profile")}
                >
                  My Profile
                </DropdownItem> */}
                <DropdownItem
                  key="logout"
                  className="text-danger"
                  color="danger"
                  startContent={<FaSignOutAlt />}
                  onPress={handleLogoutClick}
                >
                  Logout
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          </div>
        </>
      )}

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
