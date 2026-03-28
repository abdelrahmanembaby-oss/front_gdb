import { LuBrainCircuit } from "react-icons/lu";

const ThinkingIndicator = () => (
  <div
    className="flex items-center gap-1.5 w-fit"
    style={{
      background: "rgba(44, 121, 140, 0.12)",
      padding: "6px 10px",
      borderRadius: "10px",
      animation: "thinking-pulse 2s ease-in-out infinite",
    }}
  >
    <LuBrainCircuit size={13} style={{ color: "#2C798C", flexShrink: 0 }} />
    <span style={{ fontSize: "11px", fontWeight: 600, color: "#2C798C", letterSpacing: "0.03em" }}>
      Thinking...
    </span>
    <span className="flex gap-0.5 ml-0.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            display: "inline-block",
            width: "4px",
            height: "4px",
            borderRadius: "50%",
            background: "rgba(44, 121, 140, 0.7)",
            animation: `thinking-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
    </span>
  </div>
);

export default ThinkingIndicator;
