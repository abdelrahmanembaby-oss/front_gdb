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
import { IoSettingsOutline, IoPersonOutline, IoHelpCircleOutline, IoChevronBackOutline, IoDocumentTextOutline, IoCodeSlashOutline, IoChatbubblesOutline, IoShieldCheckmarkOutline } from "react-icons/io5";
import { TbGift } from "react-icons/tb";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import api from "../../../axios/Axios";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import React, { useEffect, useRef } from "react";

const UserCard = () => {
  const { isAuthenticated, user, logout, openLogin } = useAuth();
  const { storageFull, storageUsed, storageQuota } = useStorageStatus(isAuthenticated);
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [helpPlacement, setHelpPlacement] = useState<"up" | "down">("down");
  const helpAnchorRef = useRef<HTMLDivElement | null>(null);
  const helpCloseTimer = useRef<number | null>(null);

  const openHelpMenu = () => {
    if (helpCloseTimer.current) {
      window.clearTimeout(helpCloseTimer.current);
      helpCloseTimer.current = null;
    }
    setIsHelpOpen(true);
  };

  const scheduleCloseHelpMenu = () => {
    if (helpCloseTimer.current) window.clearTimeout(helpCloseTimer.current);
    helpCloseTimer.current = window.setTimeout(() => {
      setIsHelpOpen(false);
      helpCloseTimer.current = null;
    }, 120);
  };
  const navigate = useNavigate();

  // Reset submenu when dropdown closes
  useEffect(() => {
    if (!isDropdownOpen) {
      // Small delay to prevent flickering during close animation
      const timer = setTimeout(() => setIsHelpOpen(false), 200);
      return () => clearTimeout(timer);
    }
  }, [isDropdownOpen]);

  useEffect(() => {
    if (!isHelpOpen) return;
    const anchor = helpAnchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const menuHeight = 240;
    if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
      setHelpPlacement("up");
    } else {
      setHelpPlacement("down");
    }
  }, [isHelpOpen]);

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
    <Dropdown 
      placement={leftbarCollapsed ? "right-end" : "top-end"}
      isOpen={isDropdownOpen}
      onOpenChange={setIsDropdownOpen}
      closeOnSelect={false}
    >
      <DropdownTrigger>
        <button
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors outline-none cursor-pointer"
          aria-label="Settings"
        >
          <IoSettingsOutline size={20} />
        </button>
      </DropdownTrigger>
      
        <DropdownMenu aria-label="User Actions" variant="flat" className="overflow-visible">
          <DropdownItem
            key="profile"
            startContent={<IoPersonOutline />}
            onPress={() => {
              navigate("/profile");
              setIsDropdownOpen(false);
            }}
          >
            My Profile
          </DropdownItem>
          <DropdownItem
            key="referrals"
            startContent={<TbGift />}
            onPress={() => {
              navigate("/referrals");
              setIsDropdownOpen(false);
            }}
          >
            Referrals
          </DropdownItem>
          <DropdownItem
            key="help_menu"
            startContent={<IoHelpCircleOutline />}
            onPress={openHelpMenu}
            onMouseEnter={openHelpMenu}
            onMouseLeave={scheduleCloseHelpMenu}
            showDivider
            className="relative overflow-visible"
            textValue="Help Center"
          >
            <div
              className="relative w-full"
              onMouseEnter={openHelpMenu}
              onMouseLeave={scheduleCloseHelpMenu}
            >
              <div ref={helpAnchorRef} className="flex items-center justify-between w-full">
                <span>Help Center</span>
                <IoChevronBackOutline className="rotate-180 text-gray-400" size={14} />
              </div>
              {isHelpOpen && (
                <>
                  <div
                    className={`absolute left-full ${helpPlacement === "up" ? "bottom-0" : "top-0"} w-3 h-10`}
                  />
                  <div
                    className={`absolute left-full ml-2 w-64 rounded-xl border border-gray-100 bg-white shadow-xl p-2 z-50 max-h-[60vh] overflow-auto ${
                      helpPlacement === "up" ? "bottom-0" : "top-0"
                    }`}
                    onClick={(e) => e.stopPropagation()}
                    onMouseEnter={openHelpMenu}
                    onMouseLeave={scheduleCloseHelpMenu}
                  >
                    <button
                      className="w-full flex items-center gap-2 px-2 py-2 text-sm text-gray-500 hover:bg-gray-50 rounded-lg"
                      onClick={() => setIsHelpOpen(false)}
                    >
                      <IoChevronBackOutline className="text-gray-400" size={14} />
                      Back
                    </button>
                    <div className="h-px bg-gray-100 my-1" />
                    <button
                      className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50"
                      onClick={() => {
                        window.open("https://devdocs-21c57.firebaseapp.com/support/", "_blank");
                        setIsDropdownOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <IoChatbubblesOutline className="text-green-500" />
                        Support
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">Get help and contact support</div>
                    </button>
                    <button
                      className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50"
                      onClick={() => {
                        window.open("https://devdocs-21c57.firebaseapp.com/docs/introduction/", "_blank");
                        setIsDropdownOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <IoDocumentTextOutline className="text-blue-500" />
                        Documentation
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">Learn how to use GriidAI</div>
                    </button>
                    <button
                      className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50"
                      onClick={() => {
                        window.open("https://devdocs-21c57.firebaseapp.com/docs/terms/", "_blank");
                        setIsDropdownOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <IoShieldCheckmarkOutline className="text-amber-500" />
                        Terms and Policies
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">Review legal terms and policies</div>
                    </button>
                    <button
                      className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50"
                      onClick={() => {
                        window.open("https://devdocs-21c57.firebaseapp.com/docs/oss/", "_blank");
                        setIsDropdownOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <IoCodeSlashOutline className="text-purple-500" />
                        OSS Acknowledgements
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">Open-source licenses and credits</div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </DropdownItem>
          <DropdownItem
            key="logout"
            className="text-danger"
            color="danger"
            startContent={<FaSignOutAlt />}
            onPress={() => {
              handleLogoutClick();
              setIsDropdownOpen(false);
            }}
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
