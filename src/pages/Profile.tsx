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
  addToast
} from "@heroui/react";
import { useNavigate } from "react-router-dom";
import { 
  IoArrowBack, 
  IoMailOutline, 
  IoShieldCheckmarkOutline, 
  IoCloudDoneOutline,
  IoWarningOutline,
  IoTrashOutline
} from "react-icons/io5";
import { useQuery, useMutation } from "@tanstack/react-query";
import api from "../axios/Axios";

const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: storageUsage } = useQuery({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage");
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
      navigate("/login");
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

  const fullName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
  const STORAGE_LIMIT_GB = storageUsage?.max_storage_gb || 50;
  const storagePercentage = storageUsage 
    ? (storageUsage.total_bytes / (STORAGE_LIMIT_GB * 1024 * 1024 * 1024)) * 100 
    : 0;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-12 px-4">
      <div className="w-full max-w-2xl">
        <Button 
          variant="light" 
          startContent={<IoArrowBack />} 
          onPress={() => navigate(-1)}
          className="mb-6 text-gray-600"
        >
          Back to Workspace
        </Button>

        <Card className="shadow-sm border border-gray-200 overflow-hidden">
          <CardBody className="p-0">
            {/* Header / Avatar Section */}
            <div className="bg-[#2C798C] p-8 flex flex-col items-center text-white">
              <Avatar
                src={(user as any)?.profile_picture || undefined}
                name={user?.first_name}
                className="w-24 h-24 text-2xl border-4 border-white/20 mb-4"
                showFallback
              />
              <h1 className="text-2xl font-bold">{fullName}</h1>
              <p className="text-white/80 text-sm mt-1 uppercase tracking-widest font-semibold">
                {user?.roles?.join(" • ") || "User"}
              </p>
            </div>

            <div className="p-8 space-y-8">
              {/* Account Details */}
              <section>
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <IoShieldCheckmarkOutline /> Account Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 rounded-lg text-gray-500">
                      <IoMailOutline size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Email Address</p>
                      <p className="text-sm font-medium text-gray-800">{user?.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 rounded-lg text-gray-500">
                      <IoCloudDoneOutline size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Authentication</p>
                      <p className="text-sm font-medium text-gray-800">
                        {(user as any)?.google_id ? "Google OAuth" : "Email & Password"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              <Divider className="bg-gray-100" />

              {/* Platform Resources */}
              <section>
                <div className="flex justify-between items-end mb-4">
                  <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                    Platform Storage
                  </h3>
                  <span className="text-sm font-bold text-[#2C798C]">
                    {storageUsage?.total_size || "0MB"} / {STORAGE_LIMIT_GB}GB
                  </span>
                </div>
                
                <Progress 
                  value={storagePercentage} 
                  color="primary"
                  className="h-3"
                  classNames={{
                    indicator: "bg-[#2C798C]"
                  }}
                />
                <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                  Your storage is used for raster tiles, GeoParquet fragments, and analytical results. 
                  Temporary files are automatically purged after 7 days.
                </p>
              </section>

              <Divider className="bg-gray-100" />

              {/* Actions */}
              <div className="flex flex-col gap-6">
                <div className="flex justify-end items-center">
                  <Button 
                    color="primary" 
                    variant="flat" 
                    onPress={logout}
                    className="font-semibold"
                  >
                    Logout from GriidAI
                  </Button>
                </div>

                <div className="bg-red-50 border border-red-100 rounded-xl p-6">
                  <h3 className="text-sm font-bold text-red-600 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <IoWarningOutline size={18} /> Danger Zone
                  </h3>
                  <p className="text-xs text-red-500 mb-4 leading-relaxed">
                    Once you delete your account, there is no going back. All your datasets, sessions, 
                    and configuration will be permanently wiped from our systems.
                  </p>
                  <Button 
                    color="danger" 
                    variant="shadow"
                    startContent={<IoTrashOutline />}
                    onPress={onOpen}
                    className="font-bold"
                  >
                    Delete Account Permanently
                  </Button>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Deletion Confirmation Modal */}
      <Modal isOpen={isOpen} onClose={onClose} size="md">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1 text-red-600">
                <div className="flex items-center gap-2">
                  <IoWarningOutline size={24} />
                  <span>Delete Account?</span>
                </div>
              </ModalHeader>
              <ModalBody>
                <div className="space-y-4">
                  <p className="text-sm text-gray-600">
                    This action is <span className="font-bold text-red-600">permanent</span> and will:
                  </p>
                  <ul className="list-disc list-inside text-xs text-gray-500 space-y-1 ml-2">
                    <li>Delete all your uploaded datasets and assets</li>
                    <li>Remove all chat sessions and history</li>
                    <li>Purge all generated files from storage</li>
                    <li>Revoke all active sessions and access</li>
                  </ul>
                  
                  <div className="pt-2">
                    <p className="text-sm font-medium mb-2">
                      Please type <span className="font-mono bg-gray-100 px-1 rounded">DELETE MY ACCOUNT</span> to confirm:
                    </p>
                    <Input
                      variant="bordered"
                      placeholder="Type the confirmation text"
                      value={confirmText}
                      onValueChange={setConfirmText}
                      color={confirmText === "DELETE MY ACCOUNT" ? "success" : "default"}
                    />
                  </div>
                </div>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose} disabled={isDeleting}>
                  Cancel
                </Button>
                <Button 
                  color="danger" 
                  onPress={handleDeleteAccount}
                  isLoading={isDeleting}
                  isDisabled={confirmText !== "DELETE MY ACCOUNT"}
                >
                  Confirm Deletion
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
};

export default ProfilePage;
