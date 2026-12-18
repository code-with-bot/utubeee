import { NextResponse } from "next/server";
import { signPayload } from "@/lib/crypto";
import { authorizeAndCreateDownload } from "@/lib/repos/downloads-repo";
import { findVideoById } from "@/lib/repos/videos-repo";
import { extractClientTelemetry } from "@/lib/request-telemetry";
import { getSessionFromCookies } from "@/lib/session";
import type { VideoQuality } from "@/lib/types";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json(
      { error: "Please sign in to download videos." },
      { status: 401 }
    );
  }

  const body = (await req.json()) as {
    videoId?: string;
    quality?: VideoQuality;
    deviceId?: string;
    idempotencyKey?: string;
  };

  if (!body.videoId) {
    return NextResponse.json({ error: "videoId is required." }, { status: 400 });
  }

  const video = await findVideoById(body.videoId);
  if (!video) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  const telemetry = extractClientTelemetry(req, {
    deviceFingerprint: body.deviceId,
  });

  const quality: VideoQuality = body.quality || "480p";
  const result = await authorizeAndCreateDownload({
    userId: session.userId,
    video,
    quality,
    ipAddress: telemetry.ipAddress,
    deviceId: telemetry.deviceFingerprint,
    deviceInfo: `${telemetry.browserName} ${telemetry.browserVersion} · ${telemetry.os} (${telemetry.deviceModel})`,
    deviceType: telemetry.deviceType,
    browser: `${telemetry.browserName} ${telemetry.browserVersion}`,
    os: telemetry.os,
    idempotencyKey: body.idempotencyKey,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.code });
  }

  const downloadToken = signPayload({
    downloadId: result.record.id,
    userId: session.userId,
    videoId: video.id,
    exp: Date.now() + 10 * 60 * 1000,
  });

  return NextResponse.json({
    download: result.record,
    quota: result.quota,
    reusedWithoutQuota: result.reusedWithoutQuota,
    downloadToken,
    streamUrl: video.videoUrl.startsWith("/videos/")
      ? video.videoUrl
      : `/api/media/${video.id}?download=1&token=${encodeURIComponent(downloadToken)}`,
  });
}
