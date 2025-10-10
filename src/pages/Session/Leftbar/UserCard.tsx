import { Button } from "@heroui/react";
import { useAuth } from "../../../hooks/useAuth";

interface UserCardProps {
  onLogoutClick: () => void;
}

const UserCard = ({ onLogoutClick }: UserCardProps) => {
  const { isAuthenticated, openLogin, user } = useAuth();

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
              onPress={onLogoutClick}
              size="sm"
              className="mt-2"
            >
              Logout
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default UserCard;
