import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { generateId } from "@/lib/crypto";
import { getIstClockInfo } from "@/lib/ist";
import { canPlanAccessQuality, canPlanAccessVideo, PLANS } from "@/lib/plans";
import { getEffectiveSubscription, registerDownloadDevice } from "./users-repo";
import type { DownloadRecord, PlanId, VideoItem, VideoQuality } from "@/lib/types";

function mapDownloadRow(r: Record<string, unknown>): DownloadRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    videoId: String(r.video_id),
    videoTitle: String(r.video_title),
    thumbnailUrl: String(r.thumbnail_url),
    downloadTimestamp: new Date(String(r.download_timestamp)).toISOString(),
    downloadDateIst: String(r.download_date_ist),
    downloadMonthIst: String(r.download_month_ist),
    ipAddress: String(r.ip_address),
    deviceId: String(r.device_id),
    deviceInfo: String(r.device_info),
    deviceType: r.device_type as DownloadRecord["deviceType"],
    browser: String(r.browser),
    os: String(r.os),
    subscriptionPlan: r.subscription_plan as PlanId,
    quality: r.quality as VideoQuality,
    fileSizeBytes: Number(r.file_size_bytes),
    status: r.status as DownloadRecord["status"],
    quotaCounted: Boolean(r.quota_counted),
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
    failureReason: r.failure_reason ? String(r.failure_reason) : null,
  };
}

export interface DownloadQuotaSummary {
  planId: PlanId;
  dailyLimit: number; // -1 = unlimited
  monthlyLimit: number;
  dailyUsed: number;
  monthlyUsed: number;
  dailyRemaining: number; // -1 = unlimited
  monthlyRemaining: number;
  dateKey: string;
  monthKey: string;
}

export async function getDownloadQuotaSummary(
  userId: string,
  planId: PlanId
): Promise<DownloadQuotaSummary> {
  const ist = getIstClockInfo();
  const plan = PLANS[planId];

  let dailyUsed = 0;
  let monthlyUsed = 0;

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const [dRes, mRes] = await Promise.all([
      pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM downloads WHERE user_id=$1 AND download_date_ist=$2 AND quota_counted=TRUE AND status IN ('initiated','downloading','completed')`,
        [userId, ist.dateKey]
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM downloads WHERE user_id=$1 AND download_month_ist=$2 AND quota_counted=TRUE AND status IN ('initiated','downloading','completed')`,
        [userId, ist.monthKey]
      ),
    ]);
    dailyUsed = Number(dRes.rows[0]?.count ?? 0);
    monthlyUsed = Number(mRes.rows[0]?.count ?? 0);
  } else {
    const state = await readFallbackState();
    const counted = state.downloads.filter(
      (d) =>
        d.userId === userId &&
        d.quotaCounted &&
        (d.status === "initiated" || d.status === "downloading" || d.status === "completed")
    );
    dailyUsed = counted.filter((d) => d.downloadDateIst === ist.dateKey).length;
    monthlyUsed = counted.filter((d) => d.downloadMonthIst === ist.monthKey).length;
  }

  return {
    planId,
    dailyLimit: plan.dailyDownloadLimit,
    monthlyLimit: plan.monthlyDownloadLimit,
    dailyUsed,
    monthlyUsed,
    dailyRemaining:
      plan.dailyDownloadLimit === -1 ? -1 : Math.max(0, plan.dailyDownloadLimit - dailyUsed),
    monthlyRemaining:
      plan.monthlyDownloadLimit === -1 ? -1 : Math.max(0, plan.monthlyDownloadLimit - monthlyUsed),
    dateKey: ist.dateKey,
    monthKey: ist.monthKey,
  };
}

export async function listUserDownloads(userId: string): Promise<DownloadRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM downloads WHERE user_id=$1 ORDER BY download_timestamp DESC LIMIT 100`,
      [userId]
    );
    return res.rows.map(mapDownloadRow);
  }
  const state = await readFallbackState();
  return state.downloads
    .filter((d) => d.userId === userId)
    .sort((a, b) => b.downloadTimestamp.localeCompare(a.downloadTimestamp))
    .slice(0, 100);
}

export async function authorizeAndCreateDownload(params: {
  userId: string;
  video: VideoItem;
  quality: VideoQuality;
  ipAddress: string;
  deviceId: string;
  deviceInfo: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  browser: string;
  os: string;
  idempotencyKey?: string;
}): Promise<
  | {
      ok: true;
      record: DownloadRecord;
      quota: DownloadQuotaSummary;
      reusedWithoutQuota: boolean;
    }
  | { ok: false; code: number; error: string }
> {
  // 1. Validate subscription & auto-downgrade expired subscriptions before download
  const sub = await getEffectiveSubscription(params.userId);
  const plan = PLANS[sub.planId];

  // 2. Verify video & quality accessibility
  if (!canPlanAccessVideo(sub.planId, params.video.requiredPlan)) {
    return {
      ok: false,
      code: 403,
      error: `This video requires the ${PLANS[params.video.requiredPlan].name} plan or higher. Upgrade in Subscriptions to download.`,
    };
  }
  if (!canPlanAccessQuality(sub.planId, params.quality)) {
    return {
      ok: false,
      code: 403,
      error: `Quality ${params.quality} is not included in your ${plan.name} plan (max ${plan.maxQuality}).`,
    };
  }

  // 3. Enforce registered device limit
  const devCheck = await registerDownloadDevice(
    params.userId,
    {
      deviceId: params.deviceId,
      label: `${params.browser} on ${params.os}`,
      deviceType: params.deviceType,
      browser: params.browser,
      os: params.os,
      registeredAt: new Date().toISOString(),
      lastUsedAt: new Date().toISOString(),
    },
    plan.maxRegisteredDevices
  );
  if (!devCheck.allowed) {
    return { ok: false, code: 403, error: devCheck.reason || "Device limit exceeded." };
  }

  const ist = getIstClockInfo();
  const nowIso = new Date().toISOString();
  const qualityMultiplier =
    params.quality === "2160p"
      ? 2.2
      : params.quality === "1440p"
        ? 1.5
        : params.quality === "1080p"
          ? 1
          : params.quality === "720p"
            ? 0.65
            : 0.4;
  const estSize = Math.round(params.video.fileSizeBytes * qualityMultiplier);

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Advisory lock per user to prevent simultaneous cross-device quota race
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [params.userId]);

      // Repeated refresh / idempotency check
      if (params.idempotencyKey) {
        const idemRes = await client.query(
          `SELECT * FROM downloads WHERE user_id=$1 AND idempotency_key=$2 LIMIT 1`,
          [params.userId, params.idempotencyKey]
        );
        if (idemRes.rows[0]) {
          await client.query("COMMIT");
          const quota = await getDownloadQuotaSummary(params.userId, sub.planId);
          return {
            ok: true,
            record: mapDownloadRow(idemRes.rows[0]),
            quota,
            reusedWithoutQuota: true,
          };
        }
      }

      // Duplicate download protection: same user + video + quality on same IST day doesn't burn another quota slot
      const dupRes = await client.query(
        `SELECT * FROM downloads WHERE user_id=$1 AND video_id=$2 AND quality=$3 AND download_date_ist=$4 AND status='completed' LIMIT 1`,
        [params.userId, params.video.id, params.quality, ist.dateKey]
      );
      const isDuplicateToday = Boolean(dupRes.rows[0]);

      if (!isDuplicateToday) {
        const [dRes, mRes] = await Promise.all([
          client.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM downloads WHERE user_id=$1 AND download_date_ist=$2 AND quota_counted=TRUE AND status IN ('initiated','downloading','completed')`,
            [params.userId, ist.dateKey]
          ),
          client.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM downloads WHERE user_id=$1 AND download_month_ist=$2 AND quota_counted=TRUE AND status IN ('initiated','downloading','completed')`,
            [params.userId, ist.monthKey]
          ),
        ]);
        const dCount = Number(dRes.rows[0]?.count ?? 0);
        const mCount = Number(mRes.rows[0]?.count ?? 0);

        if (plan.dailyDownloadLimit !== -1 && dCount >= plan.dailyDownloadLimit) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            code: 429,
            error: `Daily download limit reached (${dCount}/${plan.dailyDownloadLimit} for ${plan.name} plan). Resets at 12:00 AM IST or upgrade your plan.`,
          };
        }
        if (plan.monthlyDownloadLimit !== -1 && mCount >= plan.monthlyDownloadLimit) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            code: 429,
            error: `Monthly download limit reached (${mCount}/${plan.monthlyDownloadLimit} for ${plan.name} plan).`,
          };
        }
      }

      const rec: DownloadRecord = {
        id: generateId("dl"),
        userId: params.userId,
        videoId: params.video.id,
        videoTitle: params.video.title,
        thumbnailUrl: params.video.thumbnailUrl,
        downloadTimestamp: nowIso,
        downloadDateIst: ist.dateKey,
        downloadMonthIst: ist.monthKey,
        ipAddress: params.ipAddress,
        deviceId: params.deviceId,
        deviceInfo: params.deviceInfo,
        deviceType: params.deviceType,
        browser: params.browser,
        os: params.os,
        subscriptionPlan: sub.planId,
        quality: params.quality,
        fileSizeBytes: estSize,
        status: "initiated",
        quotaCounted: !isDuplicateToday,
        idempotencyKey: params.idempotencyKey || null,
        failureReason: null,
      };

      await client.query(
        `INSERT INTO downloads (id, user_id, video_id, video_title, thumbnail_url, download_timestamp, download_date_ist, download_month_ist, ip_address, device_id, device_info, device_type, browser, os, subscription_plan, quality, file_size_bytes, status, quota_counted, idempotency_key, failure_reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [
          rec.id,
          rec.userId,
          rec.videoId,
          rec.videoTitle,
          rec.thumbnailUrl,
          rec.downloadTimestamp,
          rec.downloadDateIst,
          rec.downloadMonthIst,
          rec.ipAddress,
          rec.deviceId,
          rec.deviceInfo,
          rec.deviceType,
          rec.browser,
          rec.os,
          rec.subscriptionPlan,
          rec.quality,
          rec.fileSizeBytes,
          rec.status,
          rec.quotaCounted,
          rec.idempotencyKey,
          rec.failureReason,
        ]
      );
      await client.query("COMMIT");
      const quota = await getDownloadQuotaSummary(params.userId, sub.planId);
      return { ok: true, record: rec, quota, reusedWithoutQuota: isDuplicateToday };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  return mutateFallbackState((state) => {
    if (params.idempotencyKey) {
      const idem = state.downloads.find(
        (d) => d.userId === params.userId && d.idempotencyKey === params.idempotencyKey
      );
      if (idem) {
        const counted = state.downloads.filter(
          (d) =>
            d.userId === params.userId &&
            d.quotaCounted &&
            (d.status === "initiated" || d.status === "downloading" || d.status === "completed")
        );
        const dailyUsed = counted.filter((d) => d.downloadDateIst === ist.dateKey).length;
        const monthlyUsed = counted.filter((d) => d.downloadMonthIst === ist.monthKey).length;
        return {
          ok: true as const,
          record: idem,
          reusedWithoutQuota: true,
          quota: {
            planId: sub.planId,
            dailyLimit: plan.dailyDownloadLimit,
            monthlyLimit: plan.monthlyDownloadLimit,
            dailyUsed,
            monthlyUsed,
            dailyRemaining:
              plan.dailyDownloadLimit === -1 ? -1 : Math.max(0, plan.dailyDownloadLimit - dailyUsed),
            monthlyRemaining:
              plan.monthlyDownloadLimit === -1
                ? -1
                : Math.max(0, plan.monthlyDownloadLimit - monthlyUsed),
            dateKey: ist.dateKey,
            monthKey: ist.monthKey,
          },
        };
      }
    }

    const isDuplicateToday = state.downloads.some(
      (d) =>
        d.userId === params.userId &&
        d.videoId === params.video.id &&
        d.quality === params.quality &&
        d.downloadDateIst === ist.dateKey &&
        d.status === "completed"
    );

    const counted = state.downloads.filter(
      (d) =>
        d.userId === params.userId &&
        d.quotaCounted &&
        (d.status === "initiated" || d.status === "downloading" || d.status === "completed")
    );
    const dailyUsed = counted.filter((d) => d.downloadDateIst === ist.dateKey).length;
    const monthlyUsed = counted.filter((d) => d.downloadMonthIst === ist.monthKey).length;

    if (!isDuplicateToday) {
      if (plan.dailyDownloadLimit !== -1 && dailyUsed >= plan.dailyDownloadLimit) {
        return {
          ok: false as const,
          code: 429,
          error: `Daily download limit reached (${dailyUsed}/${plan.dailyDownloadLimit} for ${plan.name} plan). Resets at 12:00 AM IST or upgrade your plan.`,
        };
      }
      if (plan.monthlyDownloadLimit !== -1 && monthlyUsed >= plan.monthlyDownloadLimit) {
        return {
          ok: false as const,
          code: 429,
          error: `Monthly download limit reached (${monthlyUsed}/${plan.monthlyDownloadLimit} for ${plan.name} plan).`,
        };
      }
    }

    const rec: DownloadRecord = {
      id: generateId("dl"),
      userId: params.userId,
      videoId: params.video.id,
      videoTitle: params.video.title,
      thumbnailUrl: params.video.thumbnailUrl,
      downloadTimestamp: nowIso,
      downloadDateIst: ist.dateKey,
      downloadMonthIst: ist.monthKey,
      ipAddress: params.ipAddress,
      deviceId: params.deviceId,
      deviceInfo: params.deviceInfo,
      deviceType: params.deviceType,
      browser: params.browser,
      os: params.os,
      subscriptionPlan: sub.planId,
      quality: params.quality,
      fileSizeBytes: estSize,
      status: "initiated",
      quotaCounted: !isDuplicateToday,
      idempotencyKey: params.idempotencyKey || null,
      failureReason: null,
    };
    state.downloads.unshift(rec);

    const newDailyUsed = dailyUsed + (rec.quotaCounted ? 1 : 0);
    const newMonthlyUsed = monthlyUsed + (rec.quotaCounted ? 1 : 0);
    return {
      ok: true as const,
      record: rec,
      reusedWithoutQuota: isDuplicateToday,
      quota: {
        planId: sub.planId,
        dailyLimit: plan.dailyDownloadLimit,
        monthlyLimit: plan.monthlyDownloadLimit,
        dailyUsed: newDailyUsed,
        monthlyUsed: newMonthlyUsed,
        dailyRemaining:
          plan.dailyDownloadLimit === -1
            ? -1
            : Math.max(0, plan.dailyDownloadLimit - newDailyUsed),
        monthlyRemaining:
          plan.monthlyDownloadLimit === -1
            ? -1
            : Math.max(0, plan.monthlyDownloadLimit - newMonthlyUsed),
        dateKey: ist.dateKey,
        monthKey: ist.monthKey,
      },
    };
  });
}

export async function updateDownloadStatus(params: {
  downloadId: string;
  userId: string;
  status: DownloadRecord["status"];
  failureReason?: string;
}): Promise<DownloadRecord | null> {
  // Interrupted or failed downloads release the quota slot so users aren't penalized
  const quotaCounted =
    params.status === "interrupted" || params.status === "failed" ? false : undefined;

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `UPDATE downloads
       SET status=$3,
           failure_reason=COALESCE($4, failure_reason),
           quota_counted=COALESCE($5, quota_counted)
       WHERE id=$1 AND user_id=$2 RETURNING *`,
      [
        params.downloadId,
        params.userId,
        params.status,
        params.failureReason ?? null,
        quotaCounted ?? null,
      ]
    );
    return res.rows[0] ? mapDownloadRow(res.rows[0]) : null;
  }

  return mutateFallbackState((state) => {
    const rec = state.downloads.find(
      (d) => d.id === params.downloadId && d.userId === params.userId
    );
    if (!rec) return null;
    rec.status = params.status;
    if (params.failureReason) rec.failureReason = params.failureReason;
    if (typeof quotaCounted === "boolean") rec.quotaCounted = quotaCounted;
    return rec;
  });
}
