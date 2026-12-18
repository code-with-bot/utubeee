import { NextResponse } from "next/server";
import {
  listModerationQueue,
  resolveModerationReport,
} from "@/lib/repos/comments-repo";
import { findUserById } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET() {
  const data = await listModerationQueue();
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  const user = await findUserById(session.userId);
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "Administrator privileges required for moderation actions." },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    reportId?: string;
    decision?: "approve_keep" | "remove_hide";
    note?: string;
  };

  if (!body.reportId || (body.decision !== "approve_keep" && body.decision !== "remove_hide")) {
    return NextResponse.json({ error: "Invalid moderation decision." }, { status: 400 });
  }

  const ok = await resolveModerationReport({
    reportId: body.reportId,
    moderatorId: user.id,
    decision: body.decision,
    note: body.note,
  });

  if (!ok) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
