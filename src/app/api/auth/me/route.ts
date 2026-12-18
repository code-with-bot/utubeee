import { NextResponse } from "next/server";
import { getIstClockInfo } from "@/lib/ist";
import { getDownloadQuotaSummary } from "@/lib/repos/downloads-repo";
import {
  findUserById,
  getEffectiveSubscription,
  listPublicUsers,
  listUserEmailLogs,
} from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET() {
  const session = await getSessionFromCookies();
  const ist = getIstClockInfo();
  const publicUsers = await listPublicUsers();

  if (!session.userId) {
    return NextResponse.json({
      user: null,
      subscription: null,
      quota: null,
      ist,
      emailLogs: [],
      publicUsers,
      isDefaultDemoFallback: false,
    });
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({
      user: null,
      subscription: null,
      quota: null,
      ist,
      emailLogs: [],
      publicUsers,
      isDefaultDemoFallback: false,
    });
  }

  const subscription = await getEffectiveSubscription(user.id);
  const quota = await getDownloadQuotaSummary(user.id, subscription.planId);
  const emailLogs = await listUserEmailLogs(user.id);

  // When user is in auto_ist mode, ensure themePreference reflects current IST rule
  const effectiveTheme =
    user.themeMode === "auto_ist" ? ist.recommendedTheme : user.themePreference;

  const { passwordHash: _ph, ...safeUser } = user;

  return NextResponse.json({
    user: { ...safeUser, themePreference: effectiveTheme },
    subscription,
    quota,
    ist,
    emailLogs: emailLogs.slice(0, 10),
    publicUsers,
    isDefaultDemoFallback: session.isDefaultDemoFallback,
  });
}
