"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Copy,
  Download,
  FileUp,
  Hand,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Paperclip,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  Shield,
  ShieldCheck,
  Smile,
  SwitchCamera,
  Unlock,
  UserCheck,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Wifi,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type {
  MeetMessageRecord,
  MeetParticipantRecord,
  MeetRoomRecord,
  MeetSignalRecord,
} from "@/lib/types";

const QUICK_EMOJIS = ["👍", "👏", "🔥", "🎉", "😂", "❤️", "🙌", "💡"];

function buildRtcConfig(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  if (process.env.NEXT_PUBLIC_TURN_URL) {
    iceServers.push({
      urls: process.env.NEXT_PUBLIC_TURN_URL,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return { iceServers };
}

function formatCallDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function RemoteVideoTile({
  participant,
  stream,
  canModerate,
  isPrimaryHost,
  onMutePeer,
  onKickPeer,
  onToggleCohost,
}: {
  participant: MeetParticipantRecord;
  stream: MediaStream | undefined;
  canModerate: boolean;
  isPrimaryHost: boolean;
  onMutePeer: (peerId: string) => void;
  onKickPeer: (peerId: string) => void;
  onToggleCohost: (peerId: string, makeCohost: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream]);

  // Voice Activity Detection on remote stream
  useEffect(() => {
    if (!stream || participant.isMuted || stream.getAudioTracks().length === 0) {
      setSpeaking(false);
      return;
    }
    let raf = 0;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setSpeaking(avg > 14);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      // ignore AudioContext restriction
    }
    return () => {
      cancelAnimationFrame(raf);
      ctx?.close().catch(() => {});
    };
  }, [participant.isMuted, stream]);

  return (
    <div
      className={`relative aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 transition ${
        speaking
          ? "border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.35)]"
          : "border-zinc-800"
      }`}
    >
      {stream && !participant.isCameraOff ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-white">
          <div className="w-16 h-16 rounded-full bg-[#ff0033]/20 border border-[#ff0033]/50 flex items-center justify-center text-xl font-extrabold">
            {participant.displayName.slice(0, 2).toUpperCase()}
          </div>
          <p className="text-xs text-zinc-400 mt-2">
            {participant.isCameraOff ? "Camera Off" : "Connecting media..."}
          </p>
        </div>
      )}

      {/* Top Badges: Hand Raised & Connection Quality */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {participant.isHandRaised && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-black text-[11px] font-bold">
              <Hand className="w-3 h-3" /> Raised Hand
            </span>
          )}
          {participant.isScreenSharing && (
            <span className="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">
              Sharing Screen
            </span>
          )}
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold ${
            participant.connectionQuality === "excellent"
              ? "text-emerald-400"
              : participant.connectionQuality === "good"
                ? "text-amber-400"
                : "text-red-400"
          }`}
        >
          <Wifi className="w-3 h-3" /> {participant.connectionQuality}
        </span>
      </div>

      {/* Bottom Name & Host Quick Actions */}
      <div className="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-between gap-2 text-white text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          {participant.isMuted ? (
            <MicOff className="w-3.5 h-3.5 text-red-400 shrink-0" />
          ) : (
            <Mic
              className={`w-3.5 h-3.5 shrink-0 ${
                speaking ? "text-emerald-400" : "text-white"
              }`}
            />
          )}
          <span className="font-bold truncate">{participant.displayName}</span>
          {participant.role !== "participant" && (
            <span className="px-1.5 py-0.5 rounded bg-[#ff0033] text-[9px] font-bold uppercase">
              {participant.role}
            </span>
          )}
        </div>

        {canModerate && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onMutePeer(participant.peerId)}
              title="Mute participant"
              className="p-1 rounded bg-black/60 hover:bg-zinc-800"
            >
              <MicOff className="w-3 h-3" />
            </button>
            {isPrimaryHost && (
              <button
                type="button"
                onClick={() =>
                  onToggleCohost(
                    participant.peerId,
                    participant.role !== "cohost"
                  )
                }
                title="Toggle Co-Host"
                className="p-1 rounded bg-black/60 hover:bg-zinc-800"
              >
                <UserCheck className="w-3 h-3 text-blue-400" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onKickPeer(participant.peerId)}
              title="Remove participant"
              className="p-1 rounded bg-black/60 hover:bg-red-600"
            >
              <UserMinus className="w-3 h-3 text-red-400" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MeetRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const { user } = useApp();
  const roomId = params?.roomId || "";

  // Persistent peer ID across browser refreshes within same tab session
  const [peerId] = useState<string>(() => {
    if (typeof window === "undefined") return `peer_${Math.random().toString(36).slice(2, 10)}`;
    const key = `utubeee_peer_${roomId}`;
    let existing = sessionStorage.getItem(key);
    if (!existing) {
      existing = `peer_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, existing);
    }
    return existing;
  });

  const [displayName, setDisplayName] = useState(user?.name || "Ashok");
  const [passcode, setPasscode] = useState("");
  const [joined, setJoined] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [room, setRoom] = useState<
    (Omit<MeetRoomRecord, "passcode"> & { hasPasscode: boolean }) | null
  >(null);
  const [participants, setParticipants] = useState<MeetParticipantRecord[]>([]);
  const [selfParticipant, setSelfParticipant] =
    useState<MeetParticipantRecord | null>(null);
  const [messages, setMessages] = useState<MeetMessageRecord[]>([]);

  // Local media & controls
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const [remoteStreamsVersion, setRemoteStreamsVersion] = useState(0);

  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [lowBandwidthMode, setLowBandwidthMode] = useState(false);
  const [e2eePassphrase, setE2eePassphrase] = useState("utubeee-e2ee-key");
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [connectionQuality, setConnectionQuality] =
    useState<"excellent" | "good" | "poor">("excellent");

  // Device lists for hot-switching
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState("");
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState("");

  // Side panels & call duration
  const [sideTab, setSideTab] = useState<"chat" | "participants" | "settings" | null>(
    "chat"
  );
  const [chatText, setChatText] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  // Host-only local recording
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [isRecordingLocal, setIsRecordingLocal] = useState(false);
  const [recordings, setRecordings] = useState<
    Array<{ id: string; url: string; createdAt: string; sizeMb: string }>
  >([]);

  const lastSignalTimeRef = useRef<string>(new Date(Date.now() - 10000).toISOString());
  const seenSignalIdsRef = useRef<Set<string>>(new Set());
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (user?.name) setDisplayName(user.name);
  }, [user?.name]);

  // Call duration timer
  useEffect(() => {
    if (!joined) return;
    const t = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [joined]);

  // Acquire camera + microphone gracefully (handles permission denial cleanly)
  const acquireLocalMedia = useCallback(
    async (opts?: {
      facing?: "user" | "environment";
      videoDeviceId?: string;
      audioDeviceId?: string;
      noiseSupp?: boolean;
    }) => {
      setPermissionNotice(null);
      try {
        const videoConstraint: MediaTrackConstraints | boolean = opts?.videoDeviceId
          ? {
              deviceId: { exact: opts.videoDeviceId },
              width: lowBandwidthMode ? { ideal: 480 } : { ideal: 1280 },
            }
          : {
              facingMode: opts?.facing || facingMode,
              width: lowBandwidthMode ? { ideal: 480 } : { ideal: 1280 },
            };
        const audioConstraint: MediaTrackConstraints = {
          ...(opts?.audioDeviceId ? { deviceId: { exact: opts.audioDeviceId } } : {}),
          noiseSuppression: opts?.noiseSupp ?? noiseSuppression,
          echoCancellation: true,
          autoGainControl: true,
        };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: audioConstraint,
        });

        // Stop older stream tracks cleanly
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = stream;

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // Replace tracks on all active peer connections without dropping call!
        const newVideoTrack = stream.getVideoTracks()[0];
        const newAudioTrack = stream.getAudioTracks()[0];
        if (newVideoTrack) newVideoTrack.enabled = !isCameraOff;
        if (newAudioTrack) newAudioTrack.enabled = !isMuted;

        for (const pc of peerConnectionsRef.current.values()) {
          for (const sender of pc.getSenders()) {
            if (sender.track?.kind === "video" && newVideoTrack && !isScreenSharing) {
              await sender.replaceTrack(newVideoTrack);
            }
            if (sender.track?.kind === "audio" && newAudioTrack) {
              await sender.replaceTrack(newAudioTrack);
            }
          }
        }

        const devs = await navigator.mediaDevices.enumerateDevices();
        setVideoDevices(devs.filter((d) => d.kind === "videoinput"));
        setAudioDevices(devs.filter((d) => d.kind === "audioinput"));
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Camera or Microphone access denied";
        setPermissionNotice(
          `Joined in listen/view-only mode (${msg}). Grant permissions and click Retry Devices anytime.`
        );
        setIsCameraOff(true);
        setIsMuted(true);
      }
    },
    [facingMode, isCameraOff, isMuted, isScreenSharing, lowBandwidthMode, noiseSuppression]
  );

  // Local Voice Activity Detection
  useEffect(() => {
    const stream = localStreamRef.current;
    if (!joined || !stream || isMuted || stream.getAudioTracks().length === 0) {
      setLocalSpeaking(false);
      return;
    }
    let raf = 0;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setLocalSpeaking(avg > 14);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      // ignore
    }
    return () => {
      cancelAnimationFrame(raf);
      ctx?.close().catch(() => {});
    };
  }, [joined, isMuted]);

  const sendSignal = useCallback(
    async (
      toPeerId: string,
      signalType: MeetSignalRecord["signalType"],
      payload: Record<string, unknown>
    ) => {
      broadcastRef.current?.postMessage({
        roomId,
        fromPeerId: peerId,
        toPeerId,
        signalType,
        payload,
      });
      await fetch(`/api/meet/${roomId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "signal",
          peerId,
          toPeerId,
          signalType,
          payload,
        }),
      });
    },
    [peerId, roomId]
  );

  const createPeerConnection = useCallback(
    (remotePeerId: string, initiateOffer: boolean) => {
      if (peerConnectionsRef.current.has(remotePeerId)) {
        return peerConnectionsRef.current.get(remotePeerId)!;
      }

      const pc = new RTCPeerConnection(buildRtcConfig());
      peerConnectionsRef.current.set(remotePeerId, pc);

      // Add active local audio & video/screen tracks
      const activeVideoTrack =
        screenStreamRef.current?.getVideoTracks()[0] ||
        localStreamRef.current?.getVideoTracks()[0];
      const activeAudioTrack = localStreamRef.current?.getAudioTracks()[0];

      if (activeAudioTrack) {
        pc.addTrack(activeAudioTrack, localStreamRef.current!);
      }
      if (activeVideoTrack) {
        const srcStream = screenStreamRef.current || localStreamRef.current!;
        pc.addTrack(activeVideoTrack, srcStream);
      }

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        remoteStreamsRef.current.set(remotePeerId, stream);
        setRemoteStreamsVersion((v) => v + 1);
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendSignal(remotePeerId, "ice", {
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      // Automatic reconnection after network interruption
      pc.oniceconnectionstatechange = async () => {
        if (
          pc.iceConnectionState === "disconnected" ||
          pc.iceConnectionState === "failed"
        ) {
          setConnectionQuality("poor");
          if (initiateOffer) {
            try {
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              await sendSignal(remotePeerId, "offer", { sdp: offer });
            } catch {
              // retry on next heartbeat
            }
          }
        } else if (pc.iceConnectionState === "connected") {
          setConnectionQuality("excellent");
        }
      };

      if (initiateOffer) {
        pc.createOffer()
          .then(async (offer) => {
            await pc.setLocalDescription(offer);
            await sendSignal(remotePeerId, "offer", { sdp: offer });
          })
          .catch(() => {});
      }

      return pc;
    },
    [sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (sig: {
      id?: string;
      fromPeerId: string;
      toPeerId: string;
      signalType: string;
      payload: Record<string, unknown>;
    }) => {
      if (sig.fromPeerId === peerId) return;
      if (sig.toPeerId !== peerId && sig.toPeerId !== "*") return;
      if (sig.id) {
        if (seenSignalIdsRef.current.has(sig.id)) return;
        seenSignalIdsRef.current.add(sig.id);
      }

      if (sig.signalType === "mute_cmd") {
        const except = sig.payload.exceptPeerId as string | undefined;
        if (except === peerId) return;
        const audioTrack = localStreamRef.current?.getAudioTracks()[0];
        if (audioTrack) audioTrack.enabled = false;
        setIsMuted(true);
        return;
      }

      const pc = createPeerConnection(sig.fromPeerId, false);
      try {
        if (sig.signalType === "offer" && sig.payload.sdp) {
          await pc.setRemoteDescription(
            new RTCSessionDescription(sig.payload.sdp as RTCSessionDescriptionInit)
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(sig.fromPeerId, "answer", { sdp: answer });
        } else if (sig.signalType === "answer" && sig.payload.sdp) {
          if (pc.signalingState !== "stable") {
            await pc.setRemoteDescription(
              new RTCSessionDescription(sig.payload.sdp as RTCSessionDescriptionInit)
            );
          }
        } else if (sig.signalType === "ice" && sig.payload.candidate) {
          await pc.addIceCandidate(
            new RTCIceCandidate(sig.payload.candidate as RTCIceCandidateInit)
          );
        }
      } catch {
        // ignore transient signaling race
      }
    },
    [createPeerConnection, peerId, sendSignal]
  );

  // Join meeting handler
  const handleJoinMeeting = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setJoinError(null);

    await acquireLocalMedia();

    const res = await fetch(`/api/meet/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "join",
        peerId,
        displayName,
        passcode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setJoinError(data.error || "Unable to join meeting.");
      return;
    }
    setRoom(data.room);
    setSelfParticipant(data.participant);
    setJoined(true);
  };

  // Initial room preview fetch
  useEffect(() => {
    if (!roomId) return;
    fetch(`/api/meet/${roomId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.room) setRoom(d.room);
      })
      .catch(() => {});
  }, [roomId]);

  // Same-browser instant BroadcastChannel relay + server polling loop
  useEffect(() => {
    if (!joined) return;
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(`utubeee-meet-${roomId}`);
      broadcastRef.current = ch;
      ch.onmessage = (ev) => {
        if (ev.data) handleIncomingSignal(ev.data);
      };
    }

    const poll = async () => {
      try {
        const res = await fetch(`/api/meet/${roomId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "heartbeat",
            peerId,
            since: lastSignalTimeRef.current,
            statusUpdates: {
              isMuted,
              isCameraOff,
              isHandRaised,
              isScreenSharing,
              connectionQuality,
            },
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.serverTime) lastSignalTimeRef.current = data.serverTime;

        if (data.room) setRoom(data.room);
        if (data.room?.endedAt) {
          setJoinError("Meeting was ended by the host.");
          setJoined(false);
          return;
        }
        if (data.selfParticipant?.kicked) {
          setJoinError("You were removed from the meeting by the host.");
          setJoined(false);
          return;
        }
        if (data.selfParticipant) setSelfParticipant(data.selfParticipant);
        if (data.messages) setMessages(data.messages);

        const nextParts = (data.participants || []) as MeetParticipantRecord[];
        setParticipants(nextParts);

        // Initiate WebRTC offer deterministically (lexicographically smaller peerId initiates)
        for (const p of nextParts) {
          if (p.peerId !== peerId && !peerConnectionsRef.current.has(p.peerId)) {
            const shouldInitiate = peerId < p.peerId;
            createPeerConnection(p.peerId, shouldInitiate);
          }
        }
        // Clean up disconnected peers
        const activeIds = new Set(nextParts.map((p) => p.peerId));
        for (const [id, pc] of peerConnectionsRef.current.entries()) {
          if (!activeIds.has(id)) {
            pc.close();
            peerConnectionsRef.current.delete(id);
            remoteStreamsRef.current.delete(id);
            setRemoteStreamsVersion((v) => v + 1);
          }
        }

        for (const sig of (data.signals || []) as MeetSignalRecord[]) {
          await handleIncomingSignal(sig);
        }

        // Measure RTT stats for live connection quality indicator
        const firstPc = peerConnectionsRef.current.values().next().value as
          | RTCPeerConnection
          | undefined;
        if (firstPc) {
          const stats = await firstPc.getStats();
          stats.forEach((report) => {
            if (report.type === "candidate-pair" && report.state === "succeeded") {
              const rttMs = (report.currentRoundTripTime ?? 0.05) * 1000;
              setConnectionQuality(
                rttMs < 150 ? "excellent" : rttMs < 400 ? "good" : "poor"
              );
            }
          });
        }
      } catch {
        // tolerate transient network hiccup
      }
    };

    poll();
    const interval = setInterval(poll, 1000);
    return () => {
      clearInterval(interval);
      broadcastRef.current?.close();
      broadcastRef.current = null;
    };
  }, [
    connectionQuality,
    createPeerConnection,
    handleIncomingSignal,
    isCameraOff,
    isHandRaised,
    isMuted,
    isScreenSharing,
    joined,
    peerId,
    roomId,
  ]);

  // Leave cleanup on unmount / tab close
  useEffect(() => {
    if (!joined) return;
    const onUnload = () => {
      navigator.sendBeacon?.(
        `/api/meet/${roomId}`,
        new Blob([JSON.stringify({ action: "leave", peerId })], {
          type: "application/json",
        })
      );
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [joined, peerId, roomId]);

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    const nextMuted = !isMuted;
    if (track) track.enabled = !nextMuted;
    setIsMuted(nextMuted);
  };

  const toggleCamera = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    const nextOff = !isCameraOff;
    if (track) track.enabled = !nextOff;
    setIsCameraOff(nextOff);
  };

  const switchFrontRearCamera = async () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    await acquireLocalMedia({ facing: nextFacing });
  };

  const toggleScreenShare = async () => {
    if (room && !room.allowScreenShare && selfParticipant?.role === "participant") {
      return;
    }
    if (!isScreenSharing) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        screenStreamRef.current = displayStream;
        const screenTrack = displayStream.getVideoTracks()[0];
        if (localVideoRef.current) localVideoRef.current.srcObject = displayStream;
        for (const pc of peerConnectionsRef.current.values()) {
          for (const sender of pc.getSenders()) {
            if (sender.track?.kind === "video") {
              await sender.replaceTrack(screenTrack);
            }
          }
        }
        screenTrack.onended = () => {
          stopScreenShare();
        };
        setIsScreenSharing(true);
      } catch {
        // cancelled share dialog
      }
    } else {
      await stopScreenShare();
    }
  };

  const stopScreenShare = async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setIsScreenSharing(false);
    const camTrack = localStreamRef.current?.getVideoTracks()[0];
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (camTrack) {
      for (const pc of peerConnectionsRef.current.values()) {
        for (const sender of pc.getSenders()) {
          if (sender.track?.kind === "video") {
            await sender.replaceTrack(camTrack);
          }
        }
      }
    }
  };

  // Low-bandwidth network bitrate adaptation
  const toggleLowBandwidth = async () => {
    const next = !lowBandwidthMode;
    setLowBandwidthMode(next);
    const maxBitrate = next ? 200_000 : 1_500_000;
    for (const pc of peerConnectionsRef.current.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === "video") {
          const p = sender.getParameters();
          if (!p.encodings || p.encodings.length === 0) p.encodings = [{}];
          p.encodings[0].maxBitrate = maxBitrate;
          await sender.setParameters(p).catch(() => {});
        }
      }
    }
  };

  // Host-only Call Recording via MediaRecorder
  const toggleCallRecording = async () => {
    if (selfParticipant?.role !== "host") return;
    if (!isRecordingLocal) {
      const stream = screenStreamRef.current || localStreamRef.current;
      if (!stream || typeof MediaRecorder === "undefined") {
        setPermissionNotice("Recording requires active media stream.");
        return;
      }
      recordedChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        setRecordings((prev) => [
          {
            id: `rec_${Date.now()}`,
            url,
            createdAt: new Date().toLocaleTimeString("en-IN"),
            sizeMb: `${(blob.size / (1024 * 1024)).toFixed(2)} MB`,
          },
          ...prev,
        ]);
      };
      rec.start(1000);
      recorderRef.current = rec;
      setIsRecordingLocal(true);
      await runModeration("toggle_recording", undefined, true);
    } else {
      recorderRef.current?.stop();
      setIsRecordingLocal(false);
      await runModeration("toggle_recording", undefined, false);
    }
  };

  const runModeration = async (
    modAction:
      | "mute_peer"
      | "mute_all"
      | "kick_peer"
      | "assign_cohost"
      | "toggle_lock"
      | "toggle_screen_share"
      | "toggle_chat"
      | "toggle_recording"
      | "end_call",
    targetPeerId?: string,
    value?: boolean
  ) => {
    await fetch(`/api/meet/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "moderate",
        peerId,
        modAction,
        targetPeerId,
        value,
      }),
    });
  };

  const sendChatMessage = async (
    text: string,
    file?: { name: string; mime: string; dataUrl: string }
  ) => {
    if (!text.trim() && !file) return;
    await fetch(`/api/meet/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "chat",
        peerId,
        displayName,
        text,
        fileName: file?.name ?? null,
        fileMime: file?.mime ?? null,
        fileDataUrl: file?.dataUrl ?? null,
      }),
    });
  };

  const handleFileShare = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_400_000) {
      setPermissionNotice("Max 1.4 MB file allowed in chat.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      sendChatMessage(`Shared file: ${file.name}`, {
        name: file.name,
        mime: file.type,
        dataUrl: String(reader.result),
      });
    };
    reader.readAsDataURL(file);
  };

  const leaveCall = async () => {
    if (isRecordingLocal) recorderRef.current?.stop();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    for (const pc of peerConnectionsRef.current.values()) pc.close();
    peerConnectionsRef.current.clear();
    await fetch(`/api/meet/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "leave", peerId }),
    });
    setJoined(false);
    router.push("/meet");
  };

  const remoteParticipants = useMemo(
    () => participants.filter((p) => p.peerId !== peerId),
    [participants, peerId]
  );

  const canModerate =
    selfParticipant?.role === "host" || selfParticipant?.role === "cohost";
  const isPrimaryHost = selfParticipant?.role === "host";

  // Pre-Join Lobby Screen
  if (!joined) {
    return (
      <div className="p-4 sm:p-6 max-w-lg mx-auto space-y-5">
        <form
          onSubmit={handleJoinMeeting}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 space-y-4 shadow-xl"
        >
          <div>
            <p className="text-xs font-bold text-[#ff0033] uppercase">
              utubeee Meet · Room {roomId}
            </p>
            <h1 className="text-xl font-extrabold mt-0.5">
              {room?.title || "Join Video Call"}
            </h1>
            {room?.isLocked && (
              <p className="text-xs text-amber-500 mt-1 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> This room is currently locked by the host.
              </p>
            )}
          </div>

          {joinError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold">
              {joinError}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-bold">Your Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
          </div>

          {room?.hasPasscode && (
            <div className="space-y-1">
              <label className="text-xs font-bold">Meeting Passcode</label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter room passcode"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              Secured with DTLS-SRTP media encryption &amp; optional E2EE passphrase.
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-full bg-[#ff0033] hover:bg-red-600 text-white text-sm font-bold"
            >
              Join Meeting Now
            </button>
            <Link
              href="/meet"
              className="px-4 py-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-xs font-bold flex items-center"
            >
              Back
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-white flex flex-col">
      {/* Top Call Bar */}
      <div className="px-3 sm:px-5 py-2.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <h1 className="font-bold text-sm sm:text-base truncate">
            {room?.title || roomId}
          </h1>
          <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-xs font-mono">
            {formatCallDuration(callSeconds)}
          </span>
          {room?.e2eeEnabled && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" /> E2EE
            </span>
          )}
          {room?.isRecording && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[11px] font-bold animate-pulse">
              <Radio className="w-3.5 h-3.5" /> REC
            </span>
          )}
          {room?.isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[11px] font-bold">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href);
              setCopiedLink(true);
              setTimeout(() => setCopiedLink(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 font-semibold"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? "Copied Link" : `Copy Link (${roomId})`}
          </button>

          <button
            type="button"
            onClick={() => setSideTab(sideTab === "participants" ? null : "participants")}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-semibold ${
              sideTab === "participants" ? "bg-[#ff0033]" : "bg-zinc-800"
            }`}
          >
            <Users className="w-3.5 h-3.5" /> {participants.length}/{room?.maxParticipants || 10}
          </button>

          <button
            type="button"
            onClick={() => setSideTab(sideTab === "chat" ? null : "chat")}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-semibold ${
              sideTab === "chat" ? "bg-[#ff0033]" : "bg-zinc-800"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Chat
          </button>

          <button
            type="button"
            onClick={() => setSideTab(sideTab === "settings" ? null : "settings")}
            className={`p-1.5 rounded-full ${
              sideTab === "settings" ? "bg-[#ff0033]" : "bg-zinc-800"
            }`}
            title="Devices, Noise Suppression & Moderation"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {permissionNotice && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
          <span>{permissionNotice}</span>
          <button
            type="button"
            onClick={() => acquireLocalMedia()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-black font-bold shrink-0"
          >
            <RefreshCw className="w-3 h-3" /> Retry Devices
          </button>
        </div>
      )}

      {/* Main Stage + Side Panel */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Video Grid */}
        <div className="flex-1 p-3 sm:p-5 overflow-y-auto">
          <div
            className={`grid gap-3 sm:gap-4 ${
              remoteParticipants.length === 0
                ? "grid-cols-1 max-w-3xl mx-auto"
                : remoteParticipants.length === 1
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
            }`}
          >
            {/* Local Self Tile */}
            <div
              className={`relative aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 transition ${
                localSpeaking
                  ? "border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.35)]"
                  : "border-zinc-800"
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${
                  isCameraOff && !isScreenSharing ? "hidden" : "block"
                }`}
              />
              {isCameraOff && !isScreenSharing && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950">
                  <div className="w-16 h-16 rounded-full bg-[#ff0033] flex items-center justify-center text-xl font-extrabold">
                    {displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <p className="text-xs text-zinc-400 mt-2">Camera Off</p>
                </div>
              )}

              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                <div className="flex gap-1.5">
                  {isHandRaised && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-black text-[11px] font-bold">
                      <Hand className="w-3 h-3" /> Hand Raised
                    </span>
                  )}
                  {isScreenSharing && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">
                      Sharing Screen
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-emerald-400">
                  <Wifi className="w-3 h-3" /> {connectionQuality}
                </span>
              </div>

              <div className="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent flex items-center gap-2 text-xs">
                {isMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span className="font-bold">{displayName} (You)</span>
                {selfParticipant?.role && selfParticipant.role !== "participant" && (
                  <span className="px-1.5 py-0.5 rounded bg-[#ff0033] text-[9px] font-bold uppercase">
                    {selfParticipant.role}
                  </span>
                )}
              </div>
            </div>

            {/* Remote Participants */}
            {remoteParticipants.map((p) => (
              <RemoteVideoTile
                key={`${p.peerId}-${remoteStreamsVersion}`}
                participant={p}
                stream={remoteStreamsRef.current.get(p.peerId)}
                canModerate={canModerate}
                isPrimaryHost={isPrimaryHost}
                onMutePeer={(id) => runModeration("mute_peer", id)}
                onKickPeer={(id) => runModeration("kick_peer", id)}
                onToggleCohost={(id, mk) => runModeration("assign_cohost", id, mk)}
              />
            ))}
          </div>

          {/* Host-Only Recordings Drawer */}
          {isPrimaryHost && recordings.length > 0 && (
            <div className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-2 max-w-3xl mx-auto">
              <p className="text-xs font-bold uppercase text-amber-400">
                Host-Only Call Recordings (Stored Locally)
              </p>
              {recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between text-xs p-2 rounded-xl bg-zinc-950"
                >
                  <span>
                    Recording at {rec.createdAt} · {rec.sizeMb}
                  </span>
                  <a
                    href={rec.url}
                    download={`utubeee_meet_${roomId}_${rec.id}.webm`}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Save .webm
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Side Panel (Chat / Participants / Host Controls) */}
        {sideTab && (
          <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-zinc-800 bg-zinc-900 flex flex-col max-h-[50vh] lg:max-h-[calc(100vh-8rem)]">
            {sideTab === "chat" && (
              <>
                <div className="p-3 border-b border-zinc-800 font-bold text-xs uppercase flex items-center justify-between">
                  <span>In-Call Chat &amp; Files</span>
                  {!room?.allowChat && (
                    <span className="text-amber-400">Chat disabled by host</span>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                  {messages.length === 0 ? (
                    <p className="text-zinc-500 text-center py-6">
                      Send messages, emojis, or files to everyone in the call.
                    </p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-zinc-800/70 space-y-1"
                      >
                        <div className="flex justify-between text-[10px] text-zinc-400">
                          <span className="font-bold text-white">{m.senderName}</span>
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString("en-IN", {
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                        {m.text && <p className="break-words">{m.text}</p>}
                        {m.fileDataUrl && m.fileName && (
                          <a
                            href={m.fileDataUrl}
                            download={m.fileName}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 text-blue-400 hover:underline font-semibold"
                          >
                            <FileUp className="w-3.5 h-3.5" /> {m.fileName}
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {(room?.allowChat || canModerate) && (
                  <div className="p-3 border-t border-zinc-800 space-y-2">
                    {showEmojiPicker && (
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setChatText((t) => t + em)}
                            className="text-lg hover:scale-125 transition"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendChatMessage(chatText);
                        setChatText("");
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        className="p-2 rounded-full hover:bg-zinc-800"
                      >
                        <Smile className="w-4 h-4 text-amber-400" />
                      </button>
                      <label className="p-2 rounded-full hover:bg-zinc-800 cursor-pointer">
                        <Paperclip className="w-4 h-4 text-zinc-400" />
                        <input
                          type="file"
                          onChange={handleFileShare}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder="Message..."
                        className="flex-1 rounded-full bg-zinc-800 px-3 py-1.5 text-xs outline-none"
                      />
                      <button
                        type="submit"
                        className="p-2 rounded-full bg-[#ff0033] text-white"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}

            {sideTab === "participants" && (
              <div className="p-3 space-y-3 overflow-y-auto text-xs">
                <div className="flex items-center justify-between font-bold uppercase">
                  <span>Participants ({participants.length})</span>
                  {canModerate && (
                    <button
                      type="button"
                      onClick={() => runModeration("mute_all")}
                      className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 font-bold"
                    >
                      Mute All
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {participants.map((p) => (
                    <div
                      key={p.peerId}
                      className="p-2.5 rounded-xl bg-zinc-800/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {p.displayName} {p.peerId === peerId ? "(You)" : ""}
                        </p>
                        <p className="text-[10px] text-zinc-400 uppercase">
                          {p.role} · {p.isMuted ? "Muted" : "Mic On"} ·{" "}
                          {p.isCameraOff ? "Cam Off" : "Cam On"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {p.isHandRaised && <Hand className="w-3.5 h-3.5 text-amber-400" />}
                        {canModerate && p.peerId !== peerId && (
                          <>
                            <button
                              type="button"
                              onClick={() => runModeration("mute_peer", p.peerId)}
                              className="p-1 rounded bg-zinc-900"
                            >
                              <MicOff className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => runModeration("kick_peer", p.peerId)}
                              className="p-1 rounded bg-zinc-900 text-red-400"
                            >
                              <UserMinus className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sideTab === "settings" && (
              <div className="p-3 space-y-4 overflow-y-auto text-xs">
                <p className="font-bold uppercase">Audio, Video &amp; Security</p>

                <div className="space-y-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Background Noise Suppression</span>
                    <input
                      type="checkbox"
                      checked={noiseSuppression}
                      onChange={async (e) => {
                        const val = e.target.checked;
                        setNoiseSuppression(val);
                        await acquireLocalMedia({ noiseSupp: val });
                      }}
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Low-Bandwidth Adaptation</span>
                    <input
                      type="checkbox"
                      checked={lowBandwidthMode}
                      onChange={toggleLowBandwidth}
                    />
                  </label>
                </div>

                {videoDevices.length > 0 && (
                  <div className="space-y-1">
                    <label className="font-semibold flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5" /> Switch Camera
                    </label>
                    <select
                      value={selectedVideoDeviceId}
                      onChange={(e) => {
                        setSelectedVideoDeviceId(e.target.value);
                        acquireLocalMedia({ videoDeviceId: e.target.value });
                      }}
                      className="w-full rounded-lg bg-zinc-800 px-2.5 py-1.5"
                    >
                      {videoDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {audioDevices.length > 0 && (
                  <div className="space-y-1">
                    <label className="font-semibold flex items-center gap-1">
                      <Mic className="w-3.5 h-3.5" /> Switch Microphone
                    </label>
                    <select
                      value={selectedAudioDeviceId}
                      onChange={(e) => {
                        setSelectedAudioDeviceId(e.target.value);
                        acquireLocalMedia({ audioDeviceId: e.target.value });
                      }}
                      className="w-full rounded-lg bg-zinc-800 px-2.5 py-1.5"
                    >
                      {audioDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="font-semibold flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" /> E2EE Key Verification
                  </label>
                  <input
                    type="text"
                    value={e2eePassphrase}
                    onChange={(e) => setE2eePassphrase(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 px-2.5 py-1.5"
                  />
                </div>

                {canModerate && (
                  <div className="border-t border-zinc-800 pt-3 space-y-2">
                    <p className="font-bold uppercase text-amber-400">
                      Host Moderation Controls
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        runModeration("toggle_lock", undefined, !room?.isLocked)
                      }
                      className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-semibold flex items-center justify-center gap-1.5"
                    >
                      {room?.isLocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" /> Unlock Meeting
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Lock Meeting
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runModeration(
                          "toggle_screen_share",
                          undefined,
                          !room?.allowScreenShare
                        )
                      }
                      className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-semibold"
                    >
                      Screen Share: {room?.allowScreenShare ? "Allowed" : "Blocked"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runModeration("toggle_chat", undefined, !room?.allowChat)
                      }
                      className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-semibold"
                    >
                      Participant Chat: {room?.allowChat ? "Allowed" : "Blocked"}
                    </button>
                    {isPrimaryHost && (
                      <button
                        type="button"
                        onClick={() => runModeration("end_call")}
                        className="w-full py-2 rounded-lg bg-red-600 hover:bg-red-500 font-bold"
                      >
                        End Call for Everyone
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Controls Dock */}
      <div className="px-3 py-3 border-t border-zinc-800 bg-zinc-900 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={toggleMic}
          className={`p-3 rounded-full transition ${
            isMuted ? "bg-red-600 text-white" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title={isMuted ? "Unmute Mic" : "Mute Mic"}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`p-3 rounded-full transition ${
            isCameraOff ? "bg-red-600 text-white" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
        >
          {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={switchFrontRearCamera}
          className="p-3 rounded-full bg-zinc-800 hover:bg-zinc-700 transition"
          title="Switch Front / Rear Camera"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={Boolean(
            room && !room.allowScreenShare && selfParticipant?.role === "participant"
          )}
          onClick={toggleScreenShare}
          className={`p-3 rounded-full transition disabled:opacity-40 ${
            isScreenSharing ? "bg-blue-600 text-white" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title="Share Screen"
        >
          <MonitorUp className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setIsHandRaised((v) => !v)}
          className={`p-3 rounded-full transition ${
            isHandRaised ? "bg-amber-400 text-black" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title="Raise Hand"
        >
          <Hand className="w-5 h-5" />
        </button>

        {isPrimaryHost && (
          <button
            type="button"
            onClick={toggleCallRecording}
            className={`px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition ${
              isRecordingLocal
                ? "bg-red-600 text-white animate-pulse"
                : "bg-zinc-800 hover:bg-zinc-700"
            }`}
            title="Host-only Local Call Recording"
          >
            <Radio className="w-4 h-4" />
            <span className="hidden sm:inline">
              {isRecordingLocal ? "Stop Recording" : "Record Call"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={leaveCall}
          className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 transition"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
}
