import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { computeExpiryDate, PLANS } from "@/lib/plans";
import type { BillingCycle, PaymentTransaction, PlanId, SubscriptionRecord } from "@/lib/types";

function mapTxRow(r: Record<string, unknown>): PaymentTransaction {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    orderId: String(r.order_id),
    paymentId: r.payment_id ? String(r.payment_id) : null,
    invoiceNumber: String(r.invoice_number),
    planId: r.plan_id as PlanId,
    billingCycle: r.billing_cycle as BillingCycle,
    actionType: r.action_type as PaymentTransaction["actionType"],
    amountInr: Number(r.amount_inr),
    amountPaise: Number(r.amount_paise),
    currency: "INR",
    paymentStatus: r.payment_status as PaymentTransaction["paymentStatus"],
    paymentMethod: r.payment_method ? String(r.payment_method) : null,
    signature: r.signature ? String(r.signature) : null,
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
    failureReason: r.failure_reason ? String(r.failure_reason) : null,
    subscriptionStartDate: r.subscription_start_date
      ? new Date(String(r.subscription_start_date)).toISOString()
      : null,
    expiryDate: r.expiry_date ? new Date(String(r.expiry_date)).toISOString() : null,
    renewalInfo: r.renewal_info ? String(r.renewal_info) : null,
    createdAt: new Date(String(r.created_at)).toISOString(),
    verifiedAt: r.verified_at ? new Date(String(r.verified_at)).toISOString() : null,
  };
}

export async function createPaymentTransaction(tx: PaymentTransaction): Promise<PaymentTransaction> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO payment_transactions (id, user_id, order_id, payment_id, invoice_number, plan_id, billing_cycle, action_type, amount_inr, amount_paise, currency, payment_status, payment_method, signature, idempotency_key, failure_reason, subscription_start_date, expiry_date, renewal_info, created_at, verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        tx.id,
        tx.userId,
        tx.orderId,
        tx.paymentId,
        tx.invoiceNumber,
        tx.planId,
        tx.billingCycle,
        tx.actionType,
        tx.amountInr,
        tx.amountPaise,
        tx.currency,
        tx.paymentStatus,
        tx.paymentMethod,
        tx.signature,
        tx.idempotencyKey,
        tx.failureReason,
        tx.subscriptionStartDate,
        tx.expiryDate,
        tx.renewalInfo,
        tx.createdAt,
        tx.verifiedAt,
      ]
    );
    return tx;
  }
  return mutateFallbackState((state) => {
    state.paymentTransactions.unshift(tx);
    return tx;
  });
}

export async function findTransactionByOrderId(orderId: string): Promise<PaymentTransaction | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM payment_transactions WHERE order_id=$1 LIMIT 1`,
      [orderId]
    );
    return res.rows[0] ? mapTxRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.paymentTransactions.find((t) => t.orderId === orderId) ?? null;
}

export async function findRecentOrderByIdempotency(
  userId: string,
  idempotencyKey: string
): Promise<PaymentTransaction | null> {
  if (!idempotencyKey) return null;
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM payment_transactions WHERE user_id=$1 AND idempotency_key=$2 ORDER BY created_at DESC LIMIT 1`,
      [userId, idempotencyKey]
    );
    return res.rows[0] ? mapTxRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return (
    state.paymentTransactions.find(
      (t) => t.userId === userId && t.idempotencyKey === idempotencyKey
    ) ?? null
  );
}

export async function listUserTransactions(userId: string): Promise<PaymentTransaction[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM payment_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );
    return res.rows.map(mapTxRow);
  }
  const state = await readFallbackState();
  return state.paymentTransactions
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
}

export async function verifyAndActivateSubscription(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  paymentMethod: string;
}): Promise<
  | { ok: true; alreadyVerified: boolean; transaction: PaymentTransaction; subscription: SubscriptionRecord }
  | { ok: false; error: string }
> {
  const now = new Date();
  const nowIso = now.toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const txRes = await client.query(
        `SELECT * FROM payment_transactions WHERE order_id=$1 FOR UPDATE`,
        [params.orderId]
      );
      if (!txRes.rows[0]) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Order not found." };
      }
      const tx = mapTxRow(txRes.rows[0]);
      if (tx.paymentStatus === "paid") {
        // Duplicate payment verification protection
        const subRes = await client.query(
          `SELECT * FROM subscriptions WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 1`,
          [tx.userId]
        );
        await client.query("COMMIT");
        return {
          ok: true,
          alreadyVerified: true,
          transaction: tx,
          subscription: {
            id: String(subRes.rows[0].id),
            userId: String(subRes.rows[0].user_id),
            planId: subRes.rows[0].plan_id as PlanId,
            billingCycle: subRes.rows[0].billing_cycle as BillingCycle,
            status: subRes.rows[0].status as SubscriptionRecord["status"],
            autoRenew: Boolean(subRes.rows[0].auto_renew),
            startedAt: new Date(String(subRes.rows[0].started_at)).toISOString(),
            expiresAt: subRes.rows[0].expires_at ? new Date(String(subRes.rows[0].expires_at)).toISOString() : null,
            nextRenewalDate: subRes.rows[0].next_renewal_date ? new Date(String(subRes.rows[0].next_renewal_date)).toISOString() : null,
            cancelledAt: subRes.rows[0].cancelled_at ? new Date(String(subRes.rows[0].cancelled_at)).toISOString() : null,
            updatedAt: new Date(String(subRes.rows[0].updated_at)).toISOString(),
          },
        };
      }

      const startDate = now;
      const expiryDate = computeExpiryDate(startDate, tx.billingCycle);
      const renewalInfo = PLANS[tx.planId].renewalPolicy;

      const updatedTxRes = await client.query(
        `UPDATE payment_transactions
         SET payment_id=$2, signature=$3, payment_method=$4, payment_status='paid',
             subscription_start_date=$5, expiry_date=$6, renewal_info=$7, verified_at=$8
         WHERE order_id=$1 RETURNING *`,
        [
          params.orderId,
          params.paymentId,
          params.signature,
          params.paymentMethod,
          startDate.toISOString(),
          expiryDate.toISOString(),
          renewalInfo,
          nowIso,
        ]
      );

      const subUpdRes = await client.query(
        `UPDATE subscriptions
         SET plan_id=$2, billing_cycle=$3, status='active', auto_renew=TRUE,
             started_at=$4, expires_at=$5, next_renewal_date=$5, cancelled_at=NULL, updated_at=$6
         WHERE user_id=$1 RETURNING *`,
        [
          tx.userId,
          tx.planId,
          tx.billingCycle,
          startDate.toISOString(),
          expiryDate.toISOString(),
          nowIso,
        ]
      );

      await client.query("COMMIT");
      const s = subUpdRes.rows[0];
      return {
        ok: true,
        alreadyVerified: false,
        transaction: mapTxRow(updatedTxRes.rows[0]),
        subscription: {
          id: String(s.id),
          userId: String(s.user_id),
          planId: s.plan_id as PlanId,
          billingCycle: s.billing_cycle as BillingCycle,
          status: s.status as SubscriptionRecord["status"],
          autoRenew: Boolean(s.auto_renew),
          startedAt: new Date(String(s.started_at)).toISOString(),
          expiresAt: s.expires_at ? new Date(String(s.expires_at)).toISOString() : null,
          nextRenewalDate: s.next_renewal_date ? new Date(String(s.next_renewal_date)).toISOString() : null,
          cancelledAt: null,
          updatedAt: new Date(String(s.updated_at)).toISOString(),
        },
      };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  return mutateFallbackState((state) => {
    const tx = state.paymentTransactions.find((t) => t.orderId === params.orderId);
    if (!tx) return { ok: false, error: "Order not found." };
    const sub = state.subscriptions.find((s) => s.userId === tx.userId);
    if (!sub) return { ok: false, error: "Subscription record not found." };

    if (tx.paymentStatus === "paid") {
      return { ok: true, alreadyVerified: true, transaction: tx, subscription: sub };
    }

    const expiryDate = computeExpiryDate(now, tx.billingCycle);
    tx.paymentId = params.paymentId;
    tx.signature = params.signature;
    tx.paymentMethod = params.paymentMethod;
    tx.paymentStatus = "paid";
    tx.subscriptionStartDate = nowIso;
    tx.expiryDate = expiryDate.toISOString();
    tx.renewalInfo = PLANS[tx.planId].renewalPolicy;
    tx.verifiedAt = nowIso;

    sub.planId = tx.planId;
    sub.billingCycle = tx.billingCycle;
    sub.status = "active";
    sub.autoRenew = true;
    sub.startedAt = nowIso;
    sub.expiresAt = expiryDate.toISOString();
    sub.nextRenewalDate = expiryDate.toISOString();
    sub.cancelledAt = null;
    sub.updatedAt = nowIso;

    return { ok: true, alreadyVerified: false, transaction: tx, subscription: sub };
  });
}

export async function markTransactionFailure(params: {
  orderId: string;
  status: "failed" | "cancelled";
  reason: string;
}): Promise<PaymentTransaction | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `UPDATE payment_transactions SET payment_status=$2, failure_reason=$3 WHERE order_id=$1 AND payment_status='created' RETURNING *`,
      [params.orderId, params.status, params.reason]
    );
    return res.rows[0] ? mapTxRow(res.rows[0]) : await findTransactionByOrderId(params.orderId);
  }

  return mutateFallbackState((state) => {
    const tx = state.paymentTransactions.find((t) => t.orderId === params.orderId);
    if (!tx) return null;
    if (tx.paymentStatus === "created") {
      tx.paymentStatus = params.status;
      tx.failureReason = params.reason;
    }
    return tx;
  });
}

export async function cancelOrDowngradeSubscription(params: {
  userId: string;
  action: "cancel" | "downgrade_free" | "simulate_expire";
}): Promise<SubscriptionRecord | null> {
  const nowIso = new Date().toISOString();
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    if (params.action === "cancel") {
      await pool.query(
        `UPDATE subscriptions SET status='cancelled', auto_renew=FALSE, next_renewal_date=NULL, cancelled_at=$2, updated_at=$2 WHERE user_id=$1`,
        [params.userId, nowIso]
      );
    } else if (params.action === "downgrade_free") {
      await pool.query(
        `UPDATE subscriptions SET plan_id='free', billing_cycle='monthly', status='active', auto_renew=FALSE, expires_at=NULL, next_renewal_date=NULL, cancelled_at=NULL, updated_at=$2 WHERE user_id=$1`,
        [params.userId, nowIso]
      );
    } else if (params.action === "simulate_expire") {
      const pastIso = new Date(Date.now() - 60000).toISOString();
      await pool.query(
        `UPDATE subscriptions SET expires_at=$2, updated_at=$3 WHERE user_id=$1`,
        [params.userId, pastIso, nowIso]
      );
    }
    const res = await pool.query(`SELECT * FROM subscriptions WHERE user_id=$1 LIMIT 1`, [params.userId]);
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: String(r.id),
      userId: String(r.user_id),
      planId: r.plan_id as PlanId,
      billingCycle: r.billing_cycle as BillingCycle,
      status: r.status as SubscriptionRecord["status"],
      autoRenew: Boolean(r.auto_renew),
      startedAt: new Date(String(r.started_at)).toISOString(),
      expiresAt: r.expires_at ? new Date(String(r.expires_at)).toISOString() : null,
      nextRenewalDate: r.next_renewal_date ? new Date(String(r.next_renewal_date)).toISOString() : null,
      cancelledAt: r.cancelled_at ? new Date(String(r.cancelled_at)).toISOString() : null,
      updatedAt: new Date(String(r.updated_at)).toISOString(),
    };
  }

  return mutateFallbackState((state) => {
    const sub = state.subscriptions.find((s) => s.userId === params.userId);
    if (!sub) return null;
    if (params.action === "cancel") {
      sub.status = "cancelled";
      sub.autoRenew = false;
      sub.nextRenewalDate = null;
      sub.cancelledAt = nowIso;
    } else if (params.action === "downgrade_free") {
      sub.planId = "free";
      sub.billingCycle = "monthly";
      sub.status = "active";
      sub.autoRenew = false;
      sub.expiresAt = null;
      sub.nextRenewalDate = null;
      sub.cancelledAt = null;
    } else if (params.action === "simulate_expire") {
      sub.expiresAt = new Date(Date.now() - 60000).toISOString();
    }
    sub.updatedAt = nowIso;
    return sub;
  });
}
