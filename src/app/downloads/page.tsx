"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crown,
  Download,
  HardDrive,
  Laptop,
  Trash2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type { DownloadQuotaSummary } from "@/lib/repos/downloads-repo";
import { PLANS } from "@/lib/plans";
import type { DownloadRecord, RegisteredDevice } from "@/lib/types";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DownloadsPage() {
  const { refreshSession } = useApp();
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [quota, setQuota] = useState<DownloadQuotaSummary | null>(null);
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDownloads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/downloads", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDownloads(data.downloads || []);
        setQuota(data.quota || null);
        setDevices(data.registeredDevices || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDownloads();
  }, [loadDownloads]);

  const removeDevice = async (deviceId: string) => {
    const res = await fetch(
      `/api/downloads/devices?deviceId=${encodeURIComponent(deviceId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await Promise.all([loadDownloads(), refreshSession()]);
    }
  };

  const plan = PLANS[quota?.planId || "free"];

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Download className="w-6 h-6 text-[#ff0033]" /> Downloads &amp; Quota Audit
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Track offline downloads, remaining daily/monthly quotas (auto-resets at 12:00 AM IST), and registered devices.
          </p>
        </div>
        <Link
          href="/subscriptions"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ff0033] text-white text-xs font-bold"
        >
          <Crown className="w-3.5 h-3.5" /> Upgrade Quota
        </Link>
      </div>

      {/* Quota Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50 dark:bg-zinc-900/50">
          <p className="text-xs font-bold text-zinc-500 uppercase">Active Plan Quota</p>
          <p className="text-xl font-extrabold mt-1">{plan.name}</p>
          <p className="text-xs text-zinc-500 mt-1">
            Daily Limit: {quota?.dailyLimit === -1 ? "Unlimited" : `${quota?.dailyLimit ?? 1} / day`}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50 dark:bg-zinc-900/50">
          <p className="text-xs font-bold text-zinc-500 uppercase">
            Remaining Today ({quota?.dateKey})
          </p>
          <p className="text-xl font-extrabold mt-1 text-emerald-500">
            {quota?.dailyRemaining === -1
              ? "Unlimited"
              : `${quota?.dailyRemaining ?? 1} left`}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Used today: {quota?.dailyUsed ?? 0} · Month used: {quota?.monthlyUsed ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50 dark:bg-zinc-900/50">
          <p className="text-xs font-bold text-zinc-500 uppercase">Registered Devices</p>
          <p className="text-xl font-extrabold mt-1">
            {devices.length} / {plan.maxRegisteredDevices}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Duplicate same-day downloads don&apos;t double-charge quota.
          </p>
        </div>
      </div>

      {/* Registered Devices List */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Laptop className="w-4 h-4" /> Registered Download Devices
        </h2>
        {devices.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No devices registered yet. Your device registers automatically on your first download.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {devices.map((dev) => (
              <div
                key={dev.deviceId}
                className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              >
                <div>
                  <p className="font-bold">{dev.label}</p>
                  <p className="text-zinc-500">
                    {dev.deviceType} · ID: {dev.deviceId}
                  </p>
                  <p className="text-zinc-500">
                    Last used: {new Date(dev.lastUsedAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeDevice(dev.deviceId)}
                  className="p-2 rounded-lg hover:bg-red-500/10 text-red-500"
                  title="Unregister device"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Complete Download Audit History */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#ff0033]" /> Download History &amp; Audit Records ({downloads.length})
        </h2>

        {loading ? (
          <p className="text-xs text-zinc-500">Loading downloads...</p>
        ) : downloads.length === 0 ? (
          <div className="text-center py-8 space-y-2">
            <p className="text-sm font-semibold">No downloads yet</p>
            <p className="text-xs text-zinc-500">
              Open any accessible video and click Download Video to test daily quota enforcement and audit logging.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {downloads.map((d) => (
              <div
                key={d.id}
                className="flex flex-col sm:flex-row gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
              >
                <Link href={`/watch/${d.videoId}`} className="w-full sm:w-40 aspect-video rounded-lg overflow-hidden shrink-0 bg-black">
                  <img
                    src={d.thumbnailUrl}
                    alt={d.videoTitle}
                    className="w-full h-full object-cover"
                  />
                </Link>
                <div className="flex-1 min-w-0 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/watch/${d.videoId}`}
                      className="font-bold text-sm hover:text-[#ff0033] truncate"
                    >
                      {d.videoTitle}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        d.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : d.status === "interrupted" || d.status === "failed"
                            ? "bg-red-500/15 text-red-500"
                            : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      {d.status === "completed" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {d.status}
                    </span>
                  </div>

                  <p className="text-zinc-500">
                    Downloaded: {new Date(d.downloadTimestamp).toLocaleString("en-IN")} · Size:{" "}
                    <strong>{formatBytes(d.fileSizeBytes)}</strong> · Quality:{" "}
                    <strong>{d.quality}</strong> · Plan:{" "}
                    <strong className="uppercase">{d.subscriptionPlan}</strong>
                  </p>
                  <p className="text-zinc-500">
                    Audit: IP <code>{d.ipAddress}</code> · {d.deviceType} · {d.browser} · {d.os} · Quota Counted:{" "}
                    <strong>{d.quotaCounted ? "Yes" : "No (Exempt/Refunded)"}</strong>
                  </p>
                  {d.failureReason && (
                    <p className="text-amber-500 font-medium">{d.failureReason}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
