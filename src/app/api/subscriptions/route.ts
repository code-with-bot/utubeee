import { NextResponse } from "next/server";
import { BILLING_CYCLE_LABELS, PLAN_LIST, PLANS } from "@/lib/plans";
import { listUserTransactions } from "@/lib/repos/subscriptions-repo";
import {
  getEffectiveSubscription,
  listUserEmailLogs,
} from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function GET() {
  const session = await getSessionFromCookies();

  if (!session.userId) {
    return NextResponse.json({
      plans: PLAN_LIST,
      billingCycles: BILLING_CYCLE_LABELS,
      subscription: null,
      currentPlan: PLANS.free,
      transactions: [],
      invoiceEmails: [],
    });
  }

  const [subscription, transactions, emails] = await Promise.all([
    getEffectiveSubscription(session.userId),
    listUserTransactions(session.userId),
    listUserEmailLogs(session.userId),
  ]);

  return NextResponse.json({
    plans: PLAN_LIST,
    billingCycles: BILLING_CYCLE_LABELS,
    subscription,
    currentPlan: PLANS[subscription.planId],
    transactions,
    invoiceEmails: emails.filter((e) => e.emailType === "subscription_invoice"),
  });
}
