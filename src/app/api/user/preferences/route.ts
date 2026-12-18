import { NextResponse } from "next/server";
import { getIstClockInfo } from "@/lib/ist";
import { updateUserPreferences } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";
import type { ThemeMode, ThemePreference } from "@/lib/types";

export async function PATCH(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    themePreference?: ThemePreference;
    themeMode?: ThemeMode;
    preferredLanguage?: string;
    watchCompletionThreshold?: number;
    location?: string;
  };

  const ist = getIstClockInfo();
  const nextMode = body.themeMode;
  const nextPref =
    nextMode === "auto_ist" ? ist.recommendedTheme : body.themePreference;

  const updated = await updateUserPreferences(session.userId, {
    ...(nextMode ? { themeMode: nextMode } : {}),
    ...(nextPref ? { themePreference: nextPref } : {}),
    ...(body.preferredLanguage ? { preferredLanguage: body.preferredLanguage } : {}),
    ...(typeof body.watchCompletionThreshold === "number"
      ? {
          watchCompletionThreshold: Math.min(
            100,
            Math.max(50, Math.round(body.watchCompletionThreshold))
          ),
        }
      : {}),
    ...(body.location ? { location: body.location.trim() } : {}),
  });

  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const { passwordHash: _ph, ...safeUser } = updated;
  return NextResponse.json({ user: safeUser, ist });
}
