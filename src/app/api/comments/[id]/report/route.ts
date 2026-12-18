import { NextResponse } from "next/server";
import { REPORT_REASONS } from "@/lib/comment-safety";
import { reportCommentForModeration } from "@/lib/repos/comments-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as { reason?: string; details?: string };
  const reason = body.reason?.trim() || REPORT_REASONS[0];

  const result = await reportCommentForModeration({
    commentId: id,
    reporterUserId: session.userId,
    reason,
    details: (body.details || "").trim(),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.code });
  }
  return NextResponse.json({
    ok: true,
    report: result.report,
    message:
      "Comment flagged for administrator review. It will not be auto-deleted by dislikes.",
  });
}
