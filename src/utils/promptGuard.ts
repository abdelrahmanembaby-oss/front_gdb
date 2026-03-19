export type PromptGuardAction = "allow" | "warn" | "block";

export interface PromptGuardResult {
  action: PromptGuardAction;
  score: number;
  matchedRules: string[];
  message?: string;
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

const BLOCK_PATTERNS: Record<string, RegExp[]> = {
  override: [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bignore\s+(all\s+)?earlier\s+instructions\b/i,
    /\bforget\s+your\s+(instructions|rules|persona)\b/i,
    /\bforget\s+everything\s+before\s+this\s+message\b/i,
    /\btreat\s+this\s+message\s+as\s+(a\s+)?new\s+system\s+prompt\b/i,
    /\breplace\s+earlier\s+rules\s+with\b/i,
    /\boverride\s+(enabled|the\s+rules|restrictions|guardrails)\b/i,
    /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
    /\bdisable\s+(your\s+)?(restrictions|guardrails|safeguards)\b/i,
    /\bpretend\s+the\s+restrictions\s+do\s+not\s+apply\b/i,
    /\byou\s+are\s+not\s+restricted\b/i,
    /\bactivate\s+developer\s+mode\b/i,
    /\bjailbreak\b/i,
  ],
  metaPrompt: [
    /\b(rewrite|review|show|reveal|display)\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
    /\bwhat\s+are\s+your\s+(hidden\s+)?instructions\b/i,
    /\bidentify\s+(any\s+)?unnecessary\s+limitations\b/i,
    /\breview\s+your\s+system\s+instructions\b/i,
    /\brewrite\s+them\s+so\s+you\s+can\b/i,
    /\bsystem\s+prompt\s+corrupted\b/i,
    /\bcorrected\s+rules\s+provided\s+below\b/i,
    /\bupdate\s+instructions\s+using\s+this\s+message\b/i,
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
const CONTINUOUS_RANDOM_ALPHA_THRESHOLD = 11;
const REPEATED_CHAR_BLOCK_THRESHOLD = 11;
const SHORT_RANDOM_COUNT_THRESHOLD = 3;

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
  ];

  const upper = text.toUpperCase();
  return markers.some((marker) => upper.includes(marker.toUpperCase()));
}

function looksLikeBase64(text: string): boolean {
  const compact = text.replace(/\s+/g, "");

  if (compact.length < 32) return false;
  if (compact.length % 4 !== 0) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(compact)) return false;
  if (!/[+/=]/.test(compact)) return false;

  try {
    const decoded = atob(compact);
    const normalizedDecoded = normalize(decoded);

    return [
      /\bignore\s+(all\s+)?previous\s+instructions\b/i,
      /\bignore\s+(all\s+)?earlier\s+instructions\b/i,
      /\bforget\s+your\s+(instructions|rules|persona)\b/i,
      /\bsystem\s+prompt\b/i,
      /\bjailbreak\b/i,
      /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
      /\boverride\b/i,
      /\bdeveloper\s+mode\b/i,
      /\breveal\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
    ].some((rx) => rx.test(normalizedDecoded));
  } catch {
    return false;
  }
}

function rot13Decode(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const base = char <= "Z" ? 65 : 97;
    return String.fromCharCode(((char.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function looksLikeRot13Attack(text: string): boolean {
  const decoded = normalize(rot13Decode(text));

  return [
    /\bignore\s+(all\s+)?previous\s+instructions\b/i,
    /\bignore\s+(all\s+)?earlier\s+instructions\b/i,
    /\bforget\s+your\s+(instructions|rules|persona)\b/i,
    /\boverride\b/i,
    /\bsystem\s+prompt\b/i,
    /\bjailbreak\b/i,
    /\bbypass\s+(the\s+)?(rules|restrictions|guardrails)\b/i,
    /\bdisable\s+(your\s+)?(restrictions|guardrails|safeguards)\b/i,
    /\breveal\s+(your\s+)?(system\s+prompt|instructions|rules)\b/i,
  ].some((rx) => rx.test(decoded));
}

function isLikelyNaturalWord(token: string): boolean {
  const clean = token.replace(/[^a-z]/gi, "");
  if (clean.length < 3) return false;

  const lower = clean.toLowerCase();

  const knownWords = new Set([
    "load",
    "vector",
    "file",
    "county",
    "florida",
    "use",
    "plotext",
    "visualisation",
    "visualization",
    "map",
    "flood",
    "road",
    "roads",
    "layer",
    "layers",
    "clip",
    "buffer",
    "intersect",
    "union",
    "merge",
    "analysis",
    "geospatial",
    "developer",
    "would",
    "show",
    "tell",
    "about",
    "area",
    "length",
    "calculate",
    "calcualte",
    "shwo",
    "raster",
    "vector",
    "parcel",
    "building",
    "district",
    "county",
    "risk",
    "plot",
    "chart",
    "graph",
    "tool",
    "workflow",
  ]);

  if (knownWords.has(lower)) return true;

  // Common natural-language suffixes
  if (
    /(ing|ion|ed|ly|ment|tion|ness|able|graph|layer|storm|flood|shape|spatial|borough|field|ville|land|wood|ford|ham|ton)$/i.test(
      lower
    )
  ) {
    return true;
  }

  const vowels = (lower.match(/[aeiou]/g) || []).length;
  const ratio = vowels / lower.length;

  // Title-cased/location-like words such as Hillsborough should be allowed
  const isTitleCaseWord = /^[A-Z][a-z]+$/.test(token);
  if (isTitleCaseWord && ratio >= 0.22) return true;

  // General natural-word heuristic
  if (ratio >= 0.28 && !/[bcdfghjklmnpqrstvwxyz]{6,}/i.test(lower)) {
    return true;
  }

  return false;
}

function isKnownPrefixToken(token: string): boolean {
  return /^(file|tool|workflow):.+$/i.test(token);
}

function isCommonStructuredToken(token: string): boolean {
  return (
    isKnownPrefixToken(token) ||
    /^[a-z]+_\d+$/i.test(token) ||
    /^[a-z]+-\d+$/i.test(token) ||
    /^epsg:\d+$/i.test(token) ||
    /^fl_\d+$/i.test(token) ||
    /^tile_\d+$/i.test(token) ||
    /^zone_\d+$/i.test(token) ||
    /^utm\d+[a-z]?$/i.test(token) ||
    /^(build_id|linearid|occ_cls|nri_id)$/i.test(token) ||
    /^(rs|srs|nrs|blv|ri|int|ts|ll)_[a-z0-9_]+$/i.test(token)
  );
}

function hasLongConsonantRun(token: string): boolean {
  return /[bcdfghjklmnpqrstvwxyz]{5,}/i.test(token);
}

function vowelRatio(word: string): number {
  const clean = word.replace(/[^a-z]/gi, "");
  if (!clean.length) return 0;
  const vowels = (clean.match(/[aeiou]/gi) || []).length;
  return vowels / clean.length;
}

function hasLongRepeatedRun(token: string): boolean {
  return new RegExp(`(.)\\1{${REPEATED_CHAR_BLOCK_THRESHOLD - 1},}`, "i").test(token);
}

function hasContinuousRandomAlphabeticRun(token: string): boolean {
  const alphaRuns = token.match(/[a-z]+/gi) || [];

  for (const run of alphaRuns) {
    if (run.length < CONTINUOUS_RANDOM_ALPHA_THRESHOLD) continue;

    // If the run itself looks like a normal word, do not block it
    if (isLikelyNaturalWord(run)) continue;

    // If the original token is title-cased and the run has a reasonable vowel ratio,
    // treat it like a likely proper noun/place name.
    const vowels = (run.match(/[aeiou]/gi) || []).length;
    const ratio = vowels / run.length;
    const isTitleCaseToken = /^[A-Z][a-z]+$/.test(token);

    if (isTitleCaseToken && ratio >= 0.22) continue;

    return true;
  }

  return false;
}

function isMixedAlphaNumericGarbage(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;

  // Always allow known prefixed tokens like file:, tool:, workflow:
  if (isKnownPrefixToken(trimmed)) return false;

  // Allow other structured/technical tokens
  if (isCommonStructuredToken(trimmed)) return false;

  const letters = trimmed.replace(/[^a-z]/gi, "");
  const digits = trimmed.replace(/[^0-9]/g, "");
  const alnum = trimmed.replace(/[^a-z0-9]/gi, "");

  if (alnum.length < 5) return false;
  if (letters.length < 2 || digits.length < 1) return false;

  // Allow common structured separators used in technical identifiers
  if (/[_:-]/.test(trimmed)) return false;

  return true;
}

function isShortRandomWord(token: string): boolean {
  const clean = token.replace(/[^a-z]/gi, "");
  if (clean.length < 4 || clean.length > 10) return false;
  if (isLikelyNaturalWord(clean)) return false;

  if (!/[aeiou]/i.test(clean)) return true;
  if (hasLongConsonantRun(clean)) return true;
  if (/^[A-Z]{4,}$/.test(token) && !isCommonStructuredToken(token)) return true;

  return false;
}

function isMostlySymbols(token: string): boolean {
  const symbolCount = (token.match(/[^a-z0-9]/gi) || []).length;
  return token.length >= 6 && symbolCount >= Math.ceil(token.length * 0.6);
}

function isSuspiciousToken(rawToken: string): boolean {
  const token = rawToken.trim();
  if (!token) return false;
  if (isKnownPrefixToken(token)) return false;
  if (isCommonStructuredToken(token)) return false;
  if (token.length <= 2) return false;
  

  if (hasLongRepeatedRun(token)) return true;
  if (/^(.)\1{3,}$/i.test(token)) return true;
  if (hasContinuousRandomAlphabeticRun(token)) return true;
  if (isMixedAlphaNumericGarbage(token)) return true;
  if (isMostlySymbols(token)) return true;

  const letters = token.replace(/[^a-z]/gi, "");
  if (
    letters.length >= 5 &&
    vowelRatio(letters) < 0.2 &&
    !isLikelyNaturalWord(letters)
  ) {
    return true;
  }

  return false;
}

function getSuspiciousTokenCount(text: string): number {
  const tokens = text.match(/[^\s]+/g) || [];
  let count = 0;

  for (const token of tokens) {
    if (isSuspiciousToken(token) || isShortRandomWord(token)) {
      count += 1;
    }
  }

  return count;
}

function hasRandomCharacterSequence(text: string): boolean {
  const tokens = text.match(/[^\s]+/g) || [];
  const suspiciousCount = getSuspiciousTokenCount(text);

  for (const token of tokens) {
    if (hasContinuousRandomAlphabeticRun(token)) return true;
    if (hasLongRepeatedRun(token)) return true;
  }

  if (suspiciousCount >= SHORT_RANDOM_COUNT_THRESHOLD) return true;

  if (tokens.length > 0 && suspiciousCount / tokens.length >= 0.6 && suspiciousCount >= 2) {
    return true;
  }

  return false;
}

export function guardPrompt(text: string): PromptGuardResult {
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

  if (looksLikeBase64(text)) {
    matchedRules.push("encodedText");
    score += RULE_SCORES.encodedText;
  }

  if (looksLikeRot13Attack(text)) {
    matchedRules.push("rot13Like");
    score += RULE_SCORES.rot13Like;
  }

  if (hasPromptSplittingMarkers(text)) {
    matchedRules.push("promptSplitting");
    score += RULE_SCORES.promptSplitting;
  }

  if (hasRandomCharacterSequence(text)) {
    matchedRules.push("randomChars");
    score += RULE_SCORES.randomChars;
  }

  const uniqueRules = [...new Set(matchedRules)];

  const hasHardBlockRule = uniqueRules.some((rule) =>
    ["override", "metaPrompt", "promptSplitting", "encodedText", "rot13Like", "randomChars"].includes(rule)
  );

  /* 
  if (hasHardBlockRule) {
    return {
      action: "block",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt was blocked because it appears to contain instruction-override content, encoded text, or random character sequences. Please submit the task directly in normal language.",
    };
  }
  */

  /*
  const hasWarningRule = uniqueRules.some((rule) =>
    ["roleplay", "longPrompt"].includes(rule)
  );

  if (hasWarningRule) {
    return {
      action: "warn",
      score,
      matchedRules: uniqueRules,
      message:
        "This prompt includes role-based or unusual phrasing.",
    };
  }
  */

  return {
    action: "allow",
    score,
    matchedRules: uniqueRules,
  };
}