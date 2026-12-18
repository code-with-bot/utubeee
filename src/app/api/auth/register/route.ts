import { NextResponse } from "next/server";
import { generateId, hashPassword } from "@/lib/crypto";
import { getIstClockInfo } from "@/lib/ist";
import { extractClientTelemetry } from "@/lib/request-telemetry";
import {
  createUserAccount,
  createUserSession,
  findUserByEmailOrUsername,
  recordLoginAttempt,
  upsertTrustedDevice,
} from "@/lib/repos/users-repo";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SIGNED_OUT_COOKIE_NAME,
} from "@/lib/session";
import type { UserProfile } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      username?: string;
      email?: string;
      mobile?: string;
      password?: string;
      preferredLanguage?: string;
    };

    const name = (body.name || "").trim();
    const username = (body.username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!name || username.length < 3 || !email.includes("@") || password.length < 6) {
      return NextResponse.json(
        { error: "Provide valid name, username (3+ chars), email, and password (6+ chars)." },
        { status: 400 }
      );
    }

    if ((await findUserByEmailOrUsername(email)) || (await findUserByEmailOrUsername(username))) {
      return NextResponse.json(
        { error: "Email or username already exists." },
        { status: 409 }
      );
    }

    const telemetry = extractClientTelemetry(req);
    const ist = getIstClockInfo();
    const nowIso = new Date().toISOString();

    const user: UserProfile = {
      id: generateId("usr"),
      name,
      username,
      email,
      mobile: (body.mobile || "+91 90000 00000").trim(),
      passwordHash: hashPassword(password),
      avatarUrl: `/api/avatar?name=${encodeURIComponent(name)}&bg=2563eb`,
      location: `${telemetry.city}, ${telemetry.state}, ${telemetry.country}`,
      preferredLanguage: body.preferredLanguage || "en",
      themePreference: ist.recommendedTheme,
      themeMode: "auto_ist",
      role: "user",
      watchCompletionThreshold: 90,
      dailyWatchSecondsToday: 0,
      dailyWatchDate: ist.dateKey,
      registeredDevices: [],
      createdAt: nowIso,
    };

    await createUserAccount(user);

    await upsertTrustedDevice({
      id: generateId("td"),
      userId: user.id,
      deviceFingerprint: telemetry.deviceFingerprint,
      browserName: telemetry.browserName,
      os: telemetry.os,
      deviceType: telemetry.deviceType,
      deviceModel: telemetry.deviceModel,
      ipAddress: telemetry.ipAddress,
      city: telemetry.city,
      state: telemetry.state,
      country: telemetry.country,
      trustedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
      createdAt: nowIso,
      lastUsedAt: nowIso,
    });

    await recordLoginAttempt({
      id: generateId("lgn"),
      userId: user.id,
      email: user.email,
      ipAddress: telemetry.ipAddress,
      browserName: telemetry.browserName,
      browserVersion: telemetry.browserVersion,
      os: telemetry.os,
      deviceType: telemetry.deviceType,
      deviceModel: telemetry.deviceModel,
      deviceFingerprint: telemetry.deviceFingerprint,
      city: telemetry.city,
      state: telemetry.state,
      country: telemetry.country,
      approxLocation: telemetry.approxLocation,
      status: "success",
      riskReasons: [],
      themeApplied: ist.recommendedTheme,
      loginTimestamp: nowIso,
    });

    const sessionId = generateId("sess");
    await createUserSession({
      id: sessionId,
      userId: user.id,
      deviceFingerprint: telemetry.deviceFingerprint,
      browserName: `${telemetry.browserName} ${telemetry.browserVersion}`,
      os: telemetry.os,
      deviceType: telemetry.deviceType,
      ipAddress: telemetry.ipAddress,
      location: telemetry.approxLocation,
      isActive: true,
      createdAt: nowIso,
      lastSeenAt: nowIso,
    });

    const token = createSessionToken({
      userId: user.id,
      sessionId,
      deviceFingerprint: telemetry.deviceFingerprint,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        themePreference: user.themePreference,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    res.cookies.delete(SIGNED_OUT_COOKIE_NAME);
    return res;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Registration failed." },
      { status: 500 }
    );
  }
}
