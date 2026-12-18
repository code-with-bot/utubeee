"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Crown, Download, Loader2 } from "lucide-react";
import { useApp } from "./AppProvider";
import { canPlanAccessQuality, PLANS } from "@/lib/plans";
import type { PlanId, VideoItem, VideoQuality } from "@/lib/types";

const QUALITIES: VideoQuality[] = ["480p", "720p", "1080p", "1440p", "2160p"];

function getClientDeviceId(): string {
  if (typeof window === "undefined") return "server-device";
  const key = "utubeee_device_id";
  let val = localStorage.getItem(key);
  if (!val) {
    val = `dev_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(key, val);
  }
  return val;
}

export function VideoDownloadControl({ video }: { video: VideoItem }) {
  const { subscription, quota, refreshSession } = useApp();
  const planId: PlanId = subscription?.planId || "free";
  const plan = PLANS[planId];

  const [quality, setQuality] = useState<VideoQuality>("480p");
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err" | "info";
    text: string;
  } | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async (simulateInterrupt = false) => {
    setDownloading(true);
    setStatusMsg(null);
    const idempotencyKey = `dl_${video.id}_${quality}_${Math.floor(Date.now() / 4000)}`;

    try {
      const reqRes = await fetch("/api/downloads/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: video.id,
          quality,
          deviceId: getClientDeviceId(),
          idempotencyKey,
        }),
      });
      const data = await reqRes.json();
      if (!reqRes.ok) {
        setStatusMsg({ type: "err", text: data.error || "Download blocked." });
        return;
      }

      const downloadId: string = data.download.id;

      // Mark downloading
      await fetch(`/api/downloads/${downloadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "downloading" }),
      });

      if (simulateInterrupt) {
        await fetch(`/api/downloads/${downloadId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "interrupted",
            failureReason: "Simulated network interruption — quota slot refunded",
          }),
        });
        setStatusMsg({
          type: "info",
          text: "Simulated network interruption logged. Your download quota was safely refunded!",
        });
        await refreshSession();
        return;
      }

      // Trigger real download stream
      const link = document.createElement("a");
      link.href = data.streamUrl;
      link.download = `${video.title.replace(/[^a-zA-Z0-9_-]+/g, "_")}_${quality}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      await fetch(`/api/downloads/${downloadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      });

      setStatusMsg({
        type: "ok",
        text: data.reusedWithoutQuota
          ? "Re-downloaded today (same video/quality) without using another quota slot!"
          : `Download started & logged! Remaining today: ${
              data.quota.dailyRemaining === -1 ? "Unlimited" : data.quota.dailyRemaining
            }`,
      });
      await refreshSession();
    } catch {
      setStatusMsg({
        type: "err",
        text: "Unexpected error requesting download.",
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-sm">Offline Download</span>
          <span className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 font-semibold">
            {plan.name} Quota:{" "}
            {quota
              ? quota.dailyRemaining === -1
                ? "Unlimited"
                : `${quota.dailyRemaining}/${quota.dailyLimit} left today`
              : "1/1 today"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as VideoQuality)}
            className="px-2.5 py-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold outline-none"
          >
            {QUALITIES.map((q) => (
              <option
                key={q}
                value={q}
                disabled={!canPlanAccessQuality(planId, q)}
              >
                {q} {!canPlanAccessQuality(planId, q) ? "(Upgrade)" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={downloading}
            onClick={() => handleDownload(false)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 transition"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Download Video
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => handleDownload(true)}
            title="Test interrupted download edge case"
            className="px-2.5 py-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            Simulate Interrupt
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`text-xs px-3 py-2 rounded-xl flex items-center justify-between gap-2 ${
            statusMsg.type === "err"
              ? "bg-red-500/10 text-red-500 border border-red-500/30"
              : statusMsg.type === "info"
                ? "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/30"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {statusMsg.type === "err" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            {statusMsg.text}
          </span>
          {statusMsg.type === "err" && (
            <Link
              href="/subscriptions"
              className="inline-flex items-center gap-1 font-bold underline shrink-0"
            >
              <Crown className="w-3.5 h-3.5" /> Upgrade
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
