import { MarkdownRenderer } from "../../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../../components/ThreeDotsLoading";
import type { Message } from "../../../types/Message";

type ChatMessageProps = {
    msg: Message;
};

const ChatMessage = ({ msg }: ChatMessageProps) => {
    const renderMessageContent = (msg: Message) => {
        // Initial thinking phase (empty content, just thinking)
        if (
            msg.type === "ai" &&
            msg.isStreaming &&
            !msg.content &&
            !msg.isAnalyzing
        ) {
            return (
                <div className="flex items-center gap-2">
                    <ThreeDotsLoading />
                    <span className="italic text-gray-500">Thinking...</span>
                </div>
            );
        }

        // Tool analysis phase (shows dots + "Performing analysis...")
        if (msg.type === "ai" && msg.isAnalyzing) {
            return (
                <div className="flex items-center gap-2">
                    <ThreeDotsLoading />
                    <span className="italic text-gray-500">Performing analysis...</span>
                </div>
            );
        }

        // Streaming content phase (shows content)
        if (msg.type === "ai" && msg.isStreaming && msg.content) {
            return (
                <div className="relative">
                    <MarkdownRenderer>{msg.content}</MarkdownRenderer>
                </div>
            );
        }

        // Normal completed message
        return <MarkdownRenderer>{msg.content}</MarkdownRenderer>;
    };

    const getTimestamp = (msg: Message) => {
        if (msg.additional_kwargs?.created_at) {
            const date = new Date(msg.additional_kwargs.created_at);
            return date.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
            });
        }
        return new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    return (
        <div
            key={msg.id || crypto.randomUUID()}
            className={`flex items-end ${msg.type === "human" ? "justify-end pr-6" : "justify-start"
                }`}
        >
            <div
                className={`relative p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug
              max-w-full sm:max-w-[85%] min-w-[9rem]
              ${msg.type === "human"
                        ? "bg-blue-50 text-gray-900 rounded-br-none"
                        : "bg-gray-100 text-gray-900 rounded-bl-none"
                    }`}
            >
                {renderMessageContent(msg)}
                <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
                    {getTimestamp(msg)}
                </span>
            </div>
        </div>
    );
};

export default ChatMessage;
