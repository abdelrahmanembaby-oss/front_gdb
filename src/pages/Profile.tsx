import React, { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { 
  Button, 
  Card, 
  CardBody, 
  Divider, 
  Avatar, 
  Progress, 
  Modal, 
  ModalContent, 
  ModalHeader, 
  ModalBody, 
  ModalFooter, 
  useDisclosure,
  Input,
  addToast,
  Chip,
  Tooltip
} from "@heroui/react";
import { useNavigate } from "react-router-dom";
import { 
  FaArrowLeft, 
  FaEnvelope, 
  FaShieldAlt, 
  FaDatabase,
  FaExclamationTriangle,
  FaTrash,
  FaSignOutAlt,
  FaHistory,
  FaCube
} from "react-icons/fa";
import { TbLogout, TbArrowLeft, TbDatabase, TbHistory, TbShieldCheck, TbUser, TbAlertTriangle, TbGift } from "react-icons/tb";
import { useQuery, useMutation } from "@tanstack/react-query";
import { motion } from "framer-motion";
import api from "../axios/Axios";
import { ConfirmationModal } from "../components/ConfirmationModal";

const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  // 1. Fetch Ecosystem Stats
  const { data: storageUsage, isLoading: isLoadingStorage } = useQuery({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage");
      return data;
    },
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const { data } = await api.get("/session");
      return data;
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async () => {
      await api.delete("/auth/me");
    },
    onSuccess: () => {
      addToast({ title: "Account deleted successfully", color: "success" });
      logout();
      navigate("/");
    },
    onError: (error: any) => {
      console.error("Account deletion failed:", error);
      addToast({ 
        title: "Deletion Failed", 
        description: error.response?.data?.detail || "Failed to delete account", 
        color: "danger" 
      });
      setIsDeleting(false);
    }
  });

  const handleDeleteAccount = () => {
    if (confirmText !== "DELETE MY ACCOUNT") {
      addToast({ title: "Validation Error", description: "Please type the confirmation text correctly", color: "warning" });
      return;
    }
    setIsDeleting(true);
    deleteAccountMutation.mutate();
  };

  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);

  const fullName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
  const STORAGE_LIMIT_GB = storageUsage?.max_storage_gb || 50;
  const storagePercentage = storageUsage 
    ? (storageUsage.total_bytes / (STORAGE_LIMIT_GB * 1024 * 1024 * 1024)) * 100 
    : 0;

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { 
        duration: 0.5,
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center py-12 px-4 md:px-8 font-sans">
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-4xl"
      >
        <div className="flex items-center justify-between mb-10">
          <Button 
            variant="light" 
            startContent={<TbArrowLeft size={20} />} 
            onPress={() => navigate(-1)}
            className="text-gray-500 hover:text-[#2C798C] hover:bg-[#2C798C]/5 transition-all font-semibold rounded-xl"
          >
            Back to App
          </Button>
          
          <Button 
            color="danger" 
            variant="flat" 
            startContent={<TbLogout size={20} />}
            onPress={handleLogoutClick}
            className="font-bold rounded-xl px-6 bg-red-50 text-red-500"
          >
            Logout
          </Button>
        </div>

        <div className="space-y-8">
          {/* Identity Passport */}
          <motion.div variants={itemVariants}>
            <Card className="shadow-none border border-gray-100 rounded-2xl bg-white overflow-hidden">
              <CardBody className="p-8 md:p-10">
                <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12">
                  <div className="relative group">
                    <Avatar
                      src={(user as any)?.profile_picture || undefined}
                      name={user?.first_name}
                      className="w-32 h-32 text-3xl font-bold bg-gray-50 text-gray-300 ring-4 ring-white shadow-sm"
                      showFallback
                    />
                    <div className="absolute -bottom-2 -right-2 bg-[#2C798C] text-white p-2 rounded-xl shadow-lg">
                      <TbUser size={18} />
                    </div>
                  </div>
                  
                  <div className="flex-1 text-center md:text-left space-y-4">
                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
                      <h1 className="text-4xl font-bold text-gray-900 tracking-tight">{fullName}</h1>
                      <Chip 
                        size="sm" 
                        variant="flat" 
                        className="font-bold uppercase text-[10px] tracking-widest bg-[#2C798C]/10 text-[#2C798C] px-3 py-1 h-auto"
                      >
                        {(user as any)?.google_id ? "Google SSO" : "Verified Account"}
                      </Chip>
                    </div>
                    
                    <div className="flex items-center justify-center md:justify-start gap-2.5 text-gray-500 font-medium text-lg">
                      <FaEnvelope size={16} className="text-gray-300" />
                      <span>{user?.email}</span>
                    </div>

                    <div className="flex flex-wrap justify-center md:justify-start gap-2.5 pt-2">
                      {user?.roles?.map(role => (
                        <Chip 
                          key={role} 
                          size="sm" 
                          variant="flat" 
                          className="font-bold text-gray-600 capitalize bg-gray-100/80 px-3"
                        >
                          {role.replace('_', ' ')}
                        </Chip>
                      ))}
                    </div>
                  </div>
                </div>

                <Divider className="my-8 bg-gray-50" />

                <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                   <div className="flex items-center gap-4">
                      <div className="p-3 bg-blue-50 rounded-2xl text-blue-500">
                        <TbGift size={24} />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-lg font-bold text-gray-900">Referral Credits</span>
                        <span className="text-sm text-gray-500 font-medium">You have <span className="text-[#2C798C] font-bold">${user?.current_credit_balance?.toFixed(2) || "0.00"}</span> available</span>
                      </div>
                   </div>
                   <Button 
                    color="primary" 
                    variant="shadow"
                    className="font-bold h-12 rounded-xl px-8"
                    onPress={() => navigate("/referrals")}
                   >
                     Invite Friends
                   </Button>
                </div>
              </CardBody>
            </Card>
          </motion.div>

          <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Account Ecosystem Summary */}
            <Card className="shadow-none border border-gray-100 rounded-2xl bg-white">
              <CardBody className="p-8 space-y-8">
                <div className="flex items-center gap-3">
                   <div className="p-2.5 bg-[#2C798C]/5 rounded-xl text-[#2C798C]">
                      <TbDatabase size={22} />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Account Stats</h3>
                </div>
                
                <div className="space-y-6">
                  <div className="flex justify-between items-center bg-gray-50/50 p-4 rounded-2xl border border-gray-50">
                    <div className="flex items-center gap-4">
                      <div className="p-2 bg-white rounded-xl text-gray-400 border border-gray-100">
                        <TbHistory size={20} />
                      </div>
                      <span className="text-sm font-semibold text-gray-600">Active Sessions</span>
                    </div>
                    <span className="text-2xl font-bold text-gray-900">{sessions?.length || 0}</span>
                  </div>

                  <div className="flex justify-between items-center bg-gray-50/50 p-4 rounded-2xl border border-gray-50">
                    <div className="flex items-center gap-4">
                      <div className="p-2 bg-white rounded-xl text-gray-400 border border-gray-100">
                        <TbDatabase size={20} />
                      </div>
                      <span className="text-sm font-semibold text-gray-600">Total Assets</span>
                    </div>
                    <span className="text-2xl font-bold text-gray-900">{storageUsage?.files?.length || 0}</span>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Platform Resource Audit */}
            <Card className="shadow-none border border-gray-100 rounded-2xl bg-white">
              <CardBody className="p-8 space-y-8">
                <div className="flex items-center gap-3">
                   <div className="p-2.5 bg-[#2C798C]/5 rounded-xl text-[#2C798C]">
                      <TbShieldCheck size={22} />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Storage Usage</h3>
                </div>
                
                <div className="space-y-6">
                  <div className="flex justify-between items-end">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-tighter">Utilization</span>
                      <span className="text-3xl font-bold text-gray-900 tracking-tight">
                        {storageUsage?.total_size || "0 B"} <span className="text-gray-300 font-medium text-lg">/ {STORAGE_LIMIT_GB} GB</span>
                      </span>
                    </div>
                    <Chip size="sm" className="bg-[#2C798C] text-white font-bold px-2 h-6">{storagePercentage.toFixed(1)}%</Chip>
                  </div>
                  
                  <Progress 
                    aria-label="Storage utilization"
                    value={storagePercentage} 
                    className="h-3"
                    classNames={{
                      indicator: "bg-[#2C798C] rounded-full",
                      track: "bg-gray-100 rounded-full"
                    }}
                  />
                  
                  <div className="flex items-center gap-6 pt-1">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#2C798C]" />
                      <span className="text-[11px] font-bold text-gray-500 uppercase">Permanent</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-orange-400" />
                      <span className="text-[11px] font-bold text-gray-500 uppercase">Temporary</span>
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          </motion.div>

          {/* Account Termination */}
          <motion.div variants={itemVariants}>
            <Card className="shadow-none border border-red-50 rounded-2xl bg-white border-dashed">
              <CardBody className="p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="space-y-2 flex-1 text-center md:text-left">
                  <h3 className="text-sm font-bold text-red-500 uppercase tracking-widest flex items-center justify-center md:justify-start gap-2.5">
                    <TbAlertTriangle size={20} /> Account Danger Zone
                  </h3>
                  <p className="text-sm text-gray-500 leading-relaxed max-w-lg">
                    Permanently delete your account and all associated data including sessions, files, and compute history. 
                    <span className="font-bold text-red-500/80"> This action is irreversible.</span>
                  </p>
                </div>
                <Button 
                  color="danger" 
                  variant="flat"
                  startContent={<FaTrash size={14} />}
                  onPress={onOpen}
                  className="font-bold px-8 h-12 rounded-xl bg-red-50 text-red-500 border border-red-100 hover:bg-red-500 hover:text-white transition-all"
                >
                  Terminate Account
                </Button>
              </CardBody>
            </Card>
          </motion.div>
        </div>
      </motion.div>

      {/* Termination Modal */}
      <Modal isOpen={isOpen} onClose={onClose} size="lg" className="font-sans" scrollBehavior="inside">
        <ModalContent className="p-6 rounded-[2rem]">
          {(onClose) => (
            <>
              <ModalHeader className="pb-4">
                <div className="flex items-center gap-4">
                  <div className="bg-red-50 p-3.5 rounded-2xl text-red-500">
                    <TbAlertTriangle size={28} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-2xl font-bold tracking-tight text-gray-900">Confirm Deletion</span>
                    <span className="text-xs text-red-400 font-bold uppercase tracking-wider">Identity Purge Protocol</span>
                  </div>
                </div>
              </ModalHeader>
              <ModalBody className="py-6">
                <div className="space-y-8">
                  <div className="p-6 bg-red-50/30 border border-red-50 rounded-[1.5rem] space-y-4">
                    <p className="text-xs font-bold text-red-500 uppercase tracking-widest">Immediate Impacts:</p>
                    <ul className="space-y-3">
                      <li className="flex items-start gap-3 text-sm text-gray-600 font-medium">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-400 mt-2 flex-shrink-0" />
                        <span>All {storageUsage?.files?.length || 0} cloud assets will be physically purged.</span>
                      </li>
                      <li className="flex items-start gap-3 text-sm text-gray-600 font-medium">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-400 mt-2 flex-shrink-0" />
                        <span>All {sessions?.length || 0} compute sessions will be destroyed.</span>
                      </li>
                      <li className="flex items-start gap-3 text-sm text-gray-600 font-medium">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-400 mt-2 flex-shrink-0" />
                        <span>Security tokens and credentials will be revoked immediately.</span>
                      </li>
                    </ul>
                  </div>
                  
                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-gray-700 text-center">
                      To confirm, please type <span className="font-mono bg-red-50 px-2 py-0.5 rounded text-red-600 font-bold">DELETE MY ACCOUNT</span>
                    </p>
                    <Input
                      variant="bordered"
                      placeholder="Type confirmation here..."
                      value={confirmText}
                      onValueChange={setConfirmText}
                      classNames={{
                        input: "font-mono font-bold text-center text-lg",
                        inputWrapper: `border-2 rounded-2xl h-14 transition-all duration-300 ${confirmText === "DELETE MY ACCOUNT" ? "border-green-500 bg-green-50/10" : "border-gray-100 hover:border-red-200"}`
                      }}
                    />
                  </div>
                </div>
              </ModalBody>
              <ModalFooter className="gap-4 pt-4">
                <Button 
                  variant="light" 
                  onPress={onClose} 
                  disabled={isDeleting} 
                  className="flex-1 font-bold h-12 rounded-xl text-gray-400 hover:bg-gray-100"
                >
                  Keep Account
                </Button>
                <Button 
                  color="danger" 
                  onPress={handleDeleteAccount}
                  isLoading={isDeleting}
                  isDisabled={confirmText !== "DELETE MY ACCOUNT"}
                  className="flex-1 font-bold h-12 rounded-xl bg-red-500 text-white shadow-lg shadow-red-200"
                >
                  Confirm Purge
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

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

export default ProfilePage;

