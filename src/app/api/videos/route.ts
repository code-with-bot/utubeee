import { NextResponse } from "next/server";
import { generateId } from "@/lib/crypto";
import { canPlanAccessVideo } from "@/lib/plans";
import { getEffectiveSubscription } from "@/lib/repos/users-repo";
import {
  listUserWatchHistory,
  listVideos,
  registerVideoUpload,
} from "@/lib/repos/videos-repo";
import { getSessionFromCookies } from "@/lib/session";
import type { PlanId, VideoItem, VideoQuality } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || undefined;
  const query = searchParams.get("q") || undefined;

  const session = await getSessionFromCookies();
  const videos = await listVideos({ category, query });

  let userPlan: PlanId = "free";
  let watchHistoryMap: Record<string, { lastPositionSeconds: number; watchPercentage: number; completed: boolean }> = {};

  if (session.userId) {
    const [sub, history] = await Promise.all([
      getEffectiveSubscription(session.userId),
      listUserWatchHistory(session.userId),
    ]);
    userPlan = sub.planId;
    watchHistoryMap = Object.fromEntries(
      history.map((h) => [
        h.videoId,
        {
          lastPositionSeconds: h.lastPositionSeconds,
          watchPercentage: h.watchPercentage,
          completed: h.completed,
        },
      ])
    );
  }

  return NextResponse.json({
    videos: videos.map((v) => ({
      ...v,
      accessible: canPlanAccessVideo(userPlan, v.requiredPlan),
      watchProgress: watchHistoryMap[v.id] || null,
    })),
    userPlan,
  });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = (await req.json()) as {
    title?: string;
    description?: string;
    category?: string;
    videoUrl?: string;
    thumbnailUrl?: string;
    durationSeconds?: number;
    maxQuality?: VideoQuality;
    requiredPlan?: PlanId;
    isPremiumCourse?: boolean;
  };

  if (!body.title?.trim() || !body.videoUrl?.trim()) {
    return NextResponse.json(
      { error: "Video title and URL/path are required." },
      { status: 400 }
    );
  }

  const id = generateId("vid");
  const video: VideoItem = {
    id,
    title: body.title.trim(),
    description: body.description?.trim() || "Custom demo video added on utubeee.",
    channelName: "Ashok Studio",
    channelHandle: "@ashok",
    channelAvatar: "/api/avatar?name=Ashok&bg=ff0033",
    category: body.category || "Technology",
    tags: ["custom", "demo"],
    videoUrl: body.videoUrl.trim(),
    thumbnailUrl: body.thumbnailUrl?.trim() || `/api/thumbnail/${id}`,
    durationSeconds: Math.max(10, Number(body.durationSeconds || 120)),
    fileSizeBytes: 15 * 1024 * 1024,
    maxQuality: body.maxQuality || "1080p",
    requiredPlan: body.requiredPlan || "free",
    isPremiumCourse: Boolean(body.isPremiumCourse),
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: `/api/subtitles/${id}?lang=en`,
      },
    ],
    chapters: [{ time: 0, title: "Start" }],
    viewsCount: 1,
    likesCount: 0,
    publishedAt: new Date().toISOString(),
  };

  const saved = await registerVideoUpload(video);
  return NextResponse.json({ video: saved }, { status: 201 });
}
