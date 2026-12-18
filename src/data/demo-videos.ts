import type { VideoItem } from "@/lib/types";

/**
 * Central Demo Video Catalog for utubeee.
 * Replace `localFile` or `fallbackUrl` once the user shares their demo videos.
 */
export const DEMO_VIDEOS: Array<
  VideoItem & {
    localFile: string;
    fallbackUrl: string;
    accentFrom: string;
    accentTo: string;
  }
> = [
  {
    id: "vid-1",
    title: "utubeee Demo Showcase 1 — Platform Walkthrough & Player Features",
    description:
      "Uploaded demo video 1 on utubeee. Experience the custom HTML5 video player, keyboard shortcuts, multilingual comments with instant translation, and controlled downloads.",
    channelName: "Ashok Dev Studio",
    channelHandle: "@ashokdev",
    channelAvatar: "/api/avatar?name=Ashok+Dev&bg=e11d48",
    category: "Technology",
    tags: ["demo", "utubeee", "fullstack", "player"],
    localFile: "demo-1.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    videoUrl: "/videos/demo-1.mp4",
    thumbnailUrl: "/api/thumbnail/vid-1",
    durationSeconds: 30,
    fileSizeBytes: 19606127,
    maxQuality: "1080p",
    requiredPlan: "free",
    isPremiumCourse: false,
    accentFrom: "#ff0033",
    accentTo: "#7c3aed",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-1?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:08.000
Welcome to utubeee! Watching Demo Video 1 on our custom HTML5 player.

00:08.000 --> 00:18.000
Try pressing Space to pause, C for captions, T for Theater mode, or hover the timeline for previews.

00:18.000 --> 00:30.000
Your watch position is saved automatically and multilingual comments are ready below!`,
      },
      {
        lang: "hi",
        label: "हिन्दी (Hindi)",
        src: "/api/subtitles/vid-1?lang=hi",
        vttContent: `WEBVTT

00:00.000 --> 00:08.000
utubeee में आपका स्वागत है! आप हमारे कस्टम HTML5 प्लेयर पर डेमो वीडियो 1 देख रहे हैं।

00:08.000 --> 00:18.000
रोकने के लिए Space, कैप्शन के लिए C, या थिएटर मोड के लिए T दबाएँ।

00:18.000 --> 00:30.000
आपकी वॉच प्रोग्रेस अपने आप सेव हो जाती है और नीचे बहुभाषी कमेंट उपलब्ध हैं!`,
      },
    ],
    chapters: [
      { time: 0, title: "Intro & Overview" },
      { time: 10, title: "Player & Controls" },
      { time: 20, title: "Wrap-up & Summary" },
    ],
    viewsCount: 184200,
    likesCount: 9420,
    publishedAt: "2026-12-16T09:30:00.000Z",
    isDemoPlaceholder: false,
  },
  {
    id: "vid-2",
    title: "utubeee Demo Showcase 2 — Creator Highlights & Feature Preview",
    description:
      "Uploaded demo video 2 on utubeee. Test seamless autoplay countdown, adaptive streaming quality badges, and offline download quota limits.",
    channelName: "Ashok Dev Studio",
    channelHandle: "@ashokdev",
    channelAvatar: "/api/avatar?name=Ashok+Dev&bg=059669",
    category: "Nature",
    tags: ["demo", "utubeee", "creator", "hd"],
    localFile: "demo-2.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    videoUrl: "/videos/demo-2.mp4",
    thumbnailUrl: "/api/thumbnail/vid-2",
    durationSeconds: 31,
    fileSizeBytes: 12361713,
    maxQuality: "1080p",
    requiredPlan: "free",
    isPremiumCourse: false,
    accentFrom: "#059669",
    accentTo: "#0284c7",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-2?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:10.000
Now playing Demo Video 2 on utubeee with custom buffering and progress indicators.

00:10.000 --> 00:21.000
Hover over the timeline bar to preview frames before seeking forward or backward.

00:21.000 --> 00:31.000
Your watch progress and resume position persist automatically across visits.`,
      },
      {
        lang: "hi",
        label: "हिन्दी (Hindi)",
        src: "/api/subtitles/vid-2?lang=hi",
        vttContent: `WEBVTT

00:00.000 --> 00:10.000
अब utubeee पर कस्टम बफरिंग और प्रोग्रेस इंडिकेटर्स के साथ डेमो वीडियो 2 चल रहा है।

00:10.000 --> 00:21.000
सीक करने से पहले फ्रेम प्रीव्यू देखने के लिए टाइमलाइन बार पर होवर करें।

00:21.000 --> 00:31.000
आपकी वॉच प्रोग्रेस अपने आप सेव हो जाती है।`,
      },
    ],
    chapters: [
      { time: 0, title: "Opening Clip" },
      { time: 11, title: "Core Highlights" },
      { time: 22, title: "Closing Scene" },
    ],
    viewsCount: 92450,
    likesCount: 4310,
    publishedAt: "2026-12-16T09:15:00.000Z",
    isDemoPlaceholder: false,
  },
  {
    id: "vid-3",
    title: "UI/UX Design Systems & Responsive Grids Masterclass",
    description:
      "Learn how to build adaptive light and dark theme systems, responsive breakpoints for tablets and phones, and accessible typography.",
    channelName: "Pixel Craft India",
    channelHandle: "@pixelcraft",
    channelAvatar: "/api/avatar?name=Pixel+Craft&bg=ea580c",
    category: "Design",
    tags: ["design", "uiux", "tailwind", "responsive"],
    localFile: "demo-3.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
    videoUrl: "/api/media/vid-3",
    thumbnailUrl: "/api/thumbnail/vid-3",
    durationSeconds: 60,
    fileSizeBytes: 12980224,
    maxQuality: "1080p",
    requiredPlan: "free",
    isPremiumCourse: false,
    accentFrom: "#ea580c",
    accentTo: "#db2777",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-3?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:15.000
Design tokens keep light and dark themes consistent across mobile, tablet, and desktop.

00:15.000 --> 00:35.000
Between 5 AM and 12 PM IST, utubeee automatically enables Light mode on sign-in.

00:35.000 --> 00:60.000
Use the sidebar or profile preferences anytime to persist your custom theme choice.`,
      },
    ],
    chapters: [
      { time: 0, title: "Token Foundations" },
      { time: 20, title: "IST Theme Adaptation" },
      { time: 42, title: "Mobile Grid Rules" },
    ],
    viewsCount: 64800,
    likesCount: 3120,
    publishedAt: "2026-12-03T14:00:00.000Z",
    isDemoPlaceholder: true,
  },
  {
    id: "vid-4",
    title: "Full-Stack TypeScript & PostgreSQL Performance (Bronze Tier)",
    description:
      "Unlock Bronze-tier 1080p ad-free deep dives into parameterized SQL queries, database indexing, connection pooling, and audit logging.",
    channelName: "CodeYatra Pro",
    channelHandle: "@codeyatra",
    channelAvatar: "/api/avatar?name=Code+Yatra&bg=b45309",
    category: "Courses",
    tags: ["typescript", "postgres", "bronze", "backend"],
    localFile: "demo-4.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4",
    videoUrl: "/api/media/vid-4",
    thumbnailUrl: "/api/thumbnail/vid-4",
    durationSeconds: 15,
    fileSizeBytes: 2621440,
    maxQuality: "1080p",
    requiredPlan: "bronze",
    isPremiumCourse: false,
    accentFrom: "#b45309",
    accentTo: "#d97706",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-4?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:07.500
Bronze subscribers enjoy ad-free 1080p streaming and 5 daily downloads.

00:07.500 --> 00:15.000
Learn parameterized PostgreSQL transactions and concurrent quota locks.`,
      },
    ],
    chapters: [
      { time: 0, title: "Connection Pooling" },
      { time: 8, title: "Atomic Quota Locks" },
    ],
    viewsCount: 41200,
    likesCount: 2890,
    publishedAt: "2026-12-05T08:00:00.000Z",
    isDemoPlaceholder: true,
  },
  {
    id: "vid-5",
    title: "WebRTC Real-Time Video Calling & E2EE Deep Dive (Silver Course)",
    description:
      "Exclusive Silver Premium Course: Learn peer-to-peer WebRTC mesh topologies, STUN/TURN traversal, screen sharing, noise suppression, and host moderation.",
    channelName: "Ashok Dev Studio",
    channelHandle: "@ashokdev",
    channelAvatar: "/api/avatar?name=Ashok+Dev&bg=475569",
    category: "Courses",
    tags: ["webrtc", "realtime", "silver", "premium-course"],
    localFile: "demo-5.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
    videoUrl: "/api/media/vid-5",
    thumbnailUrl: "/api/thumbnail/vid-5",
    durationSeconds: 15,
    fileSizeBytes: 2457600,
    maxQuality: "1440p",
    requiredPlan: "silver",
    isPremiumCourse: true,
    accentFrom: "#475569",
    accentTo: "#0ea5e9",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-5?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:07.500
Welcome to the Exclusive Silver Course on Real-Time WebRTC Architecture.

00:07.500 --> 00:15.000
Test live 1-to-1 and group calls directly in the utubeee Meet tab!`,
      },
    ],
    chapters: [
      { time: 0, title: "Signaling & ICE" },
      { time: 7, title: "Media Tracks & Moderation" },
    ],
    viewsCount: 28900,
    likesCount: 2150,
    publishedAt: "2026-12-07T16:45:00.000Z",
    isDemoPlaceholder: true,
  },
  {
    id: "vid-6",
    title: "Production Security, Razorpay Payments & Audit Systems (Gold VIP)",
    description:
      "Gold VIP Exclusive 4K Course: End-to-end HMAC payment verification, GST invoice automation, OTP risk scoring, and automated spam moderation pipelines.",
    channelName: "FinTech & Security Labs",
    channelHandle: "@fintechlabs",
    channelAvatar: "/api/avatar?name=FinTech+Labs&bg=ca8a04",
    category: "Courses",
    tags: ["security", "razorpay", "gold", "4k", "premium-course"],
    localFile: "demo-6.mp4",
    fallbackUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4",
    videoUrl: "/api/media/vid-6",
    thumbnailUrl: "/api/thumbnail/vid-6",
    durationSeconds: 594,
    fileSizeBytes: 48234496,
    maxQuality: "2160p",
    requiredPlan: "gold",
    isPremiumCourse: true,
    accentFrom: "#ca8a04",
    accentTo: "#dc2626",
    subtitles: [
      {
        lang: "en",
        label: "English",
        src: "/api/subtitles/vid-6?lang=en",
        vttContent: `WEBVTT

00:00.000 --> 00:10.000
Gold VIP members unlock 4K Ultra HD, unlimited downloads, and priority courses.

00:10.000 --> 00:25.000
Every INR transaction is verified via HMAC-SHA256 before upgrading entitlements.`,
      },
    ],
    chapters: [
      { time: 0, title: "Payment Verification" },
      { time: 180, title: "Device Fingerprinting & OTP" },
      { time: 390, title: "Moderation Audit Trails" },
    ],
    viewsCount: 53400,
    likesCount: 4890,
    publishedAt: "2026-12-10T10:00:00.000Z",
    isDemoPlaceholder: true,
  },
];
