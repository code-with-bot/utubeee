import { NextResponse } from "next/server";
import { toggleCommentReaction } from "@/lib/repos/comments-repo";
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
  const body = (await req.json()) as { reaction?: "like" | "dislike" };
  if (body.reaction !== "like" && body.reaction !== "dislike") {
    return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
  }

  const result = await toggleCommentReaction({
    commentId: id,
    userId: session.userId,
    reaction: body.reaction,
  });

  return NextResponse.json(result);
}
