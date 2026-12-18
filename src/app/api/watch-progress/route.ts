import { NextResponse } from "next/server";
import { PLANS } from "@/lib/plans";
import {
  addWatchSecondsToday,
  findUserById,
  getEffectiveSubscription,
} from "@/lib/repos/users-repo";
import { upsertWatchProgress } from "@/lib/repos/videos-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    videoId?: string;
    positionSeconds?: number;
    durationSeconds?: number;
    deltaWatchedSeconds?: number;
  };

  if (!body.videoId || typeof body.positionSeconds !== "number") {
    return NextResponse.json({ error: "Missing watch progress payload." }, { status: 400 });
  }

  const [user, sub] = await Promise.all([
    findUserById(session.userId),
    getEffectiveSubscription(session.userId),
  ]);
  const threshold = user?.watchCompletionThreshold ?? 90;

  const progress = await upsertWatchProgress({
    userId: session.userId,
    videoId: body.videoId,
    positionSeconds: body.positionSeconds,
    durationSeconds: Number(body.durationSeconds || 100),
    completionThresholdPercent: threshold,
  });

  let dailyWatchSecondsToday = user?.dailyWatchSecondsToday ?? 0;
  if (typeof body.deltaWatchedSeconds === "number" && body.deltaWatchedSeconds > 0) {
    const res = await addWatchSecondsToday(
      session.userId,
      Math.min(30, body.deltaWatchedSeconds)
    );
    dailyWatchSecondsToday = res.dailyWatchSecondsToday;
  }

  const limitMinutes = PLANS[sub.planId].dailyWatchLimitMinutes;
  const watchLimitReached =
    limitMinutes !== -1 && dailyWatchSecondsToday >= limitMinutes * 60;

  return NextResponse.json({
    progress,
    dailyWatchSecondsToday,
    dailyWatchLimitMinutes: limitMinutes,
    watchLimitReached,
  });
}
