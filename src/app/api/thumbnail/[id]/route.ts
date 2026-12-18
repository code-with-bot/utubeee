import { NextResponse } from "next/server";
import { DEMO_VIDEOS } from "@/data/demo-videos";
import { findVideoById } from "@/lib/repos/videos-repo";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const demo = DEMO_VIDEOS.find((v) => v.id === id);
  const video = demo ?? (await findVideoById(id));

  const title = video?.title || "utubeee Video";
  const category = video?.category || "Featured";
  const channel = video?.channelName || "utubeee";
  const plan = (video?.requiredPlan || "free").toUpperCase();
  const quality = video?.maxQuality || "1080p";
  const fromColor = demo?.accentFrom || "#ff0033";
  const toColor = demo?.accentTo || "#1e1b4b";

  // Wrap title into up to 2 lines cleanly
  const words = title.split(/\s+/);
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if ((line1 + " " + w).trim().length <= 32) {
      line1 = (line1 + " " + w).trim();
    } else if ((line2 + " " + w).trim().length <= 32) {
      line2 = (line2 + " " + w).trim();
    }
  }
  if (!line2 && title.length > 32) line1 = line1 + "...";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${fromColor}"/>
      <stop offset="55%" stop-color="#111827"/>
      <stop offset="100%" stop-color="${toColor}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bg)"/>
  <circle cx="530" cy="80" r="140" fill="#ffffff" fill-opacity="0.06"/>
  <circle cx="110" cy="300" r="110" fill="#ffffff" fill-opacity="0.05"/>
  <rect x="28" y="26" width="128" height="30" rx="15" fill="#000000" fill-opacity="0.55"/>
  <text x="92" y="46" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="13" font-weight="700">${escapeXml(category.toUpperCase())}</text>
  <rect x="476" y="26" width="136" height="30" rx="15" fill="#ff0033" fill-opacity="0.88"/>
  <text x="544" y="46" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="12" font-weight="700">${escapeXml(plan)} · ${escapeXml(quality)}</text>
  <circle cx="320" cy="148" r="34" fill="#ffffff" fill-opacity="0.16" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2"/>
  <polygon points="311,134 311,162 337,148" fill="#ffffff"/>
  <text x="36" y="246" fill="#ffffff" font-family="system-ui, sans-serif" font-size="25" font-weight="800">${escapeXml(line1)}</text>
  ${line2 ? `<text x="36" y="278" fill="#e5e7eb" font-family="system-ui, sans-serif" font-size="23" font-weight="700">${escapeXml(line2)}</text>` : ""}
  <text x="36" y="324" fill="#d1d5db" font-family="system-ui, sans-serif" font-size="15" font-weight="500">utubeee · ${escapeXml(channel)}</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
