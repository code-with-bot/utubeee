"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  Plus,
  ShieldCheck,
  Users,
  Video,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";

interface PublicRoom {
  id: string;
  title: string;
  maxParticipants: number;
  isLocked: boolean;
  e2eeEnabled: boolean;
  hasPasscode: boolean;
  createdAt: string;
}

export default function MeetLobbyPage() {
  const router = useRouter();
  const { user } = useApp();

  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [title, setTitle] = useState("utubeee Creator & Tech Call");
  const [passcode, setPasscode] = useState("");
  const [maxParticipants, setMaxParticipants] = useState(8);
  const [e2eeEnabled, setE2eeEnabled] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);

  const loadRooms = useCallback(async () => {
    const res = await fetch("/api/meet/rooms", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms || []);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/meet/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, passcode, maxParticipants, e2eeEnabled }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(data.meetingUrl);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode
      .trim()
      .replace(/^https?:\/\/[^/]+\/meet\//i, "")
      .replace(/^\/meet\//i, "");
    if (cleaned) {
      router.push(`/meet/${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
          <Video className="w-7 h-7 text-[#ff0033]" />
          utubeee Meet — Real-Time WebRTC Video Calling
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Create or join encrypted 1-to-1 and group video calls with screen sharing, in-call chat &amp; file sharing, host moderation, camera switching, noise suppression, and host-only recording.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Create Meeting Card */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4"
        >
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#ff0033]" /> Create New Meeting
          </h2>

          <div className="space-y-1">
            <label className="text-xs font-bold">Meeting Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold">Optional Passcode</label>
              <input
                type="text"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Leave blank for open link"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold">Max Participants</label>
              <input
                type="number"
                min={2}
                max={20}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={e2eeEnabled}
              onChange={(e) => setE2eeEnabled(e.target.checked)}
            />
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Enable DTLS-SRTP + E2EE Stream Encryption where supported</span>
          </label>

          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-full bg-[#ff0033] hover:bg-red-600 text-white text-sm font-bold transition"
          >
            {creating
              ? "Creating Room..."
              : `Start Instant Call as ${user?.name || "Ashok"}`}
          </button>
        </form>

        {/* Join by Room ID or Link */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-5 flex flex-col justify-between">
          <form onSubmit={handleJoin} className="space-y-4">
            <h2 className="font-bold text-lg flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-500" /> Join via Room ID or Link
            </h2>
            <p className="text-xs text-zinc-500">
              Open a second browser tab or another device with the same Room ID to test live peer-to-peer WebRTC audio, video, screen share, chat, and moderation!
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="e.g. utb-demo-2026"
                className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black text-sm font-bold inline-flex items-center gap-1.5"
              >
                Join <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
            <p className="text-xs font-bold uppercase text-zinc-500">
              Active Rooms ({rooms.length})
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {rooms.map((rm) => (
                <Link
                  key={rm.id}
                  href={`/meet/${rm.id}`}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-[#ff0033] text-xs transition"
                >
                  <div>
                    <p className="font-bold flex items-center gap-1.5">
                      {rm.title}
                      {rm.hasPasscode && <Lock className="w-3 h-3 text-amber-500" />}
                    </p>
                    <p className="text-zinc-500">
                      Room ID: <code>{rm.id}</code> · Max {rm.maxParticipants}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#ff0033]/10 text-[#ff0033] font-bold">
                    Enter
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
