import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DEMO_VIDEOS } from "@/data/demo-videos";
import { findVideoById } from "@/lib/repos/videos-repo";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);
  const isDownload = url.searchParams.get("download") === "1";

  const demo = DEMO_VIDEOS.find((v) => v.id === id);
  const dbVideo = demo ?? (await findVideoById(id));

  // 1. Check if the user's uploaded demo video file exists in public/videos/
  const candidates = [
    dbVideo?.videoUrl?.startsWith("/videos/")
      ? dbVideo.videoUrl.replace(/^\/videos\//, "")
      : null,
    demo?.localFile,
    `${id}.mp4`,
    `${id}.webm`,
  ].filter(Boolean) as string[];

  for (const filename of candidates) {
    const filePath = path.join(process.cwd(), "public", "videos", filename);
    if (fs.existsSync(filePath)) {
      return NextResponse.redirect(new URL(`/videos/${filename}`, req.url), 302);
    }
  }

  // 2. If custom external URL was uploaded/registered for this video
  const externalUrl =
    demo?.fallbackUrl ||
    (dbVideo?.videoUrl && dbVideo.videoUrl.startsWith("http")
      ? dbVideo.videoUrl
      : null);

  if (!externalUrl) {
    return NextResponse.json({ error: "Video media source not found." }, { status: 404 });
  }

  if (isDownload) {
    // Proxy stream with attachment header so downloads trigger real file download cleanly
    try {
      const upstream = await fetch(externalUrl);
      if (upstream.ok && upstream.body) {
        const safeName = `${(dbVideo?.title || id).replace(/[^a-zA-Z0-9_-]+/g, "_")}.mp4`;
        const headers = new Headers();
        headers.set("Content-Type", upstream.headers.get("content-type") || "video/mp4");
        const len = upstream.headers.get("content-length");
        if (len) headers.set("Content-Length", len);
        headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
        return new NextResponse(upstream.body, { status: 200, headers });
      }
    } catch {
      // fall through to redirect if upstream fetch blocked
    }
  }

  return NextResponse.redirect(externalUrl, 302);
}
