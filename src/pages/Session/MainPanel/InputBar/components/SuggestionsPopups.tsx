import React from "react";
import { AnimatePresence } from "framer-motion";
import { SearchResultsPopup } from "../Search/SearchResultsPopup";

interface SuggestionsPopupsProps {
  showFileSuggestions: boolean;
  fileSuggestions: string[];
  fileSelectedIndex: number;
  showWorkflowSuggestions: boolean;
  workflowSuggestions: string[];
  workflowSelectedIndex: number;
  showToolSuggestions: boolean;
  toolSuggestions: string[];
  toolSelectedIndex: number;
  handleSuggestionSelect: (item: string, type: "file" | "workflow" | "tool") => void;
  setShowFileSuggestions: (show: boolean) => void;
  setShowWorkflowSuggestions: (show: boolean) => void;
  setShowToolSuggestions: (show: boolean) => void;
  getFileIcon: (filename: string) => string;
}

export const SuggestionsPopups: React.FC<SuggestionsPopupsProps> = ({
  showFileSuggestions,
  fileSuggestions,
  fileSelectedIndex,
  showWorkflowSuggestions,
  workflowSuggestions,
  workflowSelectedIndex,
  showToolSuggestions,
  toolSuggestions,
  toolSelectedIndex,
  handleSuggestionSelect,
  setShowFileSuggestions,
  setShowWorkflowSuggestions,
  setShowToolSuggestions,
  getFileIcon,
}) => {
  return (
    <AnimatePresence>
      {showFileSuggestions && fileSuggestions.length > 0 && (
        <SearchResultsPopup
          key="file-suggestions"
          suggestions={fileSuggestions}
          selectedIndex={fileSelectedIndex}
          onSelect={(item) => handleSuggestionSelect(item, "file")}
          onClose={() => setShowFileSuggestions(false)}
          getItemIcon={getFileIcon}
        />
      )}

      {showWorkflowSuggestions && workflowSuggestions.length > 0 && (
        <SearchResultsPopup
          key="workflow-suggestions"
          suggestions={workflowSuggestions}
          selectedIndex={workflowSelectedIndex}
          onSelect={(item) => handleSuggestionSelect(item, "workflow")}
          onClose={() => setShowWorkflowSuggestions(false)}
        />
      )}

      {showToolSuggestions && toolSuggestions.length > 0 && (
        <SearchResultsPopup
          key="tool-suggestions"
          suggestions={toolSuggestions}
          selectedIndex={toolSelectedIndex}
          onSelect={(item) => handleSuggestionSelect(item, "tool")}
          onClose={() => setShowToolSuggestions(false)}
        />
      )}
    </AnimatePresence>
  );
};
