"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Clock, Crown, Eye, ListVideo } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { CommentSection } from "@/components/CommentSection";
import { CustomVideoPlayer } from "@/components/CustomVideoPlayer";
import { VideoDownloadControl } from "@/components/VideoDownloadControl";
import { PLANS } from "@/lib/plans";
import type { PlanId, VideoItem, WatchHistoryRecord } from "@/lib/types";

export default function WatchPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, subscription } = useApp();

  const [video, setVideo] = useState<VideoItem | null>(null);
  const [accessible, setAccessible] = useState(true);
  const [userPlan, setUserPlan] = useState<PlanId>("free");
  const [watchProgress, setWatchProgress] = useState<WatchHistoryRecord | null>(null);
  const [completionThreshold, setCompletionThreshold] = useState(90);
  const [upNext, setUpNext] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [theaterMode, setTheaterMode] = useState(false);

  const loadVideo = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/videos/${params.id}`, { cache: "no-store" });
      if (!res.ok) {
        setVideo(null);
        return;
      }
      const data = await res.json();
      setVideo(data.video);
      setAccessible(data.accessible);
      setUserPlan(data.userPlan || subscription?.planId || "free");
      setWatchProgress(data.watchProgress);
      setCompletionThreshold(data.completionThreshold || 90);
      setUpNext(data.upNext || []);
    } finally {
      setLoading(false);
    }
  }, [params?.id, subscription?.planId]);

  useEffect(() => {
    loadVideo();
  }, [loadVideo]);

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="aspect-video w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="p-8 text-center space-y-3">
        <h1 className="text-xl font-bold">Video not found</h1>
        <Link href="/" className="text-[#ff0033] font-semibold underline">
          Back to Home
        </Link>
      </div>
    );
  }

  const nextItem = upNext[0] || null;

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-6 py-4 space-y-6">
      {/* Theater Mode Full-Width Player */}
      {theaterMode && (
        <CustomVideoPlayer
          video={video}
          accessible={accessible}
          userPlan={userPlan}
          initialPositionSeconds={watchProgress?.lastPositionSeconds ?? 0}
          initialCompleted={watchProgress?.completed ?? false}
          completionThreshold={completionThreshold}
          nextVideo={nextItem}
          theaterMode={theaterMode}
          onToggleTheater={() => setTheaterMode((v) => !v)}
          onNextVideo={nextItem ? () => router.push(`/watch/${nextItem.id}`) : undefined}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        {/* Main Column */}
        <div className="min-w-0 space-y-4">
          {!theaterMode && (
            <CustomVideoPlayer
              video={video}
              accessible={accessible}
              userPlan={userPlan}
              initialPositionSeconds={watchProgress?.lastPositionSeconds ?? 0}
              initialCompleted={watchProgress?.completed ?? false}
              completionThreshold={completionThreshold}
              nextVideo={nextItem}
              theaterMode={theaterMode}
              onToggleTheater={() => setTheaterMode((v) => !v)}
              onNextVideo={nextItem ? () => router.push(`/watch/${nextItem.id}`) : undefined}
            />
          )}

          {/* Video Header & Metadata */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold leading-snug">
                {video.title}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 text-xs font-bold shrink-0">
                <Crown className="w-3.5 h-3.5" />
                {PLANS[video.requiredPlan].name} Tier · {video.maxQuality}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <img
                  src={video.channelAvatar}
                  alt={video.channelName}
                  className="w-10 h-10 rounded-full border border-zinc-300 dark:border-zinc-700"
                />
                <div>
                  <p className="font-bold text-sm">{video.channelName}</p>
                  <p className="text-xs text-zinc-500">{video.channelHandle}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> {video.viewsCount.toLocaleString("en-IN")} views
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />{" "}
                  {new Date(video.publishedAt).toLocaleDateString("en-IN", {
                    dateStyle: "medium",
                  })}
                </span>
                {watchProgress?.completed && (
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                  </span>
                )}
              </div>
            </div>

            {/* Description & Chapters */}
            <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 p-3.5 space-y-2 text-sm">
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {video.description}
              </p>
              {video.chapters.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                  <span className="font-bold text-zinc-500 mr-1">Chapters:</span>
                  {video.chapters.map((ch) => (
                    <span
                      key={ch.time}
                      className="px-2 py-0.5 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                    >
                      {Math.floor(ch.time / 60)}:
                      {String(ch.time % 60).padStart(2, "0")} · {ch.title}
                    </span>
                  ))}
                </div>
              )}
              {user && (
                <p className="text-[11px] text-zinc-500">
                  Signed in as <strong>{user.name}</strong> · Auto-complete threshold:{" "}
                  <strong>{completionThreshold}%</strong>
                </p>
              )}
            </div>

            {/* Controlled Download Widget (Instruction 2) */}
            <VideoDownloadControl video={video} />

            {/* Advanced Multilingual Comment Section (Instruction 1) */}
            <CommentSection videoId={video.id} />
          </div>
        </div>

        {/* Up Next Sidebar */}
        <aside className="space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm">
            <ListVideo className="w-4 h-4 text-[#ff0033]" />
            <span>Up Next</span>
          </div>
          <div className="space-y-3">
            {upNext.map((item) => (
              <Link
                key={item.id}
                href={`/watch/${item.id}`}
                className="flex gap-3 group rounded-xl p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
              >
                <div className="relative w-40 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-bold">
                    {Math.floor(item.durationSeconds / 60)}:
                    {String(item.durationSeconds % 60).padStart(2, "0")}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs leading-snug line-clamp-2 group-hover:text-[#ff0033]">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">{item.channelName}</p>
                  <p className="text-[11px] text-zinc-500">
                    {item.requiredPlan.toUpperCase()} · {item.maxQuality}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
