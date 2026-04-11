import React, { useCallback, useState, useTransition } from "react";
import { getBasename } from "@/utils/files";

interface UseSuggestionsProps {
  uploadedFiles: { name: string }[];
  text: string;
  setText: (text: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

export const useSuggestions = ({
  uploadedFiles,
  text,
  setText,
  textareaRef,
}: UseSuggestionsProps) => {
  const [fileSuggestions, setFileSuggestions] = useState<string[]>([]);
  const [showFileSuggestions, setShowFileSuggestions] = useState(false);
  const [fileSelectedIndex, setFileSelectedIndex] = useState(0);

  const [isPending, startTransition] = useTransition();

  const handleInputChange = useCallback((value: string) => {
    setText(value);

    startTransition(() => {
      const fileMatch = value.match(/\b(file):\s*(\S*)$/i);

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
    });
  }, [uploadedFiles, setText]);

  const handleSuggestionSelect = useCallback((
    item: string,
    type: "file"
  ) => {
    const regex = new RegExp(`\\b(file):\\s*\\S*$`, "i");
    const newText = text.replace(regex, `${type}:${item} `);
    setText(newText);
    setShowFileSuggestions(false);
    textareaRef.current?.focus();
  }, [text, setText, textareaRef]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showFileSuggestions || fileSuggestions.length === 0) return false;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setFileSelectedIndex((prev) => (prev < fileSuggestions.length - 1 ? prev + 1 : 0));
        return true;
      case "ArrowUp":
        e.preventDefault();
        setFileSelectedIndex((prev) => (prev > 0 ? prev - 1 : fileSuggestions.length - 1));
        return true;
      case "Tab":
        e.preventDefault();
        setFileSelectedIndex((prev) => (prev < fileSuggestions.length - 1 ? prev + 1 : 0));
        return true;
      case "Enter":
        e.preventDefault();
        handleSuggestionSelect(fileSuggestions[fileSelectedIndex], "file");
        return true;
      case "Escape":
        e.preventDefault();
        setShowFileSuggestions(false);
        return true;
      default:
        return false;
    }
  }, [showFileSuggestions, fileSuggestions, fileSelectedIndex, handleSuggestionSelect]);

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
    showFileSuggestions,
    fileSelectedIndex,
    setShowFileSuggestions,
    handleInputChange,
    handleSuggestionSelect,
    handleKeyDown,
    getFileIcon,
    isPending,
  };
};
