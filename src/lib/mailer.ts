import nodemailer from "nodemailer";
import { generateId } from "./crypto";
import { formatInr, PLANS } from "./plans";
import type { EmailLogRecord, PaymentTransaction, UserProfile } from "./types";

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass },
  });
}

async function dispatchEmail(params: {
  userId: string;
  recipientEmail: string;
  emailType: EmailLogRecord["emailType"];
  subject: string;
  htmlBody: string;
  textBody: string;
  metadata?: Record<string, unknown>;
}): Promise<EmailLogRecord> {
  let deliveryStatus: EmailLogRecord["deliveryStatus"] = "sandbox_preview";
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || "utubeee Support <noreply@utubeee.in>",
        to: params.recipientEmail,
        subject: params.subject,
        html: params.htmlBody,
        text: params.textBody,
      });
      deliveryStatus = "sent_smtp";
    } catch {
      deliveryStatus = "sandbox_preview";
    }
  }

  return {
    id: generateId("eml"),
    userId: params.userId,
    recipientEmail: params.recipientEmail,
    emailType: params.emailType,
    subject: params.subject,
    htmlBody: params.htmlBody,
    textBody: params.textBody,
    deliveryStatus,
    metadata: params.metadata ?? {},
    createdAt: new Date().toISOString(),
  };
}

export async function sendSubscriptionInvoiceEmail(
  user: UserProfile,
  tx: PaymentTransaction
): Promise<EmailLogRecord> {
  const plan = PLANS[tx.planId];
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@utubeee.in";
  const amountFormatted = formatInr(tx.amountInr);
  const startFormatted = tx.subscriptionStartDate
    ? new Date(tx.subscriptionStartDate).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : "Immediate";
  const expiryFormatted = tx.expiryDate
    ? new Date(tx.expiryDate).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : "Lifetime / Free";

  const subject = `[utubeee] Payment Receipt & Invoice ${tx.invoiceNumber} — ${plan.name} Plan (${amountFormatted})`;

  const textBody = [
    `Hi ${user.name},`,
    ``,
    `Thank you for subscribing to utubeee ${plan.name} (${tx.billingCycle})!`,
    ``,
    `Invoice Number: ${tx.invoiceNumber}`,
    `Order ID: ${tx.orderId}`,
    `Payment ID: ${tx.paymentId ?? "N/A"}`,
    `Amount Paid: ${amountFormatted} (${tx.currency})`,
    `Payment Status: ${tx.paymentStatus.toUpperCase()}`,
    `Subscription Start (IST): ${startFormatted}`,
    `Validity Expiry (IST): ${expiryFormatted}`,
    `Renewal Info: ${tx.renewalInfo ?? plan.renewalPolicy}`,
    ``,
    `Need help? Contact ${supportEmail}`,
  ].join("\n");

  const htmlBody = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
    <h2 style="color:#ff0033;margin:0 0 8px;">utubeee Subscription Invoice</h2>
    <p style="color:#374151;">Hi <strong>${user.name}</strong>, your <strong>${plan.name} (${tx.billingCycle})</strong> membership is now active.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Invoice Number</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold;">${tx.invoiceNumber}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Razorpay Payment ID</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${tx.paymentId ?? "N/A"}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Razorpay Order ID</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${tx.orderId}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Amount Paid</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold;">${amountFormatted} (${tx.currency})</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Valid From (IST)</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${startFormatted}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Valid Until (IST)</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${expiryFormatted}</td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Renewal Policy</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${tx.renewalInfo ?? plan.renewalPolicy}</td></tr>
    </table>
    <p style="font-size:13px;color:#6b7280;">Support Contact: <a href="mailto:${supportEmail}">${supportEmail}</a></p>
  </div>`;

  return dispatchEmail({
    userId: user.id,
    recipientEmail: user.email,
    emailType: "subscription_invoice",
    subject,
    htmlBody,
    textBody,
    metadata: {
      invoiceNumber: tx.invoiceNumber,
      orderId: tx.orderId,
      paymentId: tx.paymentId,
      amountInr: tx.amountInr,
      planId: tx.planId,
    },
  });
}

export async function sendSecurityOtpEmail(params: {
  user: UserProfile;
  otpCode: string;
  channel: "email" | "mobile";
  destination: string;
  reason: string;
  location: string;
  browserInfo: string;
}): Promise<EmailLogRecord> {
  const subject = `[utubeee Security] Your OTP verification code is ${params.otpCode}`;
  const textBody = [
    `Hi ${params.user.name},`,
    ``,
    `A login attempt requires verification (${params.reason}).`,
    `OTP Code: ${params.otpCode} (valid for 5 minutes)`,
    `Device/Browser: ${params.browserInfo}`,
    `Approximate Location: ${params.location}`,
    `Channel: ${params.channel.toUpperCase()} (${params.destination})`,
    ``,
    `If this wasn't you, ignore this message and review your Account Security page.`,
  ].join("\n");

  const htmlBody = `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
    <h2 style="color:#ff0033;margin:0 0 8px;">utubeee Security Verification</h2>
    <p>Hi <strong>${params.user.name}</strong>, we detected a sign-in from a new environment: <strong>${params.reason}</strong>.</p>
    <div style="background:#f3f4f6;padding:16px;border-radius:8px;text-align:center;font-size:28px;font-weight:bold;letter-spacing:6px;margin:16px 0;">
      ${params.otpCode}
    </div>
    <p style="font-size:13px;color:#4b5563;">Browser/Device: ${params.browserInfo}<br/>Location: ${params.location}<br/>Expires in 5 minutes.</p>
  </div>`;

  return dispatchEmail({
    userId: params.user.id,
    recipientEmail: params.destination,
    emailType: "security_otp",
    subject,
    htmlBody,
    textBody,
    metadata: {
      otpCode: params.otpCode,
      channel: params.channel,
      reason: params.reason,
    },
  });
}
