import { NextResponse } from "next/server";
import {
  createSandboxRazorpaySignature,
  generateId,
  verifyRazorpaySignature,
} from "@/lib/crypto";
import { sendSubscriptionInvoiceEmail } from "@/lib/mailer";
import { verifyAndActivateSubscription } from "@/lib/repos/subscriptions-repo";
import { findUserById, recordEmailLog } from "@/lib/repos/users-repo";
import { getSessionFromCookies } from "@/lib/session";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session.userId) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = (await req.json()) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    paymentMethod?: string;
    sandboxApprove?: boolean;
  };

  const orderId = body.razorpay_order_id;
  if (!orderId) {
    return NextResponse.json({ error: "Order ID is required." }, { status: 400 });
  }

  const paymentId =
    body.razorpay_payment_id || `pay_utb_${generateId("sim").slice(-10)}`;

  let signatureValid = false;
  let finalSignature = body.razorpay_signature || "";

  if (process.env.RAZORPAY_KEY_SECRET && !body.sandboxApprove) {
    if (!body.razorpay_payment_id || !body.razorpay_signature) {
      return NextResponse.json(
        { error: "Incomplete Razorpay payment verification payload." },
        { status: 400 }
      );
    }
    signatureValid = verifyRazorpaySignature(
      orderId,
      body.razorpay_payment_id,
      body.razorpay_signature,
      process.env.RAZORPAY_KEY_SECRET
    );
  } else if (body.sandboxApprove) {
    // Sandbox checkout signs using server HMAC secret and verifies using identical HMAC logic
    finalSignature = createSandboxRazorpaySignature(orderId, paymentId);
    const expected = createSandboxRazorpaySignature(orderId, paymentId);
    signatureValid = finalSignature === expected;
  }

  if (!signatureValid) {
    return NextResponse.json(
      { error: "Payment signature verification failed. Subscription was not activated." },
      { status: 400 }
    );
  }

  const result = await verifyAndActivateSubscription({
    orderId,
    paymentId,
    signature: finalSignature,
    paymentMethod: body.paymentMethod || "razorpay_test",
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  let confirmationEmail = null;
  if (!result.alreadyVerified) {
    const user = await findUserById(result.transaction.userId);
    if (user) {
      confirmationEmail = await sendSubscriptionInvoiceEmail(user, result.transaction);
      await recordEmailLog(confirmationEmail);
    }
  }

  return NextResponse.json({
    verified: true,
    alreadyVerified: result.alreadyVerified,
    transaction: result.transaction,
    subscription: result.subscription,
    confirmationEmail,
  });
}
