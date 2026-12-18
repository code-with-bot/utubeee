import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { generateId } from "@/lib/crypto";
import type { SubtitleTrack, VideoChapter, VideoItem, VideoQuality, WatchHistoryRecord } from "@/lib/types";

function mapVideoRow(r: Record<string, unknown>): VideoItem {
  return {
    id: String(r.id),
    title: String(r.title),
    description: String(r.description),
    channelName: String(r.channel_name),
    channelHandle: String(r.channel_handle),
    channelAvatar: String(r.channel_avatar),
    category: String(r.category),
    tags: Array.isArray(r.tags_json) ? (r.tags_json as string[]) : [],
    videoUrl: String(r.video_url),
    thumbnailUrl: String(r.thumbnail_url),
    durationSeconds: Number(r.duration_seconds),
    fileSizeBytes: Number(r.file_size_bytes),
    maxQuality: (r.max_quality as VideoQuality) || "1080p",
    requiredPlan: (r.required_plan as VideoItem["requiredPlan"]) || "free",
    isPremiumCourse: Boolean(r.is_premium_course),
    subtitles: Array.isArray(r.subtitles_json) ? (r.subtitles_json as SubtitleTrack[]) : [],
    chapters: Array.isArray(r.chapters_json) ? (r.chapters_json as VideoChapter[]) : [],
    viewsCount: Number(r.views_count),
    likesCount: Number(r.likes_count),
    publishedAt: new Date(String(r.published_at)).toISOString(),
  };
}

function mapWatchRow(r: Record<string, unknown>): WatchHistoryRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    videoId: String(r.video_id),
    lastPositionSeconds: Number(r.last_position_seconds),
    durationSeconds: Number(r.duration_seconds),
    watchPercentage: Number(r.watch_percentage),
    completed: Boolean(r.completed),
    completedAt: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function listVideos(filters?: {
  category?: string;
  query?: string;
}): Promise<VideoItem[]> {
  let items: VideoItem[];
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(`SELECT * FROM videos ORDER BY published_at DESC`);
    items = res.rows.map(mapVideoRow);
  } else {
    const state = await readFallbackState();
    items = [...state.videos].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  if (filters?.category && filters.category !== "All") {
    const cat = filters.category.toLowerCase();
    items = items.filter((v) =>
      cat === "premium courses"
        ? v.isPremiumCourse
        : v.category.toLowerCase() === cat
    );
  }
  if (filters?.query?.trim()) {
    const q = filters.query.trim().toLowerCase();
    items = items.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.channelName.toLowerCase().includes(q) ||
        v.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  return items;
}

export async function findVideoById(videoId: string): Promise<VideoItem | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(`SELECT * FROM videos WHERE id=$1 LIMIT 1`, [videoId]);
    return res.rows[0] ? mapVideoRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.videos.find((v) => v.id === videoId) ?? null;
}

export async function registerVideoUpload(video: VideoItem): Promise<VideoItem> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO videos (id, title, description, channel_name, channel_handle, channel_avatar, category, tags_json, video_url, thumbnail_url, duration_seconds, file_size_bytes, max_quality, required_plan, is_premium_course, subtitles_json, chapters_json, views_count, likes_count, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)
       ON CONFLICT (id) DO UPDATE SET video_url=EXCLUDED.video_url, title=EXCLUDED.title, duration_seconds=EXCLUDED.duration_seconds, file_size_bytes=EXCLUDED.file_size_bytes`,
      [
        video.id,
        video.title,
        video.description,
        video.channelName,
        video.channelHandle,
        video.channelAvatar,
        video.category,
        JSON.stringify(video.tags),
        video.videoUrl,
        video.thumbnailUrl,
        video.durationSeconds,
        video.fileSizeBytes,
        video.maxQuality,
        video.requiredPlan,
        video.isPremiumCourse,
        JSON.stringify(video.subtitles),
        JSON.stringify(video.chapters),
        video.viewsCount,
        video.likesCount,
        video.publishedAt,
      ]
    );
    return video;
  }
  return mutateFallbackState((state) => {
    const idx = state.videos.findIndex((v) => v.id === video.id);
    if (idx !== -1) state.videos[idx] = video;
    else state.videos.unshift(video);
    return video;
  });
}

export async function incrementVideoView(videoId: string): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(`UPDATE videos SET views_count = views_count + 1 WHERE id=$1`, [videoId]);
    return;
  }
  await mutateFallbackState((state) => {
    const v = state.videos.find((item) => item.id === videoId);
    if (v) v.viewsCount += 1;
  });
}

export async function getWatchProgress(
  userId: string,
  videoId: string
): Promise<WatchHistoryRecord | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM watch_history WHERE user_id=$1 AND video_id=$2 LIMIT 1`,
      [userId, videoId]
    );
    return res.rows[0] ? mapWatchRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.watchHistory.find((w) => w.userId === userId && w.videoId === videoId) ?? null;
}

export async function listUserWatchHistory(userId: string): Promise<WatchHistoryRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM watch_history WHERE user_id=$1 ORDER BY updated_at DESC`,
      [userId]
    );
    return res.rows.map(mapWatchRow);
  }
  const state = await readFallbackState();
  return state.watchHistory
    .filter((w) => w.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertWatchProgress(params: {
  userId: string;
  videoId: string;
  positionSeconds: number;
  durationSeconds: number;
  completionThresholdPercent: number;
}): Promise<WatchHistoryRecord> {
  const safeDuration = Math.max(params.durationSeconds, 1);
  const safePos = Math.max(0, Math.min(params.positionSeconds, safeDuration));
  const pct = Math.min(100, Math.round((safePos / safeDuration) * 1000) / 10);
  const threshold = Math.max(50, Math.min(100, params.completionThresholdPercent));
  const isCompletedNow = pct >= threshold;
  const nowIso = new Date().toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const existing = await getWatchProgress(params.userId, params.videoId);
    const completed = Boolean(existing?.completed || isCompletedNow);
    const completedAt = existing?.completedAt || (completed ? nowIso : null);
    const id = existing?.id || generateId("wh");
    const res = await pool.query(
      `INSERT INTO watch_history (id, user_id, video_id, last_position_seconds, duration_seconds, watch_percentage, completed, completed_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_id, video_id)
       DO UPDATE SET
         last_position_seconds = EXCLUDED.last_position_seconds,
         duration_seconds = EXCLUDED.duration_seconds,
         watch_percentage = GREATEST(watch_history.watch_percentage, EXCLUDED.watch_percentage),
         completed = watch_history.completed OR EXCLUDED.completed,
         completed_at = COALESCE(watch_history.completed_at, EXCLUDED.completed_at),
         updated_at = EXCLUDED.updated_at
       RETURNING *`,
      [id, params.userId, params.videoId, safePos, safeDuration, pct, completed, completedAt, nowIso]
    );
    return mapWatchRow(res.rows[0]);
  }

  return mutateFallbackState((state) => {
    const existing = state.watchHistory.find(
      (w) => w.userId === params.userId && w.videoId === params.videoId
    );
    if (existing) {
      existing.lastPositionSeconds = safePos;
      existing.durationSeconds = safeDuration;
      existing.watchPercentage = Math.max(existing.watchPercentage, pct);
      if (isCompletedNow && !existing.completed) {
        existing.completed = true;
        existing.completedAt = nowIso;
      }
      existing.updatedAt = nowIso;
      return existing;
    }
    const created: WatchHistoryRecord = {
      id: generateId("wh"),
      userId: params.userId,
      videoId: params.videoId,
      lastPositionSeconds: safePos,
      durationSeconds: safeDuration,
      watchPercentage: pct,
      completed: isCompletedNow,
      completedAt: isCompletedNow ? nowIso : null,
      updatedAt: nowIso,
    };
    state.watchHistory.unshift(created);
    return created;
  });
}
