import { Textarea, addToast } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { guardPrompt } from "@/utils/promptGuard";
import { usePublicConfig } from "../../../../hooks/usePublicConfig";
import { useSSE } from "../../../../hooks/useSSE";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import type { TaskDetails } from "../../../../types/api.types";
import { ACTIVE_TASK_STATUSES } from "../../../../constants/taskStatus";
import { useSessionControls } from "../../context/SessionContext";
import { useSuggestions } from "../../hooks/useSuggestions";
import { BehindThePromptToggle } from "./components/BehindThePromptToggle";
import { InputBarActions } from "./components/InputBarActions";
import { SuggestionsPopups } from "./components/SuggestionsPopups";
import { config } from "@/config/config";
import type { SessionFile } from "@/types/session.types";
import { FaFileAlt, FaTimes } from "react-icons/fa";
import {
  buildCatalogFileReference,
  CATALOG_FILE_DRAG_MIME,
  getCatalogFileLabel,
  isCatalogFileReferenceable,
  parseCatalogFileReferencePayload,
} from "@/utils/catalogReferences";

type AttachedCatalogFile = {
  key: string;
  label: string;
  reference: string;
};

const InputBar = React.memo(() => {
  const {
    sessionId,
    showToolCalls,
    setShowToolCalls,
    isStreaming,
    isLoading,
    handleSendMessage: onSend,
    cancelStream,
  } = useSessionControls();

  const isDevelopment = config.appEnv === "development";

  useEffect(() => {
    if (!isDevelopment && showToolCalls) {
      setShowToolCalls(false);
    }
  }, [isDevelopment, showToolCalls, setShowToolCalls]);

  const { data: publicConfig } = usePublicConfig();
  const maxChars = publicConfig?.max_input_chars || 16000;

  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const guardResult = useMemo(() => {
    const result = guardPrompt(text);
    return result;
  }, [text]);
  const { streamStatus } = useSSE();
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { isAuthenticated } = useAuth();

  const { storageFull } = useStorageStatus(isAuthenticated);

  const quotaNotifiedRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated) {
      quotaNotifiedRef.current = false;
      return;
    }

    if (!storageFull) {
      quotaNotifiedRef.current = false;
      return;
    }

    if (storageFull && !quotaNotifiedRef.current) {
      quotaNotifiedRef.current = true;
      addToast({
        title: "Storage quota exceeded",
        description:
          "Your storage is full. Delete some files to continue uploading or processing.",
        color: "warning",
      });
    }
  }, [storageFull, isAuthenticated]);

  const { data: uploadedFiles = [] } = useQuery<SessionFile[]>({
    queryKey: queryKeys.allFiles(sessionId!),
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId, include_action_required: true },
      });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const [attachedCatalogFiles, setAttachedCatalogFiles] = useState<AttachedCatalogFile[]>([]);

  const mentionableFiles = useMemo(() => {
    return uploadedFiles.filter(isCatalogFileReferenceable);
  }, [uploadedFiles]);

  const addAttachedCatalogFile = useCallback((
    file: Pick<SessionFile, "name" | "display_name" | "asset_id"> | { name: string; display_name?: string; asset_id?: string }
  ) => {
    const label = getCatalogFileLabel(file).trim();
    if (!label) return;

    const reference = buildCatalogFileReference(label);
    const key = file.asset_id || reference.toLowerCase();

    setAttachedCatalogFiles((current) => {
      const exists = current.some(
        (item) =>
          item.key === key ||
          item.reference.toLowerCase() === reference.toLowerCase()
      );
      if (exists) return current;
      return [...current, { key, label, reference }];
    });
  }, []);

  const handleFileReferenceSelect = useCallback((label: string) => {
    const matchedFile = mentionableFiles.find(
      (file) => getCatalogFileLabel(file).toLowerCase() === label.toLowerCase()
    );

    addAttachedCatalogFile(matchedFile || { name: label });
  }, [addAttachedCatalogFile, mentionableFiles]);

  const removeAttachedCatalogFile = useCallback((key: string) => {
    setAttachedCatalogFiles((current) => current.filter((item) => item.key !== key));
  }, []);

  const {
    fileSuggestions,
    showFileSuggestions,
    fileSelectedIndex,
    fileSuggestionTrigger,
    setShowFileSuggestions,
    handleInputChange,
    handleSuggestionSelect,
    handleKeyDown: handleSuggestionKeyDown,
    getFileIcon,
  } = useSuggestions({
    uploadedFiles: mentionableFiles,
    text,
    setText,
    textareaRef,
    onFileReferenceSelect: handleFileReferenceSelect,
  });

  const activeTasks = useMemo(
    () => tasks.filter((t: TaskDetails) => ACTIVE_TASK_STATUSES.has(t.status as any)),
    [tasks]
  );

  const hasActiveTasks = activeTasks?.length > 0;
  const hasAttachedCatalogFiles = attachedCatalogFiles.length > 0;
  const promptToSend = useMemo(() => {
    const fileReferences = attachedCatalogFiles.map((file) => file.reference).join(" ");
    return [fileReferences, text.trim()].filter(Boolean).join("\n\n");
  }, [attachedCatalogFiles, text]);

  const stopTasksMutation = useMutation({
    mutationFn: async () => {
      if (!sessionId) return;
      await api.post(`/tasks/stop`, null, { params: { session_id: sessionId } });
    },
  });

  const handleSendClick = useCallback(() => {
    if (!promptToSend.trim()) return;

    /* 
    if (guardResult.action === "block") {
      addToast({
        title: "Prompt blocked",
        description:
          guardResult.message ||
          "This prompt was blocked because it appears to contain instruction-override content, encoded text, or random character sequences.",
        color: "danger",
      });
      return;
    }
    */

    if (storageFull) {
      addToast({
        title: "Storage quota exceeded",
        description:
          "Your storage is full. Delete some files to continue uploading or processing.",
        color: "warning",
      });
      return;
    }

    /*
    if (guardResult.action === "warn") {
      addToast({
        title: "Prompt warning",
        description:
          guardResult.message ||
          "This prompt looks unusual, but it can still be submitted.",
        color: "warning",
      });
    }
    */

    onSend(promptToSend);
    setText("");
    setAttachedCatalogFiles([]);
  }, [promptToSend, onSend, storageFull, guardResult]);

  const disableSendButton = useMemo(
    () =>
      storageFull ||
      isLoading ||
      isStreaming ||
      (streamStatus === "disconnected" && !!sessionId) ||
      (!promptToSend && !hasActiveTasks),
    [storageFull, isLoading, isStreaming, streamStatus, sessionId, promptToSend, hasActiveTasks]
  );

  const disableInputBar = useMemo(
    () => storageFull || isLoading || isStreaming || hasActiveTasks,
    [storageFull, isLoading, isStreaming, hasActiveTasks]
  );

  const [isCatalogDragOver, setIsCatalogDragOver] = useState(false);
  const dragDepthRef = useRef(0);

  const isCatalogFileDrag = useCallback((event: React.DragEvent<HTMLElement>) => {
    return Array.from(event.dataTransfer.types || []).includes(CATALOG_FILE_DRAG_MIME);
  }, []);

  const handleCatalogDragEnter = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!isCatalogFileDrag(event) || disableInputBar) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsCatalogDragOver(true);
  }, [disableInputBar, isCatalogFileDrag]);

  const handleCatalogDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!isCatalogFileDrag(event) || disableInputBar) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setIsCatalogDragOver(true);
  }, [disableInputBar, isCatalogFileDrag]);

  const handleCatalogDragLeave = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!isCatalogFileDrag(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsCatalogDragOver(false);
    }
  }, [isCatalogFileDrag]);

  const handleCatalogDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!isCatalogFileDrag(event) || disableInputBar) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsCatalogDragOver(false);

    const payload = parseCatalogFileReferencePayload(
      event.dataTransfer.getData(CATALOG_FILE_DRAG_MIME)
    );
    if (!payload) return;

    addAttachedCatalogFile(payload);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [addAttachedCatalogFile, disableInputBar, isCatalogFileDrag]);

  const onKeyDown: React.KeyboardEventHandler<HTMLElement> = (e) => {
    const handled = handleSuggestionKeyDown(e as any);
    if (handled) return;

    if (e.key === "Enter" && !(e as any).shiftKey) {
      e.preventDefault();
      if (!disableSendButton) {
        handleSendClick();
      }
    }
  };

  const isMultiLine = useMemo(
    () => text.includes("\n") || text.length > 120,
    [text]
  );
  const isStackedInput = isMultiLine || hasAttachedCatalogFiles;

  return (
    <div
      className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
        }`}
    >
      <div className="w-full p-4 border-gray-300 bg-white relative">
        {isAuthenticated && storageFull && (
          <div className="mb-2 rounded-xl border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-900">
            Storage quota exceeded. Delete some files to continue uploading or processing.
          </div>
        )}

        {isAuthenticated && !storageFull && guardResult.action !== "allow" && text.trim() && (
          <div
            className={`mb-2 rounded-xl px-3 py-2 text-sm ${guardResult.action === "block"
              ? "border border-red-300 bg-red-50 text-red-900"
              : "border border-yellow-300 bg-yellow-50 text-yellow-900"
              }`}
          >
            {guardResult.message}
          </div>
        )}

        <div
          className={`border shadow-sm rounded-2xl p-2 flex transition-colors ${
            isCatalogDragOver
              ? "border-[#2C798C] bg-[#2C798C]/5 ring-2 ring-[#2C798C]/15"
              : "border-gray-200"
          } ${isStackedInput ? "flex-col gap-1" : "flex-row items-center gap-2"
            }`}
          onDragEnter={handleCatalogDragEnter}
          onDragOver={handleCatalogDragOver}
          onDragLeave={handleCatalogDragLeave}
          onDrop={handleCatalogDrop}
        >
          {!isStackedInput && isDevelopment && (
            <BehindThePromptToggle
              showToolCalls={showToolCalls}
              setShowToolCalls={setShowToolCalls}
            />
          )}

          {hasAttachedCatalogFiles && (
            <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1">
              {attachedCatalogFiles.map((file) => (
                <span
                  key={file.key}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#2C798C]/30 bg-white px-2.5 py-1 text-xs font-medium text-[#2C798C] shadow-sm shadow-[#2C798C]/20"
                  title={file.reference}
                >
                  <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded bg-[#2C798C]/10">
                    <FaFileAlt size={9} className="text-[#2C798C]" />
                  </span>
                  <span className="max-w-[240px] truncate">{file.label}</span>
                  <button
                    type="button"
                    className="ml-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full text-[#2C798C]/70 transition-colors hover:bg-[#2C798C]/10 hover:text-[#2C798C]"
                    aria-label={`Remove ${file.label}`}
                    onClick={() => removeAttachedCatalogFile(file.key)}
                  >
                    <FaTimes size={8} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <Textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={onKeyDown}
              autoFocus
              minRows={1}
              maxRows={10}
              maxLength={maxChars}
              placeholder={`Enter your prompt ${!!sessionId ? "(type @, 'file:', or drag a catalog file here)" : ""
                }`}
              isDisabled={disableInputBar}
              className="w-full"
              classNames={{
                input: "resize-none",
                inputWrapper: `bg-transparent shadow-none border-none min-h-unit-8 ${isStackedInput ? "mb-1" : ""
                  }`,
              }}
            />
          </div>

          {isStackedInput ? (
            <div className="flex items-center justify-between px-1 pb-1">
              {isDevelopment && (
                <BehindThePromptToggle
                  showToolCalls={showToolCalls}
                  setShowToolCalls={setShowToolCalls}
                />
              )}

              <InputBarActions
                isStreaming={isStreaming}
                hasActiveTasks={hasActiveTasks}
                stopTasksPending={stopTasksMutation.isPending}
                disableSendButton={disableSendButton}
                onSend={handleSendClick}
                onStop={() => {
                  if (isStreaming) cancelStream();
                  if (hasActiveTasks) stopTasksMutation.mutate();
                }}
              />
            </div>
          ) : (
            <InputBarActions
              isStreaming={isStreaming}
              hasActiveTasks={hasActiveTasks}
              stopTasksPending={stopTasksMutation.isPending}
              disableSendButton={disableSendButton}
              onSend={handleSendClick}
              onStop={() => {
                if (isStreaming) cancelStream();
                if (hasActiveTasks) stopTasksMutation.mutate();
              }}
            />
          )}
        </div>

        <SuggestionsPopups
          showFileSuggestions={showFileSuggestions}
          fileSuggestions={fileSuggestions}
          fileSelectedIndex={fileSelectedIndex}
          handleSuggestionSelect={handleSuggestionSelect}
          setShowFileSuggestions={setShowFileSuggestions}
          fileSuggestionTrigger={fileSuggestionTrigger}
          getFileIcon={getFileIcon}
        />

        <div className="flex justify-between items-center mt-2 px-1">
          {text.length > 100 && (
            <span
              className={`text-[10px] font-mono font-bold ${text.length > maxChars - 1000 ? "text-red-500" : "text-gray-400"
                }`}
            >
              {text.length.toLocaleString()} / {maxChars.toLocaleString()} characters
            </span>
          )}
          <p className="flex-1 text-center text-xs text-[#2C798C]">
            GriidAi may occasionally makes mistakes; Consider reviewing prompt responses and data carefully.
          </p>
        </div>
      </div>
    </div>
  );
});

InputBar.displayName = "InputBar";

export default InputBar;
