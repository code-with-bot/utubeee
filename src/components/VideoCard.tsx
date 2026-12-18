"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Crown, Lock } from "lucide-react";
import type { VideoItem } from "@/lib/types";

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`;
  return `${views} views`;
}

export interface VideoWithMeta extends VideoItem {
  accessible?: boolean;
  watchProgress?: {
    lastPositionSeconds: number;
    watchPercentage: number;
    completed: boolean;
  } | null;
}

export function VideoCard({ video }: { video: VideoWithMeta }) {
  const isPaid = video.requiredPlan !== "free";
  const pct = video.watchProgress?.watchPercentage ?? 0;

  return (
    <Link
      href={`/watch/${video.id}`}
      className="group flex flex-col gap-2.5 rounded-2xl transition"
    >
      {/* 16:9 Thumbnail */}
      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-zinc-200 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <img
          src={video.thumbnailUrl}
          alt={video.title}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
        />

        {/* Tier / Lock Badge */}
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          {isPaid && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold backdrop-blur ${
                video.accessible === false
                  ? "bg-black/80 text-amber-400 border border-amber-500/40"
                  : "bg-amber-500 text-black"
              }`}
            >
              {video.accessible === false ? (
                <Lock className="w-3 h-3" />
              ) : (
                <Crown className="w-3 h-3" />
              )}
              {video.requiredPlan.toUpperCase()}
            </span>
          )}
          {video.isPremiumCourse && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ff0033] text-white">
              COURSE
            </span>
          )}
        </div>

        {/* Completed Badge */}
        {video.watchProgress?.completed && (
          <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shadow">
            <CheckCircle2 className="w-3 h-3" /> Watched
          </span>
        )}

        {/* Duration Pill */}
        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 text-white text-xs font-semibold tabular-nums">
          {formatDuration(video.durationSeconds)}
        </span>

        {/* Resume Watch Progress Bar */}
        {pct > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-zinc-700/70">
            <div
              className="h-full bg-[#ff0033]"
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
        )}
      </div>

      {/* Metadata */}
      <div className="flex gap-3 px-0.5">
        <img
          src={video.channelAvatar}
          alt={video.channelName}
          className="w-9 h-9 rounded-full shrink-0 mt-0.5 border border-zinc-200 dark:border-zinc-800"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-sm leading-snug line-clamp-2 group-hover:text-[#ff0033] transition">
            {video.title}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 truncate">
            {video.channelName} · {video.maxQuality}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-500">
            {formatViews(video.viewsCount)} ·{" "}
            {new Date(video.publishedAt).toLocaleDateString("en-IN", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        </div>
      </div>
    </Link>
  );
}
