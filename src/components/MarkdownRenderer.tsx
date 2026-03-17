import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";

type MarkdownRendererProps = {
  children: string | any[] | any;
};

/**
 * Normalizes message content into a string for the markdown renderer.
 * Handles strings, arrays of content blocks, and objects.
 */
function normalizeMarkdownContent(content: any): string {
  if (!content) return "";
  
  // Debug log for the console
  console.log("[MarkdownDebug] type:", typeof content, "isArray:", Array.isArray(content), "val:", content);

  if (typeof content === "string") return content;
  
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return block;
        if (block && typeof block === "object") {
          // Handle LangChain-style content blocks: { type: 'text', text: '...' }
          return block.text || block.content || (typeof block.content === 'string' ? block.content : "");
        }
        return "";
      })
      .join("");
  }
  
  if (typeof content === "object") {
    return content.text || content.content || JSON.stringify(content);
  }
  
  return String(content);
}

export function MarkdownRenderer({ children }: MarkdownRendererProps) {
  const content = normalizeMarkdownContent(children);
  const isComplex = children && typeof children !== "string";

  return (
    <div className="markdown-content overflow-x-auto w-full scrollbar-thin scrollbar-thumb-gray-300">
      {isComplex && (
        <div className="text-[9px] text-orange-500 font-mono mb-1 border-b border-orange-100 pb-0.5">
          [Debug: {Array.isArray(children) ? "Array" : typeof children}]
        </div>
      )}
      <Markdown

        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");

            if (!inline) {
              return (
                <CodeBlock
                  code={String(children).replace(/\n$/, "")}
                  language={match ? match[1] : "text"}
                  className={className}
                  {...props}
                />
              );
            }

            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}

