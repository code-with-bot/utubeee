"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Film, FolderPlus } from "lucide-react";
import type { PlanId, VideoQuality } from "@/lib/types";

export default function StudioPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Technology");
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [durationSeconds, setDurationSeconds] = useState(120);
  const [maxQuality, setMaxQuality] = useState<VideoQuality>("1080p");
  const [requiredPlan, setRequiredPlan] = useState<PlanId>("free");
  const [isPremiumCourse, setIsPremiumCourse] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          videoUrl,
          thumbnailUrl,
          durationSeconds,
          maxQuality,
          requiredPlan,
          isPremiumCourse,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || "Failed to register video.");
        return;
      }
      setMsg("Demo video added! Redirecting to watch...");
      router.push(`/watch/${data.video.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Film className="w-6 h-6 text-[#ff0033]" /> Demo Video Studio
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Add any hosted MP4/WebM URL or local path under{" "}
          <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
            /videos/your-file.mp4
          </code>{" "}
          (placed in{" "}
          <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
            public/videos/
          </code>
          ) to showcase your own demo videos immediately.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 bg-white dark:bg-zinc-900/50"
      >
        <div className="space-y-1">
          <label className="text-xs font-bold">Video Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. utubeee Full-Stack Internship Walkthrough"
            className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold">Video File Path or Direct MP4/WebM URL</label>
          <input
            type="text"
            required
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="/videos/demo-1.mp4 or https://.../video.mp4"
            className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold">Description</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe this demo video..."
            className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            >
              <option>Technology</option>
              <option>Courses</option>
              <option>Design</option>
              <option>Nature</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">Required Plan</label>
            <select
              value={requiredPlan}
              onChange={(e) => setRequiredPlan(e.target.value as PlanId)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            >
              <option value="free">Free</option>
              <option value="bronze">Bronze</option>
              <option value="silver">Silver</option>
              <option value="gold">Gold</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">Max Quality</label>
            <select
              value={maxQuality}
              onChange={(e) => setMaxQuality(e.target.value as VideoQuality)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            >
              <option>480p</option>
              <option>720p</option>
              <option>1080p</option>
              <option>1440p</option>
              <option>2160p</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div className="space-y-1">
            <label className="text-xs font-bold">Duration (seconds)</label>
            <input
              type="number"
              min={5}
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value))}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">Thumbnail URL (optional)</label>
            <input
              type="text"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              placeholder="Auto-generated if left blank"
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isPremiumCourse}
            onChange={(e) => setIsPremiumCourse(e.target.checked)}
          />
          <span>Mark as Exclusive Premium Course</span>
        </label>

        {msg && (
          <p className="text-xs font-semibold text-emerald-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {msg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#ff0033] text-white text-sm font-bold hover:bg-red-600 transition"
        >
          <FolderPlus className="w-4 h-4" />
          {saving ? "Saving..." : "Add Video to utubeee"}
        </button>
      </form>
    </div>
  );
}
