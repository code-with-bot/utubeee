import { NextResponse } from "next/server";
import { generateId } from "@/lib/crypto";
import {
  applyHostModeration,
  findMeetRoom,
  joinMeetRoom,
  leaveMeetRoom,
  pollAndUpdateParticipant,
  pushMeetMessage,
  pushMeetSignal,
} from "@/lib/repos/meet-repo";
import { getSessionFromCookies } from "@/lib/session";
import type { MeetParticipantRecord, MeetSignalRecord } from "@/lib/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params;
  const { searchParams } = new URL(req.url);
  const peerId = searchParams.get("peerId");
  const since = searchParams.get("since") || undefined;

  if (!peerId) {
    const room = await findMeetRoom(roomId);
    if (!room) return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
    const { passcode, ...safeRoom } = room;
    return NextResponse.json({
      room: { ...safeRoom, hasPasscode: Boolean(passcode) },
    });
  }

  const state = await pollAndUpdateParticipant({ roomId, peerId, sinceIso: since });
  if (!state.room) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }
  const { passcode: _p, ...safeRoom } = state.room;
  return NextResponse.json({
    room: { ...safeRoom, hasPasscode: Boolean(_p) },
    participants: state.participants,
    signals: state.signals,
    messages: state.messages,
    selfParticipant: state.selfParticipant,
    serverTime: new Date().toISOString(),
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params;
  const session = await getSessionFromCookies();
  const userId = session.userId || `guest_${generateId("g")}`;

  const body = (await req.json()) as {
    action: "join" | "heartbeat" | "signal" | "chat" | "moderate" | "leave";
    peerId: string;
    displayName?: string;
    passcode?: string;
    since?: string;
    statusUpdates?: Partial<
      Pick<
        MeetParticipantRecord,
        "isMuted" | "isCameraOff" | "isHandRaised" | "isScreenSharing" | "connectionQuality"
      >
    >;
    toPeerId?: string;
    signalType?: MeetSignalRecord["signalType"];
    payload?: Record<string, unknown>;
    text?: string;
    fileName?: string | null;
    fileMime?: string | null;
    fileDataUrl?: string | null;
    modAction?:
      | "mute_peer"
      | "mute_all"
      | "kick_peer"
      | "assign_cohost"
      | "toggle_lock"
      | "toggle_screen_share"
      | "toggle_chat"
      | "toggle_recording"
      | "end_call";
    targetPeerId?: string;
    value?: boolean;
  };

  if (!body.peerId) {
    return NextResponse.json({ error: "peerId is required." }, { status: 400 });
  }

  if (body.action === "join") {
    const res = await joinMeetRoom({
      roomId,
      peerId: body.peerId,
      userId,
      displayName: body.displayName?.trim() || "Ashok",
      passcode: body.passcode,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.code });
    }
    const { passcode: _p, ...safeRoom } = res.room;
    return NextResponse.json({
      room: { ...safeRoom, hasPasscode: Boolean(_p) },
      participant: res.participant,
      serverTime: new Date().toISOString(),
    });
  }

  if (body.action === "heartbeat") {
    const state = await pollAndUpdateParticipant({
      roomId,
      peerId: body.peerId,
      sinceIso: body.since,
      statusUpdates: body.statusUpdates,
    });
    if (!state.room) {
      return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
    }
    const { passcode: _p, ...safeRoom } = state.room;
    return NextResponse.json({
      room: { ...safeRoom, hasPasscode: Boolean(_p) },
      participants: state.participants,
      signals: state.signals,
      messages: state.messages,
      selfParticipant: state.selfParticipant,
      serverTime: new Date().toISOString(),
    });
  }

  if (body.action === "signal") {
    if (!body.toPeerId || !body.signalType) {
      return NextResponse.json({ error: "Invalid signal payload." }, { status: 400 });
    }
    await pushMeetSignal({
      id: generateId("sig"),
      roomId,
      fromPeerId: body.peerId,
      toPeerId: body.toPeerId,
      signalType: body.signalType,
      payload: body.payload || {},
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "chat") {
    const state = await pollAndUpdateParticipant({ roomId, peerId: body.peerId });
    if (!state.room) {
      return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
    }
    if (!state.room.allowChat && state.selfParticipant?.role === "participant") {
      return NextResponse.json(
        { error: "In-call chat is currently disabled by the host." },
        { status: 403 }
      );
    }
    if (body.fileDataUrl && body.fileDataUrl.length > 2_000_000) {
      return NextResponse.json(
        { error: "File exceeds 1.5 MB limit for in-call sharing." },
        { status: 413 }
      );
    }

    const msg = await pushMeetMessage({
      id: generateId("msg"),
      roomId,
      senderPeerId: body.peerId,
      senderName: body.displayName || state.selfParticipant?.displayName || "Participant",
      messageType: body.fileDataUrl ? "file" : "text",
      text: (body.text || "").trim(),
      fileName: body.fileName ?? null,
      fileMime: body.fileMime ?? null,
      fileDataUrl: body.fileDataUrl ?? null,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ message: msg });
  }

  if (body.action === "moderate" && body.modAction) {
    const res = await applyHostModeration({
      roomId,
      actorPeerId: body.peerId,
      action: body.modAction,
      targetPeerId: body.targetPeerId,
      value: body.value,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 403 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "leave") {
    await leaveMeetRoom(roomId, body.peerId);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
