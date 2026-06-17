import React from "react";
import { AnimatePresence } from "framer-motion";
import { SearchResultsPopup } from "../Search/SearchResultsPopup";

interface SuggestionsPopupsProps {
  showFileSuggestions: boolean;
  fileSuggestions: string[];
  fileSelectedIndex: number;
  fileSuggestionTrigger: "file" | "mention";
  handleSuggestionSelect: (item: string, type: "file") => void;
  setShowFileSuggestions: (show: boolean) => void;
  getFileIcon: (filename: string) => string;
}

export const SuggestionsPopups: React.FC<SuggestionsPopupsProps> = ({
  showFileSuggestions,
  fileSuggestions,
  fileSelectedIndex,
  fileSuggestionTrigger,
  handleSuggestionSelect,
  setShowFileSuggestions,
  getFileIcon,
}) => {
  return (
    <AnimatePresence>
      {showFileSuggestions && fileSuggestions.length > 0 && (
        <SearchResultsPopup
          key="file-suggestions"
          suggestions={fileSuggestions}
          selectedIndex={fileSelectedIndex}
          title={fileSuggestionTrigger === "mention" ? "Mention a file" : "Files"}
          onSelect={(item) => handleSuggestionSelect(item, "file")}
          onClose={() => setShowFileSuggestions(false)}
          getItemIcon={getFileIcon}
        />
      )}
    </AnimatePresence>
  );
};
