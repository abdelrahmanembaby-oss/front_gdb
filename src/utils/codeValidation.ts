export interface ToolMetadata {
  isBackground: boolean;
  functionName: string;
  type: "tool" | "workflow";
}

export interface ValidationResult {
  valid: boolean;
  message?: string;
  severity?: "error" | "warning";
  lineNumbers?: number[]; // 1-based line numbers for markers
}

const findLineNumber = (code: string, regex: RegExp): number => {
  const lines = code.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (regex.test(lines[i])) return i + 1;
  }
  return 0; // Not found
};

export interface ValidationRule {
  id: string;
  name: string;
  validate: (code: string, metadata: ToolMetadata) => ValidationResult;
  severity: "error" | "warning";
  enabled: boolean;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const rules: ValidationRule[] = [
  {
    id: "function-definition",
    name: "Function Definition Check",
    severity: "error",
    enabled: true,
    validate: (code, metadata) => {
      if (!metadata.functionName) return { valid: true };

      // Simple regex to find "def functionName("
      // ✅ Validate first
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(metadata.functionName)) {
        return {
          valid: false,
          message: "Invalid function name format",
          severity: "error",
          lineNumbers: [1],
        };
      }

      // ✅ Escape properly
      const escapedName = escapeRegex(metadata.functionName);
      // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp
      const regex = new RegExp(`def\\s+${escapedName}\\s*\\(`, "m");

      if (!regex.test(code)) {
        return {
          valid: false,
          message: `Code must define the entry point function '${metadata.functionName}'.`,
          severity: "error",
          lineNumbers: [1],
        };
      }
      return { valid: true };
    },
  },
  {
    id: "background-progress",
    name: "Background Task Progress Reporting",
    severity: "error",
    enabled: true,
    validate: (code, metadata) => {
      if (!metadata.isBackground) return { valid: true };

      const matches = code.match(/context\.report_progress\s*\(/g);
      const count = matches ? matches.length : 0;

      if (count < 2) {
        // Try to attach error to the function definition line
        // ✅ Validate firstss
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(metadata.functionName)) {
          throw new Error("Invalid function name");
        }

        // ✅ Escape
        const escapedName = escapeRegex(metadata.functionName);
        // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp
        const funcRegex = new RegExp(`def\\s+${escapedName}\\s*\\(`, "m");

        const funcLine = findLineNumber(code, funcRegex);

        return {
          valid: false,
          message: `Background tasks must report progress at least twice (e.g. 0% at start, 100% at end). Found ${count} calls.`,
          severity: "error",
          lineNumbers: [funcLine || 1],
        };
      }
      return { valid: true };
    },
  },
  {
    id: "sdk-import",
    name: "SDK Import Check",
    severity: "error",
    enabled: true,
    validate: (code, metadata) => {
      // Check for context usage
      if (metadata.isBackground || code.includes("context.")) {
        const contextImported =
          /from\s+app\.sdk\s+import\s+[^#\n]*\bcontext\b/.test(code);
        if (!contextImported) {
          return {
            valid: false,
            message: "Missing required import: 'from app.sdk import context'",
            severity: "error",
            lineNumbers: [1],
          };
        }
      }

      // Check for storage usage
      if (code.includes("storage.")) {
        const storageImported =
          /from\s+app\.sdk\s+import\s+[^#\n]*\bstorage\b/.test(code);
        if (!storageImported) {
          return {
            valid: false,
            message: "Missing required import: 'from app.sdk import storage'",
            severity: "error",
            lineNumbers: [1],
          };
        }
      }

      return { valid: true };
    },
  },
];

export const validateCode = (
  code: string,
  metadata: ToolMetadata,
): ValidationResult[] => {
  const results: ValidationResult[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const result = rule.validate(code, metadata);
    if (!result.valid) {
      results.push({
        ...result,
        severity: result.severity || rule.severity,
      });
    }
  }
  return results;
};
