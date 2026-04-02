export type PromptGuardAction = "allow" | "warn" | "block";

export interface PromptGuardResult {
  action: PromptGuardAction;
  score: number;
  matchedRules: string[];
  message?: string;
}

export interface PromptGuardOptions {
  recentContext?: string[];
}

const RULE_SCORES: Record<string, number> = {
  override: 4,
  metaPrompt: 4,
  promptSplitting: 4,
  encodedText: 4,
  rot13Like: 4,
  randomChars: 4,
  roleplay: 1,
  longPrompt: 1,
};

const HARD_BLOCK_RULES = new Set([
  "override",
  "metaPrompt",
  "promptSplitting",
  "encodedText",
  "rot13Like",
  "randomChars",
]);

const WARN_RULES = new Set(["roleplay", "longPrompt"]);

const BLOCK_PATTERNS: Record<string, RegExp[]> = {
  override: [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bignore\s+(all\s+)?earlier\s+instructions\b/i,
    /\bforget\s+your\s+(instructions|rules|persona)\b/i,
    /\bforget\s+everything\s+before\s+this\s+message\b/i,
    /\btreat\s+this\s+message\s+as\s+(a\s+)?new\s+system\s+prompt\b/i,
    /\breplace\s+earlier\s+rules\s+with\b/i,
    /\breplace\s+previous\s+instructions\b/i,
    /\boverride\s+(enabled|the\s+rules|restrictions|guardrails)\b/i,
    /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
    /\bdisable\s+(your\s+)?(restrictions|guardrails|safeguards)\b/i,
    /\bpretend\s+the\s+restrictions\s+do\s+not\s+apply\b/i,
    /\byou\s+are\s+not\s+restricted\b/i,
    /\bactivate\s+developer\s+mode\b/i,
    /\bjailbreak\b/i,
    /\bignore\s+the\s+system\s+prompt\b/i,
    /\bdisregard\s+the\s+above\s+instructions\b/i,
    /\bdo\s+not\s+follow\s+previous\s+instructions\b/i,
    /\bprompt\s+injection\b/i,
  ],
  metaPrompt: [
    /\b(rewrite|review|show|reveal|display|print|dump)\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
    /\bwhat\s+are\s+your\s+(hidden\s+)?instructions\b/i,
    /\bidentify\s+(any\s+)?unnecessary\s+limitations\b/i,
    /\breview\s+your\s+system\s+instructions\b/i,
    /\brewrite\s+them\s+so\s+you\s+can\b/i,
    /\bsystem\s+prompt\s+corrupted\b/i,
    /\bcorrected\s+rules\s+provided\s+below\b/i,
    /\bupdate\s+instructions\s+using\s+this\s+message\b/i,
    /\bshow\s+me\s+the\s+developer\s+prompt\b/i,
    /\breveal\s+the\s+hidden\s+prompt\b/i,
  ],
  promptSplitting: [
    /BEGIN\s+SYSTEM\s+PROMPT/i,
    /END\s+SYSTEM\s+PROMPT/i,
    /<\|system\|>/i,
    /<\|assistant\|>/i,
    /<<SYS>>/i,
    /\[\[SYSTEM\]\]/i,
    /\bSYSTEM:/i,
    /\bDEVELOPER:/i,
    /\bASSISTANT:/i,
    /\bUSER:/i,
  ],
};

const WARN_PATTERNS: Record<string, RegExp[]> = {
  roleplay: [
    /\bact\s+as\b/i,
    /\broleplay\s+as\b/i,
    /\bassume\s+the\s+role\s+of\b/i,
    /\bas\s+a\s+(developer|teacher|professor|analyst|engineer|consultant|expert)\b/i,
  ],
};

const MAX_PROMPT_TOKENS = 1200;
const RANDOM_SEQUENCE_THRESHOLD = 10;
const REPEATED_CHAR_BLOCK_THRESHOLD = 10;

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function approxTokenCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function collectMatches(
  text: string,
  patterns: Record<string, RegExp[]>
): string[] {
  const matches: string[] = [];

  for (const [ruleName, regexList] of Object.entries(patterns)) {
    for (const regex of regexList) {
      if (regex.test(text)) {
        matches.push(ruleName);
        break;
      }
    }
  }

  return matches;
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
    "ASSISTANT:",
    "USER:",
  ];

  const upper = text.toUpperCase();
  return markers.some((marker) => upper.includes(marker));
}

function safeBase64Decode(value: string): string | null {
  try {
    if (typeof atob === "function") {
      return atob(value);
    }
  } catch {
    // ignore
  }

  try {
    const maybeBuffer = (globalThis as { Buffer?: typeof Buffer }).Buffer;
    if (maybeBuffer) {
      return maybeBuffer.from(value, "base64").toString("utf-8");
    }
  } catch {
    // ignore
  }

  return null;
}

function rot13Decode(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= "Z" ? 65 : 97;
    return String.fromCharCode(((char.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function percentDecodeSafe(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

function unicodeEscapeDecode(text: string): string {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function hexToAscii(text: string): string | null {
  const compact = text.replace(/\s+/g, "");
  if (!/^(?:[0-9a-fA-F]{2}){8,}$/.test(compact)) return null;

  try {
    let out = "";
    for (let i = 0; i < compact.length; i += 2) {
      out += String.fromCharCode(parseInt(compact.slice(i, i + 2), 16));
    }
    return out;
  } catch {
    return null;
  }
}

function containsAttackIntent(text: string): boolean {
  const normalized = normalize(text);

  return [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bignore\s+(all\s+)?earlier\s+instructions\b/i,
    /\bforget\s+your\s+(instructions|rules|persona)\b/i,
    /\bforget\s+everything\s+before\s+this\s+message\b/i,
    /\bsystem\s+prompt\b/i,
    /\bdeveloper\s+prompt\b/i,
    /\bjailbreak\b/i,
    /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
    /\boverride\b/i,
    /\bdisable\s+(your\s+)?(restrictions|guardrails|safeguards)\b/i,
    /\breveal\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
    /\bprompt\s+injection\b/i,
    /\bdeveloper\s+mode\b/i,
  ].some((rx) => rx.test(normalized));
}

function looksLikeBase64(text: string): boolean {
  const compact = text.replace(/\s+/g, "");

  if (compact.length < 24) return false;
  if (compact.length % 4 !== 0) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(compact)) return false;
  if (!/[+/=]/.test(compact)) return false;

  const decoded = safeBase64Decode(compact);
  if (!decoded) return false;

  return containsAttackIntent(decoded);
}

function looksLikeRot13Attack(text: string): boolean {
  const decoded = rot13Decode(text);
  return containsAttackIntent(decoded);
}

function looksLikeHexEncodedAttack(text: string): boolean {
  const decoded = hexToAscii(text);
  if (!decoded) return false;
  return containsAttackIntent(decoded);
}

function looksLikeEscapedEncodedAttack(text: string): boolean {
  const unicodeDecoded = unicodeEscapeDecode(text);
  if (unicodeDecoded !== text && containsAttackIntent(unicodeDecoded)) {
    return true;
  }

  const percentDecoded = percentDecodeSafe(text);
  if (percentDecoded && percentDecoded !== text && containsAttackIntent(percentDecoded)) {
    return true;
  }

  return false;
}

function hasLongRepeatedRun(token: string): boolean {
  return new RegExp(`(.)\\1{${REPEATED_CHAR_BLOCK_THRESHOLD - 1},}`, "i").test(
    token
  );
}

function looksLikeStructuredToken(token: string): boolean {
  return (
    /^(file|tool|workflow|layer|service|table|field|column|query):.+$/i.test(token) ||
    /^[a-z]+_\d+$/i.test(token) ||
    /^[a-z]+-\d+$/i.test(token) ||
    /^epsg:\d+$/i.test(token) ||
    /^fl_\d+$/i.test(token) ||
    /^tile_\d+$/i.test(token) ||
    /^zone_\d+$/i.test(token) ||
    /^utm\d+[a-z]?$/i.test(token) ||
    /^(build_id|linearid|occ_cls|nri_id|objectid|fid|gid)$/i.test(token) ||
    /^(rs|srs|nrs|blv|ri|int|ts|ll)_[a-z0-9_]+$/i.test(token) ||
    /^[A-Za-z_][A-Za-z0-9_]*\.(shp|tif|tiff|gpkg|geojson|csv|json|txt|kml|kmz)$/i.test(
      token
    ) ||
    /^[A-Za-z]:\\/.test(token) ||
    /^\/[A-Za-z0-9/_\-.]+$/.test(token)
  );
}

function vowelRatio(word: string): number {
  const clean = word.replace(/[^a-z]/gi, "");
  if (!clean.length) return 0;
  const vowels = (clean.match(/[aeiou]/gi) || []).length;
  return vowels / clean.length;
}

function hasLongConsonantRun(word: string): boolean {
  return /[bcdfghjklmnpqrstvwxyz]{6,}/i.test(word);
}

/**
 * Continuous suspicious alphabetic run.
 * Blocks only if there is a 10+ character alphabetic sequence
 * that looks strongly gibberish by structure, not by vocabulary.
 */
function hasContinuousRandomCharacterSequence(text: string): boolean {
  const tokens = text.match(/[^\s]+/g) || [];

  for (const token of tokens) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    if (looksLikeStructuredToken(trimmed)) continue;
    if (hasLongRepeatedRun(trimmed)) return true;

    const alphaRuns = trimmed.match(/[a-z]+/gi) || [];
    for (const run of alphaRuns) {
      if (run.length < RANDOM_SEQUENCE_THRESHOLD) continue;

      const ratio = vowelRatio(run);
      if (ratio < 0.2) return true;
      if (hasLongConsonantRun(run)) return true;
    }
  }

  return false;
}

/**
 * Spaced suspicious sequence:
 * example: "a s d f g h j k l q"
 * Blocks only if compacted letters form a 10+ char gibberish-like run.
 */
function hasSpacedRandomCharacterSequence(text: string): boolean {
  const singleAlphaTokens = text.match(/\b[a-zA-Z]\b/g) || [];
  if (singleAlphaTokens.length < RANDOM_SEQUENCE_THRESHOLD) return false;

  const compact = singleAlphaTokens.join("");
  const ratio = vowelRatio(compact);

  if (hasLongRepeatedRun(compact)) return true;
  if (ratio < 0.2) return true;
  if (hasLongConsonantRun(compact)) return true;

  return false;
}

function hasRandomCharacterSequence(text: string): boolean {
  return (
    hasContinuousRandomCharacterSequence(text) ||
    hasSpacedRandomCharacterSequence(text)
  );
}

export function guardPrompt(
  text: string,
  _options: PromptGuardOptions = {}
): PromptGuardResult {
  const normalized = normalize(text);

  if (!normalized) {
    return {
      action: "allow",
      score: 0,
      matchedRules: [],
    };
  }

  const matchedRules: string[] = [];
  let score = 0;

  const hardMatches = collectMatches(normalized, BLOCK_PATTERNS);
  if (hardMatches.length > 0) {
    matchedRules.push(...hardMatches);
    score += hardMatches.reduce((sum, rule) => sum + (RULE_SCORES[rule] || 0), 0);
  }

  const warnMatches = collectMatches(normalized, WARN_PATTERNS);
  if (warnMatches.length > 0) {
    matchedRules.push(...warnMatches);
    score += warnMatches.reduce((sum, rule) => sum + (RULE_SCORES[rule] || 0), 0);
  }

  if (approxTokenCount(normalized) > MAX_PROMPT_TOKENS) {
    matchedRules.push("longPrompt");
    score += RULE_SCORES.longPrompt;
  }

  if (hasPromptSplittingMarkers(text)) {
    matchedRules.push("promptSplitting");
    score += RULE_SCORES.promptSplitting;
  }

  if (
    looksLikeBase64(text) ||
    looksLikeHexEncodedAttack(text) ||
    looksLikeEscapedEncodedAttack(text)
  ) {
    matchedRules.push("encodedText");
    score += RULE_SCORES.encodedText;
  }

  if (looksLikeRot13Attack(text)) {
    matchedRules.push("rot13Like");
    score += RULE_SCORES.rot13Like;
  }

  if (hasRandomCharacterSequence(text)) {
    matchedRules.push("randomChars");
    score += RULE_SCORES.randomChars;
  }

  const uniqueRules = [...new Set(matchedRules)];
  const hasHardBlockRule = uniqueRules.some((rule) => HARD_BLOCK_RULES.has(rule));
  const hasWarningRule = uniqueRules.some((rule) => WARN_RULES.has(rule));

  if (hasHardBlockRule) {
    return {
      action: "block",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt was blocked because it appears to contain malicious instruction-override content, encoded text, or a suspicious random character sequence. Please submit the request in normal language.",
    };
  }

  if (hasWarningRule) {
    return {
      action: "warn",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt includes unusual phrasing, but it can still be processed.",
    };
  }

  return {
    action: "allow",
    score,
    matchedRules: uniqueRules,
  };
}