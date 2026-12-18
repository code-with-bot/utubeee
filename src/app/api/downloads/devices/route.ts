import { NextResponse } from "next/server";
import { removeRegisteredDevice } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function DELETE(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const deviceId = searchParams.get("deviceId");
  if (!deviceId) {
    return NextResponse.json({ error: "deviceId is required." }, { status: 400 });
  }

  const devices = await removeRegisteredDevice(session.userId, deviceId);
  return NextResponse.json({ registeredDevices: devices });
}
