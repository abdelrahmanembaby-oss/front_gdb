export type ToolCall = {
    name: string;
    args: Record<string, any>;
    id: string;
}