import { NextResponse } from "next/server";
import { getDownloadQuotaSummary, listUserDownloads } from "@/lib/repos/downloads-repo";
import { findUserById, getEffectiveSubscription } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const [user, sub, downloads] = await Promise.all([
    findUserById(session.userId),
    getEffectiveSubscription(session.userId),
    listUserDownloads(session.userId),
  ]);

  const quota = await getDownloadQuotaSummary(session.userId, sub.planId);

  return NextResponse.json({
    downloads,
    quota,
    subscription: sub,
    registeredDevices: user?.registeredDevices ?? [],
  });
}
