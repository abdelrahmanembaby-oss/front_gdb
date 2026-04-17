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

  return (
    <div className="markdown-content w-full">
      <Markdown

        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          table({ node, children, ...props }: any) {
            return (
              <div className="overflow-x-auto w-full my-2 rounded-[0.6rem] border border-[#e5e7eb]">
                <table className="border-collapse text-[0.92rem] bg-white" {...props}>
                  {children}
                </table>
              </div>
            );
          },
          a({ node, children, ...props }: any) {
            return (
              <a 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-[#2C798C] hover:underline font-semibold" 
                {...props}
              >
                {children}
              </a>
            );
          },
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");

            // Only use high-contrast CodeBlock for block-level code that has a specified language
            if (!inline && match) {
              return (
                <CodeBlock
                  code={String(children).replace(/\n$/, "")}
                  language={match[1]}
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
