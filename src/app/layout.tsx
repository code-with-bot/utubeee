import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "utubeee — Video Streaming, Subscriptions & Real-Time Meet",
  description:
    "Full-featured YouTube-inspired streaming platform with custom HTML5 player, multilingual moderated comments, controlled downloads, INR Razorpay subscriptions, IST adaptive theme + OTP security, and real-time WebRTC video calling.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
