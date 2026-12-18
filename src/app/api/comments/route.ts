import { NextResponse } from "next/server";
import {
  createCaptchaChallenge,
  validateCommentSafety,
  verifyCaptchaAnswer,
} from "@/lib/comment-safety";
import { generateId } from "@/lib/crypto";
import {
  findRecentUserCommentsOnVideo,
  insertComment,
  listCommentsForVideo,
  recordCommentAttempt,
  recordModerationLog,
  type CommentSort,
} from "@/lib/repos/comments-repo";
import { findUserById } from "@/lib/repos/users-repo";
import { extractClientTelemetry } from "@/lib/request-telemetry";
import { getSessionFromCookies } from "@/lib/session";
import { detectLanguageHeuristic } from "@/lib/translator";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const videoId = searchParams.get("videoId");
  const sort = (searchParams.get("sort") as CommentSort) || "most_relevant";
  if (!videoId) {
    return NextResponse.json({ error: "videoId is required." }, { status: 400 });
  }

  const session = await getSessionFromCookies();
  const comments = await listCommentsForVideo({
    videoId,
    viewerUserId: session.userId,
    sort,
  });

  return NextResponse.json({ comments });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json(
      { error: "Please sign in to post comments." },
      { status: 401 }
    );
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const body = (await req.json()) as {
    videoId?: string;
    parentId?: string | null;
    content?: string;
    language?: string;
    captchaToken?: string;
    captchaAnswer?: string;
  };

  if (!body.videoId || !body.content) {
    return NextResponse.json(
      { error: "Video ID and comment text are required." },
      { status: 400 }
    );
  }

  const telemetry = extractClientTelemetry(req);
  const rateKey = `${user.id}:${telemetry.ipAddress}`;
  const attempts = await recordCommentAttempt(rateKey, Date.now());

  // Hard rate-limit guard against rapid flooding (>= 8 posts in 2 mins)
  if (attempts.length >= 8) {
    await recordModerationLog({
      id: generateId("mod"),
      commentId: null,
      reportId: null,
      moderatorId: "system_guard",
      action: "rate_limited",
      reason: "Excessive comment flooding",
      details: `User ${user.username} hit 8+ attempts within 2 minutes.`,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json(
      {
        error:
          "Too many comments posted in a short period. Please wait 2 minutes before posting again.",
      },
      { status: 429 }
    );
  }

  // Trigger CAPTCHA verification after repeated posting attempts (>= 3 attempts in 2 mins)
  if (attempts.length >= 3) {
    if (!body.captchaToken || !body.captchaAnswer) {
      const challenge = createCaptchaChallenge();
      await recordModerationLog({
        id: generateId("mod"),
        commentId: null,
        reportId: null,
        moderatorId: "system_guard",
        action: "captcha_triggered",
        reason: "Repeated posting attempts",
        details: `Triggered CAPTCHA for @${user.username} (attempt #${attempts.length}).`,
        createdAt: new Date().toISOString(),
      });
      return NextResponse.json(
        {
          requiresCaptcha: true,
          challengeToken: challenge.challengeToken,
          question: challenge.question,
          error:
            "Repeated posting detected. Complete the quick security verification below to post.",
        },
        { status: 428 }
      );
    }

    const captchaValid = verifyCaptchaAnswer(body.captchaToken, body.captchaAnswer);
    if (!captchaValid) {
      const nextChallenge = createCaptchaChallenge();
      return NextResponse.json(
        {
          requiresCaptcha: true,
          challengeToken: nextChallenge.challengeToken,
          question: nextChallenge.question,
          error: "Incorrect security answer. Please solve the new challenge.",
        },
        { status: 428 }
      );
    }
  }

  const recent = await findRecentUserCommentsOnVideo(user.id, body.videoId);
  const safety = validateCommentSafety({
    content: body.content,
    recentUserComments: recent,
  });

  if (!safety.ok) {
    await recordModerationLog({
      id: generateId("mod"),
      commentId: null,
      reportId: null,
      moderatorId: "system_guard",
      action: safety.action,
      reason: safety.reason,
      details: `Blocked text from @${user.username}: "${body.content.slice(0, 80)}"`,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ error: safety.reason }, { status: 400 });
  }

  const detectedLang =
    body.language && body.language !== "auto"
      ? body.language
      : detectLanguageHeuristic(body.content);

  const comment = await insertComment({
    id: generateId("cmt"),
    videoId: body.videoId,
    userId: user.id,
    parentId: body.parentId || null,
    content: body.content.trim(),
    originalLanguage: detectedLang,
    mentions: safety.mentions,
    likesCount: 0,
    dislikesCount: 0,
    isEdited: false,
    editedAt: null,
    isDeleted: false,
    deletedAt: null,
    deletedReason: null,
    moderationStatus: "visible",
    version: 1,
    userLocation: `${telemetry.city}, ${telemetry.country}`,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ comment }, { status: 201 });
}
