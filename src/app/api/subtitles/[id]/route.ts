import { NextResponse } from "next/server";
import { DEMO_VIDEOS } from "@/data/demo-videos";
import { findVideoById } from "@/lib/repos/videos-repo";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const lang = searchParams.get("lang") || "en";

  const video =
    DEMO_VIDEOS.find((v) => v.id === id) ?? (await findVideoById(id));
  const track =
    video?.subtitles.find((s) => s.lang === lang) ?? video?.subtitles[0];

  const vtt =
    track?.vttContent ||
    `WEBVTT

00:00.000 --> 00:05.000
Captions enabled for ${video?.title || "utubeee Video"}.
`;

  return new NextResponse(vtt, {
    headers: {
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
