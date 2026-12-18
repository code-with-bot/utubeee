import { NextResponse } from "next/server";
import { updateDownloadStatus } from "@/lib/repos/downloads-repo";
import { getSessionFromCookies } from "@/lib/session";
import type { DownloadRecord } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    status?: DownloadRecord["status"];
    failureReason?: string;
  };

  if (!body.status) {
    return NextResponse.json({ error: "status is required." }, { status: 400 });
  }

  const updated = await updateDownloadStatus({
    downloadId: id,
    userId: session.userId,
    status: body.status,
    failureReason: body.failureReason,
  });

  if (!updated) {
    return NextResponse.json({ error: "Download record not found." }, { status: 404 });
  }

  return NextResponse.json({ download: updated });
}
