import React, { useEffect, useRef, useMemo } from "react";
import { useParams } from "react-router-dom";
import type { Message } from "../../../../types/chat.types";
import Disclaimer from "./Disclaimer";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import RunningTasks from "./RunningTasks";

interface ChatSectionProps {
  messages: Message[];
  showToolCalls: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  forceScrollToken: number;
  onCreateSession: () => void;
  isCreatingSession: boolean;
}

const isSameDay = (d1?: Date, d2?: Date) => {
  if (!d1 || !d2) return true; // Treat as same day if one is missing to avoid stray separators
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
};

const formatDateLabel = (dateStr?: string) => {
  if (!dateStr) return "Today";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "Today";
  
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (isSameDay(date, now)) {
    return "Today";
  } else if (isSameDay(date, yesterday)) {
    return "Yesterday";
  } else {
    return date.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
};

const ChatSection = React.memo<ChatSectionProps>(({
  messages,
  showToolCalls,
  setMessages,
  forceScrollToken,
  onCreateSession,
  isCreatingSession,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const userScrolledUpRef = useRef(false);

  // Reset scroll state when session changes
  useEffect(() => {
    userScrolledUpRef.current = false;
  }, [sessionId]);

  // Track user scroll position
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      // User scrolled up more than 50px from bottom
      userScrolledUpRef.current = distanceFromBottom > 50;
    };

    container.addEventListener("scroll", handleScroll);
    return () => {
      container.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // Auto-scroll to bottom when messages change (if user hasn't scrolled up)
  useEffect(() => {
    if (!userScrolledUpRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [messages]);

  // Force scroll on explicit send actions
  useEffect(() => {
    userScrolledUpRef.current = false;
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [forceScrollToken]);

  const filteredMessages = useMemo(
    () => messages.filter((msg) => !msg.additional_kwargs?.is_task_update),
    [messages]
  );

  return (
    <div
      ref={scrollContainerRef}
      className="overflow-y-auto px-4 sm:px-10 pt-16 pb-6 bg-white flex-1"
    >
      {messages.length === 0 || !sessionId ? (
        <Disclaimer 
          onCreateSession={onCreateSession}
          isCreatingSession={isCreatingSession}
          isHomePage={!sessionId}
        />
      ) : (
        <div className="w-full max-w-6xl mx-auto space-y-5">
          {filteredMessages.map((msg, index) => {
            const currentMsgDateStr = msg.additional_kwargs?.created_at;
            const prevMsgDateStr =
              index > 0
                ? filteredMessages[index - 1].additional_kwargs?.created_at
                : null;

            const showDateSeparator = (() => {
              // 1. Never show a separator for a message without a timestamp (Placeholders)
              if (!currentMsgDateStr) return false;

              // 2. Always show for the first message in the chat
              if (index === 0) return true;

              const currentDate = new Date(currentMsgDateStr);
              if (isNaN(currentDate.getTime())) return false;

              // 3. If previous message had no timestamp, we compare against the last valid message 
              // that actually HAD a date to avoid duplicate headers.
              let lastValidDateStr = prevMsgDateStr;
              if (!lastValidDateStr) {
                // Look back through history for the closest message with a date
                for (let i = index - 1; i >= 0; i--) {
                  if (filteredMessages[i].additional_kwargs?.created_at) {
                    lastValidDateStr = filteredMessages[i].additional_kwargs.created_at;
                    break;
                  }
                }
              }

              // 4. If we still find no previous date, it's effectively the first real message
              if (!lastValidDateStr) return true;

              const prevDate = new Date(lastValidDateStr);
              return !isSameDay(currentDate, prevDate);
            })();

            return (
              <React.Fragment key={msg.id}>
                {showDateSeparator && (
                  <div className="flex justify-center my-6">
                    <span className="text-xs font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full border border-gray-200 shadow-sm">
                      {formatDateLabel(currentMsgDateStr)}
                    </span>
                  </div>
                )}
                {showToolCalls ? (
                  <MessageWithTools msg={msg} />
                ) : (
                  <MessageWithoutTools msg={msg} />
                )}
              </React.Fragment>
            );
          })}
          <RunningTasks setMessages={setMessages} />
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
});

ChatSection.displayName = "ChatSection";

export default ChatSection;
