import { useAuth } from "@/hooks/useAuth";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { useState } from "react";
const UserCard = () => {
  const { isAuthenticated, openLogin, user, logout } = useAuth();

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);

  return (
    <div className="sticky bottom-0 border-t border-gray-200 bg-white z-10">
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
      <Modal
        isOpen={isLogoutModalOpen}
        onClose={cancelLogout}
        scrollBehavior="inside"
        size="md"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Confirm Logout</h3>
          </ModalHeader>
          <ModalBody>
            Are you sure you want to logout? You will need to login again to
            continue.
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button onPress={cancelLogout}>Cancel</Button>
            <Button color="danger" onPress={confirmLogout}>
              Logout
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UserCard;
