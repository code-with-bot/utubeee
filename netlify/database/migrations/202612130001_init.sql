-- utubeee Database Schema (PostgreSQL / Netlify Database)
-- Covers Instructions 1 through 6: Auth & Security, Custom Player Watch History,
-- Multilingual Comments & Moderation, Controlled Downloads, INR Subscriptions & Razorpay,
-- and Real-Time WebRTC Meeting Rooms.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'Bengaluru, Karnataka, India',
  preferred_language TEXT NOT NULL DEFAULT 'en',
  theme_preference TEXT NOT NULL DEFAULT 'dark',
  theme_mode TEXT NOT NULL DEFAULT 'auto_ist',
  role TEXT NOT NULL DEFAULT 'user',
  watch_completion_threshold INTEGER NOT NULL DEFAULT 90,
  daily_watch_seconds_today INTEGER NOT NULL DEFAULT 0,
  daily_watch_date TEXT NOT NULL DEFAULT '',
  registered_devices_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL DEFAULT 'free',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  status TEXT NOT NULL DEFAULT 'active',
  auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  next_renewal_date TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE,
  payment_id TEXT,
  invoice_number TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL,
  billing_cycle TEXT NOT NULL,
  action_type TEXT NOT NULL,
  amount_inr NUMERIC(10, 2) NOT NULL,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_status TEXT NOT NULL,
  payment_method TEXT,
  signature TEXT,
  idempotency_key TEXT,
  failure_reason TEXT,
  subscription_start_date TIMESTAMPTZ,
  expiry_date TIMESTAMPTZ,
  renewal_info TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS email_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  email_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  delivery_status TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  channel_name TEXT NOT NULL,
  channel_handle TEXT NOT NULL,
  channel_avatar TEXT NOT NULL,
  category TEXT NOT NULL,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  max_quality TEXT NOT NULL DEFAULT '1080p',
  required_plan TEXT NOT NULL DEFAULT 'free',
  is_premium_course BOOLEAN NOT NULL DEFAULT FALSE,
  subtitles_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  chapters_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  views_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS watch_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  last_position_seconds REAL NOT NULL DEFAULT 0,
  duration_seconds REAL NOT NULL DEFAULT 0,
  watch_percentage REAL NOT NULL DEFAULT 0,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, video_id)
);

CREATE TABLE IF NOT EXISTS downloads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  video_title TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL,
  download_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  download_date_ist TEXT NOT NULL,
  download_month_ist TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  device_id TEXT NOT NULL,
  device_info TEXT NOT NULL,
  device_type TEXT NOT NULL,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  subscription_plan TEXT NOT NULL,
  quality TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  status TEXT NOT NULL,
  quota_counted BOOLEAN NOT NULL DEFAULT TRUE,
  idempotency_key TEXT,
  failure_reason TEXT
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT,
  content TEXT NOT NULL,
  original_language TEXT NOT NULL DEFAULT 'en',
  mentions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  likes_count INTEGER NOT NULL DEFAULT 0,
  dislikes_count INTEGER NOT NULL DEFAULT 0,
  is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  edited_at TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_reason TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'visible',
  version INTEGER NOT NULL DEFAULT 1,
  user_location TEXT NOT NULL DEFAULT 'India',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comment_reactions (
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL,
  PRIMARY KEY(comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS comment_edit_history (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  previous_content TEXT NOT NULL,
  new_content TEXT NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(comment_id, reporter_user_id)
);

CREATE TABLE IF NOT EXISTS moderation_logs (
  id TEXT PRIMARY KEY,
  comment_id TEXT,
  report_id TEXT,
  moderator_id TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comment_rate_limits (
  user_key TEXT PRIMARY KEY,
  attempt_timestamps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  browser_name TEXT NOT NULL,
  browser_version TEXT NOT NULL,
  os TEXT NOT NULL,
  device_type TEXT NOT NULL,
  device_model TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  country TEXT NOT NULL,
  approx_location TEXT NOT NULL,
  status TEXT NOT NULL,
  risk_reasons_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  theme_applied TEXT NOT NULL,
  login_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trusted_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_fingerprint TEXT NOT NULL,
  browser_name TEXT NOT NULL,
  os TEXT NOT NULL,
  device_type TEXT NOT NULL,
  device_model TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  country TEXT NOT NULL,
  trusted_until TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  destination TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_fingerprint TEXT NOT NULL,
  browser_name TEXT NOT NULL,
  os TEXT NOT NULL,
  device_type TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  location TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS meet_rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  host_user_id TEXT NOT NULL,
  passcode TEXT NOT NULL DEFAULT '',
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  max_participants INTEGER NOT NULL DEFAULT 10,
  allow_screen_share BOOLEAN NOT NULL DEFAULT TRUE,
  allow_chat BOOLEAN NOT NULL DEFAULT TRUE,
  e2ee_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_recording BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS meet_participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  peer_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'participant',
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  is_camera_off BOOLEAN NOT NULL DEFAULT FALSE,
  is_hand_raised BOOLEAN NOT NULL DEFAULT FALSE,
  is_screen_sharing BOOLEAN NOT NULL DEFAULT FALSE,
  can_screen_share BOOLEAN NOT NULL DEFAULT TRUE,
  can_chat BOOLEAN NOT NULL DEFAULT TRUE,
  connection_quality TEXT NOT NULL DEFAULT 'excellent',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kicked BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE(room_id, peer_id)
);

CREATE TABLE IF NOT EXISTS meet_signals (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  from_peer_id TEXT NOT NULL,
  to_peer_id TEXT NOT NULL,
  signal_type TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS meet_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES meet_rooms(id) ON DELETE CASCADE,
  sender_peer_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text',
  text TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  file_mime TEXT,
  file_data_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_video ON comments(video_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_downloads_user_date ON downloads(user_id, download_date_ist);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user ON login_attempts(user_id, login_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_meet_signals_room_to ON meet_signals(room_id, to_peer_id, created_at ASC);
