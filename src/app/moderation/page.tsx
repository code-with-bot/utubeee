"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, History, ShieldAlert, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type {
  CommentEditHistoryRecord,
  CommentReportRecord,
  ModerationLogRecord,
} from "@/lib/types";

interface ReportItem extends CommentReportRecord {
  commentContent: string;
  commentAuthorUsername: string;
  commentStatus: string;
  videoId: string;
  reporterUsername: string;
}

export default function ModerationPage() {
  const { user } = useApp();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<ModerationLogRecord[]>([]);
  const [editHistory, setEditHistory] = useState<CommentEditHistoryRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    const res = await fetch("/api/moderation", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports || []);
      setLogs(data.logs || []);
      setEditHistory(data.editHistory || []);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = async (
    reportId: string,
    decision: "approve_keep" | "remove_hide"
  ) => {
    setFeedback(null);
    const res = await fetch("/api/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, decision }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Action failed.");
      return;
    }
    setFeedback(
      decision === "approve_keep"
        ? "Report dismissed — comment restored to visible."
        : "Comment hidden by administrator moderation."
    );
    await loadQueue();
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-amber-500" />
            Comment Moderation &amp; Audit Records
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Reported comments are reviewed here instead of auto-deleting from dislikes. Complete moderation logs &amp; edit history are preserved.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-zinc-100 dark:bg-zinc-800">
          Role: {user?.role?.toUpperCase() || "GUEST"} ({user?.name || "Guest"})
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {/* Report Queue */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <h2 className="font-bold text-base">Reported Comments Queue ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No comments have been reported yet. Try reporting a comment on any video watch page!
          </p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold">
                      {r.reason}
                    </span>
                    <span className="text-zinc-500">
                      Author: <strong>@{r.commentAuthorUsername}</strong> · Reported by{" "}
                      <strong>@{r.reporterUsername}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 font-semibold">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium">&ldquo;{r.commentContent}&rdquo;</p>
                  {r.details && (
                    <p className="text-xs text-zinc-500">Notes: {r.details}</p>
                  )}
                  {r.videoId && (
                    <Link
                      href={`/watch/${r.videoId}`}
                      className="text-xs text-blue-500 hover:underline inline-block"
                    >
                      Open Video Thread →
                    </Link>
                  )}
                </div>

                {r.status === "pending" && user?.role === "admin" && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDecision(r.id, "approve_keep")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold"
                    >
                      <Check className="w-3.5 h-3.5" /> Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(r.id, "remove_hide")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Moderation Audit Logs & Comment Edit History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <h2 className="font-bold text-base">Automated &amp; Admin Moderation Logs</h2>
          {logs.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No moderation events recorded yet (spam, profanity, CAPTCHA, and reports appear here).
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="text-xs p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-bold text-[#ff0033]">{l.action}</span>
                    <span className="text-zinc-500">
                      {new Date(l.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="font-medium">{l.reason}</p>
                  <p className="text-zinc-500">{l.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <History className="w-4 h-4" /> Complete Comment Edit History
          </h2>
          {editHistory.length === 0 ? (
            <p className="text-xs text-zinc-500">No comment edits yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {editHistory.map((e) => (
                <div
                  key={e.id}
                  className="text-xs p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1"
                >
                  <div className="flex justify-between text-zinc-500">
                    <span>Comment: {e.commentId}</span>
                    <span>{new Date(e.editedAt).toLocaleString("en-IN")}</span>
                  </div>
                  <p className="line-through text-zinc-500">{e.previousContent}</p>
                  <p className="font-medium">{e.newContent}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
