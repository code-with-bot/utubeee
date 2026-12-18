export const COMMENT_EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export type CommentSort = "newest" | "oldest" | "most_liked" | "most_relevant";

export const REPORT_REASONS = [
  "Spam or misleading",
  "Harassment or bullying",
  "Offensive or abusive content",
  "Hate speech or discrimination",
  "Malicious link or phishing",
  "Misinformation",
] as const;

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "te", label: "Telugu (తెలుగు)" },
  { code: "bn", label: "Bengali (বাংলা)" },
  { code: "es", label: "Spanish (Español)" },
  { code: "fr", label: "French (Français)" },
  { code: "de", label: "German (Deutsch)" },
  { code: "ja", label: "Japanese (日本語)" },
  { code: "ar", label: "Arabic (العربية)" },
] as const;
