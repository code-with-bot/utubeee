import { NextResponse } from "next/server";
import { canPlanAccessVideo, PLANS } from "@/lib/plans";
import { findUserById, getEffectiveSubscription } from "@/lib/repos/users-repo";
import {
  findVideoById,
  getWatchProgress,
  incrementVideoView,
  listVideos,
} from "@/lib/repos/videos-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const video = await findVideoById(id);
  if (!video) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  await incrementVideoView(id);

  const session = await getSessionFromCookies();
  let userPlan: keyof typeof PLANS = "free";
  let watchProgress = null;
  let completionThreshold = 90;
  let dailyWatchSecondsToday = 0;

  if (session.userId) {
    const [user, sub, progress] = await Promise.all([
      findUserById(session.userId),
      getEffectiveSubscription(session.userId),
      getWatchProgress(session.userId, id),
    ]);
    userPlan = sub.planId;
    watchProgress = progress;
    if (user) {
      completionThreshold = user.watchCompletionThreshold;
      dailyWatchSecondsToday = user.dailyWatchSecondsToday;
    }
  }

  const allVideos = await listVideos();
  const upNext = allVideos.filter((v) => v.id !== id);
  const accessible = canPlanAccessVideo(userPlan, video.requiredPlan);

  return NextResponse.json({
    video,
    accessible,
    userPlan,
    planInfo: PLANS[userPlan],
    watchProgress,
    completionThreshold,
    dailyWatchSecondsToday,
    upNext,
  });
}
