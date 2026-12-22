"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  FileText,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  BILLING_CYCLE_LABELS,
  formatInr,
  PLAN_LIST,
  PLANS,
  type PlanDefinition,
} from "@/lib/plans";
import type {
  BillingCycle,
  EmailLogRecord,
  PaymentTransaction,
  PlanId,
  SubscriptionRecord,
} from "@/lib/types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: Record<string, unknown>) => void) => void;
    };
  }
}

interface PendingCheckout {
  orderId: string;
  invoiceNumber: string;
  amountInr: number;
  amountPaise: number;
  planId: PlanId;
  billingCycle: BillingCycle;
  actionType: string;
  keyId: string;
  mode: "razorpay" | "sandbox";
  prefill: { name: string; email: string; contact: string };
}

export default function SubscriptionsPage() {
  const { user, refreshSession } = useApp();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [invoiceEmails, setInvoiceEmails] = useState<EmailLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [sandboxMethod, setSandboxMethod] = useState<
    "razorpay_upi" | "razorpay_card" | "razorpay_netbanking"
  >("razorpay_upi");
  const [processing, setProcessing] = useState(false);
  const [banner, setBanner] = useState<{
    type: "ok" | "err" | "info";
    text: string;
  } | null>(null);
  const [activeEmailModal, setActiveEmailModal] = useState<EmailLogRecord | null>(null);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/subscriptions", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSubscription(data.subscription);
        setTransactions(data.transactions || []);
        setInvoiceEmails(data.invoiceEmails || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if (window.Razorpay) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

  const startCheckout = async (plan: PlanDefinition, reuseKey?: string) => {
    setBanner(null);
    if (plan.id === "free") {
      await handleManage("downgrade_free");
      return;
    }

    const idemKey =
      reuseKey || `ord_${plan.id}_${billingCycle}_${Date.now()}`;
    setLastIdempotencyKey(idemKey);
    setProcessing(true);

    try {
      const res = await fetch("/api/subscriptions/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          billingCycle,
          idempotencyKey: idemKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Unable to create order." });
        return;
      }

      if (data.mode === "razorpay") {
        const loaded = await loadRazorpayScript();
        if (loaded && window.Razorpay) {
          const rzp = new window.Razorpay({
            key: data.keyId,
            amount: data.amountPaise,
            currency: "INR",
            name: "utubeee",
            description: `${plan.name} (${billingCycle}) Membership`,
            order_id: data.orderId,
            prefill: data.prefill,
            theme: { color: "#ff0033" },
            handler: async (response: Record<string, string>) => {
              await verifyPayment({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                paymentMethod: "razorpay_test",
                sandboxApprove: false,
              });
            },
            modal: {
              ondismiss: async () => {
                await recordFailure(
                  data.orderId,
                  "cancelled",
                  "Checkout closed by user before completion."
                );
              },
            },
          });
          rzp.on("payment.failed", async (resp: Record<string, unknown>) => {
            const errObj = resp.error as { description?: string } | undefined;
            await recordFailure(
              data.orderId,
              "failed",
              errObj?.description || "Razorpay test payment failed."
            );
          });
          rzp.open();
          return;
        }
      }

      // Built-in Razorpay Test Sandbox Checkout Simulator
      setPendingCheckout(data);
    } finally {
      setProcessing(false);
    }
  };

  const verifyPayment = async (payload: {
    razorpay_order_id: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    paymentMethod: string;
    sandboxApprove: boolean;
  }) => {
    setProcessing(true);
    try {
      const res = await fetch("/api/subscriptions/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          type: "err",
          text: data.error || "Payment verification failed.",
        });
        return;
      }
      setPendingCheckout(null);
      setBanner({
        type: "ok",
        text: data.alreadyVerified
          ? "Payment already verified earlier (duplicate activation prevented)."
          : `Payment verified! ${PLANS[data.subscription.planId as PlanId].name} plan activated & confirmation invoice email sent to ${user?.email}.`,
      });
      await Promise.all([loadData(), refreshSession()]);
    } finally {
      setProcessing(false);
    }
  };

  const recordFailure = async (
    orderId: string,
    status: "failed" | "cancelled",
    reason: string
  ) => {
    setProcessing(true);
    try {
      await fetch("/api/subscriptions/fail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status, reason }),
      });
      setPendingCheckout(null);
      setBanner({
        type: status === "cancelled" ? "info" : "err",
        text: `${status === "cancelled" ? "Payment Cancelled" : "Payment Failed"}: ${reason} Subscription remained unchanged.`,
      });
      await loadData();
    } finally {
      setProcessing(false);
    }
  };

  const handleManage = async (
    action: "cancel" | "downgrade_free" | "simulate_expire"
  ) => {
    setBanner(null);
    const res = await fetch("/api/subscriptions/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: data.error || "Action failed." });
      return;
    }
    setBanner({
      type: "info",
      text:
        action === "cancel"
          ? "Auto-renewal cancelled. You keep premium access until the current expiry date."
          : action === "simulate_expire"
            ? "Subscription expiry simulated — automatically downgraded back to Free plan while preserving watch history!"
            : "Switched to Free plan.",
    });
    await Promise.all([loadData(), refreshSession()]);
  };

  const currentPlanId: PlanId = subscription?.planId || "free";
  const currentPlan = PLANS[currentPlanId];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-8">
      {/* Header & Current Subscription Dashboard */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
            <Crown className="w-7 h-7 text-amber-500" />
            INR Subscriptions &amp; Razorpay Billing
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Compare plans in INR, pay via Razorpay Test Integration, manage renewals, and download GST/INR receipts.
          </p>
        </div>

        {/* Billing Cycle Toggle */}
        <div className="inline-flex rounded-full border border-zinc-300 dark:border-zinc-700 p-1 bg-zinc-100 dark:bg-zinc-900 self-start">
          {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map((cycle) => (
            <button
              key={cycle}
              type="button"
              onClick={() => setBillingCycle(cycle)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                billingCycle === cycle
                  ? "bg-[#ff0033] text-white shadow"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              {BILLING_CYCLE_LABELS[cycle].label}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-2xl p-4 text-sm flex items-center gap-2.5 border ${
            banner.type === "err"
              ? "bg-red-500/10 border-red-500/30 text-red-500"
              : banner.type === "ok"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                : "bg-amber-500/10 border-amber-500/30 text-amber-500"
          }`}
        >
          {banner.type === "ok" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Active Subscription Status Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
        <div>
          <p className="text-xs text-zinc-500 uppercase font-bold">Active Plan</p>
          <p className="text-xl font-extrabold mt-0.5 flex items-center gap-2">
            {currentPlan.name}
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
              {subscription?.status?.toUpperCase() || "ACTIVE"}
            </span>
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {currentPlan.maxQuality} max ·{" "}
            {currentPlan.dailyDownloadLimit === -1
              ? "Unlimited downloads"
              : `${currentPlan.dailyDownloadLimit} download(s)/day`}
          </p>
        </div>

        <div>
          <p className="text-xs text-zinc-500 uppercase font-bold">Validity &amp; Expiry</p>
          <p className="text-sm font-semibold mt-1">
            {subscription?.expiresAt
              ? new Date(subscription.expiresAt).toLocaleDateString("en-IN", {
                  dateStyle: "medium",
                })
              : "No expiry (Free Plan)"}
          </p>
          <p className="text-xs text-zinc-500 mt-0.5">
            Next Renewal:{" "}
            {subscription?.nextRenewalDate
              ? new Date(subscription.nextRenewalDate).toLocaleDateString("en-IN")
              : "None"}
          </p>
        </div>

        <div>
          <p className="text-xs text-zinc-500 uppercase font-bold">Renewal Policy</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
            {currentPlan.renewalPolicy}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 md:justify-end">
          {currentPlanId !== "free" && (
            <>
              <button
                type="button"
                onClick={() => startCheckout(currentPlan)}
                className="px-3.5 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-bold"
              >
                Renew Now
              </button>
              {subscription?.status === "active" && (
                <button
                  type="button"
                  onClick={() => handleManage("cancel")}
                  className="px-3.5 py-1.5 rounded-full border border-red-500/40 text-red-500 text-xs font-bold hover:bg-red-500/10"
                >
                  Cancel Renewal
                </button>
              )}
              <button
                type="button"
                onClick={() => handleManage("simulate_expire")}
                className="px-3 py-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-[11px] font-semibold"
              >
                Test Auto-Expiry
              </button>
            </>
          )}
          {lastIdempotencyKey && (
            <button
              type="button"
              onClick={() => startCheckout(PLANS.bronze, lastIdempotencyKey)}
              className="px-3 py-1.5 rounded-full border border-amber-500/40 text-amber-500 text-[11px] font-semibold"
            >
              Test Duplicate Order Guard
            </button>
          )}
        </div>
      </div>

      {/* 4-Tier Plan Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {PLAN_LIST.map((plan) => {
          const price = plan.pricingInr[billingCycle];
          const isCurrent = plan.id === currentPlanId;
          const isUpgrade = plan.tierOrder > currentPlan.tierOrder;
          const isDowngrade = plan.tierOrder < currentPlan.tierOrder;

          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between transition ${
                plan.id === "gold"
                  ? "border-amber-500/60 bg-gradient-to-b from-amber-500/10 to-transparent shadow-lg"
                  : isCurrent
                    ? "border-[#ff0033] bg-[#ff0033]/5"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40"
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${plan.badgeColor}`}
                  >
                    {plan.name.toUpperCase()}
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-bold text-[#ff0033]">
                      CURRENT PLAN
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-3xl font-extrabold">
                    {formatInr(price)}
                    <span className="text-xs font-normal text-zinc-500 ml-1">
                      / {billingCycle === "monthly" ? "mo" : billingCycle === "quarterly" ? "qtr" : "yr"}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {plan.tagline}
                  </p>
                </div>

                <ul className="space-y-2 text-xs">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={processing || (isCurrent && plan.id === "free")}
                onClick={() => startCheckout(plan)}
                className={`mt-6 w-full py-2.5 rounded-full text-xs font-bold transition ${
                  isCurrent && plan.id === "free"
                    ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-500 cursor-default"
                    : plan.id === "gold"
                      ? "bg-amber-500 text-black hover:bg-amber-400"
                      : "bg-[#ff0033] text-white hover:bg-red-600"
                }`}
              >
                {isCurrent
                  ? plan.id === "free"
                    ? "Current Free Plan"
                    : `Renew ${plan.name}`
                  : isUpgrade
                    ? `Upgrade to ${plan.name} (${formatInr(price)})`
                    : isDowngrade
                      ? `Downgrade to ${plan.name}`
                      : `Choose ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Billing History & Confirmation Emails */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#ff0033]" /> Billing &amp; Transaction History (INR)
          </h2>
          {loading ? (
            <p className="text-xs text-zinc-500">Loading billing records...</p>
          ) : transactions.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No transactions yet. Select Bronze, Silver, or Gold above to test Razorpay INR checkout!
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      {tx.invoiceNumber} · {PLANS[tx.planId].name} ({tx.billingCycle})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        tx.paymentStatus === "paid"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : tx.paymentStatus === "created"
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-red-500/15 text-red-500"
                      }`}
                    >
                      {tx.paymentStatus}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between text-zinc-500 gap-2">
                    <span>
                      Amount: <strong className="text-zinc-900 dark:text-white">{formatInr(tx.amountInr)}</strong> ({tx.currency})
                    </span>
                    <span>Order: {tx.orderId}</span>
                  </div>
                  {tx.paymentId && (
                    <p className="text-zinc-500">Payment ID: {tx.paymentId}</p>
                  )}
                  {tx.failureReason && (
                    <p className="text-red-500">Reason: {tx.failureReason}</p>
                  )}
                  {tx.paymentStatus === "created" && (
                    <button
                      type="button"
                      onClick={() =>
                        verifyPayment({
                          razorpay_order_id: tx.orderId,
                          paymentMethod: "razorpay_reconcile",
                          sandboxApprove: true,
                        })
                      }
                      className="inline-flex items-center gap-1 text-blue-500 font-bold hover:underline pt-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Recover / Reconcile Interrupted Payment
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Mail className="w-4 h-4 text-blue-500" /> Confirmation Emails &amp; Receipts
          </h2>
          {invoiceEmails.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Confirmation emails with your invoice, payment ID, validity period, and support details appear here immediately after purchase.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {invoiceEmails.map((em) => (
                <div
                  key={em.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{em.subject}</p>
                    <p className="text-zinc-500">
                      To: {em.recipientEmail} · {em.deliveryStatus} ·{" "}
                      {new Date(em.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveEmailModal(em)}
                    className="px-3 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black font-bold shrink-0"
                  >
                    View Receipt
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Razorpay Test Sandbox Checkout Modal */}
      {pendingCheckout && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-2xl">
            <div className="bg-[#0b192c] text-white p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-blue-300 font-bold">
                  Razorpay Test Mode Checkout
                </p>
                <h3 className="font-extrabold text-lg">
                  utubeee · {PLANS[pendingCheckout.planId].name} ({pendingCheckout.billingCycle})
                </h3>
                <p className="text-xs text-zinc-300">
                  Order: {pendingCheckout.orderId} · {pendingCheckout.invoiceNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-extrabold">
                  {formatInr(pendingCheckout.amountInr)}
                </p>
                <p className="text-[10px] text-blue-200">INR</p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-500 uppercase">
                  Select Test Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: "razorpay_upi", label: "UPI (Test)" },
                    { id: "razorpay_card", label: "Card (Test)" },
                    { id: "razorpay_netbanking", label: "Netbanking" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setSandboxMethod(
                          m.id as "razorpay_upi" | "razorpay_card" | "razorpay_netbanking"
                        )
                      }
                      className={`py-2 px-2 rounded-xl border font-semibold ${
                        sandboxMethod === m.id
                          ? "border-[#ff0033] bg-[#ff0033]/10 text-[#ff0033]"
                          : "border-zinc-300 dark:border-zinc-700"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-800 p-3 rounded-xl space-y-1">
                <p className="font-semibold flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  HMAC-SHA256 Server Signature Verification
                </p>
                <p>
                  Test edge cases below: verify success, simulate payment failure, cancel checkout, or close on network interruption to recover later.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() =>
                    verifyPayment({
                      razorpay_order_id: pendingCheckout.orderId,
                      paymentMethod: sandboxMethod,
                      sandboxApprove: true,
                    })
                  }
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  Pay {formatInr(pendingCheckout.amountInr)} (Simulate Success)
                </button>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() =>
                      recordFailure(
                        pendingCheckout.orderId,
                        "failed",
                        "Insufficient test balance / bank declined"
                      )
                    }
                    className="py-2 rounded-xl border border-red-500/40 text-red-500 font-semibold flex items-center justify-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Fail
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() =>
                      recordFailure(
                        pendingCheckout.orderId,
                        "cancelled",
                        "User cancelled Razorpay popup"
                      )
                    }
                    className="py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setPendingCheckout(null);
                      setBanner({
                        type: "info",
                        text: "Network interruption simulated! Order remains 'created' in Billing History — click Recover/Reconcile there to verify safely.",
                      });
                      loadData();
                    }}
                    className="py-2 rounded-xl border border-amber-500/40 text-amber-500 font-semibold"
                  >
                    Drop Net
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Invoice Modal */}
      {activeEmailModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-xl w-full rounded-2xl bg-white text-zinc-900 p-4 space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2">
              <p className="font-bold text-sm">{activeEmailModal.subject}</p>
              <button
                type="button"
                onClick={() => setActiveEmailModal(null)}
                className="p-1 rounded hover:bg-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              dangerouslySetInnerHTML={{ __html: activeEmailModal.htmlBody }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
