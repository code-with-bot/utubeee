import { NextResponse } from "next/server";
import { getIstClockInfo } from "@/lib/ist";
import { extractClientTelemetry } from "@/lib/request-telemetry";
import {
  listLoginAttempts,
  listTrustedDevices,
  listUserEmailLogs,
  listUserSessions,
  revokeTrustedDevice,
  revokeUserSession,
} from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const [loginAttempts, trustedDevices, sessions, emailLogs] = await Promise.all([
    listLoginAttempts(session.userId),
    listTrustedDevices(session.userId),
    listUserSessions(session.userId),
    listUserEmailLogs(session.userId),
  ]);

  return NextResponse.json({
    currentTelemetry: extractClientTelemetry(req),
    ist: getIstClockInfo(),
    loginAttempts,
    trustedDevices,
    sessions,
    emailLogs,
  });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    action: "revoke_device" | "revoke_session" | "revoke_all_sessions";
    id?: string;
  };

  if (body.action === "revoke_device" && body.id) {
    await revokeTrustedDevice(session.userId, body.id);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "revoke_session" && body.id) {
    await revokeUserSession(session.userId, body.id);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "revoke_all_sessions") {
    await revokeUserSession(session.userId);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid security action." }, { status: 400 });
}
