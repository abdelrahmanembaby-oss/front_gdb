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
  Chip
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
import { useQuery, useMutation } from "@tanstack/react-query";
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-12 px-4 font-sans">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-between mb-8">
          <Button 
            variant="flat" 
            startContent={<FaArrowLeft />} 
            onPress={() => navigate(-1)}
            className="bg-white border border-slate-200 text-slate-600 hover:border-slate-300 transition-all font-semibold"
          >
            Exit to Workspace
          </Button>
          
          <Button 
            color="danger" 
            variant="flat" 
            startContent={<FaSignOutAlt />}
            onPress={handleLogoutClick}
            className="font-bold"
          >
            Logout
          </Button>
        </div>

        <div className="space-y-6">
          {/* Identity Passport */}
          <Card className="shadow-sm border border-slate-200 overflow-hidden bg-white">
            <CardBody className="p-8">
              <div className="flex flex-col md:flex-row items-center gap-8">
                <Avatar
                  src={(user as any)?.profile_picture || undefined}
                  name={user?.first_name}
                  className="w-28 h-24 text-3xl font-black bg-slate-100 text-slate-400 border border-slate-200 rounded-3xl"
                  showFallback
                />
                <div className="flex-1 text-center md:text-left space-y-2">
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">{fullName}</h1>
                    <Chip size="sm" variant="flat" color="primary" className="font-bold uppercase text-[10px] tracking-widest bg-blue-50 text-blue-600">
                      {(user as any)?.google_id ? "Google Identity" : "Verified Account"}
                    </Chip>
                  </div>
                  <div className="flex items-center justify-center md:justify-start gap-2 text-slate-500 font-medium">
                    <FaEnvelope size={14} className="text-slate-300" />
                    <span className="text-base">{user?.email}</span>
                  </div>
                  <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-2">
                    {user?.roles?.map(role => (
                      <Chip key={role} size="sm" variant="dot" className="font-bold text-slate-600 capitalize">
                        {role.replace('_', ' ')}
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Account Ecosystem Summary */}
            <Card className="shadow-sm border border-slate-200 bg-white">
              <CardBody className="p-6 space-y-6">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                  <FaCube size={14} className="text-slate-300" /> Account Ecosystem
                </h3>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-slate-50 rounded-xl text-slate-400 border border-slate-100">
                        <FaHistory size={16} />
                      </div>
                      <span className="text-sm font-bold text-slate-700">Active Sessions</span>
                    </div>
                    <span className="text-lg font-black text-slate-900">{sessions?.length || 0}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-slate-50 rounded-xl text-slate-400 border border-slate-100">
                        <FaDatabase size={16} />
                      </div>
                      <span className="text-sm font-bold text-slate-700">Stored Assets</span>
                    </div>
                    <span className="text-lg font-black text-slate-900">{storageUsage?.files?.length || 0}</span>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Platform Resource Audit */}
            <Card className="shadow-sm border border-slate-200 bg-white">
              <CardBody className="p-6 space-y-6">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                  <FaShieldAlt size={14} className="text-slate-300" /> Resource Allocation
                </h3>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-end">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-bold text-slate-500">Storage Utilization</span>
                      <span className="text-xl font-black text-slate-900 tracking-tighter">
                        {storageUsage?.total_size || "0 B"} <span className="text-slate-300 font-medium text-sm">/ {STORAGE_LIMIT_GB} GB</span>
                      </span>
                    </div>
                    <span className="text-xs font-black text-slate-400 mb-1">{storagePercentage.toFixed(1)}%</span>
                  </div>
                  
                  <Progress 
                    value={storagePercentage} 
                    color="primary"
                    className="h-2.5"
                    classNames={{
                      indicator: "bg-primary shadow-[0_0_8px_rgba(44,121,140,0.3)]",
                      track: "bg-slate-100"
                    }}
                  />
                  
                  <div className="flex items-center gap-4 pt-2">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Permanent</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-orange-400" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Temporary</span>
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Account Termination */}
          <Card className="shadow-sm border border-red-100 bg-white border-dashed">
            <CardBody className="p-8 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-1 flex-1 text-center md:text-left">
                <h3 className="text-sm font-black text-red-600 uppercase tracking-widest flex items-center justify-center md:justify-start gap-2">
                  <FaExclamationTriangle size={14} /> Account Termination
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed max-w-md">
                  Permanently remove your account, associated datasets, and all compute history from the GriidAI platform. 
                  This action is immediate and IRREVERSIBLE.
                </p>
              </div>
              <Button 
                color="danger" 
                variant="flat"
                startContent={<FaTrash />}
                onPress={onOpen}
                className="font-black px-8 h-12 rounded-2xl"
              >
                Terminate Account
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Termination Modal */}
      <Modal isOpen={isOpen} onClose={onClose} size="md" className="font-sans">
        <ModalContent className="p-4">
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1 text-red-600">
                <div className="flex items-center gap-3">
                  <div className="bg-red-50 p-3 rounded-2xl">
                    <FaExclamationTriangle size={24} />
                  </div>
                  <span className="text-xl font-black tracking-tight uppercase">Confirm Termination</span>
                </div>
              </ModalHeader>
              <ModalBody>
                <div className="space-y-6">
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                    <p className="text-sm text-slate-600 font-bold mb-3 uppercase tracking-tighter text-[10px]">Purge Protocol Impact:</p>
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2 text-xs text-slate-500">
                        <div className="w-1 h-1 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
                        <span>All {storageUsage?.files?.length || 0} assets will be physically deleted from cloud storage.</span>
                      </li>
                      <li className="flex items-start gap-2 text-xs text-slate-500">
                        <div className="w-1 h-1 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
                        <span>All {sessions?.length || 0} chat sessions and history will be permanently deleted.</span>
                      </li>
                      <li className="flex items-start gap-2 text-xs text-slate-500">
                        <div className="w-1 h-1 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
                        <span>Security tokens and platform credentials will be revoked.</span>
                      </li>
                    </ul>
                  </div>
                  
                  <div>
                    <p className="text-sm font-bold text-slate-700 mb-3">
                      Type <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-red-600 uppercase">DELETE MY ACCOUNT</span> to verify:
                    </p>
                    <Input
                      variant="bordered"
                      placeholder="Verification text..."
                      value={confirmText}
                      onValueChange={setConfirmText}
                      classNames={{
                        input: "font-mono font-bold uppercase",
                        inputWrapper: "border-2 rounded-2xl h-12"
                      }}
                      color={confirmText === "DELETE MY ACCOUNT" ? "success" : "default"}
                    />
                  </div>
                </div>
              </ModalBody>
              <ModalFooter className="gap-3 pt-6">
                <Button variant="flat" onPress={onClose} disabled={isDeleting} className="flex-1 font-bold h-12 rounded-2xl">
                  Cancel
                </Button>
                <Button 
                  color="danger" 
                  onPress={handleDeleteAccount}
                  isLoading={isDeleting}
                  isDisabled={confirmText !== "DELETE MY ACCOUNT"}
                  className="flex-1 font-black h-12 rounded-2xl"
                >
                  Terminate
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

