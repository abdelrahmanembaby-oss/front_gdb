import { Button } from "@heroui/react";
import { useState } from "react";
import { FaCheck, FaCopy } from "react-icons/fa";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { dracula } from "react-syntax-highlighter/dist/cjs/styles/prism";

type CodeBlockProps = {
  code: string;
  language?: string;
  className?: string;
};

export const CodeBlock = ({
  code,
  language = "text",
  className,
}: CodeBlockProps) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group">
      <Button
        isIconOnly
        size="sm"
        variant="flat"
        className="absolute right-2 top-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-700/50 hover:bg-slate-700 text-white border-none"
        onPress={handleCopy}
      >
        {copied ? <FaCheck className="text-green-400" /> : <FaCopy />}
      </Button>
      <SyntaxHighlighter
        style={dracula}
        language={language}
        PreTag="div"
        wrapLines
        className={`${className} !m-0`}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
};
