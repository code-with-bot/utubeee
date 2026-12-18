import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, SIGNED_OUT_COOKIE_NAME } from "@/lib/session";

export async function POST(req: Request) {
  let resumeDemo = false;
  try {
    const body = (await req.json()) as { resumeDemo?: boolean };
    resumeDemo = Boolean(body?.resumeDemo);
  } catch {
    // empty body is fine
  }

  const res = NextResponse.json({ ok: true, resumeDemo });
  res.cookies.delete(SESSION_COOKIE_NAME);
  if (resumeDemo) {
    res.cookies.delete(SIGNED_OUT_COOKIE_NAME);
  } else {
    res.cookies.set(SIGNED_OUT_COOKIE_NAME, "1", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
  }
  return res;
}
