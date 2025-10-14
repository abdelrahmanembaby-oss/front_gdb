import React, { useEffect, useRef } from "react";
import { FaFile } from "react-icons/fa";
import { IoMdClose } from "react-icons/io";

interface SuggestionsPopupProps {
  suggestions: string[];
  selectedIndex: number;
  onSelect: (item: string) => void;
  onClose: () => void;
  bottomOffset?: string;
  getItemIcon?: (item: string) => string;
}

export const SuggestionsPopup: React.FC<SuggestionsPopupProps> = ({
  suggestions,
  selectedIndex,
  onSelect,
  onClose,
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
    <div className={`absolute left-4 right-4 ${bottomOffset} z-50`}>
      <div className="bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden backdrop-blur-sm">
        {/* Header */}
        <div className="px-4 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
              Select ({suggestions.length})
            </span>
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-gray-200 transition-colors duration-150"
              aria-label="Close suggestions"
            >
              <IoMdClose className="w-4 h-4 text-gray-500 hover:text-gray-700" />
            </button>
          </div>
        </div>

        {/* Suggestions List */}
        <ul className="max-h-64 overflow-y-auto">
          {suggestions.map((item, index) => {
            const isSelected = index === selectedIndex;
            return (
              <li
                key={index}
                ref={(el) => (suggestionRefs.current[index] = el)}
                onClick={() => onSelect(item)}
                className={`
                  px-4 py-3 cursor-pointer transition-all duration-150
                  flex items-center gap-3 group
                  ${
                    isSelected
                      ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white"
                      : "hover:bg-gray-50"
                  }
                  border-b border-gray-100 last:border-b-0
                `}
              >
                <FaFile
                  className={`flex-shrink-0 ${
                    isSelected
                      ? "text-white scale-110"
                      : getItemIcon
                      ? getItemIcon(item)
                      : "text-gray-400"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium truncate ${
                      isSelected ? "text-white" : "text-gray-900"
                    }`}
                  >
                    {item}
                  </p>
                </div>
                {isSelected && (
                  <div className="flex-shrink-0">
                    <kbd className="px-2 py-1 text-xs font-semibold bg-white/20 rounded border border-white/30">
                      ↵
                    </kbd>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
