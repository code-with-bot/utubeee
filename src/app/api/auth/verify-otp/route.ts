import { NextResponse } from "next/server";
import { generateId } from "@/lib/crypto";
import type { ClientTelemetry } from "@/lib/request-telemetry";
import {
  createUserSession,
  findOtpChallenge,
  findUserById,
  recordLoginAttempt,
  updateOtpChallenge,
  updateUserPreferences,
  upsertTrustedDevice,
} from "@/lib/repos/users-repo";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SIGNED_OUT_COOKIE_NAME,
} from "@/lib/session";
import type { ThemePreference } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      challengeId?: string;
      otpCode?: string;
      trustDevice?: boolean;
      trustDays?: number;
    };

    if (!body.challengeId || !body.otpCode) {
      return NextResponse.json(
        { error: "Challenge ID and 6-digit OTP code are required." },
        { status: 400 }
      );
    }

    const challenge = await findOtpChallenge(body.challengeId);
    if (!challenge) {
      return NextResponse.json({ error: "OTP challenge not found." }, { status: 404 });
    }
    if (challenge.verified) {
      return NextResponse.json({ error: "OTP challenge already used." }, { status: 400 });
    }
    if (Date.now() > new Date(challenge.expiresAt).getTime()) {
      return NextResponse.json(
        { error: "OTP code expired. Please initiate login again." },
        { status: 410 }
      );
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      return NextResponse.json(
        { error: "Too many failed OTP attempts. Login blocked for security." },
        { status: 429 }
      );
    }

    const user = await findUserById(challenge.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const telemetry = challenge.context.telemetry as ClientTelemetry;
    const riskReasons = (challenge.context.riskReasons as string[]) || [];
    const themeToApply =
      (challenge.context.themeToApply as ThemePreference) || user.themePreference;

    if (body.otpCode.trim() !== challenge.otpCode) {
      const nextAttempts = challenge.attempts + 1;
      await updateOtpChallenge(challenge.id, { attempts: nextAttempts });

      const status = nextAttempts >= challenge.maxAttempts ? "blocked" : "otp_failed";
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
        status,
        riskReasons,
        themeApplied: themeToApply,
        loginTimestamp: new Date().toISOString(),
      });

      const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Invalid OTP code. ${remaining} attempt(s) remaining.`
              : "Maximum failed OTP attempts exceeded. Challenge locked.",
        },
        { status: remaining > 0 ? 401 : 429 }
      );
    }

    // OTP Verified!
    await updateOtpChallenge(challenge.id, { verified: true });
    await updateUserPreferences(user.id, { themePreference: themeToApply });

    const now = new Date();
    const nowIso = now.toISOString();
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
      status: "otp_verified",
      riskReasons,
      themeApplied: themeToApply,
      loginTimestamp: nowIso,
    });

    if (body.trustDevice !== false) {
      const days = Math.min(90, Math.max(1, Number(body.trustDays || 30)));
      const trustedUntil = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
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
        trustedUntil,
        revoked: false,
        createdAt: nowIso,
        lastUsedAt: nowIso,
      });
    }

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
      verified: true,
      themeApplied: themeToApply,
      trustedDeviceSaved: body.trustDevice !== false,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        themePreference: themeToApply,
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
      { error: error instanceof Error ? error.message : "OTP verification failed." },
      { status: 500 }
    );
  }
}
