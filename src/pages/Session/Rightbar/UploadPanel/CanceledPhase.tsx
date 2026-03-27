import React from "react";
import { Button } from "@heroui/react";
import { FiXCircle } from "react-icons/fi";

interface CanceledPhaseProps {
  onDismiss: () => void;
}

export const CanceledPhase: React.FC<CanceledPhaseProps> = ({ onDismiss }) => (
  <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
    <div className="flex items-center gap-2 mb-3">
      <FiXCircle className="text-gray-500" size={16} />
      <span className="text-sm font-medium text-gray-600">Dataset upload canceled</span>
    </div>
    <Button
      size="sm"
      onPress={onDismiss}
      className="w-full bg-gray-500 hover:bg-gray-600 text-white font-medium h-8"
    >
      Clear All
    </Button>
  </div>
);
