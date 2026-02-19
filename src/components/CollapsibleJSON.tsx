import { useState } from "react";

interface CollapsibleJSONProps {
  content: string;
  maxLines?: number;
}

const CollapsibleJSON: React.FC<CollapsibleJSONProps> = ({ content, maxLines = 6 }) => {
  const [expanded, setExpanded] = useState(false);

  const formatted = (() => {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  })();

  const lines = formatted.split("\n");
  const isLong = lines.length > maxLines;
  const displayed = !isLong || expanded ? formatted : lines.slice(0, maxLines).join("\n");

  return (
    <div>
      <pre className="bg-white/60 text-xs text-slate-700 overflow-x-auto whitespace-pre-wrap break-words leading-relaxed">
        {displayed}
        {isLong && !expanded && (
          <span className="text-slate-400"> …</span>
        )}
      </pre>
      {isLong && (
        <button
          onClick={() => setExpanded((p) => !p)}
          className="mt-1.5 text-[11px] font-medium text-emerald-600 hover:text-emerald-700 transition-colors"
        >
          {expanded ? "Show less" : `Show ${lines.length - maxLines} more lines`}
        </button>
      )}
    </div>
  );
};

export default CollapsibleJSON;
