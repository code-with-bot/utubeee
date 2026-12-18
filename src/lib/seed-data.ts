import { DEMO_VIDEOS } from "@/data/demo-videos";
import { hashPassword } from "./crypto";
import { getIstClockInfo } from "./ist";
import type {
  CommentEditHistoryRecord,
  CommentRateLimitRecord,
  CommentReaction,
  CommentRecord,
  CommentReportRecord,
  DownloadRecord,
  EmailLogRecord,
  LoginAttemptRecord,
  MeetMessageRecord,
  MeetParticipantRecord,
  MeetRoomRecord,
  MeetSignalRecord,
  ModerationLogRecord,
  OtpChallengeRecord,
  PaymentTransaction,
  SubscriptionRecord,
  TrustedDeviceRecord,
  UserProfile,
  UserSessionRecord,
  VideoItem,
  WatchHistoryRecord,
} from "./types";

export interface UtubeeeDatabaseState {
  users: UserProfile[];
  subscriptions: SubscriptionRecord[];
  paymentTransactions: PaymentTransaction[];
  emailLogs: EmailLogRecord[];
  videos: VideoItem[];
  watchHistory: WatchHistoryRecord[];
  downloads: DownloadRecord[];
  comments: CommentRecord[];
  commentReactions: CommentReaction[];
  commentEditHistory: CommentEditHistoryRecord[];
  commentReports: CommentReportRecord[];
  moderationLogs: ModerationLogRecord[];
  commentRateLimits: CommentRateLimitRecord[];
  loginAttempts: LoginAttemptRecord[];
  trustedDevices: TrustedDeviceRecord[];
  otpChallenges: OtpChallengeRecord[];
  userSessions: UserSessionRecord[];
  meetRooms: MeetRoomRecord[];
  meetParticipants: MeetParticipantRecord[];
  meetSignals: MeetSignalRecord[];
  meetMessages: MeetMessageRecord[];
}

export function createInitialSeedState(): UtubeeeDatabaseState {
  const ist = getIstClockInfo();
  const nowIso = new Date().toISOString();
  const demoPasswordHash = hashPassword("Ashok@123");

  const users: UserProfile[] = [
    {
      id: "user_ashok",
      name: "Ashok",
      username: "ashok",
      email: "ashok@utubeee.in",
      mobile: "+91 98765 43210",
      passwordHash: demoPasswordHash,
      avatarUrl: "/api/avatar?name=Ashok&bg=ff0033",
      location: "Bengaluru, Karnataka, India",
      preferredLanguage: "en",
      themePreference: ist.recommendedTheme,
      themeMode: "auto_ist",
      role: "admin",
      watchCompletionThreshold: 90,
      dailyWatchSecondsToday: 0,
      dailyWatchDate: ist.dateKey,
      registeredDevices: [],
      createdAt: "2026-11-01T08:00:00.000Z",
    },
    {
      id: "user_priya",
      name: "Priya Sharma",
      username: "priya",
      email: "priya@utubeee.in",
      mobile: "+91 98111 22334",
      passwordHash: hashPassword("Priya@123"),
      avatarUrl: "/api/avatar?name=Priya+Sharma&bg=0ea5e9",
      location: "Mumbai, Maharashtra, India",
      preferredLanguage: "hi",
      themePreference: "dark",
      themeMode: "auto_ist",
      role: "user",
      watchCompletionThreshold: 90,
      dailyWatchSecondsToday: 0,
      dailyWatchDate: ist.dateKey,
      registeredDevices: [],
      createdAt: "2026-11-10T10:00:00.000Z",
    },
    {
      id: "user_kenji",
      name: "Kenji Sato",
      username: "kenji",
      email: "kenji@utubeee.in",
      mobile: "+81 90-1234-5678",
      passwordHash: hashPassword("Kenji@123"),
      avatarUrl: "/api/avatar?name=Kenji+Sato&bg=16a34a",
      location: "Tokyo, Japan",
      preferredLanguage: "ja",
      themePreference: "dark",
      themeMode: "manual",
      role: "user",
      watchCompletionThreshold: 90,
      dailyWatchSecondsToday: 0,
      dailyWatchDate: ist.dateKey,
      registeredDevices: [],
      createdAt: "2026-11-15T06:00:00.000Z",
    },
    {
      id: "user_elena",
      name: "Elena Gomez",
      username: "elena",
      email: "elena@utubeee.in",
      mobile: "+34 612 34 56 78",
      passwordHash: hashPassword("Elena@123"),
      avatarUrl: "/api/avatar?name=Elena+Gomez&bg=9333ea",
      location: "Madrid, Spain",
      preferredLanguage: "es",
      themePreference: "light",
      themeMode: "manual",
      role: "user",
      watchCompletionThreshold: 90,
      dailyWatchSecondsToday: 0,
      dailyWatchDate: ist.dateKey,
      registeredDevices: [],
      createdAt: "2026-11-20T12:00:00.000Z",
    },
  ];

  const subscriptions: SubscriptionRecord[] = [
    {
      id: "sub_ashok",
      userId: "user_ashok",
      planId: "free",
      billingCycle: "monthly",
      status: "active",
      autoRenew: false,
      startedAt: "2026-12-01T00:00:00.000Z",
      expiresAt: null,
      nextRenewalDate: null,
      cancelledAt: null,
      updatedAt: nowIso,
    },
    {
      id: "sub_priya",
      userId: "user_priya",
      planId: "silver",
      billingCycle: "quarterly",
      status: "active",
      autoRenew: true,
      startedAt: "2026-11-15T00:00:00.000Z",
      expiresAt: "2027-02-15T00:00:00.000Z",
      nextRenewalDate: "2027-02-15T00:00:00.000Z",
      cancelledAt: null,
      updatedAt: nowIso,
    },
  ];

  const videos: VideoItem[] = DEMO_VIDEOS.map(
    ({ localFile: _lf, fallbackUrl: _fb, accentFrom: _af, accentTo: _at, ...v }) => v
  );

  const comments: CommentRecord[] = [
    {
      id: "cmt_1",
      videoId: "vid-1",
      userId: "user_priya",
      parentId: null,
      content:
        "यह वीडियो बहुत बढ़िया है! एज कंप्यूटिंग और Next.js का उदाहरण बहुत स्पष्ट समझाया गया है। @ashok धन्यवाद!",
      originalLanguage: "hi",
      mentions: ["ashok"],
      likesCount: 42,
      dislikesCount: 1,
      isEdited: false,
      editedAt: null,
      isDeleted: false,
      deletedAt: null,
      deletedReason: null,
      moderationStatus: "visible",
      version: 1,
      userLocation: "Mumbai, Maharashtra, India",
      createdAt: "2026-12-12T08:15:00.000Z",
    },
    {
      id: "cmt_2",
      videoId: "vid-1",
      userId: "user_kenji",
      parentId: "cmt_1",
      content:
        "本当に素晴らしい解説でした！@priya 私も同じアーキテクチャを本番環境で使っています。",
      originalLanguage: "ja",
      mentions: ["priya"],
      likesCount: 18,
      dislikesCount: 0,
      isEdited: false,
      editedAt: null,
      isDeleted: false,
      deletedAt: null,
      deletedReason: null,
      moderationStatus: "visible",
      version: 1,
      userLocation: "Tokyo, Japan",
      createdAt: "2026-12-12T09:40:00.000Z",
    },
    {
      id: "cmt_3",
      videoId: "vid-1",
      userId: "user_elena",
      parentId: null,
      content:
        "¡Excelente explicación sobre el reproductor personalizado y los atajos de teclado! Muy útil para desarrolladores.",
      originalLanguage: "es",
      mentions: [],
      likesCount: 29,
      dislikesCount: 2,
      isEdited: true,
      editedAt: "2026-12-12T10:05:00.000Z",
      isDeleted: false,
      deletedAt: null,
      deletedReason: null,
      moderationStatus: "visible",
      version: 2,
      userLocation: "Madrid, Spain",
      createdAt: "2026-12-12T10:00:00.000Z",
    },
    {
      id: "cmt_4",
      videoId: "vid-1",
      userId: "user_ashok",
      parentId: null,
      content:
        "Welcome everyone to utubeee! Try the Translate button on any Hindi, Japanese, or Spanish comment above, or press T for Theater mode.",
      originalLanguage: "en",
      mentions: [],
      likesCount: 65,
      dislikesCount: 0,
      isEdited: false,
      editedAt: null,
      isDeleted: false,
      deletedAt: null,
      deletedReason: null,
      moderationStatus: "visible",
      version: 1,
      userLocation: "Bengaluru, Karnataka, India",
      createdAt: "2026-12-12T11:30:00.000Z",
    },
    {
      id: "cmt_5",
      videoId: "vid-2",
      userId: "user_priya",
      parentId: null,
      content: "प्रकृति के दृश्य और रंग संयोजन बेहद शानदार हैं!",
      originalLanguage: "hi",
      mentions: [],
      likesCount: 19,
      dislikesCount: 0,
      isEdited: false,
      editedAt: null,
      isDeleted: false,
      deletedAt: null,
      deletedReason: null,
      moderationStatus: "visible",
      version: 1,
      userLocation: "Mumbai, Maharashtra, India",
      createdAt: "2026-12-12T12:15:00.000Z",
    },
  ];

  const commentEditHistory: CommentEditHistoryRecord[] = [
    {
      id: "ceh_1",
      commentId: "cmt_3",
      previousContent:
        "¡Excelente explicación sobre el reproductor personalizado!",
      newContent:
        "¡Excelente explicación sobre el reproductor personalizado y los atajos de teclado! Muy útil para desarrolladores.",
      editedBy: "user_elena",
      editedAt: "2026-12-12T10:05:00.000Z",
    },
  ];

  const loginAttempts: LoginAttemptRecord[] = [
    {
      id: "lgn_seed_1",
      userId: "user_ashok",
      email: "ashok@utubeee.in",
      ipAddress: "103.21.124.88",
      browserName: "Chrome",
      browserVersion: "131.0",
      os: "Windows 11",
      deviceType: "Desktop",
      deviceModel: "PC Workstation",
      deviceFingerprint: "seed-ashok-desktop-chrome",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      approxLocation: "Bengaluru, Karnataka, India (12.97°N, 77.59°E)",
      status: "success",
      riskReasons: [],
      themeApplied: ist.recommendedTheme,
      loginTimestamp: "2026-12-13T04:30:00.000Z",
    },
  ];

  const trustedDevices: TrustedDeviceRecord[] = [
    {
      id: "td_seed_1",
      userId: "user_ashok",
      deviceFingerprint: "seed-ashok-desktop-chrome",
      browserName: "Chrome",
      os: "Windows 11",
      deviceType: "Desktop",
      deviceModel: "PC Workstation",
      ipAddress: "103.21.124.88",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      trustedUntil: "2027-01-12T04:30:00.000Z",
      revoked: false,
      createdAt: "2026-12-13T04:30:00.000Z",
      lastUsedAt: "2026-12-13T04:30:00.000Z",
    },
  ];

  const meetRooms: MeetRoomRecord[] = [
    {
      id: "utb-demo-2026",
      title: "utubeee Creator & Tech Hangout",
      hostUserId: "user_ashok",
      passcode: "",
      isLocked: false,
      maxParticipants: 10,
      allowScreenShare: true,
      allowChat: true,
      e2eeEnabled: true,
      isRecording: false,
      createdAt: nowIso,
      endedAt: null,
    },
  ];

  return {
    users,
    subscriptions,
    paymentTransactions: [],
    emailLogs: [],
    videos,
    watchHistory: [],
    downloads: [],
    comments,
    commentReactions: [],
    commentEditHistory,
    commentReports: [],
    moderationLogs: [],
    commentRateLimits: [],
    loginAttempts,
    trustedDevices,
    otpChallenges: [],
    userSessions: [],
    meetRooms,
    meetParticipants: [],
    meetSignals: [],
    meetMessages: [],
  };
}
