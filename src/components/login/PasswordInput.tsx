import { Input } from "@heroui/react";
import React from "react";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  autoComplete?: "current-password" | "new-password";
  label?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  description?: string;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  value,
  onChange,
  autoComplete = "current-password",
  label = "Password",
  isRequired = true,
  isDisabled = false,
  description,
}) => {
  const [showPassword, setShowPassword] = React.useState(false);

  return (
    <Input
      type={showPassword ? "text" : "password"}
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      isDisabled={isDisabled}
      description={description}
      endContent={
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          className="text-gray-500 focus:outline-none"
        >
          {showPassword ? (
            <AiOutlineEyeInvisible size={18} />
          ) : (
            <AiOutlineEye size={18} />
          )}
        </button>
      }
      isRequired={isRequired}
      fullWidth
      autoComplete={autoComplete}
    />
  );
};
