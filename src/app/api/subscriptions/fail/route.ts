import { NextResponse } from "next/server";
import { markTransactionFailure } from "@/lib/repos/subscriptions-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    orderId?: string;
    status?: "failed" | "cancelled";
    reason?: string;
  };

  if (!body.orderId) {
    return NextResponse.json({ error: "orderId is required." }, { status: 400 });
  }

  const tx = await markTransactionFailure({
    orderId: body.orderId,
    status: body.status === "cancelled" ? "cancelled" : "failed",
    reason: body.reason || "Transaction did not complete.",
  });

  return NextResponse.json({ transaction: tx });
}
