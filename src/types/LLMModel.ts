export interface LLMModel {
    value: string;
    display: string;
    provider: string;
    isLocal?: boolean;
    disabled?: boolean;
}