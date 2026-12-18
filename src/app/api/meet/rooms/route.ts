import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createMeetRoom,
  listActiveMeetRooms,
} from "@/lib/repos/meet-repo";
import { getSessionFromCookies } from "@/lib/session";

function generateRoomCode(): string {
  const seg = () => crypto.randomBytes(2).toString("hex");
  return `utb-${seg()}-${seg()}`;
}

export async function GET() {
  const rooms = await listActiveMeetRooms();
  return NextResponse.json({
    rooms: rooms.map(({ passcode, ...rest }) => ({
      ...rest,
      hasPasscode: Boolean(passcode),
    })),
  });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Sign in to create a meeting." }, { status: 401 });
  }

  const body = (await req.json()) as {
    title?: string;
    passcode?: string;
    maxParticipants?: number;
    e2eeEnabled?: boolean;
  };

  const roomId = generateRoomCode();
  const room = await createMeetRoom({
    roomId,
    title: body.title?.trim() || "utubeee Video Meeting",
    hostUserId: session.userId,
    passcode: body.passcode,
    maxParticipants: body.maxParticipants ?? 10,
    e2eeEnabled: body.e2eeEnabled ?? true,
  });

  const { passcode, ...safeRoom } = room;
  return NextResponse.json(
    {
      room: { ...safeRoom, hasPasscode: Boolean(passcode) },
      meetingUrl: `/meet/${room.id}`,
    },
    { status: 201 }
  );
}
