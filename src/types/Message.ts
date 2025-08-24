export type Message = {
  content: string;
  additional_kwargs: any;
  type: "human" | "ai";
  name: string | null;
  id: string;
  tool_calls?: any[];
  // New fields for streaming support
  isStreaming?: boolean; // Indicates if message is currently being streamed
  isAnalyzing?: boolean; // Indicates if showing "Performing analysis..." state
};
