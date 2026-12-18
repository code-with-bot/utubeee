export type PlanId = "free" | "bronze" | "silver" | "gold";
export type BillingCycle = "monthly" | "quarterly" | "yearly";
export type ThemePreference = "light" | "dark";
export type ThemeMode = "auto_ist" | "manual";
export type VideoQuality = "480p" | "720p" | "1080p" | "1440p" | "2160p";

export interface RegisteredDevice {
  deviceId: string;
  label: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  browser: string;
  os: string;
  registeredAt: string;
  lastUsedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string;
  passwordHash: string;
  avatarUrl: string;
  location: string;
  preferredLanguage: string;
  themePreference: ThemePreference;
  themeMode: ThemeMode;
  role: "user" | "admin";
  watchCompletionThreshold: number;
  dailyWatchSecondsToday: number;
  dailyWatchDate: string;
  registeredDevices: RegisteredDevice[];
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  status: "active" | "cancelled" | "expired";
  autoRenew: boolean;
  startedAt: string;
  expiresAt: string | null;
  nextRenewalDate: string | null;
  cancelledAt: string | null;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  orderId: string;
  paymentId: string | null;
  invoiceNumber: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  actionType: "subscribe" | "upgrade" | "downgrade" | "renew";
  amountInr: number;
  amountPaise: number;
  currency: "INR";
  paymentStatus: "created" | "paid" | "failed" | "cancelled" | "refunded";
  paymentMethod: string | null;
  signature: string | null;
  idempotencyKey: string | null;
  failureReason: string | null;
  subscriptionStartDate: string | null;
  expiryDate: string | null;
  renewalInfo: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface EmailLogRecord {
  id: string;
  userId: string;
  recipientEmail: string;
  emailType: "subscription_invoice" | "security_otp" | "moderation_notice";
  subject: string;
  htmlBody: string;
  textBody: string;
  deliveryStatus: "sent_smtp" | "sandbox_preview";
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SubtitleTrack {
  lang: string;
  label: string;
  src: string;
  vttContent?: string;
}

export interface VideoChapter {
  time: number;
  title: string;
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  category: string;
  tags: string[];
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  fileSizeBytes: number;
  maxQuality: VideoQuality;
  requiredPlan: PlanId;
  isPremiumCourse: boolean;
  subtitles: SubtitleTrack[];
  chapters: VideoChapter[];
  viewsCount: number;
  likesCount: number;
  publishedAt: string;
  isDemoPlaceholder?: boolean;
}

export interface WatchHistoryRecord {
  id: string;
  userId: string;
  videoId: string;
  lastPositionSeconds: number;
  durationSeconds: number;
  watchPercentage: number;
  completed: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export interface DownloadRecord {
  id: string;
  userId: string;
  videoId: string;
  videoTitle: string;
  thumbnailUrl: string;
  downloadTimestamp: string;
  downloadDateIst: string;
  downloadMonthIst: string;
  ipAddress: string;
  deviceId: string;
  deviceInfo: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  browser: string;
  os: string;
  subscriptionPlan: PlanId;
  quality: VideoQuality;
  fileSizeBytes: number;
  status: "initiated" | "downloading" | "completed" | "interrupted" | "failed";
  quotaCounted: boolean;
  idempotencyKey: string | null;
  failureReason: string | null;
}

export interface CommentRecord {
  id: string;
  videoId: string;
  userId: string;
  parentId: string | null;
  content: string;
  originalLanguage: string;
  mentions: string[];
  likesCount: number;
  dislikesCount: number;
  isEdited: boolean;
  editedAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedReason: string | null;
  moderationStatus: "visible" | "flagged" | "hidden";
  version: number;
  userLocation: string;
  createdAt: string;
}

export interface CommentWithAuthor extends CommentRecord {
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  viewerReaction: "like" | "dislike" | null;
  editHistory: CommentEditHistoryRecord[];
  reportCount: number;
  replies: CommentWithAuthor[];
}

export interface CommentReaction {
  commentId: string;
  userId: string;
  reaction: "like" | "dislike";
}

export interface CommentEditHistoryRecord {
  id: string;
  commentId: string;
  previousContent: string;
  newContent: string;
  editedBy: string;
  editedAt: string;
}

export interface CommentReportRecord {
  id: string;
  commentId: string;
  reporterUserId: string;
  reason: string;
  details: string;
  status: "pending" | "reviewed_kept" | "reviewed_removed";
  createdAt: string;
}

export interface ModerationLogRecord {
  id: string;
  commentId: string | null;
  reportId: string | null;
  moderatorId: string;
  action: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface CommentRateLimitRecord {
  userKey: string;
  attemptTimestamps: number[];
  lastAttemptAt: string;
}

export interface LoginAttemptRecord {
  id: string;
  userId: string;
  email: string;
  ipAddress: string;
  browserName: string;
  browserVersion: string;
  os: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  deviceModel: string;
  deviceFingerprint: string;
  city: string;
  state: string;
  country: string;
  approxLocation: string;
  status: "success" | "otp_required" | "otp_verified" | "otp_failed" | "blocked";
  riskReasons: string[];
  themeApplied: ThemePreference;
  loginTimestamp: string;
}

export interface TrustedDeviceRecord {
  id: string;
  userId: string;
  deviceFingerprint: string;
  browserName: string;
  os: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  deviceModel: string;
  ipAddress: string;
  city: string;
  state: string;
  country: string;
  trustedUntil: string;
  revoked: boolean;
  createdAt: string;
  lastUsedAt: string;
}

export interface OtpChallengeRecord {
  id: string;
  userId: string;
  channel: "email" | "mobile";
  destination: string;
  otpCode: string;
  attempts: number;
  maxAttempts: number;
  verified: boolean;
  expiresAt: string;
  context: Record<string, unknown>;
  createdAt: string;
}

export interface UserSessionRecord {
  id: string;
  userId: string;
  deviceFingerprint: string;
  browserName: string;
  os: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  ipAddress: string;
  location: string;
  isActive: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface MeetRoomRecord {
  id: string;
  title: string;
  hostUserId: string;
  passcode: string;
  isLocked: boolean;
  maxParticipants: number;
  allowScreenShare: boolean;
  allowChat: boolean;
  e2eeEnabled: boolean;
  isRecording: boolean;
  createdAt: string;
  endedAt: string | null;
}

export interface MeetParticipantRecord {
  id: string;
  roomId: string;
  peerId: string;
  userId: string;
  displayName: string;
  role: "host" | "cohost" | "participant";
  isMuted: boolean;
  isCameraOff: boolean;
  isHandRaised: boolean;
  isScreenSharing: boolean;
  canScreenShare: boolean;
  canChat: boolean;
  connectionQuality: "excellent" | "good" | "poor";
  joinedAt: string;
  lastHeartbeatAt: string;
  kicked: boolean;
}

export interface MeetSignalRecord {
  id: string;
  roomId: string;
  fromPeerId: string;
  toPeerId: string;
  signalType: "offer" | "answer" | "ice" | "mute_cmd" | "kick_cmd" | "role_cmd";
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface MeetMessageRecord {
  id: string;
  roomId: string;
  senderPeerId: string;
  senderName: string;
  messageType: "text" | "file" | "system";
  text: string;
  fileName: string | null;
  fileMime: string | null;
  fileDataUrl: string | null;
  createdAt: string;
}
