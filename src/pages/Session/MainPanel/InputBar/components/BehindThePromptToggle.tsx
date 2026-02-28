import React from "react";
import { motion } from "framer-motion";

interface BehindThePromptToggleProps {
  showToolCalls: boolean;
  setShowToolCalls: (show: boolean) => void;
}

export const BehindThePromptToggle: React.FC<BehindThePromptToggleProps> = ({
  showToolCalls,
  setShowToolCalls,
}) => {
  return (
    <motion.button
      type="button"
      onClick={() => setShowToolCalls(!showToolCalls)}
      whileTap={{ scale: 0.97 }}
      animate={{
        backgroundColor: showToolCalls ? "#fff7ed" : "rgba(255, 255, 255, 0)",
        borderColor: showToolCalls ? "#fed7aa" : "#e5e7eb",
        color: showToolCalls ? "#374151" : "#6b7280",
      }}
      className={`cursor-pointer flex items-center gap-2 rounded-full border px-3 py-2.5 text-xs font-medium whitespace-nowrap w-full sm:w-auto justify-center sm:justify-start shadow-sm transition-shadow hover:shadow-md`}
    >
      <motion.div
        animate={{
          backgroundColor: showToolCalls ? "#f97316" : "#d1d5db",
          scale: showToolCalls ? [1, 1.2, 1] : 1,
          boxShadow: showToolCalls 
            ? "0 0 10px rgba(249, 115, 22, 0.6)" 
            : "0 0 0px rgba(0, 0, 0, 0)",
        }}
        transition={{
          scale: { duration: 0.4, repeat: showToolCalls ? 0 : 0 },
          duration: 0.2
        }}
        className="h-2 w-2 rounded-full"
      />
      Behind the Prompt
    </motion.button>
  );
};
