import React from "react";
import { Button, Tooltip } from "@heroui/react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FaStop } from "react-icons/fa";
import { FiSend } from "react-icons/fi";

interface InputBarActionsProps {
  isStreaming: boolean;
  hasActiveTasks: boolean;
  stopTasksPending: boolean;
  disableSendButton: boolean;
  onSend: () => void;
  onStop: () => void;
}

export const InputBarActions: React.FC<InputBarActionsProps> = ({
  isStreaming,
  hasActiveTasks,
  stopTasksPending,
  disableSendButton,
  onSend,
  onStop,
}) => {
  if (isStreaming || hasActiveTasks) {
    return (
      <Tooltip 
        content="Stop generating response and cancel running operations"
        placement="top"
        showArrow
      >
        <Button
          isDisabled={stopTasksPending}
          onPress={onStop}
          isIconOnly
          aria-label="Stop"
          color="default"
          className="self-end sm:self-auto"
        >
          {stopTasksPending ? (
            <AiOutlineLoading3Quarters className="h-5 w-5 animate-spin" />
          ) : (
            <FaStop className="h-5 w-5" />
          )}
        </Button>
      </Tooltip>
    );
  }

  return (
    <Button
      isDisabled={disableSendButton}
      onPress={onSend}
      isIconOnly
      aria-label="Send"
      color="default"
      className="bg-[#2C798C] self-end sm:self-auto"
    >
      <FiSend className="text-white h-5 w-5" />
    </Button>
  );
};
