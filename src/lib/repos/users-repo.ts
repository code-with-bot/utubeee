import { ensurePgInitialized, getPgPool, isPostgresMode, mutateFallbackState, readFallbackState } from "@/lib/db-client";
import { generateId } from "@/lib/crypto";
import { getIstClockInfo } from "@/lib/ist";
import type {
  EmailLogRecord,
  LoginAttemptRecord,
  OtpChallengeRecord,
  RegisteredDevice,
  SubscriptionRecord,
  ThemeMode,
  ThemePreference,
  TrustedDeviceRecord,
  UserProfile,
  UserSessionRecord,
} from "@/lib/types";

function mapUserRow(r: Record<string, unknown>): UserProfile {
  return {
    id: String(r.id),
    name: String(r.name),
    username: String(r.username),
    email: String(r.email),
    mobile: String(r.mobile),
    passwordHash: String(r.password_hash),
    avatarUrl: String(r.avatar_url),
    location: String(r.location),
    preferredLanguage: String(r.preferred_language),
    themePreference: (r.theme_preference as ThemePreference) || "dark",
    themeMode: (r.theme_mode as ThemeMode) || "auto_ist",
    role: (r.role as "user" | "admin") || "user",
    watchCompletionThreshold: Number(r.watch_completion_threshold ?? 90),
    dailyWatchSecondsToday: Number(r.daily_watch_seconds_today ?? 0),
    dailyWatchDate: String(r.daily_watch_date ?? ""),
    registeredDevices: Array.isArray(r.registered_devices_json)
      ? (r.registered_devices_json as RegisteredDevice[])
      : [],
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}

function mapSubRow(r: Record<string, unknown>): SubscriptionRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    planId: (r.plan_id as SubscriptionRecord["planId"]) || "free",
    billingCycle: (r.billing_cycle as SubscriptionRecord["billingCycle"]) || "monthly",
    status: (r.status as SubscriptionRecord["status"]) || "active",
    autoRenew: Boolean(r.auto_renew),
    startedAt: new Date(String(r.started_at)).toISOString(),
    expiresAt: r.expires_at ? new Date(String(r.expires_at)).toISOString() : null,
    nextRenewalDate: r.next_renewal_date ? new Date(String(r.next_renewal_date)).toISOString() : null,
    cancelledAt: r.cancelled_at ? new Date(String(r.cancelled_at)).toISOString() : null,
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function findUserById(userId: string): Promise<UserProfile | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [userId]);
    return res.rows[0] ? mapUserRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return state.users.find((u) => u.id === userId) ?? null;
}

export async function findUserByEmailOrUsername(identifier: string): Promise<UserProfile | null> {
  const norm = identifier.trim().toLowerCase();
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1`,
      [norm]
    );
    return res.rows[0] ? mapUserRow(res.rows[0]) : null;
  }
  const state = await readFallbackState();
  return (
    state.users.find(
      (u) => u.email.toLowerCase() === norm || u.username.toLowerCase() === norm
    ) ?? null
  );
}

export async function listPublicUsers(): Promise<Array<Pick<UserProfile, "id" | "name" | "username" | "avatarUrl" | "location" | "preferredLanguage" | "role">>> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT id, name, username, avatar_url, location, preferred_language, role FROM users ORDER BY created_at ASC`
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      username: String(r.username),
      avatarUrl: String(r.avatar_url),
      location: String(r.location),
      preferredLanguage: String(r.preferred_language),
      role: (r.role as "user" | "admin") || "user",
    }));
  }
  const state = await readFallbackState();
  return state.users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    avatarUrl: u.avatarUrl,
    location: u.location,
    preferredLanguage: u.preferredLanguage,
    role: u.role,
  }));
}

export async function createUserAccount(user: UserProfile): Promise<UserProfile> {
  const defaultSub: SubscriptionRecord = {
    id: generateId("sub"),
    userId: user.id,
    planId: "free",
    billingCycle: "monthly",
    status: "active",
    autoRenew: false,
    startedAt: new Date().toISOString(),
    expiresAt: null,
    nextRenewalDate: null,
    cancelledAt: null,
    updatedAt: new Date().toISOString(),
  };

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    await pool.query(
      `INSERT INTO users (id, name, username, email, mobile, password_hash, avatar_url, location, preferred_language, theme_preference, theme_mode, role, watch_completion_threshold, daily_watch_seconds_today, daily_watch_date, registered_devices_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17)`,
      [
        user.id,
        user.name,
        user.username,
        user.email,
        user.mobile,
        user.passwordHash,
        user.avatarUrl,
        user.location,
        user.preferredLanguage,
        user.themePreference,
        user.themeMode,
        user.role,
        user.watchCompletionThreshold,
        user.dailyWatchSecondsToday,
        user.dailyWatchDate,
        JSON.stringify(user.registeredDevices),
        user.createdAt,
      ]
    );
    await pool.query(
      `INSERT INTO subscriptions (id, user_id, plan_id, billing_cycle, status, auto_renew, started_at, expires_at, next_renewal_date, cancelled_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        defaultSub.id,
        defaultSub.userId,
        defaultSub.planId,
        defaultSub.billingCycle,
        defaultSub.status,
        defaultSub.autoRenew,
        defaultSub.startedAt,
        defaultSub.expiresAt,
        defaultSub.nextRenewalDate,
        defaultSub.cancelledAt,
        defaultSub.updatedAt,
      ]
    );
    return user;
  }

  return mutateFallbackState((state) => {
    state.users.push(user);
    state.subscriptions.push(defaultSub);
    return user;
  });
}

export async function updateUserPreferences(
  userId: string,
  updates: Partial<
    Pick<
      UserProfile,
      | "themePreference"
      | "themeMode"
      | "preferredLanguage"
      | "watchCompletionThreshold"
      | "location"
    >
  >
): Promise<UserProfile | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const existing = await findUserById(userId);
    if (!existing) return null;
    const next = { ...existing, ...updates };
    await getPgPool().query(
      `UPDATE users SET theme_preference=$2, theme_mode=$3, preferred_language=$4, watch_completion_threshold=$5, location=$6 WHERE id=$1`,
      [
        userId,
        next.themePreference,
        next.themeMode,
        next.preferredLanguage,
        next.watchCompletionThreshold,
        next.location,
      ]
    );
    return next;
  }

  return mutateFallbackState((state) => {
    const idx = state.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    state.users[idx] = { ...state.users[idx], ...updates };
    return state.users[idx];
  });
}

export async function addWatchSecondsToday(
  userId: string,
  deltaSeconds: number
): Promise<{ dailyWatchSecondsToday: number; dailyWatchDate: string }> {
  const todayKey = getIstClockInfo().dateKey;
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const user = await findUserById(userId);
    if (!user) return { dailyWatchSecondsToday: 0, dailyWatchDate: todayKey };
    const base = user.dailyWatchDate === todayKey ? user.dailyWatchSecondsToday : 0;
    const total = Math.max(0, Math.round(base + deltaSeconds));
    await getPgPool().query(
      `UPDATE users SET daily_watch_seconds_today=$2, daily_watch_date=$3 WHERE id=$1`,
      [userId, total, todayKey]
    );
    return { dailyWatchSecondsToday: total, dailyWatchDate: todayKey };
  }

  return mutateFallbackState((state) => {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return { dailyWatchSecondsToday: 0, dailyWatchDate: todayKey };
    if (user.dailyWatchDate !== todayKey) {
      user.dailyWatchSecondsToday = 0;
      user.dailyWatchDate = todayKey;
    }
    user.dailyWatchSecondsToday = Math.max(
      0,
      Math.round(user.dailyWatchSecondsToday + deltaSeconds)
    );
    return {
      dailyWatchSecondsToday: user.dailyWatchSecondsToday,
      dailyWatchDate: user.dailyWatchDate,
    };
  });
}

/**
 * Returns the user's active subscription and automatically downgrades expired
 * paid plans back to Free while preserving all user data and watch history.
 */
export async function getEffectiveSubscription(userId: string): Promise<SubscriptionRecord> {
  const now = new Date();
  const nowIso = now.toISOString();

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const res = await pool.query(
      `SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
      [userId]
    );
    let sub = res.rows[0] ? mapSubRow(res.rows[0]) : null;
    if (!sub) {
      sub = {
        id: generateId("sub"),
        userId,
        planId: "free",
        billingCycle: "monthly",
        status: "active",
        autoRenew: false,
        startedAt: nowIso,
        expiresAt: null,
        nextRenewalDate: null,
        cancelledAt: null,
        updatedAt: nowIso,
      };
      await pool.query(
        `INSERT INTO subscriptions (id, user_id, plan_id, billing_cycle, status, auto_renew, started_at, expires_at, next_renewal_date, cancelled_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          sub.id,
          sub.userId,
          sub.planId,
          sub.billingCycle,
          sub.status,
          sub.autoRenew,
          sub.startedAt,
          sub.expiresAt,
          sub.nextRenewalDate,
          sub.cancelledAt,
          sub.updatedAt,
        ]
      );
      return sub;
    }

    if (
      sub.planId !== "free" &&
      sub.expiresAt &&
      new Date(sub.expiresAt).getTime() <= now.getTime()
    ) {
      // Auto-downgrade expired paid plan to Free
      const downgraded: SubscriptionRecord = {
        ...sub,
        planId: "free",
        status: "active",
        autoRenew: false,
        expiresAt: null,
        nextRenewalDate: null,
        updatedAt: nowIso,
      };
      await pool.query(
        `UPDATE subscriptions SET plan_id='free', status='active', auto_renew=FALSE, expires_at=NULL, next_renewal_date=NULL, updated_at=$2 WHERE id=$1`,
        [sub.id, nowIso]
      );
      return downgraded;
    }
    return sub;
  }

  return mutateFallbackState((state) => {
    let sub = state.subscriptions.find((s) => s.userId === userId);
    if (!sub) {
      sub = {
        id: generateId("sub"),
        userId,
        planId: "free",
        billingCycle: "monthly",
        status: "active",
        autoRenew: false,
        startedAt: nowIso,
        expiresAt: null,
        nextRenewalDate: null,
        cancelledAt: null,
        updatedAt: nowIso,
      };
      state.subscriptions.push(sub);
      return sub;
    }
    if (
      sub.planId !== "free" &&
      sub.expiresAt &&
      new Date(sub.expiresAt).getTime() <= now.getTime()
    ) {
      sub.planId = "free";
      sub.status = "active";
      sub.autoRenew = false;
      sub.expiresAt = null;
      sub.nextRenewalDate = null;
      sub.updatedAt = nowIso;
    }
    return sub;
  });
}

export async function recordEmailLog(log: EmailLogRecord): Promise<EmailLogRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO email_logs (id, user_id, recipient_email, email_type, subject, html_body, text_body, delivery_status, metadata_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)`,
      [
        log.id,
        log.userId,
        log.recipientEmail,
        log.emailType,
        log.subject,
        log.htmlBody,
        log.textBody,
        log.deliveryStatus,
        JSON.stringify(log.metadata),
        log.createdAt,
      ]
    );
    return log;
  }

  return mutateFallbackState((state) => {
    state.emailLogs.unshift(log);
    return log;
  });
}

export async function listUserEmailLogs(userId: string): Promise<EmailLogRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM email_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      recipientEmail: String(r.recipient_email),
      emailType: r.email_type as EmailLogRecord["emailType"],
      subject: String(r.subject),
      htmlBody: String(r.html_body),
      textBody: String(r.text_body),
      deliveryStatus: r.delivery_status as EmailLogRecord["deliveryStatus"],
      metadata: (r.metadata_json as Record<string, unknown>) || {},
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }
  const state = await readFallbackState();
  return state.emailLogs.filter((e) => e.userId === userId).slice(0, 30);
}

// ---------- Security: Login Attempts, Trusted Devices, OTP Challenges, Sessions ----------

export async function recordLoginAttempt(attempt: LoginAttemptRecord): Promise<LoginAttemptRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO login_attempts (id, user_id, email, ip_address, browser_name, browser_version, os, device_type, device_model, device_fingerprint, city, state, country, approx_location, status, risk_reasons_json, theme_applied, login_timestamp)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18)`,
      [
        attempt.id,
        attempt.userId,
        attempt.email,
        attempt.ipAddress,
        attempt.browserName,
        attempt.browserVersion,
        attempt.os,
        attempt.deviceType,
        attempt.deviceModel,
        attempt.deviceFingerprint,
        attempt.city,
        attempt.state,
        attempt.country,
        attempt.approxLocation,
        attempt.status,
        JSON.stringify(attempt.riskReasons),
        attempt.themeApplied,
        attempt.loginTimestamp,
      ]
    );
    return attempt;
  }
  return mutateFallbackState((state) => {
    state.loginAttempts.unshift(attempt);
    return attempt;
  });
}

export async function listLoginAttempts(userId: string): Promise<LoginAttemptRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM login_attempts WHERE user_id = $1 ORDER BY login_timestamp DESC LIMIT 50`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      email: String(r.email),
      ipAddress: String(r.ip_address),
      browserName: String(r.browser_name),
      browserVersion: String(r.browser_version),
      os: String(r.os),
      deviceType: r.device_type as LoginAttemptRecord["deviceType"],
      deviceModel: String(r.device_model),
      deviceFingerprint: String(r.device_fingerprint),
      city: String(r.city),
      state: String(r.state),
      country: String(r.country),
      approxLocation: String(r.approx_location),
      status: r.status as LoginAttemptRecord["status"],
      riskReasons: Array.isArray(r.risk_reasons_json) ? (r.risk_reasons_json as string[]) : [],
      themeApplied: (r.theme_applied as ThemePreference) || "dark",
      loginTimestamp: new Date(String(r.login_timestamp)).toISOString(),
    }));
  }
  const state = await readFallbackState();
  return state.loginAttempts
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.loginTimestamp.localeCompare(a.loginTimestamp))
    .slice(0, 50);
}

export async function listTrustedDevices(userId: string): Promise<TrustedDeviceRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM trusted_devices WHERE user_id = $1 ORDER BY last_used_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      deviceFingerprint: String(r.device_fingerprint),
      browserName: String(r.browser_name),
      os: String(r.os),
      deviceType: r.device_type as TrustedDeviceRecord["deviceType"],
      deviceModel: String(r.device_model),
      ipAddress: String(r.ip_address),
      city: String(r.city),
      state: String(r.state),
      country: String(r.country),
      trustedUntil: new Date(String(r.trusted_until)).toISOString(),
      revoked: Boolean(r.revoked),
      createdAt: new Date(String(r.created_at)).toISOString(),
      lastUsedAt: new Date(String(r.last_used_at)).toISOString(),
    }));
  }
  const state = await readFallbackState();
  return state.trustedDevices
    .filter((d) => d.userId === userId)
    .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
}

export async function upsertTrustedDevice(device: TrustedDeviceRecord): Promise<TrustedDeviceRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const pool = getPgPool();
    const existing = await pool.query(
      `SELECT id FROM trusted_devices WHERE user_id=$1 AND device_fingerprint=$2 AND ip_address=$3 AND city=$4 AND state=$5 LIMIT 1`,
      [device.userId, device.deviceFingerprint, device.ipAddress, device.city, device.state]
    );
    if (existing.rows[0]) {
      await pool.query(
        `UPDATE trusted_devices SET trusted_until=$2, revoked=FALSE, last_used_at=$3, browser_name=$4 WHERE id=$1`,
        [existing.rows[0].id, device.trustedUntil, device.lastUsedAt, device.browserName]
      );
      return { ...device, id: String(existing.rows[0].id) };
    }
    await pool.query(
      `INSERT INTO trusted_devices (id, user_id, device_fingerprint, browser_name, os, device_type, device_model, ip_address, city, state, country, trusted_until, revoked, created_at, last_used_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        device.id,
        device.userId,
        device.deviceFingerprint,
        device.browserName,
        device.os,
        device.deviceType,
        device.deviceModel,
        device.ipAddress,
        device.city,
        device.state,
        device.country,
        device.trustedUntil,
        device.revoked,
        device.createdAt,
        device.lastUsedAt,
      ]
    );
    return device;
  }

  return mutateFallbackState((state) => {
    const existing = state.trustedDevices.find(
      (d) =>
        d.userId === device.userId &&
        d.deviceFingerprint === device.deviceFingerprint &&
        d.ipAddress === device.ipAddress &&
        d.city === device.city &&
        d.state === device.state
    );
    if (existing) {
      existing.trustedUntil = device.trustedUntil;
      existing.revoked = false;
      existing.lastUsedAt = device.lastUsedAt;
      existing.browserName = device.browserName;
      return existing;
    }
    state.trustedDevices.unshift(device);
    return device;
  });
}

export async function revokeTrustedDevice(userId: string, deviceId: string): Promise<boolean> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `UPDATE trusted_devices SET revoked=TRUE WHERE id=$1 AND user_id=$2`,
      [deviceId, userId]
    );
    return (res.rowCount ?? 0) > 0;
  }
  return mutateFallbackState((state) => {
    const found = state.trustedDevices.find((d) => d.id === deviceId && d.userId === userId);
    if (!found) return false;
    found.revoked = true;
    return true;
  });
}

export async function createOtpChallenge(challenge: OtpChallengeRecord): Promise<OtpChallengeRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO otp_challenges (id, user_id, channel, destination, otp_code, attempts, max_attempts, verified, expires_at, context_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
      [
        challenge.id,
        challenge.userId,
        challenge.channel,
        challenge.destination,
        challenge.otpCode,
        challenge.attempts,
        challenge.maxAttempts,
        challenge.verified,
        challenge.expiresAt,
        JSON.stringify(challenge.context),
        challenge.createdAt,
      ]
    );
    return challenge;
  }
  return mutateFallbackState((state) => {
    state.otpChallenges.unshift(challenge);
    return challenge;
  });
}

export async function findOtpChallenge(challengeId: string): Promise<OtpChallengeRecord | null> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM otp_challenges WHERE id=$1 LIMIT 1`,
      [challengeId]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel as "email" | "mobile",
      destination: String(r.destination),
      otpCode: String(r.otp_code),
      attempts: Number(r.attempts),
      maxAttempts: Number(r.max_attempts),
      verified: Boolean(r.verified),
      expiresAt: new Date(String(r.expires_at)).toISOString(),
      context: (r.context_json as Record<string, unknown>) || {},
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }
  const state = await readFallbackState();
  return state.otpChallenges.find((c) => c.id === challengeId) ?? null;
}

export async function updateOtpChallenge(
  challengeId: string,
  updates: Partial<Pick<OtpChallengeRecord, "attempts" | "verified">>
): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const existing = await findOtpChallenge(challengeId);
    if (!existing) return;
    await getPgPool().query(
      `UPDATE otp_challenges SET attempts=$2, verified=$3 WHERE id=$1`,
      [challengeId, updates.attempts ?? existing.attempts, updates.verified ?? existing.verified]
    );
    return;
  }
  await mutateFallbackState((state) => {
    const ch = state.otpChallenges.find((c) => c.id === challengeId);
    if (ch) {
      if (typeof updates.attempts === "number") ch.attempts = updates.attempts;
      if (typeof updates.verified === "boolean") ch.verified = updates.verified;
    }
  });
}

export async function createUserSession(session: UserSessionRecord): Promise<UserSessionRecord> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    await getPgPool().query(
      `INSERT INTO user_sessions (id, user_id, device_fingerprint, browser_name, os, device_type, ip_address, location, is_active, created_at, last_seen_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        session.id,
        session.userId,
        session.deviceFingerprint,
        session.browserName,
        session.os,
        session.deviceType,
        session.ipAddress,
        session.location,
        session.isActive,
        session.createdAt,
        session.lastSeenAt,
      ]
    );
    return session;
  }
  return mutateFallbackState((state) => {
    state.userSessions.unshift(session);
    return session;
  });
}

export async function listUserSessions(userId: string): Promise<UserSessionRecord[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const res = await getPgPool().query(
      `SELECT * FROM user_sessions WHERE user_id=$1 ORDER BY last_seen_at DESC LIMIT 30`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      deviceFingerprint: String(r.device_fingerprint),
      browserName: String(r.browser_name),
      os: String(r.os),
      deviceType: r.device_type as UserSessionRecord["deviceType"],
      ipAddress: String(r.ip_address),
      location: String(r.location),
      isActive: Boolean(r.is_active),
      createdAt: new Date(String(r.created_at)).toISOString(),
      lastSeenAt: new Date(String(r.last_seen_at)).toISOString(),
    }));
  }
  const state = await readFallbackState();
  return state.userSessions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
    .slice(0, 30);
}

export async function revokeUserSession(
  userId: string,
  sessionId?: string
): Promise<void> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    if (sessionId) {
      await getPgPool().query(
        `UPDATE user_sessions SET is_active=FALSE WHERE id=$1 AND user_id=$2`,
        [sessionId, userId]
      );
    } else {
      await getPgPool().query(
        `UPDATE user_sessions SET is_active=FALSE WHERE user_id=$1`,
        [userId]
      );
    }
    return;
  }
  await mutateFallbackState((state) => {
    for (const s of state.userSessions) {
      if (s.userId === userId && (!sessionId || s.id === sessionId)) {
        s.isActive = false;
      }
    }
  });
}

export async function registerDownloadDevice(
  userId: string,
  device: RegisteredDevice,
  maxDevices: number
): Promise<{ allowed: boolean; devices: RegisteredDevice[]; reason?: string }> {
  const applyDevice = (current: RegisteredDevice[]) => {
    const existingIdx = current.findIndex((d) => d.deviceId === device.deviceId);
    if (existingIdx !== -1) {
      const updated = [...current];
      updated[existingIdx] = { ...updated[existingIdx], lastUsedAt: device.lastUsedAt };
      return { allowed: true, devices: updated };
    }
    if (current.length >= maxDevices) {
      return {
        allowed: false,
        devices: current,
        reason: `Device limit reached (${current.length}/${maxDevices} registered devices on your plan). Remove a device in Downloads or upgrade your plan.`,
      };
    }
    return { allowed: true, devices: [...current, device] };
  };

  if (isPostgresMode()) {
    await ensurePgInitialized();
    const user = await findUserById(userId);
    if (!user) return { allowed: false, devices: [], reason: "User not found" };
    const result = applyDevice(user.registeredDevices);
    if (result.allowed) {
      await getPgPool().query(
        `UPDATE users SET registered_devices_json=$2::jsonb WHERE id=$1`,
        [userId, JSON.stringify(result.devices)]
      );
    }
    return result;
  }

  return mutateFallbackState((state) => {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return { allowed: false, devices: [], reason: "User not found" };
    const result = applyDevice(user.registeredDevices);
    if (result.allowed) {
      user.registeredDevices = result.devices;
    }
    return result;
  });
}

export async function removeRegisteredDevice(userId: string, deviceId: string): Promise<RegisteredDevice[]> {
  if (isPostgresMode()) {
    await ensurePgInitialized();
    const user = await findUserById(userId);
    if (!user) return [];
    const filtered = user.registeredDevices.filter((d) => d.deviceId !== deviceId);
    await getPgPool().query(
      `UPDATE users SET registered_devices_json=$2::jsonb WHERE id=$1`,
      [userId, JSON.stringify(filtered)]
    );
    return filtered;
  }
  return mutateFallbackState((state) => {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return [];
    user.registeredDevices = user.registeredDevices.filter((d) => d.deviceId !== deviceId);
    return user.registeredDevices;
  });
}
