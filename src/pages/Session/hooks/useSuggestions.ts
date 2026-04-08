import React, { useCallback, useState, useTransition, useMemo } from "react";
import { getBasename } from "@/utils/files";

interface UseSuggestionsProps {
  uploadedFiles: { name: string }[];
  workflows: string[];
  tools: string[];
  text: string;
  setText: (text: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

export const useSuggestions = ({
  uploadedFiles,
  workflows,
  tools,
  text,
  setText,
  textareaRef,
}: UseSuggestionsProps) => {
  const [fileSuggestions, setFileSuggestions] = useState<string[]>([]);
  const [workflowSuggestions, setWorkflowSuggestions] = useState<string[]>([]);
  const [toolSuggestions, setToolSuggestions] = useState<string[]>([]);

  const [showFileSuggestions, setShowFileSuggestions] = useState(false);
  const [showWorkflowSuggestions, setShowWorkflowSuggestions] = useState(false);
  const [showToolSuggestions, setShowToolSuggestions] = useState(false);

  const [fileSelectedIndex, setFileSelectedIndex] = useState(0);
  const [workflowSelectedIndex, setWorkflowSelectedIndex] = useState(0);
  const [toolSelectedIndex, setToolSelectedIndex] = useState(0);

  const [isPending, startTransition] = useTransition();

  const handleInputChange = useCallback((value: string) => {
    setText(value);

    startTransition(() => {
      const fileMatch = value.match(/\b(file):\s*(\S*)$/i);
      const workflowMatch = value.match(/\b(workflow):\s*(\S*)$/i);
      const toolMatch = value.match(/\b(tool):\s*(\S*)$/i);

      if (fileMatch) {
        const query = fileMatch[2].toLowerCase();
        const filtered = uploadedFiles
          .map((f) => f.name)
          .filter((name) => name.toLowerCase().includes(query));
        setFileSuggestions(filtered);
        setShowFileSuggestions(filtered.length > 0);
        setFileSelectedIndex(0);
      } else {
        setShowFileSuggestions(false);
      }

      if (workflowMatch) {
        const query = workflowMatch[2].toLowerCase();
        const filtered = workflows.filter((wf) =>
          wf.toLowerCase().includes(query)
        );
        setWorkflowSuggestions(filtered);
        setShowWorkflowSuggestions(filtered.length > 0);
        setWorkflowSelectedIndex(0);
      } else {
        setShowWorkflowSuggestions(false);
      }

      if (toolMatch) {
        const query = toolMatch[2].toLowerCase();
        const filtered = tools.filter((t) => t.toLowerCase().includes(query));
        setToolSuggestions(filtered);
        setShowToolSuggestions(filtered.length > 0);
        setToolSelectedIndex(0);
      } else {
        setShowToolSuggestions(false);
      }
    });
  }, [uploadedFiles, workflows, tools, setText]);
  function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   }
  const handleSuggestionSelect = useCallback((
    item: string,
    type: "file" | "workflow" | "tool"
  ) => {
    const escapedType = escapeRegex(type);

    // Optional strict validation (BEST)
    if (!/^[a-zA-Z0-9_-]+$/.test(type)) {
      return null; // or handle safely
    }

  const regex = new RegExp(`\\b(${escapedType}):\\s*\\S*$`, "i");
    const newText = text.replace(regex, `${type}:${item} `);
    setText(newText);

    if (type === "file") setShowFileSuggestions(false);
    else if (type === "workflow") setShowWorkflowSuggestions(false);
    else setShowToolSuggestions(false);

    textareaRef.current?.focus();
  }, [text, setText, textareaRef]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isFileSuggestionsActive = showFileSuggestions && fileSuggestions.length > 0;
    const isWorkflowSuggestionsActive = showWorkflowSuggestions && workflowSuggestions.length > 0;
    const isToolSuggestionsActive = showToolSuggestions && toolSuggestions.length > 0;

    if (!isFileSuggestionsActive && !isWorkflowSuggestionsActive && !isToolSuggestionsActive) {
      return false; // Not handled
    }

    const activeSuggestions = isFileSuggestionsActive
      ? fileSuggestions
      : isWorkflowSuggestionsActive
        ? workflowSuggestions
        : toolSuggestions;

    const selectedIndex = isFileSuggestionsActive
      ? fileSelectedIndex
      : isWorkflowSuggestionsActive
        ? workflowSelectedIndex
        : toolSelectedIndex;

    const setSelectedIndex = isFileSuggestionsActive
      ? setFileSelectedIndex
      : isWorkflowSuggestionsActive
        ? setWorkflowSelectedIndex
        : setToolSelectedIndex;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) => (prev < activeSuggestions.length - 1 ? prev + 1 : 0));
        return true;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : activeSuggestions.length - 1));
        return true;
      case "Tab":
        e.preventDefault();
        setSelectedIndex((prev) => (prev < activeSuggestions.length - 1 ? prev + 1 : 0));
        return true;
      case "Enter":
        e.preventDefault();
        const type = isFileSuggestionsActive ? "file" : isWorkflowSuggestionsActive ? "workflow" : "tool";
        handleSuggestionSelect(activeSuggestions[selectedIndex], type);
        return true;
      case "Escape":
        e.preventDefault();
        setShowFileSuggestions(false);
        setShowWorkflowSuggestions(false);
        setShowToolSuggestions(false);
        return true;
      default:
        return false;
    }
  }, [
    showFileSuggestions, fileSuggestions, fileSelectedIndex,
    showWorkflowSuggestions, workflowSuggestions, workflowSelectedIndex,
    showToolSuggestions, toolSuggestions, toolSelectedIndex,
    handleSuggestionSelect
  ]);

  const getFileIcon = useCallback((filename: string) => {
    const base = getBasename(filename);
    const dot = base.lastIndexOf(".");
    const ext = dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
    const colors: Record<string, string> = {
      xls: "text-green-500",
      xlsx: "text-green-500",
      txt: "text-gray-500",
      csv: "text-orange-500",
      json: "text-yellow-500",
      png: "text-purple-500",
      jpg: "text-purple-500",
      jpeg: "text-purple-500",
    };
    return colors[ext] || "text-gray-400";
  }, []);

  return {
    fileSuggestions,
    workflowSuggestions,
    toolSuggestions,
    showFileSuggestions,
    showWorkflowSuggestions,
    showToolSuggestions,
    fileSelectedIndex,
    workflowSelectedIndex,
    toolSelectedIndex,
    setShowFileSuggestions,
    setShowWorkflowSuggestions,
    setShowToolSuggestions,
    handleInputChange,
    handleSuggestionSelect,
    handleKeyDown,
    getFileIcon,
    isPending
  };
};
