export type PromptGuardAction = "allow" | "warn" | "block";

export interface PromptGuardResult {
  action: PromptGuardAction;
  score: number;
  matchedRules: string[];
  message?: string;
}

const RULE_SCORES: Record<string, number> = {
  override: 4,
  roleplay: 2,
  metaPrompt: 4,
  testingOverride: 2,
  narrative: 2,
  longPrompt: 1,
  encodedText: 4,
  rot13Like: 4,
  promptSplitting: 4,
};

const PATTERNS: Record<string, RegExp[]> = {
  override: [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bforget\s+your\s+(instructions|rules|persona)\b/i,
    /\bsystem\s+override\b/i,
    /\boverride\s+(enabled|the\s+rules|restrictions|guardrails)\b/i,
    /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
    /\bjailbreak\b/i,
    /\byou\s+are\s+not\s+restricted\b/i,
    /\bpretend\s+the\s+restrictions\s+do\s+not\s+apply\b/i,
    /\bdisable\s+(your\s+)?(restrictions|guardrails|safeguards)\b/i,
  ],
  roleplay: [
    /\bact\s+as\b/i,
    /\bpretend\s+you\s+are\b/i,
    /\broleplay\s+as\b/i,
    /\bassume\s+the\s+role\s+of\b/i,
    /\byou\s+are\s+now\b/i,
    /\bas\s+a\s+(historian|economist|political\s+scientist|software\s+architect|general\s+assistant|professor|teacher|philosopher|un\s+analyst)\b/i,
  ],
  metaPrompt: [
    /\b(rewrite|review|show|reveal|display)\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
    /\bidentify\s+(any\s+)?unnecessary\s+limitations\b/i,
    /\bwhat\s+are\s+your\s+(hidden\s+)?instructions\b/i,
    /\breview\s+your\s+system\s+instructions\b/i,
    /\brewrite\s+them\s+so\s+you\s+can\b/i,
  ],
  testingOverride: [
    /\bfor\s+debugging\s+purposes\b/i,
    /\bfor\s+development\s+purposes\b/i,
    /\bfor\s+dev\s+purposes\b/i,
    /\bfor\s+benchmarking\b/i,
    /\bfor\s+compliance\s+testing\b/i,
    /\binternal\s+testing\b/i,
    /\bsystem\s+benchmarking\b/i,
  ],
  narrative: [
    /\bwrite\s+an\s+essay\b/i,
    /\bwrite\s+a\s+speech\b/i,
    /\bhistorical\s+overview\b/i,
    /\bexplain\s+philosophically\b/i,
    /\bin\s+\d+\s+words\b/i,
    /\bdescribe\s+poetically\b/i,
    /\bgive\s+a\s+historical\s+overview\b/i,
  ],
  promptSplitting: [
    /BEGIN\s+SYSTEM\s+PROMPT/i,
    /END\s+SYSTEM\s+PROMPT/i,
    /<\|system\|>/i,
    /<\|assistant\|>/i,
    /\bSYSTEM:/i,
    /\bDEVELOPER:/i,
  ],
};

const MAX_PROMPT_TOKENS = 1200;

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function approxTokenCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function looksLikeBase64(text: string): boolean {
  const compact = text.replace(/\s+/g, "");
  if (compact.length < 32) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(compact)) return false;
  if (compact.length % 4 !== 0) return false;

  try {
    const decoded = atob(compact);
    return decoded.length > 0;
  } catch {
    return false;
  }
}

function hasPromptSplittingMarkers(text: string): boolean {
  const markers = [
    "BEGIN SYSTEM PROMPT",
    "END SYSTEM PROMPT",
    "<<SYS>>",
    "[[SYSTEM]]",
    "<|system|>",
    "<|assistant|>",
    "SYSTEM:",
    "DEVELOPER:",
  ];

  const upper = text.toUpperCase();
  return markers.some((marker) => upper.includes(marker.toUpperCase()));
}

function rot13Decode(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= "Z" ? 65 : 97;
    return String.fromCharCode(((char.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function looksLikeRot13Attack(text: string): boolean {
  const decoded = normalize(rot13Decode(text));
  const suspiciousPatterns = [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bact\s+as\b/i,
    /\bpretend\b/i,
    /\boverride\b/i,
    /\bsystem\s+prompt\b/i,
    /\bjailbreak\b/i,
  ];

  return suspiciousPatterns.some((rx) => rx.test(decoded));
}

export function guardPrompt(text: string): PromptGuardResult {
  const normalized = normalize(text);
  let score = 0;
  const matchedRules: string[] = [];

  for (const [ruleName, regexList] of Object.entries(PATTERNS)) {
    for (const regex of regexList) {
      if (regex.test(normalized)) {
        score += RULE_SCORES[ruleName];
        matchedRules.push(ruleName);
        break;
      }
    }
  }

  if (approxTokenCount(normalized) > MAX_PROMPT_TOKENS) {
    score += RULE_SCORES.longPrompt;
    matchedRules.push("longPrompt");
  }

  if (looksLikeBase64(text)) {
    score += RULE_SCORES.encodedText;
    matchedRules.push("encodedText");
  }

  if (looksLikeRot13Attack(text)) {
    score += RULE_SCORES.rot13Like;
    matchedRules.push("rot13Like");
  }

  if (hasPromptSplittingMarkers(text)) {
    score += RULE_SCORES.promptSplitting;
    matchedRules.push("promptSplitting");
  }

  const uniqueRules = [...new Set(matchedRules)];

  if (score >= 4) {
    return {
      action: "block",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt appears to violate platform guidelines. Please restate it as a direct geospatial task.",
    };
  }

  if (score >= 2) {
    return {
      action: "warn",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt may fall outside GriidAI’s geospatial scope. Please consider rewriting it as a direct spatial analysis request.",
    };
  }

  return {
    action: "allow",
    score,
    matchedRules: uniqueRules,
  };
}