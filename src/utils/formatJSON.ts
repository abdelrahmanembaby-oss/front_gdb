const formatJSON = (content: string | any) => {
  if (typeof content === "string") {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  }
  return JSON.stringify(content, null, 2);
};

export function safeParseJSON(content: string) {
  if (!content) return null;

  try {
    // First, try normal JSON
    return JSON.parse(content);
  } catch {
    // If it looks like a Python dict (single quotes)
    const looksLikePythonDict = content.trim().startsWith("{'") || content.trim().startsWith("[{");

    if (looksLikePythonDict) {
      try {
        // Convert single quotes → double quotes
        const normalized = content
          .replace(/'/g, '"')             // single → double
          .replace(/\bTrue\b/g, 'true')   // Python booleans → JS
          .replace(/\bFalse\b/g, 'false')
          .replace(/\bNone\b/g, 'null');

        return JSON.parse(normalized);
      } catch {
        // If still fails, just return raw string
        return content;
      }
    }

    // Default fallback
    return content;
  }
}

export default formatJSON;
