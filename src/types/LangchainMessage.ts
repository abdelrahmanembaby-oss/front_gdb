export type LangChainMessage = {
  content: string;
  additional_kwargs: any;
  response_metadata: any;
  type: "human" | "ai";
  name: string | null;
  id: string;
  example: boolean;
  tool_calls?: any[];
  invalid_tool_calls?: any[];
  usage_metadata?: any;
  // New fields for streaming support
  isStreaming?: boolean;  // Indicates if message is currently being streamed
  isAnalyzing?: boolean;  // Indicates if showing "Performing analysis..." state
};
