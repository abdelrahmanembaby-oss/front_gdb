export type LLMModel = {
    value: string; // internal value
    display: string; // display name
    provider: string; // provider name, not shown
    isLocal?: boolean; // optional flag for local models
}
