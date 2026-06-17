import React, { useEffect, useRef } from "react";
import { FaFile } from "react-icons/fa";
import { IoMdClose } from "react-icons/io";
import { motion } from "framer-motion";

interface SearchResultsPopupProps {
  suggestions: string[];
  selectedIndex: number;
  onSelect: (item: string) => void;
  onClose: () => void;
  title?: string;
  bottomOffset?: string;
  getItemIcon?: (item: string) => string;
}

export const SearchResultsPopup: React.FC<SearchResultsPopupProps> = ({
  suggestions,
  selectedIndex,
  onSelect,
  onClose,
  title = "Suggestions",
  bottomOffset = "bottom-20",
  getItemIcon,
}) => {
  const suggestionRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    if (suggestionRefs.current[selectedIndex]) {
      suggestionRefs.current[selectedIndex]?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [selectedIndex]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className={`absolute left-4 right-4 ${bottomOffset} z-50 origin-bottom`}
    >
      <div className="bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden backdrop-blur-sm">
        {/* Header */}
        <div className="px-4 py-2 bg-gray-50/80 border-b border-gray-100">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
              {title} ({suggestions.length})
            </span>
            <button
              onClick={onClose}
              className="p-1 rounded-md hover:bg-gray-200/50 transition-colors duration-150"
              aria-label="Close suggestions"
            >
              <IoMdClose className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600" />
            </button>
          </div>
        </div>

        {/* Suggestions List */}
        <ul className="max-h-64 overflow-y-auto py-1">
          {suggestions.map((item, index) => {
            const isSelected = index === selectedIndex;
            return (
              <li
                key={index}
                ref={(el) => (suggestionRefs.current[index] = el)}
                onClick={() => onSelect(item)}
                className={`
                  px-4 py-2.5 cursor-pointer transition-all duration-150
                  flex items-center gap-3 group mx-1 rounded-lg
                  ${isSelected
                    ? "bg-[#2C798C] text-white shadow-md"
                    : "hover:bg-gray-50 text-gray-700"
                  }
                `}
              >
                <FaFile
                  className={`flex-shrink-0 w-3.5 h-3.5 ${isSelected
                    ? "text-white"
                    : getItemIcon
                      ? getItemIcon(item)
                      : "text-gray-400"
                    }`}
                />
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium truncate ${isSelected ? "text-white" : "text-gray-700"
                      }`}
                  >
                    {item}
                  </p>
                </div>
                {isSelected && (
                  <div className="flex-shrink-0 opacity-60">
                    <kbd className="px-1.5 py-0.5 text-[10px] font-bold bg-white/20 rounded border border-white/30">
                      ENTER
                    </kbd>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </motion.div>
  );
};
