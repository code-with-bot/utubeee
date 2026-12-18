"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Crown, Download, PlusSquare, Sparkles, Video } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { VideoCard, type VideoWithMeta } from "@/components/VideoCard";
import { PLANS } from "@/lib/plans";

const CATEGORIES = ["All", "Technology", "Courses", "Design", "Nature", "Premium Courses"];

function HomeContent() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "All";
  const searchQuery = searchParams.get("q") || "";

  const { user, subscription, quota, ist, theme } = useApp();
  const [category, setCategory] = useState(initialCategory);
  const [videos, setVideos] = useState<VideoWithMeta[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (category && category !== "All") qs.set("category", category);
      if (searchQuery) qs.set("q", searchQuery);
      const res = await fetch(`/api/videos?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setVideos(data.videos || []);
      }
    } finally {
      setLoading(false);
    }
  }, [category, searchQuery]);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  const plan = PLANS[subscription?.planId || "free"];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      {/* Compact Welcome & Live Status Banner */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-r from-zinc-50 via-white to-zinc-50 dark:from-zinc-900 dark:via-[#141418] dark:to-zinc-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ff0033]/15 text-[#ff0033] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" /> utubeee
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Signed in as <strong className="text-zinc-900 dark:text-white">{user?.name || "Guest"}</strong>
              {ist ? ` · ${ist.formattedTime} (${theme} theme)` : ""}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
            Stream Videos, Learn Premium Courses &amp; Meet Live
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Active Plan: <strong>{plan.name}</strong> · Max Quality:{" "}
            <strong>{plan.maxQuality}</strong> · Downloads today:{" "}
            <strong>
              {quota
                ? quota.dailyRemaining === -1
                  ? "Unlimited"
                  : `${quota.dailyRemaining}/${quota.dailyLimit} remaining`
                : "1/1"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/subscriptions"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#ff0033] hover:bg-red-600 text-white text-xs font-bold transition"
          >
            <Crown className="w-3.5 h-3.5" /> INR Plans
          </Link>
          <Link
            href="/meet"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold transition"
          >
            <Video className="w-3.5 h-3.5 text-[#ff0033]" /> Start Video Call
          </Link>
          <Link
            href="/downloads"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" /> Downloads
          </Link>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold transition"
          >
            <PlusSquare className="w-3.5 h-3.5" /> Add Demo Video
          </Link>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              category === cat
                ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                : "bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            }`}
          >
            {cat}
          </button>
        ))}
        {searchQuery && (
          <span className="ml-2 text-xs text-zinc-500">
            Showing results for &ldquo;{searchQuery}&rdquo;
          </span>
        )}
      </div>

      {/* Responsive Video Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="space-y-3 animate-pulse">
              <div className="aspect-video rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-2">
          <p className="font-bold">No matching videos found</p>
          <p className="text-xs text-zinc-500">
            Try another category or add your own demo video in Demo Video Studio.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-7">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-500">Loading utubeee feed...</div>}>
      <HomeContent />
    </Suspense>
  );
}
