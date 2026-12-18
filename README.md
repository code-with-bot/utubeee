# utubeee

A responsive, full-stack YouTube-inspired video streaming, subscription, security, and real-time video calling platform built with **Next.js**, **Tailwind CSS**, **PostgreSQL / Netlify Database**, **Razorpay Test Integration**, and **WebRTC**.

## Implemented Features (Instructions 1–6)

1. **Multilingual Commenting & Moderation (`/watch/[id]`, `/moderation`)**
   - Built-in **Translate** button (supports English, Hindi, Tamil, Telugu, Bengali, Spanish, French, German, Japanese, Arabic) with graceful error/retry fallback.
   - Displays username, avatar, location, timestamp, and `Edited` status with full edit history.
   - Likes/dislikes (dislikes never auto-delete), nested replies (preserves replies if a parent comment is deleted), `@username` autocomplete mentions, 15-minute edit/delete window, optimistic concurrency (`409` conflict guard on simultaneous edits), and sorting (`Most Relevant`, `Newest`, `Oldest`, `Most Liked`).
   - Automated profanity/abuse filter, malicious URL blocker, duplicate comment check, repeated symbol/emoji spam filter, rate limiting, and CAPTCHA challenge after repeated attempts.
   - Community reporting with predefined reasons -> Admin Moderation Queue (`/moderation`) & complete audit logs.

2. **Controlled Video Downloads (`/downloads`, `/watch/[id]`)**
   - Enforces plan-based download quotas: **Free (1/day)**, **Bronze (5/day)**, **Silver (15/day)**, **Gold (Unlimited)**.
   - Pre-download verification checks active subscription, expiry, video/quality access, registered device limits, idempotency (repeated refreshes), same-day duplicate exemption, and refunds quota on interrupted/failed downloads.
   - Full audit logs (user ID, video ID, timestamp, IP, device info, browser, OS, plan, status).

3. **INR Subscriptions & Razorpay Test Mode (`/subscriptions`)**
   - **Free (₹0)**, **Bronze (₹199/mo)**, **Silver (₹499/mo)**, **Gold (₹999/mo)** with Monthly, Quarterly, and Yearly cycles.
   - Razorpay Test Checkout (live Razorpay SDK when `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` are set, plus built-in HMAC-SHA256 sandbox checkout simulator for testing Success, Failed, Cancelled, Duplicate Attempt, and Network Interruption recovery).
   - Auto-downgrades expired paid plans to Free while preserving watch history and user data, and sends/logs confirmation invoice emails.

4. **IST Adaptive Theme & Login Security (`/login`, `/security`, `/profile`)**
   - Automatically enables **Light theme** on login between **5:00 AM and 12:00 PM IST**, and **Dark theme** at all other times, with persistent manual overrides.
   - Logs public IP, browser name/version, OS, device type/model, city, state, country, and approximate location.
   - Triggers **6-digit Email/Mobile OTP** verification on new browser, new device, new IP, or different city/state, with configurable trusted-device duration and full Account Security management.

5. **Custom HTML5 Video Player (`/watch/[id]`)**
   - Custom controls (`controls={false}`): play/pause, draggable volume slider, mute, speed (`0.5×`–`2×`), seek `±10s`, Theater Mode, Fullscreen, Picture-in-Picture, WebVTT subtitles (`EN` / `HI`), elapsed/duration/remaining time, buffer & playback progress bars, timeline hover frame previews, auto-hide controls, autoplay countdown with Cancel, auto-resume from last position, configurable completion percentage, single-player sync across tabs, and full keyboard shortcuts (`Space`, `K`, `←/→`, `Shift+←/→`, `↑/↓`, `M`, `< / > / S`, `P`, `T`, `C`, `F`, `N`, `?`).

6. **Real-Time WebRTC Video Calling (`/meet`, `/meet/[roomId]`)**
   - 1-to-1 and group rooms via unique link or Room ID, optional passcode, max participant limits, and DTLS-SRTP / E2EE status.
   - Controls: mic/cam toggle, front/rear camera switching, live device switching, screen share, raise hand, in-call chat with emojis and file sharing, speaking indicators, connection quality stats, call duration timer, noise suppression, low-bandwidth mode, ICE reconnection, and host moderation (mute, mute all, kick, co-host, lock room, permissions, host-only local call recording).

## Local Development

```bash
npm install
npm run dev
```

Default demo profile: **Ashok** (`ashok@utubeee.in` / `Ashok@123`).

## Adding Demo Videos

Place `.mp4`/`.webm` files in `public/videos/` (`demo-1.mp4` ... `demo-6.mp4`) or add custom URLs via `/studio`.

## Deploying to Netlify

1. Push to GitHub or deploy via Netlify CLI (`netlify deploy --prod`).
2. Set environment variables (see `.env.example`) in Netlify Site Configuration &rarr; Environment Variables (scoped to **Builds** and **Functions**).
3. Migrations in `netlify/database/migrations/` apply automatically when Netlify Database (`@netlify/database`) is enabled.
