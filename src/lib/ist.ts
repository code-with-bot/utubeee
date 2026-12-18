import type { ThemePreference } from "./types";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getIstDate(date: Date = new Date()): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

export function getIstHour(date: Date = new Date()): number {
  return getIstDate(date).getUTCHours();
}

export function getIstClockInfo(date: Date = new Date()): {
  hour: number;
  minute: number;
  formattedTime: string;
  dateKey: string;
  monthKey: string;
  recommendedTheme: ThemePreference;
  ruleExplanation: string;
} {
  const ist = getIstDate(date);
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const second = ist.getUTCSeconds();
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");

  // Instruction 4: Between 5:00 AM and 12:00 PM IST -> Light theme; all other times -> Dark theme.
  const isMorningLight = hour >= 5 && hour < 12;
  const recommendedTheme: ThemePreference = isMorningLight ? "light" : "dark";

  const hh12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? "AM" : "PM";
  const formattedTime = `${String(hh12).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")} ${ampm} IST`;

  return {
    hour,
    minute,
    formattedTime,
    dateKey: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
    recommendedTheme,
    ruleExplanation: isMorningLight
      ? "Current time is between 5:00 AM and 12:00 PM IST — Light theme auto-enabled."
      : "Current time is outside 5:00 AM – 12:00 PM IST — Dark theme auto-enabled.",
  };
}

export function getThemeForIstHour(hour: number): ThemePreference {
  return hour >= 5 && hour < 12 ? "light" : "dark";
}
