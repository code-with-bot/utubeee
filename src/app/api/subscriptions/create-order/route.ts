import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { generateId } from "@/lib/crypto";
import { PLANS } from "@/lib/plans";
import {
  createPaymentTransaction,
  findRecentOrderByIdempotency,
} from "@/lib/repos/subscriptions-repo";
import { findUserById, getEffectiveSubscription } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";
import type { BillingCycle, PlanId } from "@/lib/types";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Please sign in to subscribe." }, { status: 401 });
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const body = (await req.json()) as {
    planId?: PlanId;
    billingCycle?: BillingCycle;
    idempotencyKey?: string;
  };

  const planId = body.planId;
  const billingCycle = body.billingCycle || "monthly";
  if (!planId || !PLANS[planId] || planId === "free") {
    return NextResponse.json(
      { error: "Select Bronze, Silver, or Gold plan to create a Razorpay order." },
      { status: 400 }
    );
  }

  // Duplicate payment attempt prevention
  if (body.idempotencyKey) {
    const existing = await findRecentOrderByIdempotency(
      user.id,
      body.idempotencyKey
    );
    if (existing) {
      if (existing.paymentStatus === "paid") {
        return NextResponse.json(
          {
            error: "Duplicate payment prevented — this order was already paid and verified.",
            alreadyPaid: true,
            transaction: existing,
          },
          { status: 409 }
        );
      }
      if (existing.paymentStatus === "created") {
        return NextResponse.json({
          orderId: existing.orderId,
          invoiceNumber: existing.invoiceNumber,
          amountInr: existing.amountInr,
          amountPaise: existing.amountPaise,
          currency: "INR",
          mode: process.env.RAZORPAY_KEY_ID ? "razorpay" : "sandbox",
          keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_utubeee_sandbox",
          planId,
          billingCycle,
          reusedOrder: true,
        });
      }
    }
  }

  const currentSub = await getEffectiveSubscription(user.id);
  const currentTier = PLANS[currentSub.planId].tierOrder;
  const nextTier = PLANS[planId].tierOrder;
  const actionType =
    currentSub.planId === "free"
      ? "subscribe"
      : nextTier > currentTier
        ? "upgrade"
        : nextTier < currentTier
          ? "downgrade"
          : "renew";

  const amountInr = PLANS[planId].pricingInr[billingCycle];
  const amountPaise = Math.round(amountInr * 100);
  const invoiceNumber = `INV-UTB-${new Date().getFullYear()}-${String(
    Math.floor(100000 + Math.random() * 900000)
  )}`;

  let orderId = `order_utb_${generateId("rzp").slice(-10)}`;
  let mode: "razorpay" | "sandbox" = "sandbox";

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (keyId && keySecret) {
    try {
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const order = await razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: invoiceNumber,
        notes: {
          userId: user.id,
          planId,
          billingCycle,
          actionType,
        },
      });
      orderId = order.id;
      mode = "razorpay";
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Razorpay order error: ${err.message}`
              : "Failed to initialize Razorpay order.",
        },
        { status: 502 }
      );
    }
  }

  const tx = await createPaymentTransaction({
    id: generateId("tx"),
    userId: user.id,
    orderId,
    paymentId: null,
    invoiceNumber,
    planId,
    billingCycle,
    actionType,
    amountInr,
    amountPaise,
    currency: "INR",
    paymentStatus: "created",
    paymentMethod: null,
    signature: null,
    idempotencyKey: body.idempotencyKey || null,
    failureReason: null,
    subscriptionStartDate: null,
    expiryDate: null,
    renewalInfo: PLANS[planId].renewalPolicy,
    createdAt: new Date().toISOString(),
    verifiedAt: null,
  });

  return NextResponse.json({
    orderId: tx.orderId,
    invoiceNumber: tx.invoiceNumber,
    amountInr: tx.amountInr,
    amountPaise: tx.amountPaise,
    currency: "INR",
    mode,
    keyId: keyId || "rzp_test_utubeee_sandbox",
    planId,
    billingCycle,
    actionType,
    prefill: {
      name: user.name,
      email: user.email,
      contact: user.mobile,
    },
  });
}
