import type { BillingCycle, PlanId, VideoQuality } from "./types";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  tierOrder: number;
  badgeColor: string;
  pricingInr: Record<BillingCycle, number>;
  dailyDownloadLimit: number; // -1 means unlimited
  monthlyDownloadLimit: number; // -1 means unlimited
  maxQuality: VideoQuality;
  dailyWatchLimitMinutes: number; // -1 means unlimited
  maxRegisteredDevices: number;
  adFree: boolean;
  priorityAccess: boolean;
  fastStreaming: boolean;
  exclusiveCourses: boolean;
  hdCallRecording: boolean;
  renewalPolicy: string;
  features: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Essential video streaming with daily starter limits",
    tierOrder: 0,
    badgeColor: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
    pricingInr: { monthly: 0, quarterly: 0, yearly: 0 },
    dailyDownloadLimit: 1,
    monthlyDownloadLimit: 15,
    maxQuality: "480p",
    dailyWatchLimitMinutes: 45,
    maxRegisteredDevices: 1,
    adFree: false,
    priorityAccess: false,
    fastStreaming: false,
    exclusiveCourses: false,
    hdCallRecording: false,
    renewalPolicy: "No renewal charges. Automatically assigned upon expiry of paid plans.",
    features: [
      "Access to Free public videos",
      "SD 480p max streaming quality",
      "45 mins daily watch-time limit on premium previews",
      "1 offline video download per day (15/month)",
      "1 registered download device",
      "Ad-supported playback",
    ],
  },
  bronze: {
    id: "bronze",
    name: "Bronze",
    tagline: "Smooth Full HD viewing & daily offline downloads",
    tierOrder: 1,
    badgeColor: "bg-amber-700/20 text-amber-500 border-amber-600/40",
    pricingInr: { monthly: 199, quarterly: 499, yearly: 1699 },
    dailyDownloadLimit: 5,
    monthlyDownloadLimit: 40,
    maxQuality: "1080p",
    dailyWatchLimitMinutes: -1,
    maxRegisteredDevices: 2,
    adFree: true,
    priorityAccess: false,
    fastStreaming: true,
    exclusiveCourses: false,
    hdCallRecording: false,
    renewalPolicy: "Auto-renews per cycle; cancel anytime with access retained until expiry.",
    features: [
      "Unlimited watch time across Free & Bronze catalog",
      "Full HD 1080p streaming & downloads",
      "5 video downloads per day (40/month)",
      "Ad-free standard viewing experience",
      "Faster CDN buffering tier",
      "Up to 2 registered download devices",
    ],
  },
  silver: {
    id: "silver",
    name: "Silver",
    tagline: "Priority releases, QHD 1440p & premium courses",
    tierOrder: 2,
    badgeColor: "bg-slate-400/20 text-slate-300 border-slate-400/40",
    pricingInr: { monthly: 499, quarterly: 1299, yearly: 4199 },
    dailyDownloadLimit: 15,
    monthlyDownloadLimit: 150,
    maxQuality: "1440p",
    dailyWatchLimitMinutes: -1,
    maxRegisteredDevices: 3,
    adFree: true,
    priorityAccess: true,
    fastStreaming: true,
    exclusiveCourses: true,
    hdCallRecording: false,
    renewalPolicy: "Auto-renews per cycle; prorated upgrade credit to Gold available anytime.",
    features: [
      "Unlimited access including Exclusive Premium Courses",
      "Quad HD 1440p streaming & offline downloads",
      "15 video downloads per day (150/month)",
      "100% ad-free viewing & priority content access",
      "High-speed adaptive streaming",
      "Up to 3 registered download devices",
    ],
  },
  gold: {
    id: "gold",
    name: "Gold",
    tagline: "Ultimate 4K Ultra HD, unlimited downloads & all VIP perks",
    tierOrder: 3,
    badgeColor: "bg-yellow-500/20 text-yellow-400 border-yellow-500/40",
    pricingInr: { monthly: 999, quarterly: 2599, yearly: 8399 },
    dailyDownloadLimit: -1,
    monthlyDownloadLimit: -1,
    maxQuality: "2160p",
    dailyWatchLimitMinutes: -1,
    maxRegisteredDevices: 5,
    adFree: true,
    priorityAccess: true,
    fastStreaming: true,
    exclusiveCourses: true,
    hdCallRecording: true,
    renewalPolicy: "VIP auto-renewal with instant activation and priority support.",
    features: [
      "Unlimited 4K Ultra HD (2160p) streaming",
      "Unlimited daily & monthly video downloads",
      "Early priority access to all creator premieres & courses",
      "100% ad-free + fastest dedicated streaming lane",
      "Host HD call recording perks in utubeee Meet",
      "Up to 5 registered download devices",
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [
  PLANS.free,
  PLANS.bronze,
  PLANS.silver,
  PLANS.gold,
];

export const BILLING_CYCLE_LABELS: Record<BillingCycle, { label: string; months: number; discountNote: string }> = {
  monthly: { label: "Monthly", months: 1, discountNote: "Standard rate" },
  quarterly: { label: "Quarterly (3 mo)", months: 3, discountNote: "Save ~15%" },
  yearly: { label: "Yearly (12 mo)", months: 12, discountNote: "Save ~30%" },
};

export const QUALITY_ORDER: Record<VideoQuality, number> = {
  "480p": 1,
  "720p": 2,
  "1080p": 3,
  "1440p": 4,
  "2160p": 5,
};

export function canPlanAccessVideo(userPlan: PlanId, requiredPlan: PlanId): boolean {
  return PLANS[userPlan].tierOrder >= PLANS[requiredPlan].tierOrder;
}

export function canPlanAccessQuality(userPlan: PlanId, quality: VideoQuality): boolean {
  return QUALITY_ORDER[PLANS[userPlan].maxQuality] >= QUALITY_ORDER[quality];
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function computeExpiryDate(start: Date, cycle: BillingCycle): Date {
  const result = new Date(start.getTime());
  const months = BILLING_CYCLE_LABELS[cycle].months;
  result.setMonth(result.getMonth() + months);
  return result;
}
