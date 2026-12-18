import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { COMMENT_EDIT_WINDOW_MS, type CommentSort } from "@/lib/constants";
import { generateId } from "@/lib/crypto";
import type {
  CommentEditHistoryRecord,
  CommentRateLimitRecord,
  CommentReaction,
  CommentRecord,
  CommentReportRecord,
  CommentWithAuthor,
  ModerationLogRecord,
} from "@/lib/types";

export { COMMENT_EDIT_WINDOW_MS };
export type { CommentSort };

function mapCommentRow(r: Record<string, unknown>): CommentRecord {
  return {
    id: String(r.id),
    videoId: String(r.video_id),
    userId: String(r.user_id),
    parentId: r.parent_id ? String(r.parent_id) : null,
    content: String(r.content),
    originalLanguage: String(r.original_language || "en"),
    mentions: Array.isArray(r.mentions_json) ? (r.mentions_json as string[]) : [],
    likesCount: Number(r.likes_count),
    dislikesCount: Number(r.dislikes_count),
    isEdited: Boolean(r.is_edited),
    editedAt: r.edited_at ? new Date(String(r.edited_at)).toISOString() : null,
    isDeleted: Boolean(r.is_deleted),
    deletedAt: r.deleted_at ? new Date(String(r.deleted_at)).toISOString() : null,
    deletedReason: r.deleted_reason ? String(r.deleted_reason) : null,
    moderationStatus: (r.moderation_status as CommentRecord["moderationStatus"]) || "visible",
    version: Number(r.version ?? 1),
    userLocation: String(r.user_location || "India"),
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}

export async function listCommentsForVideo(params: {
  videoId: string;
  viewerUserId?: string | null;
  sort?: CommentSort;
}): Promise<CommentWithAuthor[]> {
  let comments: CommentRecord[] = [];
  let usersMap = new Map<string, { name: string; username: string; avatarUrl: string }>();
  let reactions: CommentReaction[] = [];
  let editHistories: CommentEditHistoryRecord[] = [];
  let reports: CommentReportRecord[] = [];

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const [cRes, uRes, rxRes, ehRes, rpRes] = await Promise.all([
      pool.query(`SELECT * FROM comments WHERE video_id=$1 ORDER BY created_at ASC`, [params.videoId]),
      pool.query(`SELECT id, name, username, avatar_url FROM users`),
      params.viewerUserId
        ? pool.query(`SELECT comment_id, user_id, reaction FROM comment_reactions WHERE user_id=$1`, [params.viewerUserId])
        : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
      pool.query(
        `SELECT eh.* FROM comment_edit_history eh JOIN comments c ON c.id = eh.comment_id WHERE c.video_id=$1 ORDER BY eh.edited_at DESC`,
        [params.videoId]
      ),
      pool.query(
        `SELECT r.* FROM comment_reports r JOIN comments c ON c.id = r.comment_id WHERE c.video_id=$1`,
        [params.videoId]
      ),
    ]);
    comments = cRes.rows.map(mapCommentRow);
    for (const u of uRes.rows) {
      usersMap.set(String(u.id), {
        name: String(u.name),
        username: String(u.username),
        avatarUrl: String(u.avatar_url),
      });
    }
    reactions = rxRes.rows.map((r) => ({
      commentId: String(r.comment_id),
      userId: String(r.user_id),
      reaction: r.reaction as "like" | "dislike",
    }));
    editHistories = ehRes.rows.map((r) => ({
      id: String(r.id),
      commentId: String(r.comment_id),
      previousContent: String(r.previous_content),
      newContent: String(r.new_content),
      editedBy: String(r.edited_by),
      editedAt: new Date(String(r.edited_at)).toISOString(),
    }));
    reports = rpRes.rows.map((r) => ({
      id: String(r.id),
      commentId: String(r.comment_id),
      reporterUserId: String(r.reporter_user_id),
      reason: String(r.reason),
      details: String(r.details),
      status: r.status as CommentReportRecord["status"],
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  } else {
    const state = await readFallbackState();
    comments = state.comments.filter((c) => c.videoId === params.videoId);
    for (const u of state.users) {
      usersMap.set(u.id, { name: u.name, username: u.username, avatarUrl: u.avatarUrl });
    }
    reactions = params.viewerUserId
      ? state.commentReactions.filter((r) => r.userId === params.viewerUserId)
      : [];
    const cIds = new Set(comments.map((c) => c.id));
    editHistories = state.commentEditHistory.filter((e) => cIds.has(e.commentId));
    reports = state.commentReports.filter((r) => cIds.has(r.commentId));
  }

  // Filter out admin-hidden comments unless they are deleted placeholders with replies
  const visibleComments = comments.filter((c) => c.moderationStatus !== "hidden");

  const reactionByComment = new Map(reactions.map((r) => [r.commentId, r.reaction]));
  const historyByComment = new Map<string, CommentEditHistoryRecord[]>();
  for (const eh of editHistories) {
    const arr = historyByComment.get(eh.commentId) ?? [];
    arr.push(eh);
    historyByComment.set(eh.commentId, arr);
  }
  const reportCountByComment = new Map<string, number>();
  for (const rp of reports) {
    reportCountByComment.set(rp.commentId, (reportCountByComment.get(rp.commentId) ?? 0) + 1);
  }

  const enriched = new Map<string, CommentWithAuthor>();
  for (const c of visibleComments) {
    const author = usersMap.get(c.userId) ?? {
      name: "utubeee User",
      username: "user",
      avatarUrl: "/api/avatar?name=User",
    };
    enriched.set(c.id, {
      ...c,
      authorName: c.isDeleted ? "Deleted Author" : author.name,
      authorUsername: c.isDeleted ? "deleted" : author.username,
      authorAvatar: c.isDeleted ? "/api/avatar?name=X&bg=71717a" : author.avatarUrl,
      viewerReaction: reactionByComment.get(c.id) ?? null,
      editHistory: historyByComment.get(c.id) ?? [],
      reportCount: reportCountByComment.get(c.id) ?? 0,
      replies: [],
    });
  }

  const roots: CommentWithAuthor[] = [];
  for (const node of enriched.values()) {
    if (node.parentId && enriched.has(node.parentId)) {
      enriched.get(node.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortMode = params.sort || "most_relevant";
  const relevanceScore = (c: CommentWithAuthor) => {
    const ageHours = Math.max(1, (Date.now() - new Date(c.createdAt).getTime()) / 3600000);
    return (c.likesCount * 2 + c.replies.length * 3 - c.reportCount * 4 + 5) / Math.pow(ageHours, 0.35);
  };

  roots.sort((a, b) => {
    if (sortMode === "newest") return b.createdAt.localeCompare(a.createdAt);
    if (sortMode === "oldest") return a.createdAt.localeCompare(b.createdAt);
    if (sortMode === "most_liked") return b.likesCount - a.likesCount;
    return relevanceScore(b) - relevanceScore(a);
  });

  // Sort replies chronologically (oldest first) for natural thread reading
  for (const root of roots) {
    root.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  return roots;
}

export async function getRateLimitRecord(userKey: string): Promise<CommentRateLimitRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM comment_rate_limits WHERE user_key=$1 LIMIT 1`,
      [userKey]
    );
    if (res.rows[0]) {
      return {
        userKey,
        attemptTimestamps: Array.isArray(res.rows[0].attempt_timestamps_json)
          ? (res.rows[0].attempt_timestamps_json as number[])
          : [],
        lastAttemptAt: new Date(String(res.rows[0].last_attempt_at)).toISOString(),
      };
    }
    return { userKey, attemptTimestamps: [], lastAttemptAt: new Date().toISOString() };
  }
  const state = await readFallbackState();
  return (
    state.commentRateLimits.find((r) => r.userKey === userKey) ?? {
      userKey,
      attemptTimestamps: [],
      lastAttemptAt: new Date().toISOString(),
    }
  );
}

export async function recordCommentAttempt(userKey: string, nowMs: number): Promise<number[]> {
  const cutoff = nowMs - 2 * 60 * 1000; // 2-minute sliding window
  const nowIso = new Date(nowMs).toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const prev = await getRateLimitRecord(userKey);
    const updated = prev.attemptTimestamps.filter((t) => t >= cutoff);
    updated.push(nowMs);
    await getPgPool().query(
      `INSERT INTO comment_rate_limits (user_key, attempt_timestamps_json, last_attempt_at)
       VALUES ($1,$2::jsonb,$3)
       ON CONFLICT (user_key) DO UPDATE SET attempt_timestamps_json=EXCLUDED.attempt_timestamps_json, last_attempt_at=EXCLUDED.last_attempt_at`,
      [userKey, JSON.stringify(updated), nowIso]
    );
    return updated;
  }

  return mutateFallbackState((state) => {
    let rec = state.commentRateLimits.find((r) => r.userKey === userKey);
    if (!rec) {
      rec = { userKey, attemptTimestamps: [], lastAttemptAt: nowIso };
      state.commentRateLimits.push(rec);
    }
    rec.attemptTimestamps = rec.attemptTimestamps.filter((t) => t >= cutoff);
    rec.attemptTimestamps.push(nowMs);
    rec.lastAttemptAt = nowIso;
    return rec.attemptTimestamps;
  });
}

export async function findRecentUserCommentsOnVideo(
  userId: string,
  videoId: string
): Promise<CommentRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM comments WHERE user_id=$1 AND video_id=$2 AND is_deleted=FALSE ORDER BY created_at DESC LIMIT 10`,
      [userId, videoId]
    );
    return res.rows.map(mapCommentRow);
  }
  const state = await readFallbackState();
  return state.comments
    .filter((c) => c.userId === userId && c.videoId === videoId && !c.isDeleted)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);
}

export async function insertComment(comment: CommentRecord): Promise<CommentRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO comments (id, video_id, user_id, parent_id, content, original_language, mentions_json, likes_count, dislikes_count, is_edited, edited_at, is_deleted, deleted_at, deleted_reason, moderation_status, version, user_location, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        comment.id,
        comment.videoId,
        comment.userId,
        comment.parentId,
        comment.content,
        comment.originalLanguage,
        JSON.stringify(comment.mentions),
        comment.likesCount,
        comment.dislikesCount,
        comment.isEdited,
        comment.editedAt,
        comment.isDeleted,
        comment.deletedAt,
        comment.deletedReason,
        comment.moderationStatus,
        comment.version,
        comment.userLocation,
        comment.createdAt,
      ]
    );
    return comment;
  }
  return mutateFallbackState((state) => {
    state.comments.push(comment);
    return comment;
  });
}

export async function findCommentById(commentId: string): Promise<CommentRecord | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(`SELECT * FROM comments WHERE id=$1 LIMIT 1`, [commentId]);
    return res.rows[0] ? mapCommentRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.comments.find((c) => c.id === commentId) ?? null;
}

export async function editCommentWithConcurrency(params: {
  commentId: string;
  userId: string;
  newContent: string;
  mentions: string[];
  expectedVersion: number;
}): Promise<
  | { ok: true; comment: CommentRecord }
  | { ok: false; code: number; error: string; latestComment?: CommentRecord }
> {
  const nowIso = new Date().toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const current = await findCommentById(params.commentId);
    if (!current || current.isDeleted) {
      return { ok: false, code: 404, error: "Comment not found." };
    }
    if (current.userId !== params.userId) {
      return { ok: false, code: 403, error: "You can only edit your own comments." };
    }
    if (Date.now() - new Date(current.createdAt).getTime() > COMMENT_EDIT_WINDOW_MS) {
      return {
        ok: false,
        code: 403,
        error: "Edit window expired (comments can only be edited within 15 minutes of posting).",
      };
    }
    if (current.version !== params.expectedVersion) {
      return {
        ok: false,
        code: 409,
        error:
          "Simultaneous edit conflict detected! Another session updated this comment. Review the latest text before saving.",
        latestComment: current,
      };
    }

    const res = await pool.query(
      `UPDATE comments SET content=$2, mentions_json=$3::jsonb, is_edited=TRUE, edited_at=$4, version=version+1
       WHERE id=$1 AND version=$5 RETURNING *`,
      [params.commentId, params.newContent, JSON.stringify(params.mentions), nowIso, params.expectedVersion]
    );
    if (!res.rows[0]) {
      const latest = await findCommentById(params.commentId);
      return {
        ok: false,
        code: 409,
        error: "Simultaneous edit conflict detected!",
        latestComment: latest ?? undefined,
      };
    }
    await pool.query(
      `INSERT INTO comment_edit_history (id, comment_id, previous_content, new_content, edited_by, edited_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [generateId("ceh"), params.commentId, current.content, params.newContent, params.userId, nowIso]
    );
    return { ok: true, comment: mapCommentRow(res.rows[0]) };
  }

  return mutateFallbackState((state) => {
    const current = state.comments.find((c) => c.id === params.commentId);
    if (!current || current.isDeleted) {
      return { ok: false, code: 404, error: "Comment not found." };
    }
    if (current.userId !== params.userId) {
      return { ok: false, code: 403, error: "You can only edit your own comments." };
    }
    if (Date.now() - new Date(current.createdAt).getTime() > COMMENT_EDIT_WINDOW_MS) {
      return {
        ok: false,
        code: 403,
        error: "Edit window expired (comments can only be edited within 15 minutes of posting).",
      };
    }
    if (current.version !== params.expectedVersion) {
      return {
        ok: false,
        code: 409,
        error:
          "Simultaneous edit conflict detected! Another session updated this comment. Review the latest text before saving.",
        latestComment: { ...current },
      };
    }
    state.commentEditHistory.unshift({
      id: generateId("ceh"),
      commentId: current.id,
      previousContent: current.content,
      newContent: params.newContent,
      editedBy: params.userId,
      editedAt: nowIso,
    });
    current.content = params.newContent;
    current.mentions = params.mentions;
    current.isEdited = true;
    current.editedAt = nowIso;
    current.version += 1;
    return { ok: true, comment: current };
  });
}

export async function deleteCommentSafely(params: {
  commentId: string;
  userId: string;
  isAdmin?: boolean;
}): Promise<{ ok: true; mode: "soft_with_replies" | "removed" } | { ok: false; code: number; error: string }> {
  const nowIso = new Date().toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const current = await findCommentById(params.commentId);
    if (!current) return { ok: false, code: 404, error: "Comment not found." };
    if (current.userId !== params.userId && !params.isAdmin) {
      return { ok: false, code: 403, error: "You can only delete your own comments." };
    }
    if (!params.isAdmin && Date.now() - new Date(current.createdAt).getTime() > COMMENT_EDIT_WINDOW_MS) {
      return {
        ok: false,
        code: 403,
        error: "Delete time limit expired (users can delete within 15 minutes of posting).",
      };
    }
    const repliesRes = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM comments WHERE parent_id=$1`,
      [params.commentId]
    );
    const hasReplies = Number(repliesRes.rows[0]?.count ?? 0) > 0;
    if (hasReplies) {
      // Edge case: deleted parent comment with existing replies -> preserve thread with placeholder
      await pool.query(
        `UPDATE comments SET is_deleted=TRUE, deleted_at=$2, deleted_reason='author_deleted_with_replies', content='[Comment deleted by author — replies preserved]' WHERE id=$1`,
        [params.commentId, nowIso]
      );
      return { ok: true, mode: "soft_with_replies" };
    }
    await pool.query(`DELETE FROM comments WHERE id=$1`, [params.commentId]);
    return { ok: true, mode: "removed" };
  }

  return mutateFallbackState((state) => {
    const idx = state.comments.findIndex((c) => c.id === params.commentId);
    if (idx === -1) return { ok: false, code: 404, error: "Comment not found." };
    const current = state.comments[idx];
    if (current.userId !== params.userId && !params.isAdmin) {
      return { ok: false, code: 403, error: "You can only delete your own comments." };
    }
    if (!params.isAdmin && Date.now() - new Date(current.createdAt).getTime() > COMMENT_EDIT_WINDOW_MS) {
      return {
        ok: false,
        code: 403,
        error: "Delete time limit expired (users can delete within 15 minutes of posting).",
      };
    }
    const hasReplies = state.comments.some((c) => c.parentId === params.commentId);
    if (hasReplies) {
      current.isDeleted = true;
      current.deletedAt = nowIso;
      current.deletedReason = "author_deleted_with_replies";
      current.content = "[Comment deleted by author — replies preserved]";
      return { ok: true, mode: "soft_with_replies" };
    }
    state.comments.splice(idx, 1);
    return { ok: true, mode: "removed" };
  });
}

export async function toggleCommentReaction(params: {
  commentId: string;
  userId: string;
  reaction: "like" | "dislike";
}): Promise<{ likesCount: number; dislikesCount: number; viewerReaction: "like" | "dislike" | null }> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(
        `SELECT reaction FROM comment_reactions WHERE comment_id=$1 AND user_id=$2`,
        [params.commentId, params.userId]
      );
      const prev = existing.rows[0]?.reaction as "like" | "dislike" | undefined;
      let nextReaction: "like" | "dislike" | null = params.reaction;
      let likeDelta = 0;
      let dislikeDelta = 0;

      if (prev === params.reaction) {
        await client.query(`DELETE FROM comment_reactions WHERE comment_id=$1 AND user_id=$2`, [
          params.commentId,
          params.userId,
        ]);
        nextReaction = null;
        if (prev === "like") likeDelta = -1;
        else dislikeDelta = -1;
      } else {
        await client.query(
          `INSERT INTO comment_reactions (comment_id, user_id, reaction) VALUES ($1,$2,$3)
           ON CONFLICT (comment_id, user_id) DO UPDATE SET reaction=EXCLUDED.reaction`,
          [params.commentId, params.userId, params.reaction]
        );
        if (prev === "like") likeDelta = -1;
        if (prev === "dislike") dislikeDelta = -1;
        if (params.reaction === "like") likeDelta += 1;
        else dislikeDelta += 1;
      }

      // Note: dislikes NEVER auto-delete comments
      const updated = await client.query(
        `UPDATE comments SET likes_count=GREATEST(0, likes_count+$2), dislikes_count=GREATEST(0, dislikes_count+$3)
         WHERE id=$1 RETURNING likes_count, dislikes_count`,
        [params.commentId, likeDelta, dislikeDelta]
      );
      await client.query("COMMIT");
      return {
        likesCount: Number(updated.rows[0]?.likes_count ?? 0),
        dislikesCount: Number(updated.rows[0]?.dislikes_count ?? 0),
        viewerReaction: nextReaction,
      };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  return mutateFallbackState((state) => {
    const comment = state.comments.find((c) => c.id === params.commentId);
    if (!comment) return { likesCount: 0, dislikesCount: 0, viewerReaction: null };

    const rxIdx = state.commentReactions.findIndex(
      (r) => r.commentId === params.commentId && r.userId === params.userId
    );
    const prev = rxIdx !== -1 ? state.commentReactions[rxIdx].reaction : null;
    let nextReaction: "like" | "dislike" | null = params.reaction;

    if (prev === params.reaction) {
      state.commentReactions.splice(rxIdx, 1);
      nextReaction = null;
      if (prev === "like") comment.likesCount = Math.max(0, comment.likesCount - 1);
      else comment.dislikesCount = Math.max(0, comment.dislikesCount - 1);
    } else {
      if (prev === "like") comment.likesCount = Math.max(0, comment.likesCount - 1);
      if (prev === "dislike") comment.dislikesCount = Math.max(0, comment.dislikesCount - 1);
      if (rxIdx !== -1) state.commentReactions[rxIdx].reaction = params.reaction;
      else state.commentReactions.push({ commentId: params.commentId, userId: params.userId, reaction: params.reaction });
      if (params.reaction === "like") comment.likesCount += 1;
      else comment.dislikesCount += 1;
    }

    return {
      likesCount: comment.likesCount,
      dislikesCount: comment.dislikesCount,
      viewerReaction: nextReaction,
    };
  });
}

export async function reportCommentForModeration(params: {
  commentId: string;
  reporterUserId: string;
  reason: string;
  details: string;
}): Promise<{ ok: true; report: CommentReportRecord } | { ok: false; code: number; error: string }> {
  const nowIso = new Date().toISOString();
  const report: CommentReportRecord = {
    id: generateId("rep"),
    commentId: params.commentId,
    reporterUserId: params.reporterUserId,
    reason: params.reason,
    details: params.details,
    status: "pending",
    createdAt: nowIso,
  };
  const modLog: ModerationLogRecord = {
    id: generateId("mod"),
    commentId: params.commentId,
    reportId: report.id,
    moderatorId: params.reporterUserId,
    action: "flagged_for_review",
    reason: params.reason,
    details: params.details || "Flagged via community report for admin review",
    createdAt: nowIso,
  };

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const dup = await pool.query(
      `SELECT id FROM comment_reports WHERE comment_id=$1 AND reporter_user_id=$2 LIMIT 1`,
      [params.commentId, params.reporterUserId]
    );
    if (dup.rows[0]) {
      return {
        ok: false,
        code: 409,
        error: "You have already reported this comment. Duplicate reports are ignored.",
      };
    }
    await pool.query(
      `INSERT INTO comment_reports (id, comment_id, reporter_user_id, reason, details, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [report.id, report.commentId, report.reporterUserId, report.reason, report.details, report.status, report.createdAt]
    );
    await pool.query(`UPDATE comments SET moderation_status='flagged' WHERE id=$1`, [params.commentId]);
    await pool.query(
      `INSERT INTO moderation_logs (id, comment_id, report_id, moderator_id, action, reason, details, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [modLog.id, modLog.commentId, modLog.reportId, modLog.moderatorId, modLog.action, modLog.reason, modLog.details, modLog.createdAt]
    );
    return { ok: true, report };
  }

  return mutateFallbackState((state) => {
    const duplicate = state.commentReports.find(
      (r) => r.commentId === params.commentId && r.reporterUserId === params.reporterUserId
    );
    if (duplicate) {
      return {
        ok: false,
        code: 409,
        error: "You have already reported this comment. Duplicate reports are ignored.",
      };
    }
    const comment = state.comments.find((c) => c.id === params.commentId);
    if (!comment) return { ok: false, code: 404, error: "Comment not found." };
    comment.moderationStatus = "flagged";
    state.commentReports.unshift(report);
    state.moderationLogs.unshift(modLog);
    return { ok: true, report };
  });
}

export async function recordModerationLog(log: ModerationLogRecord): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO moderation_logs (id, comment_id, report_id, moderator_id, action, reason, details, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [log.id, log.commentId, log.reportId, log.moderatorId, log.action, log.reason, log.details, log.createdAt]
    );
    return;
  }
  await mutateFallbackState((state) => {
    state.moderationLogs.unshift(log);
  });
}

export async function listModerationQueue(): Promise<{
  reports: Array<
    CommentReportRecord & {
      commentContent: string;
      commentAuthorUsername: string;
      commentStatus: string;
      videoId: string;
      reporterUsername: string;
    }
  >;
  logs: ModerationLogRecord[];
  editHistory: CommentEditHistoryRecord[];
}> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const [rRes, lRes, eRes] = await Promise.all([
      pool.query(
        `SELECT r.*, c.content AS comment_content, c.moderation_status AS comment_status, c.video_id,
                au.username AS comment_author_username, ru.username AS reporter_username
         FROM comment_reports r
         JOIN comments c ON c.id = r.comment_id
         JOIN users au ON au.id = c.user_id
         JOIN users ru ON ru.id = r.reporter_user_id
         ORDER BY r.created_at DESC`
      ),
      pool.query(`SELECT * FROM moderation_logs ORDER BY created_at DESC LIMIT 80`),
      pool.query(`SELECT * FROM comment_edit_history ORDER BY edited_at DESC LIMIT 50`),
    ]);
    return {
      reports: rRes.rows.map((r) => ({
        id: String(r.id),
        commentId: String(r.comment_id),
        reporterUserId: String(r.reporter_user_id),
        reason: String(r.reason),
        details: String(r.details),
        status: r.status as CommentReportRecord["status"],
        createdAt: new Date(String(r.created_at)).toISOString(),
        commentContent: String(r.comment_content),
        commentAuthorUsername: String(r.comment_author_username),
        commentStatus: String(r.comment_status),
        videoId: String(r.video_id),
        reporterUsername: String(r.reporter_username),
      })),
      logs: lRes.rows.map((l) => ({
        id: String(l.id),
        commentId: l.comment_id ? String(l.comment_id) : null,
        reportId: l.report_id ? String(l.report_id) : null,
        moderatorId: String(l.moderator_id),
        action: String(l.action),
        reason: String(l.reason),
        details: String(l.details),
        createdAt: new Date(String(l.created_at)).toISOString(),
      })),
      editHistory: eRes.rows.map((e) => ({
        id: String(e.id),
        commentId: String(e.comment_id),
        previousContent: String(e.previous_content),
        newContent: String(e.new_content),
        editedBy: String(e.edited_by),
        editedAt: new Date(String(e.edited_at)).toISOString(),
      })),
    };
  }

  const state = await readFallbackState();
  const userById = new Map(state.users.map((u) => [u.id, u]));
  const commentById = new Map(state.comments.map((c) => [c.id, c]));
  return {
    reports: state.commentReports.map((r) => {
      const c = commentById.get(r.commentId);
      const author = c ? userById.get(c.userId) : undefined;
      const reporter = userById.get(r.reporterUserId);
      return {
        ...r,
        commentContent: c?.content ?? "[Removed]",
        commentAuthorUsername: author?.username ?? "unknown",
        commentStatus: c?.moderationStatus ?? "hidden",
        videoId: c?.videoId ?? "",
        reporterUsername: reporter?.username ?? "unknown",
      };
    }),
    logs: state.moderationLogs.slice(0, 80),
    editHistory: state.commentEditHistory.slice(0, 50),
  };
}

export async function resolveModerationReport(params: {
  reportId: string;
  moderatorId: string;
  decision: "approve_keep" | "remove_hide";
  note?: string;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const newStatus = params.decision === "approve_keep" ? "reviewed_kept" : "reviewed_removed";
  const newCommentStatus = params.decision === "approve_keep" ? "visible" : "hidden";

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const rep = await pool.query(`SELECT * FROM comment_reports WHERE id=$1 LIMIT 1`, [params.reportId]);
    if (!rep.rows[0]) return false;
    const commentId = String(rep.rows[0].comment_id);
    await pool.query(`UPDATE comment_reports SET status=$2 WHERE comment_id=$1`, [commentId, newStatus]);
    await pool.query(`UPDATE comments SET moderation_status=$2 WHERE id=$1`, [commentId, newCommentStatus]);
    await pool.query(
      `INSERT INTO moderation_logs (id, comment_id, report_id, moderator_id, action, reason, details, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        generateId("mod"),
        commentId,
        params.reportId,
        params.moderatorId,
        params.decision === "approve_keep" ? "approved_kept" : "removed_hidden",
        String(rep.rows[0].reason),
        params.note || "Resolved by administrator",
        nowIso,
      ]
    );
    return true;
  }

  return mutateFallbackState((state) => {
    const rep = state.commentReports.find((r) => r.id === params.reportId);
    if (!rep) return false;
    for (const r of state.commentReports) {
      if (r.commentId === rep.commentId) r.status = newStatus;
    }
    const c = state.comments.find((item) => item.id === rep.commentId);
    if (c) c.moderationStatus = newCommentStatus;
    state.moderationLogs.unshift({
      id: generateId("mod"),
      commentId: rep.commentId,
      reportId: rep.id,
      moderatorId: params.moderatorId,
      action: params.decision === "approve_keep" ? "approved_kept" : "removed_hidden",
      reason: rep.reason,
      details: params.note || "Resolved by administrator",
      createdAt: nowIso,
    });
    return true;
  });
}
