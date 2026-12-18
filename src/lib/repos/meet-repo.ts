import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { generateId } from "@/lib/crypto";
import type {
  MeetMessageRecord,
  MeetParticipantRecord,
  MeetRoomRecord,
  MeetSignalRecord,
} from "@/lib/types";

const STALE_HEARTBEAT_MS = 22000;

function mapRoomRow(r: Record<string, unknown>): MeetRoomRecord {
  return {
    id: String(r.id),
    title: String(r.title),
    hostUserId: String(r.host_user_id),
    passcode: String(r.passcode ?? ""),
    isLocked: Boolean(r.is_locked),
    maxParticipants: Number(r.max_participants ?? 10),
    allowScreenShare: Boolean(r.allow_screen_share),
    allowChat: Boolean(r.allow_chat),
    e2eeEnabled: Boolean(r.e2ee_enabled),
    isRecording: Boolean(r.is_recording),
    createdAt: new Date(String(r.created_at)).toISOString(),
    endedAt: r.ended_at ? new Date(String(r.ended_at)).toISOString() : null,
  };
}

function mapParticipantRow(r: Record<string, unknown>): MeetParticipantRecord {
  return {
    id: String(r.id),
    roomId: String(r.room_id),
    peerId: String(r.peer_id),
    userId: String(r.user_id),
    displayName: String(r.display_name),
    role: (r.role as MeetParticipantRecord["role"]) || "participant",
    isMuted: Boolean(r.is_muted),
    isCameraOff: Boolean(r.is_camera_off),
    isHandRaised: Boolean(r.is_hand_raised),
    isScreenSharing: Boolean(r.is_screen_sharing),
    canScreenShare: Boolean(r.can_screen_share),
    canChat: Boolean(r.can_chat),
    connectionQuality: (r.connection_quality as MeetParticipantRecord["connectionQuality"]) || "excellent",
    joinedAt: new Date(String(r.joined_at)).toISOString(),
    lastHeartbeatAt: new Date(String(r.last_heartbeat_at)).toISOString(),
    kicked: Boolean(r.kicked),
  };
}

export async function createMeetRoom(params: {
  roomId: string;
  title: string;
  hostUserId: string;
  passcode?: string;
  maxParticipants?: number;
  e2eeEnabled?: boolean;
}): Promise<MeetRoomRecord> {
  const room: MeetRoomRecord = {
    id: params.roomId,
    title: params.title,
    hostUserId: params.hostUserId,
    passcode: params.passcode?.trim() || "",
    isLocked: false,
    maxParticipants: Math.min(20, Math.max(2, params.maxParticipants ?? 10)),
    allowScreenShare: true,
    allowChat: true,
    e2eeEnabled: params.e2eeEnabled ?? true,
    isRecording: false,
    createdAt: new Date().toISOString(),
    endedAt: null,
  };

  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO meet_rooms (id, title, host_user_id, passcode, is_locked, max_participants, allow_screen_share, allow_chat, e2ee_enabled, is_recording, created_at, ended_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        room.id,
        room.title,
        room.hostUserId,
        room.passcode,
        room.isLocked,
        room.maxParticipants,
        room.allowScreenShare,
        room.allowChat,
        room.e2eeEnabled,
        room.isRecording,
        room.createdAt,
        room.endedAt,
      ]
    );
    return room;
  }

  return mutateFallbackState((state) => {
    state.meetRooms.unshift(room);
    return room;
  });
}

export async function findMeetRoom(roomId: string): Promise<MeetRoomRecord | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(`SELECT * FROM meet_rooms WHERE id=$1 LIMIT 1`, [roomId]);
    return res.rows[0] ? mapRoomRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.meetRooms.find((r) => r.id === roomId) ?? null;
}

export async function listActiveMeetRooms(): Promise<MeetRoomRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM meet_rooms WHERE ended_at IS NULL ORDER BY created_at DESC LIMIT 20`
    );
    return res.rows.map(mapRoomRow);
  }
  const state = await readFallbackState();
  return state.meetRooms.filter((r) => !r.endedAt).slice(0, 20);
}

export async function joinMeetRoom(params: {
  roomId: string;
  peerId: string;
  userId: string;
  displayName: string;
  passcode?: string;
}): Promise<
  | { ok: true; room: MeetRoomRecord; participant: MeetParticipantRecord }
  | { ok: false; code: number; error: string }
> {
  const now = new Date();
  const nowIso = now.toISOString();
  const staleCutoffIso = new Date(now.getTime() - STALE_HEARTBEAT_MS).toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const room = await findMeetRoom(params.roomId);
    if (!room) return { ok: false, code: 404, error: "Meeting room not found." };
    if (room.endedAt) return { ok: false, code: 410, error: "This meeting has ended." };
    if (room.passcode && room.passcode !== (params.passcode || "").trim()) {
      return { ok: false, code: 403, error: "Invalid meeting passcode." };
    }

    // Prune stale participants
    await pool.query(
      `DELETE FROM meet_participants WHERE room_id=$1 AND last_heartbeat_at < $2 AND kicked=FALSE`,
      [params.roomId, staleCutoffIso]
    );

    const existingRes = await pool.query(
      `SELECT * FROM meet_participants WHERE room_id=$1 AND peer_id=$2 LIMIT 1`,
      [params.roomId, params.peerId]
    );
    if (existingRes.rows[0]?.kicked) {
      return { ok: false, code: 403, error: "You were removed from this meeting by the host." };
    }

    if (room.isLocked && !existingRes.rows[0] && room.hostUserId !== params.userId) {
      return { ok: false, code: 423, error: "Meeting is locked by the host." };
    }

    const activeRes = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM meet_participants WHERE room_id=$1 AND kicked=FALSE`,
      [params.roomId]
    );
    const activeCount = Number(activeRes.rows[0]?.count ?? 0);
    if (!existingRes.rows[0] && activeCount >= room.maxParticipants) {
      return {
        ok: false,
        code: 429,
        error: `Maximum participant limit reached (${room.maxParticipants}).`,
      };
    }

    const role: MeetParticipantRecord["role"] =
      room.hostUserId === params.userId ? "host" : "participant";
    const id = existingRes.rows[0] ? String(existingRes.rows[0].id) : generateId("mp");

    const res = await pool.query(
      `INSERT INTO meet_participants (id, room_id, peer_id, user_id, display_name, role, is_muted, is_camera_off, is_hand_raised, is_screen_sharing, can_screen_share, can_chat, connection_quality, joined_at, last_heartbeat_at, kicked)
       VALUES ($1,$2,$3,$4,$5,$6,FALSE,FALSE,FALSE,FALSE,$7,$8,'excellent',$9,$9,FALSE)
       ON CONFLICT (room_id, peer_id) DO UPDATE SET display_name=EXCLUDED.display_name, last_heartbeat_at=EXCLUDED.last_heartbeat_at
       RETURNING *`,
      [
        id,
        params.roomId,
        params.peerId,
        params.userId,
        params.displayName,
        role,
        room.allowScreenShare,
        room.allowChat,
        nowIso,
      ]
    );
    return { ok: true, room, participant: mapParticipantRow(res.rows[0]) };
  }

  return mutateFallbackState((state) => {
    const room = state.meetRooms.find((r) => r.id === params.roomId);
    if (!room) return { ok: false, code: 404, error: "Meeting room not found." };
    if (room.endedAt) return { ok: false, code: 410, error: "This meeting has ended." };
    if (room.passcode && room.passcode !== (params.passcode || "").trim()) {
      return { ok: false, code: 403, error: "Invalid meeting passcode." };
    }

    state.meetParticipants = state.meetParticipants.filter(
      (p) =>
        p.roomId !== params.roomId ||
        p.kicked ||
        p.lastHeartbeatAt >= staleCutoffIso
    );

    const existing = state.meetParticipants.find(
      (p) => p.roomId === params.roomId && p.peerId === params.peerId
    );
    if (existing?.kicked) {
      return { ok: false, code: 403, error: "You were removed from this meeting by the host." };
    }
    if (room.isLocked && !existing && room.hostUserId !== params.userId) {
      return { ok: false, code: 423, error: "Meeting is locked by the host." };
    }

    const activeCount = state.meetParticipants.filter(
      (p) => p.roomId === params.roomId && !p.kicked
    ).length;
    if (!existing && activeCount >= room.maxParticipants) {
      return {
        ok: false,
        code: 429,
        error: `Maximum participant limit reached (${room.maxParticipants}).`,
      };
    }

    if (existing) {
      existing.displayName = params.displayName;
      existing.lastHeartbeatAt = nowIso;
      return { ok: true, room, participant: existing };
    }

    const created: MeetParticipantRecord = {
      id: generateId("mp"),
      roomId: params.roomId,
      peerId: params.peerId,
      userId: params.userId,
      displayName: params.displayName,
      role: room.hostUserId === params.userId ? "host" : "participant",
      isMuted: false,
      isCameraOff: false,
      isHandRaised: false,
      isScreenSharing: false,
      canScreenShare: room.allowScreenShare,
      canChat: room.allowChat,
      connectionQuality: "excellent",
      joinedAt: nowIso,
      lastHeartbeatAt: nowIso,
      kicked: false,
    };
    state.meetParticipants.push(created);
    return { ok: true, room, participant: created };
  });
}

export async function pollAndUpdateParticipant(params: {
  roomId: string;
  peerId: string;
  sinceIso?: string;
  statusUpdates?: Partial<
    Pick<
      MeetParticipantRecord,
      "isMuted" | "isCameraOff" | "isHandRaised" | "isScreenSharing" | "connectionQuality"
    >
  >;
}): Promise<{
  room: MeetRoomRecord | null;
  participants: MeetParticipantRecord[];
  signals: MeetSignalRecord[];
  messages: MeetMessageRecord[];
  selfParticipant: MeetParticipantRecord | null;
}> {
  const now = new Date();
  const nowIso = now.toISOString();
  const staleCutoffIso = new Date(now.getTime() - STALE_HEARTBEAT_MS).toISOString();
  const since = params.sinceIso || new Date(now.getTime() - 15000).toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    await pool.query(
      `DELETE FROM meet_participants WHERE room_id=$1 AND last_heartbeat_at < $2 AND kicked=FALSE`,
      [params.roomId, staleCutoffIso]
    );
    if (params.statusUpdates) {
      await pool.query(
        `UPDATE meet_participants
         SET is_muted=COALESCE($3, is_muted),
             is_camera_off=COALESCE($4, is_camera_off),
             is_hand_raised=COALESCE($5, is_hand_raised),
             is_screen_sharing=COALESCE($6, is_screen_sharing),
             connection_quality=COALESCE($7, connection_quality),
             last_heartbeat_at=$8
         WHERE room_id=$1 AND peer_id=$2`,
        [
          params.roomId,
          params.peerId,
          params.statusUpdates.isMuted ?? null,
          params.statusUpdates.isCameraOff ?? null,
          params.statusUpdates.isHandRaised ?? null,
          params.statusUpdates.isScreenSharing ?? null,
          params.statusUpdates.connectionQuality ?? null,
          nowIso,
        ]
      );
    } else {
      await pool.query(
        `UPDATE meet_participants SET last_heartbeat_at=$3 WHERE room_id=$1 AND peer_id=$2`,
        [params.roomId, params.peerId, nowIso]
      );
    }

    const [room, pRes, sigRes, msgRes] = await Promise.all([
      findMeetRoom(params.roomId),
      pool.query(`SELECT * FROM meet_participants WHERE room_id=$1 ORDER BY joined_at ASC`, [params.roomId]),
      pool.query(
        `SELECT * FROM meet_signals WHERE room_id=$1 AND (to_peer_id=$2 OR to_peer_id='*') AND created_at > $3 ORDER BY created_at ASC`,
        [params.roomId, params.peerId, since]
      ),
      pool.query(
        `SELECT * FROM meet_messages WHERE room_id=$1 ORDER BY created_at ASC LIMIT 100`,
        [params.roomId]
      ),
    ]);

    const allParticipants = pRes.rows.map(mapParticipantRow);
    const selfParticipant = allParticipants.find((p) => p.peerId === params.peerId) ?? null;
    return {
      room,
      participants: allParticipants.filter((p) => !p.kicked),
      signals: sigRes.rows.map((s) => ({
        id: String(s.id),
        roomId: String(s.room_id),
        fromPeerId: String(s.from_peer_id),
        toPeerId: String(s.to_peer_id),
        signalType: s.signal_type as MeetSignalRecord["signalType"],
        payload: (s.payload_json as Record<string, unknown>) || {},
        createdAt: new Date(String(s.created_at)).toISOString(),
      })),
      messages: msgRes.rows.map((m) => ({
        id: String(m.id),
        roomId: String(m.room_id),
        senderPeerId: String(m.sender_peer_id),
        senderName: String(m.sender_name),
        messageType: m.message_type as MeetMessageRecord["messageType"],
        text: String(m.text),
        fileName: m.file_name ? String(m.file_name) : null,
        fileMime: m.file_mime ? String(m.file_mime) : null,
        fileDataUrl: m.file_data_url ? String(m.file_data_url) : null,
        createdAt: new Date(String(m.created_at)).toISOString(),
      })),
      selfParticipant,
    };
  }

  return mutateFallbackState((state) => {
    const room = state.meetRooms.find((r) => r.id === params.roomId) ?? null;
    state.meetParticipants = state.meetParticipants.filter(
      (p) => p.roomId !== params.roomId || p.kicked || p.lastHeartbeatAt >= staleCutoffIso
    );
    const self = state.meetParticipants.find(
      (p) => p.roomId === params.roomId && p.peerId === params.peerId
    );
    if (self) {
      self.lastHeartbeatAt = nowIso;
      if (params.statusUpdates) {
        Object.assign(self, params.statusUpdates);
      }
    }
    return {
      room,
      participants: state.meetParticipants.filter(
        (p) => p.roomId === params.roomId && !p.kicked
      ),
      signals: state.meetSignals.filter(
        (s) =>
          s.roomId === params.roomId &&
          (s.toPeerId === params.peerId || s.toPeerId === "*") &&
          s.createdAt > since
      ),
      messages: state.meetMessages
        .filter((m) => m.roomId === params.roomId)
        .slice(-100),
      selfParticipant: self ?? null,
    };
  });
}

export async function pushMeetSignal(signal: MeetSignalRecord): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO meet_signals (id, room_id, from_peer_id, to_peer_id, signal_type, payload_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)`,
      [
        signal.id,
        signal.roomId,
        signal.fromPeerId,
        signal.toPeerId,
        signal.signalType,
        JSON.stringify(signal.payload),
        signal.createdAt,
      ]
    );
    return;
  }
  await mutateFallbackState((state) => {
    state.meetSignals.push(signal);
    if (state.meetSignals.length > 500) {
      state.meetSignals = state.meetSignals.slice(-300);
    }
  });
}

export async function pushMeetMessage(msg: MeetMessageRecord): Promise<MeetMessageRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO meet_messages (id, room_id, sender_peer_id, sender_name, message_type, text, file_name, file_mime, file_data_url, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        msg.id,
        msg.roomId,
        msg.senderPeerId,
        msg.senderName,
        msg.messageType,
        msg.text,
        msg.fileName,
        msg.fileMime,
        msg.fileDataUrl,
        msg.createdAt,
      ]
    );
    return msg;
  }
  return mutateFallbackState((state) => {
    state.meetMessages.push(msg);
    return msg;
  });
}

export async function leaveMeetRoom(roomId: string, peerId: string): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `DELETE FROM meet_participants WHERE room_id=$1 AND peer_id=$2`,
      [roomId, peerId]
    );
    return;
  }
  await mutateFallbackState((state) => {
    state.meetParticipants = state.meetParticipants.filter(
      (p) => !(p.roomId === roomId && p.peerId === peerId)
    );
  });
}

export async function applyHostModeration(params: {
  roomId: string;
  actorPeerId: string;
  action:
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
}): Promise<{ ok: boolean; error?: string }> {
  const nowIso = new Date().toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const actorRes = await pool.query(
      `SELECT role FROM meet_participants WHERE room_id=$1 AND peer_id=$2 LIMIT 1`,
      [params.roomId, params.actorPeerId]
    );
    const role = actorRes.rows[0]?.role;
    if (role !== "host" && role !== "cohost") {
      return { ok: false, error: "Only hosts or co-hosts can run moderation actions." };
    }

    if (params.action === "mute_peer" && params.targetPeerId) {
      await pool.query(
        `UPDATE meet_participants SET is_muted=TRUE WHERE room_id=$1 AND peer_id=$2`,
        [params.roomId, params.targetPeerId]
      );
      await pushMeetSignal({
        id: generateId("sig"),
        roomId: params.roomId,
        fromPeerId: params.actorPeerId,
        toPeerId: params.targetPeerId,
        signalType: "mute_cmd",
        payload: { muted: true },
        createdAt: nowIso,
      });
    } else if (params.action === "mute_all") {
      await pool.query(
        `UPDATE meet_participants SET is_muted=TRUE WHERE room_id=$1 AND peer_id <> $2`,
        [params.roomId, params.actorPeerId]
      );
      await pushMeetSignal({
        id: generateId("sig"),
        roomId: params.roomId,
        fromPeerId: params.actorPeerId,
        toPeerId: "*",
        signalType: "mute_cmd",
        payload: { muted: true, exceptPeerId: params.actorPeerId },
        createdAt: nowIso,
      });
    } else if (params.action === "kick_peer" && params.targetPeerId) {
      await pool.query(
        `UPDATE meet_participants SET kicked=TRUE WHERE room_id=$1 AND peer_id=$2`,
        [params.roomId, params.targetPeerId]
      );
    } else if (params.action === "assign_cohost" && params.targetPeerId) {
      if (role !== "host") return { ok: false, error: "Only primary host can assign co-host." };
      await pool.query(
        `UPDATE meet_participants SET role=$3 WHERE room_id=$1 AND peer_id=$2`,
        [params.roomId, params.targetPeerId, params.value ? "cohost" : "participant"]
      );
    } else if (params.action === "toggle_lock") {
      await pool.query(`UPDATE meet_rooms SET is_locked=$2 WHERE id=$1`, [
        params.roomId,
        Boolean(params.value),
      ]);
    } else if (params.action === "toggle_screen_share") {
      const allow = Boolean(params.value);
      await pool.query(`UPDATE meet_rooms SET allow_screen_share=$2 WHERE id=$1`, [params.roomId, allow]);
      await pool.query(
        `UPDATE meet_participants SET can_screen_share=$2, is_screen_sharing=CASE WHEN $2 THEN is_screen_sharing ELSE FALSE END WHERE room_id=$1`,
        [params.roomId, allow]
      );
    } else if (params.action === "toggle_chat") {
      const allow = Boolean(params.value);
      await pool.query(`UPDATE meet_rooms SET allow_chat=$2 WHERE id=$1`, [params.roomId, allow]);
      await pool.query(`UPDATE meet_participants SET can_chat=$2 WHERE room_id=$1`, [params.roomId, allow]);
    } else if (params.action === "toggle_recording") {
      if (role !== "host") return { ok: false, error: "Only host can record." };
      await pool.query(`UPDATE meet_rooms SET is_recording=$2 WHERE id=$1`, [
        params.roomId,
        Boolean(params.value),
      ]);
    } else if (params.action === "end_call") {
      if (role !== "host") return { ok: false, error: "Only primary host can end the call." };
      await pool.query(`UPDATE meet_rooms SET ended_at=$2 WHERE id=$1`, [params.roomId, nowIso]);
    }
    return { ok: true };
  }

  return mutateFallbackState((state) => {
    const room = state.meetRooms.find((r) => r.id === params.roomId);
    const actor = state.meetParticipants.find(
      (p) => p.roomId === params.roomId && p.peerId === params.actorPeerId
    );
    if (!room || !actor) return { ok: false, error: "Room or actor not found." };
    if (actor.role !== "host" && actor.role !== "cohost") {
      return { ok: false, error: "Only hosts or co-hosts can run moderation actions." };
    }

    if (params.action === "mute_peer" && params.targetPeerId) {
      const target = state.meetParticipants.find(
        (p) => p.roomId === params.roomId && p.peerId === params.targetPeerId
      );
      if (target) target.isMuted = true;
      state.meetSignals.push({
        id: generateId("sig"),
        roomId: params.roomId,
        fromPeerId: params.actorPeerId,
        toPeerId: params.targetPeerId,
        signalType: "mute_cmd",
        payload: { muted: true },
        createdAt: nowIso,
      });
    } else if (params.action === "mute_all") {
      for (const p of state.meetParticipants) {
        if (p.roomId === params.roomId && p.peerId !== params.actorPeerId) p.isMuted = true;
      }
      state.meetSignals.push({
        id: generateId("sig"),
        roomId: params.roomId,
        fromPeerId: params.actorPeerId,
        toPeerId: "*",
        signalType: "mute_cmd",
        payload: { muted: true, exceptPeerId: params.actorPeerId },
        createdAt: nowIso,
      });
    } else if (params.action === "kick_peer" && params.targetPeerId) {
      const target = state.meetParticipants.find(
        (p) => p.roomId === params.roomId && p.peerId === params.targetPeerId
      );
      if (target) target.kicked = true;
    } else if (params.action === "assign_cohost" && params.targetPeerId) {
      if (actor.role !== "host") return { ok: false, error: "Only host can assign co-host." };
      const target = state.meetParticipants.find(
        (p) => p.roomId === params.roomId && p.peerId === params.targetPeerId
      );
      if (target) target.role = params.value ? "cohost" : "participant";
    } else if (params.action === "toggle_lock") {
      room.isLocked = Boolean(params.value);
    } else if (params.action === "toggle_screen_share") {
      room.allowScreenShare = Boolean(params.value);
      for (const p of state.meetParticipants) {
        if (p.roomId === params.roomId) {
          p.canScreenShare = room.allowScreenShare;
          if (!room.allowScreenShare) p.isScreenSharing = false;
        }
      }
    } else if (params.action === "toggle_chat") {
      room.allowChat = Boolean(params.value);
      for (const p of state.meetParticipants) {
        if (p.roomId === params.roomId) p.canChat = room.allowChat;
      }
    } else if (params.action === "toggle_recording") {
      if (actor.role !== "host") return { ok: false, error: "Only host can record." };
      room.isRecording = Boolean(params.value);
    } else if (params.action === "end_call") {
      if (actor.role !== "host") return { ok: false, error: "Only host can end the call." };
      room.endedAt = nowIso;
    }
    return { ok: true };
  });
}
