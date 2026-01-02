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
}

const ChatSection = React.memo<ChatSectionProps>(({
  messages,
  showToolCalls,
  setMessages,
  forceScrollToken,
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
      className="overflow-y-auto px-4 sm:px-10 py-6 bg-white flex-1"
    >
      {messages.length === 0 || !sessionId ? (
        <Disclaimer />
      ) : (
        <div className="w-full max-w-6xl mx-auto space-y-5">
          {filteredMessages.map((msg) =>
            showToolCalls ? (
              <MessageWithTools key={msg.id} msg={msg} />
            ) : (
              <MessageWithoutTools key={msg.id} msg={msg} />
            )
          )}
          <RunningTasks setMessages={setMessages} />
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
});

ChatSection.displayName = "ChatSection";

export default ChatSection;
