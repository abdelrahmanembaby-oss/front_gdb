import React from "react";

const StreamingBubblePlaceholder = React.memo(() => {
  return (
    <div className="flex gap-1 py-2">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.2s]" />
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.1s]" />
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-bounce" />
    </div>
  );
});

StreamingBubblePlaceholder.displayName = "StreamingBubblePlaceholder";

export default StreamingBubblePlaceholder;
