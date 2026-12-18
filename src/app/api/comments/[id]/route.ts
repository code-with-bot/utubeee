import { NextResponse } from "next/server";
import { validateCommentSafety } from "@/lib/comment-safety";
import {
  deleteCommentSafely,
  editCommentWithConcurrency,
} from "@/lib/repos/comments-repo";
import { findUserById } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    content?: string;
    expectedVersion?: number;
  };

  if (!body.content || typeof body.expectedVersion !== "number") {
    return NextResponse.json(
      { error: "Updated content and expectedVersion are required." },
      { status: 400 }
    );
  }

  const safety = validateCommentSafety({
    content: body.content,
    recentUserComments: [],
  });
  if (!safety.ok) {
    return NextResponse.json({ error: safety.reason }, { status: 400 });
  }

  const res = await editCommentWithConcurrency({
    commentId: id,
    userId: session.userId,
    newContent: body.content.trim(),
    mentions: safety.mentions,
    expectedVersion: body.expectedVersion,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error, latestComment: res.latestComment },
      { status: res.code }
    );
  }
  return NextResponse.json({ comment: res.comment });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await context.params;
  const user = await findUserById(session.userId);
  const res = await deleteCommentSafely({
    commentId: id,
    userId: session.userId,
    isAdmin: user?.role === "admin",
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.code });
  }
  return NextResponse.json({ ok: true, mode: res.mode });
}
