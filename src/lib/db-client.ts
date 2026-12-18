import fs from "node:fs";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { Pool } from "pg";
import { createInitialSeedState, type UtubeeeDatabaseState } from "./seed-data";

export interface PgQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface PgClientLike {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<PgQueryResult<T>>;
  release(): void;
}

export interface PgPoolLike {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<PgQueryResult<T>>;
  connect(): Promise<PgClientLike>;
}

const globalForDb = globalThis as unknown as {
  __utubeeePgPool?: PgPoolLike;
  __utubeeePgInitPromise?: Promise<void>;
  __utubeeeMemStore?: UtubeeeDatabaseState;
  __utubeeeWriteLock?: Promise<void>;
};

const DATA_DIR = path.join(process.cwd(), "data");
const FALLBACK_DB_PATH = path.join(DATA_DIR, "utubeee-db.json");

export function getPostgresUrl(): string | null {
  return process.env.NETLIFY_DB_URL || process.env.DATABASE_URL || null;
}

export function isPostgresMode(): boolean {
  return Boolean(getPostgresUrl());
}

/**
 * Shared singleton Postgres pool (supports NETLIFY_DB_URL or any DATABASE_URL).
 */
export function getPgPool(): PgPoolLike {
  if (!globalForDb.__utubeeePgPool) {
    const connectionString = getPostgresUrl();
    if (!connectionString) {
      throw new Error("No NETLIFY_DB_URL or DATABASE_URL configured.");
    }
    globalForDb.__utubeeePgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
    }) as unknown as PgPoolLike;
  }
  return globalForDb.__utubeeePgPool;
}

export async function ensurePgInitialized(): Promise<void> {
  if (!isPostgresMode()) return;
  if (globalForDb.__utubeeePgInitPromise) {
    return globalForDb.__utubeeePgInitPromise;
  }

  globalForDb.__utubeeePgInitPromise = (async () => {
    const pool = getPgPool();
    // Apply DDL idempotently if tables do not exist yet (e.g. local DATABASE_URL)
    const check = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'users'
      ) AS exists`
    );
    if (!check.rows[0]?.exists) {
      const migrationPath = path.join(
        process.cwd(),
        "netlify",
        "database",
        "migrations",
        "202612130001_init.sql"
      );
      if (fs.existsSync(migrationPath)) {
        const sql = fs.readFileSync(migrationPath, "utf8");
        await pool.query(sql);
      }
    }

    // Idempotent seed check
    const userCountRes = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users`
    );
    if (Number(userCountRes.rows[0]?.count ?? 0) === 0) {
      const seed = createInitialSeedState();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const u of seed.users) {
          await client.query(
            `INSERT INTO users (id, name, username, email, mobile, password_hash, avatar_url, location, preferred_language, theme_preference, theme_mode, role, watch_completion_threshold, daily_watch_seconds_today, daily_watch_date, registered_devices_json, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17)
             ON CONFLICT (id) DO NOTHING`,
            [
              u.id,
              u.name,
              u.username,
              u.email,
              u.mobile,
              u.passwordHash,
              u.avatarUrl,
              u.location,
              u.preferredLanguage,
              u.themePreference,
              u.themeMode,
              u.role,
              u.watchCompletionThreshold,
              u.dailyWatchSecondsToday,
              u.dailyWatchDate,
              JSON.stringify(u.registeredDevices),
              u.createdAt,
            ]
          );
        }
        for (const s of seed.subscriptions) {
          await client.query(
            `INSERT INTO subscriptions (id, user_id, plan_id, billing_cycle, status, auto_renew, started_at, expires_at, next_renewal_date, cancelled_at, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
             ON CONFLICT (id) DO NOTHING`,
            [
              s.id,
              s.userId,
              s.planId,
              s.billingCycle,
              s.status,
              s.autoRenew,
              s.startedAt,
              s.expiresAt,
              s.nextRenewalDate,
              s.cancelledAt,
              s.updatedAt,
            ]
          );
        }
        for (const v of seed.videos) {
          await client.query(
            `INSERT INTO videos (id, title, description, channel_name, channel_handle, channel_avatar, category, tags_json, video_url, thumbnail_url, duration_seconds, file_size_bytes, max_quality, required_plan, is_premium_course, subtitles_json, chapters_json, views_count, likes_count, published_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)
             ON CONFLICT (id) DO NOTHING`,
            [
              v.id,
              v.title,
              v.description,
              v.channelName,
              v.channelHandle,
              v.channelAvatar,
              v.category,
              JSON.stringify(v.tags),
              v.videoUrl,
              v.thumbnailUrl,
              v.durationSeconds,
              v.fileSizeBytes,
              v.maxQuality,
              v.requiredPlan,
              v.isPremiumCourse,
              JSON.stringify(v.subtitles),
              JSON.stringify(v.chapters),
              v.viewsCount,
              v.likesCount,
              v.publishedAt,
            ]
          );
        }
        for (const c of seed.comments) {
          await client.query(
            `INSERT INTO comments (id, video_id, user_id, parent_id, content, original_language, mentions_json, likes_count, dislikes_count, is_edited, edited_at, is_deleted, deleted_at, deleted_reason, moderation_status, version, user_location, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             ON CONFLICT (id) DO NOTHING`,
            [
              c.id,
              c.videoId,
              c.userId,
              c.parentId,
              c.content,
              c.originalLanguage,
              JSON.stringify(c.mentions),
              c.likesCount,
              c.dislikesCount,
              c.isEdited,
              c.editedAt,
              c.isDeleted,
              c.deletedAt,
              c.deletedReason,
              c.moderationStatus,
              c.version,
              c.userLocation,
              c.createdAt,
            ]
          );
        }
        for (const eh of seed.commentEditHistory) {
          await client.query(
            `INSERT INTO comment_edit_history (id, comment_id, previous_content, new_content, edited_by, edited_at)
             VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
            [
              eh.id,
              eh.commentId,
              eh.previousContent,
              eh.newContent,
              eh.editedBy,
              eh.editedAt,
            ]
          );
        }
        for (const la of seed.loginAttempts) {
          await client.query(
            `INSERT INTO login_attempts (id, user_id, email, ip_address, browser_name, browser_version, os, device_type, device_model, device_fingerprint, city, state, country, approx_location, status, risk_reasons_json, theme_applied, login_timestamp)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18)
             ON CONFLICT (id) DO NOTHING`,
            [
              la.id,
              la.userId,
              la.email,
              la.ipAddress,
              la.browserName,
              la.browserVersion,
              la.os,
              la.deviceType,
              la.deviceModel,
              la.deviceFingerprint,
              la.city,
              la.state,
              la.country,
              la.approxLocation,
              la.status,
              JSON.stringify(la.riskReasons),
              la.themeApplied,
              la.loginTimestamp,
            ]
          );
        }
        for (const td of seed.trustedDevices) {
          await client.query(
            `INSERT INTO trusted_devices (id, user_id, device_fingerprint, browser_name, os, device_type, device_model, ip_address, city, state, country, trusted_until, revoked, created_at, last_used_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
             ON CONFLICT (id) DO NOTHING`,
            [
              td.id,
              td.userId,
              td.deviceFingerprint,
              td.browserName,
              td.os,
              td.deviceType,
              td.deviceModel,
              td.ipAddress,
              td.city,
              td.state,
              td.country,
              td.trustedUntil,
              td.revoked,
              td.createdAt,
              td.lastUsedAt,
            ]
          );
        }
        for (const rm of seed.meetRooms) {
          await client.query(
            `INSERT INTO meet_rooms (id, title, host_user_id, passcode, is_locked, max_participants, allow_screen_share, allow_chat, e2ee_enabled, is_recording, created_at, ended_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
             ON CONFLICT (id) DO NOTHING`,
            [
              rm.id,
              rm.title,
              rm.hostUserId,
              rm.passcode,
              rm.isLocked,
              rm.maxParticipants,
              rm.allowScreenShare,
              rm.allowChat,
              rm.e2eeEnabled,
              rm.isRecording,
              rm.createdAt,
              rm.endedAt,
            ]
          );
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    }
  })().catch((err) => {
    globalForDb.__utubeeePgInitPromise = undefined;
    throw err;
  });

  return globalForDb.__utubeeePgInitPromise;
}

function isNetlifyRuntime(): boolean {
  return Boolean(process.env.NETLIFY === "true" || process.env.SITE_ID);
}

function getNetlifyStateStore() {
  const storeName =
    process.env.CONTEXT === "production"
      ? "utubeee-state-prod"
      : "utubeee-state-preview";
  return getStore({ name: storeName, consistency: "strong" });
}

function loadFallbackStore(): UtubeeeDatabaseState {
  if (globalForDb.__utubeeeMemStore) {
    return globalForDb.__utubeeeMemStore;
  }
  try {
    if (fs.existsSync(FALLBACK_DB_PATH)) {
      const raw = fs.readFileSync(FALLBACK_DB_PATH, "utf8");
      const parsed = JSON.parse(raw) as UtubeeeDatabaseState;
      globalForDb.__utubeeeMemStore = parsed;
      return parsed;
    }
  } catch {
    // Fall back to fresh seed if file is missing or unreadable
  }
  const seeded = createInitialSeedState();
  globalForDb.__utubeeeMemStore = seeded;
  persistFallbackStore(seeded);
  return seeded;
}

function persistFallbackStore(state: UtubeeeDatabaseState): void {
  globalForDb.__utubeeeMemStore = state;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // On read-only serverless filesystems, keep in-memory store active
  }
}

export async function readFallbackState(): Promise<UtubeeeDatabaseState> {
  if (isNetlifyRuntime()) {
    try {
      const store = getNetlifyStateStore();
      const blobData = (await store.get("state-v1", {
        type: "json",
        consistency: "strong",
      })) as UtubeeeDatabaseState | null;
      if (blobData && Array.isArray(blobData.users)) {
        globalForDb.__utubeeeMemStore = blobData;
        return blobData;
      }
      const seeded = createInitialSeedState();
      await store.setJSON("state-v1", seeded);
      globalForDb.__utubeeeMemStore = seeded;
      return seeded;
    } catch {
      // Fall back to local/memory store if blobs env is unavailable
    }
  }
  return loadFallbackStore();
}

export async function mutateFallbackState<T>(
  mutator: (state: UtubeeeDatabaseState) => T | Promise<T>
): Promise<T> {
  const prevLock = globalForDb.__utubeeeWriteLock || Promise.resolve();
  let release!: () => void;
  globalForDb.__utubeeeWriteLock = new Promise<void>((res) => {
    release = res;
  });

  await prevLock;
  try {
    const state = await readFallbackState();
    const result = await mutator(state);
    if (isNetlifyRuntime()) {
      try {
        await getNetlifyStateStore().setJSON("state-v1", state);
      } catch {
        // Ignore if blobs unavailable
      }
    }
    persistFallbackStore(state);
    return result;
  } finally {
    release();
  }
}
