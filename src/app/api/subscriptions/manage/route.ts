import { NextResponse } from "next/server";
import { cancelOrDowngradeSubscription } from "@/lib/repos/subscriptions-repo";
import { getEffectiveSubscription } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    action?: "cancel" | "downgrade_free" | "simulate_expire";
  };

  if (
    body.action !== "cancel" &&
    body.action !== "downgrade_free" &&
    body.action !== "simulate_expire"
  ) {
    return NextResponse.json({ error: "Invalid subscription action." }, { status: 400 });
  }

  await cancelOrDowngradeSubscription({
    userId: session.userId,
    action: body.action,
  });

  // Reading effective subscription auto-downgrades expired paid plans cleanly
  const subscription = await getEffectiveSubscription(session.userId);
  return NextResponse.json({ subscription });
}
