import crypto from "node:crypto";
import { REPORT_REASONS } from "./constants";
import { signPayload, verifySignedPayload } from "./crypto";
import type { CommentRecord } from "./types";

export { REPORT_REASONS };

const PROFANE_TERMS = [
  "fuck",
  "fucker",
  "fucking",
  "shit",
  "bullshit",
  "shithead",
  "dipshit",
  "bitch",
  "asshole",
  "dumbass",
  "jackass",
  "bastard",
  "dick",
  "cunt",
  "slut",
  "whore",
  "motherfucker",
  "idiot",
  "moron",
  "stupid",
  "scam",
  "scammer",
  "chutiya",
  "madarchod",
  "behenchod",
  "bhosdike",
  "harami",
  "kamina",
  "gandu",
  "randi",
  "saala",
];

const MALICIOUS_URL_PATTERNS = [
  /https?:\/\/(?:bit\.ly|tinyurl\.com|goo\.gl|t\.co|rb\.gy|is\.gd|shorturl\.at)\//i,
  /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}/i,
  /\.(?:exe|bat|cmd|scr|msi|apk|vbs|ps1)(?:$|\?|\s)/i,
  /javascript:/i,
  /data:text\/html/i,
  /(?:free-money|crypto-airdrop|claim-prize|hack-account|whatsapp-hack|login-verify-urgent)/i,
];

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_]{2,30})/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

function normalizeForProfanity(text: string): string {
  return text
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/[@$!]/g, (ch) => (ch === "@" ? "a" : ch === "$" ? "s" : "i"))
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateCommentSafety(params: {
  content: string;
  recentUserComments: CommentRecord[];
}): {
  ok: true;
  mentions: string[];
} | {
  ok: false;
  action: string;
  reason: string;
} {
  const trimmed = params.content.trim();
  if (trimmed.length < 2) {
    return {
      ok: false,
      action: "validation_failed",
      reason: "Comment is too short. Please enter at least 2 characters.",
    };
  }
  if (trimmed.length > 1500) {
    return {
      ok: false,
      action: "validation_failed",
      reason: "Comment exceeds maximum length of 1500 characters.",
    };
  }

  // 1. Profanity & abusive words check
  const normalized = normalizeForProfanity(trimmed);
  const words = normalized.split(" ");
  const collapsed = normalized.replace(/\s+/g, "");
  for (const term of PROFANE_TERMS) {
    if (words.includes(term) || (term.length >= 5 && collapsed.includes(term))) {
      return {
        ok: false,
        action: "auto_blocked_profanity",
        reason:
          "Your comment was blocked by our community safety filter because it contains abusive or inappropriate language.",
      };
    }
  }

  // 2. Malicious link / URL spam check
  const urls = trimmed.match(/https?:\/\/[^\s]+|www\.[^\s]+/gi) ?? [];
  if (urls.length > 1) {
    return {
      ok: false,
      action: "auto_blocked_link",
      reason: "Multiple links are not allowed in comments to prevent spam.",
    };
  }
  for (const pat of MALICIOUS_URL_PATTERNS) {
    if (pat.test(trimmed)) {
      return {
        ok: false,
        action: "auto_blocked_link",
        reason:
          "Suspicious or shortened malicious links are blocked for community safety.",
      };
    }
  }

  // 3. Repeated special-character or emoji flood detection
  if (/([^\w\s\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF])\1{4,}/u.test(trimmed)) {
    return {
      ok: false,
      action: "auto_blocked_spam",
      reason:
        "Repeated special characters or emoji flooding detected. Please write a meaningful comment.",
    };
  }
  const emojiMatches = trimmed.match(/\p{Extended_Pictographic}/gu) ?? [];
  if (emojiMatches.length >= 6 || (trimmed.length >= 8 && emojiMatches.length / trimmed.length > 0.45)) {
    return {
      ok: false,
      action: "auto_blocked_spam",
      reason: "Excessive emoji spam detected. Please limit emojis in comments.",
    };
  }
  const alnumCount = (trimmed.match(/[\p{L}\p{N}]/gu) ?? []).length;
  if (trimmed.length >= 6 && alnumCount / trimmed.length < 0.35) {
    return {
      ok: false,
      action: "auto_blocked_spam",
      reason: "Excessive special symbols detected. Comment blocked as potential spam.",
    };
  }

  // 4. Duplicate comment detection
  const normCurrent = trimmed.toLowerCase().replace(/\s+/g, " ");
  for (const prev of params.recentUserComments) {
    const normPrev = prev.content.trim().toLowerCase().replace(/\s+/g, " ");
    if (normPrev === normCurrent) {
      return {
        ok: false,
        action: "auto_blocked_duplicate",
        reason:
          "Duplicate comment detected. You already posted this comment on this video.",
      };
    }
  }

  return {
    ok: true,
    mentions: extractMentions(trimmed),
  };
}

export function createCaptchaChallenge(): {
  challengeToken: string;
  question: string;
} {
  const a = crypto.randomInt(3, 18);
  const b = crypto.randomInt(2, 14);
  const ops = ["+", "-"] as const;
  const op = ops[crypto.randomInt(0, ops.length)];
  const left = Math.max(a, b);
  const right = Math.min(a, b);
  const answer = op === "+" ? left + right : left - right;
  const question = `Security check: What is ${left} ${op} ${right}?`;

  const challengeToken = signPayload({
    expectedAnswer: String(answer),
    nonce: crypto.randomBytes(6).toString("hex"),
    exp: Date.now() + 5 * 60 * 1000,
  });

  return { challengeToken, question };
}

export function verifyCaptchaAnswer(token: string, userAnswer: string): boolean {
  const verified = verifySignedPayload<{ expectedAnswer: string }>(token);
  if (!verified) return false;
  return verified.expectedAnswer === userAnswer.trim();
}
