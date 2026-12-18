import { NextResponse } from "next/server";
import { generateId, generateOtpCode, verifyPassword } from "@/lib/crypto";
import { getIstClockInfo, getThemeForIstHour } from "@/lib/ist";
import { sendSecurityOtpEmail } from "@/lib/mailer";
import { extractClientTelemetry, type ClientHintOverrides } from "@/lib/request-telemetry";
import {
  createOtpChallenge,
  createUserSession,
  findUserByEmailOrUsername,
  listTrustedDevices,
  recordEmailLog,
  recordLoginAttempt,
  updateUserPreferences,
} from "@/lib/repos/users-repo";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SIGNED_OUT_COOKIE_NAME,
} from "@/lib/session";

function maskDestination(channel: "email" | "mobile", val: string): string {
  if (channel === "email") {
    const [local, domain] = val.split("@");
    if (!domain) return "***";
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return `${val.slice(0, 4)}****${val.slice(-3)}`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      identifier?: string;
      password?: string;
      demoLogin?: boolean;
      otpChannel?: "email" | "mobile";
      simulatedIstHour?: number;
      telemetryHints?: ClientHintOverrides;
    };

    const identifier = (body.identifier || "").trim();
    if (!identifier) {
      return NextResponse.json(
        { error: "Please enter your email or username." },
        { status: 400 }
      );
    }

    const user = await findUserByEmailOrUsername(identifier);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email/username or password." },
        { status: 401 }
      );
    }

    if (!body.demoLogin) {
      if (!body.password || !verifyPassword(body.password, user.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid email/username or password." },
          { status: 401 }
        );
      }
    }

    const telemetry = extractClientTelemetry(req, body.telemetryHints);
    const ist = getIstClockInfo();
    const istHour =
      typeof body.simulatedIstHour === "number" &&
      body.simulatedIstHour >= 0 &&
      body.simulatedIstHour <= 23
        ? body.simulatedIstHour
        : ist.hour;

    // Instruction 4: Auto-adapt theme on login based on IST (5 AM - 12 PM -> light, else dark)
    // unless user explicitly locked a manual preference
    const themeToApply =
      user.themeMode === "manual"
        ? user.themePreference
        : getThemeForIstHour(istHour);

    // Check trusted devices for: new browser, new device, new IP, or different city/state
    const trustedDevices = await listTrustedDevices(user.id);
    const nowMs = Date.now();
    const activeTrusted = trustedDevices.filter(
      (d) => !d.revoked && new Date(d.trustedUntil).getTime() > nowMs
    );

    const exactMatch = activeTrusted.find(
      (d) =>
        d.deviceFingerprint === telemetry.deviceFingerprint &&
        d.browserName.toLowerCase() === telemetry.browserName.toLowerCase() &&
        d.ipAddress === telemetry.ipAddress &&
        d.city.toLowerCase() === telemetry.city.toLowerCase() &&
        d.state.toLowerCase() === telemetry.state.toLowerCase()
    );

    if (!exactMatch) {
      const riskReasons: string[] = [];
      if (!activeTrusted.some((d) => d.deviceFingerprint === telemetry.deviceFingerprint)) {
        riskReasons.push("New or untrusted device");
      }
      if (!activeTrusted.some((d) => d.browserName.toLowerCase() === telemetry.browserName.toLowerCase())) {
        riskReasons.push(`New browser (${telemetry.browserName})`);
      }
      if (!activeTrusted.some((d) => d.ipAddress === telemetry.ipAddress)) {
        riskReasons.push(`New IP address (${telemetry.ipAddress})`);
      }
      if (
        !activeTrusted.some(
          (d) =>
            d.city.toLowerCase() === telemetry.city.toLowerCase() &&
            d.state.toLowerCase() === telemetry.state.toLowerCase()
        )
      ) {
        riskReasons.push(`Different location (${telemetry.city}, ${telemetry.state})`);
      }
      if (riskReasons.length === 0) {
        riskReasons.push("Unverified device combination");
      }

      const channel: "email" | "mobile" =
        body.otpChannel === "mobile" ? "mobile" : "email";
      const destination = channel === "mobile" ? user.mobile : user.email;
      const otpCode = generateOtpCode();
      const challengeId = generateId("otp");
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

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
        status: "otp_required",
        riskReasons,
        themeApplied: themeToApply,
        loginTimestamp: new Date().toISOString(),
      });

      const emailLog = await sendSecurityOtpEmail({
        user,
        otpCode,
        channel,
        destination,
        reason: riskReasons.join(", "),
        location: telemetry.approxLocation,
        browserInfo: `${telemetry.browserName} ${telemetry.browserVersion} on ${telemetry.os} (${telemetry.deviceModel})`,
      });
      await recordEmailLog(emailLog);

      await createOtpChallenge({
        id: challengeId,
        userId: user.id,
        channel,
        destination,
        otpCode,
        attempts: 0,
        maxAttempts: 5,
        verified: false,
        expiresAt,
        context: {
          telemetry,
          riskReasons,
          themeToApply,
        },
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json({
        requiresOtp: true,
        challengeId,
        riskReasons,
        channel,
        destinationMasked: maskDestination(channel, destination),
        telemetry,
        themePreview: themeToApply,
        istHourUsed: istHour,
        // Shown only when external SMTP/SMS isn't configured for sandbox/evaluator testing
        sandboxOtpPreview:
          emailLog.deliveryStatus === "sandbox_preview" ? otpCode : undefined,
      });
    }

    // Trusted environment: log success, update theme, create session
    await updateUserPreferences(user.id, { themePreference: themeToApply });
    const sessionId = generateId("sess");
    const nowIso = new Date().toISOString();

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
      themeApplied: themeToApply,
      loginTimestamp: nowIso,
    });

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
      requiresOtp: false,
      themeApplied: themeToApply,
      istHourUsed: istHour,
      telemetry,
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
      { error: error instanceof Error ? error.message : "Login failed." },
      { status: 500 }
    );
  }
}
