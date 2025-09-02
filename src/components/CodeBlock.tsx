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
  return (
    <SyntaxHighlighter
      style={dracula}
      language={language}
      PreTag="div"
      wrapLines
      className={className}
    >
      {code}
    </SyntaxHighlighter>
  );
};
