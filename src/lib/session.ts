import { cookies } from "next/headers";
import { signPayload, verifySignedPayload } from "./crypto";

export const SESSION_COOKIE_NAME = "utubeee_session";
export const SIGNED_OUT_COOKIE_NAME = "utubeee_signed_out";
export const DEFAULT_DEMO_USER_ID = "user_ashok";

export interface SessionTokenPayload {
  userId: string;
  sessionId: string;
  deviceFingerprint: string;
  iat: number;
  exp: number;
}

export function createSessionToken(payload: {
  userId: string;
  sessionId: string;
  deviceFingerprint: string;
}): string {
  const now = Date.now();
  return signPayload({
    ...payload,
    iat: now,
    exp: now + 30 * 24 * 60 * 60 * 1000,
  });
}

export async function getSessionFromCookies(): Promise<{
  userId: string | null;
  sessionId: string | null;
  deviceFingerprint: string | null;
  isDefaultDemoFallback: boolean;
}> {
  const cookieStore = await cookies();
  const signedOut = cookieStore.get(SIGNED_OUT_COOKIE_NAME)?.value === "1";
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    const verified = verifySignedPayload<SessionTokenPayload>(token);
    if (verified && verified.userId) {
      return {
        userId: verified.userId,
        sessionId: verified.sessionId,
        deviceFingerprint: verified.deviceFingerprint,
        isDefaultDemoFallback: false,
      };
    }
  }

  if (signedOut) {
    return {
      userId: null,
      sessionId: null,
      deviceFingerprint: null,
      isDefaultDemoFallback: false,
    };
  }

  // Public accessibility rule: default visitors open cleanly into Ashok's demo profile
  return {
    userId: DEFAULT_DEMO_USER_ID,
    sessionId: "demo_session_ashok",
    deviceFingerprint: "seed-ashok-desktop-chrome",
    isDefaultDemoFallback: true,
  };
}
