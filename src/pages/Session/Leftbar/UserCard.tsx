import { ConfirmationModal } from "@/components/ConfirmationModal";
import { useAuth } from "@/hooks/useAuth";
import { selectLeftbarCollapsed } from "@/redux/slices/sessionSlice";
import {
  Avatar,
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Tooltip,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FaSignOutAlt } from "react-icons/fa";
import { IoSettingsOutline, IoPersonOutline, IoHelpCircleOutline } from "react-icons/io5";
import { TbGift } from "react-icons/tb";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import api from "../../../axios/Axios";
import { useStorageStatus } from "@/hooks/useStorageStatus";

const UserCard = () => {
  const { isAuthenticated, user, logout, openLogin } = useAuth();
  const { storageFull, storageUsed, storageQuota } = useStorageStatus(isAuthenticated);
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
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

  const userActionDropdown = (
    <Dropdown placement={leftbarCollapsed ? "right-end" : "top-end"}>
      <DropdownTrigger>
        <button
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors outline-none cursor-pointer"
          aria-label="Settings"
        >
          <IoSettingsOutline size={20} />
        </button>
      </DropdownTrigger>
      <DropdownMenu aria-label="User Actions" variant="flat">
        <DropdownItem
          key="profile"
          startContent={<IoPersonOutline />}
          onPress={() => navigate("/profile")}
        >
          My Profile
        </DropdownItem>
        <DropdownItem
          key="referrals"
          startContent={<TbGift />}
          onPress={() => navigate("/referrals")}
        >
          Referrals
        </DropdownItem>
        <DropdownItem
          key="help"
          startContent={<IoHelpCircleOutline />}
          onPress={() => window.open("https://devdocs-21c57.firebaseapp.com", "_blank")}
        >
          Help center
        </DropdownItem>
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
  );

  return (
    <div className="w-full bg-white border-t border-gray-100 p-4">
      {!isAuthenticated ? (
        <Button
          variant="flat"
          color="primary"
          className={`w-full font-medium bg-[#2C798C]/5 text-[#2C798C] hover:bg-[#2C798C]/10 transition-all rounded-xl ${
            leftbarCollapsed ? "min-w-0 p-0 h-10 w-10 mx-auto" : "h-11"
          }`}
          onPress={openLogin}
          isIconOnly={leftbarCollapsed}
        >
          {leftbarCollapsed ? <FaSignOutAlt className="rotate-180" /> : "Login / Signup"}
        </Button>
      ) : (
        <div className="flex flex-col gap-5">
          {/* --- Storage Section --- */}
          <AnimatePresence mode="popLayout">
            {!leftbarCollapsed && !isLoadingStorage && storageUsage && (
              <motion.div
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="flex justify-between items-end mb-2 whitespace-nowrap">
                  <span className="text-[#2C798C] text-xs font-semibold">Storage</span>
                  <span className="text-[#2C798C] text-xs font-medium">
                    {storageUsage.total_size} / {STORAGE_LIMIT_GB} GB
                  </span>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100 relative mb-3">
                  <div
                    className="h-full absolute left-0 top-0 transition-all duration-500 rounded-full"
                    style={{
                      width: `${Math.min(
                        permanentPercentage + temporaryPercentage,
                        100
                      )}%`,
                      backgroundColor: "#2C798C",
                    }}
                  />
                </div>

                <div className="flex items-center gap-6 text-xs whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "#2C798C" }} />
                    <span className="text-[#2C798C] font-medium">Permanent</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-400" />
                    <span className="text-[#2C798C] font-medium">Temporary</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {leftbarCollapsed && (
             <motion.div layout>
               <Tooltip 
                content={
                  <div className="p-1">
                    <div className="font-bold mb-1">Storage Usage</div>
                    <div className="text-xs">{storageUsage?.total_size} of {STORAGE_LIMIT_GB}GB used</div>
                  </div>
                } 
                placement="right"
               >
                 <div className="mx-auto w-10 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div 
                      className="h-full bg-[#2C798C]" 
                      style={{ width: `${Math.min(permanentPercentage + temporaryPercentage, 100)}%` }} 
                    />
                 </div>
               </Tooltip>
             </motion.div>
          )}

          {/* --- User Profile Section --- */}
          <motion.div 
            layout
            className={`flex items-center ${leftbarCollapsed ? "justify-center flex-col gap-4" : "justify-between"}`}
          >
            <div className={`flex items-center gap-3 min-w-0 ${leftbarCollapsed ? "flex-col" : ""}`}>
              <motion.div layout className="flex-shrink-0 w-9 h-9">
                <Tooltip content={fullName} placement="right" isDisabled={!leftbarCollapsed}>
                  <Avatar 
                    src={(user as any)?.profile_picture}
                    name={user?.first_name}
                    showFallback
                    className="w-9 h-9 text-xs font-bold ring-2 ring-gray-50 flex-shrink-0"
                    style={{ minWidth: "36px", minHeight: "36px" }}
                  />
                </Tooltip>
              </motion.div>

              <AnimatePresence mode="popLayout">
                {!leftbarCollapsed && (
                  <motion.div 
                    layout
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    className="flex flex-col min-w-0 whitespace-nowrap"
                  >
                    <span className="font-bold text-sm leading-tight text-gray-800 truncate">
                      {fullName}
                    </span>
                    <span className="text-[#2C798C] text-[10px] font-bold uppercase tracking-tighter mt-0.5">
                      ${user?.current_credit_balance?.toFixed(2) || "0.00"} Credits
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <motion.div layout>
              {userActionDropdown}
            </motion.div>
          </motion.div>
        </div>
      )}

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
