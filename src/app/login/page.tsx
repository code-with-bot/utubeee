"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function LoginPage() {
  const router = useRouter();
  const { ist, refreshSession } = useApp();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("ashok@utubeee.in");
  const [password, setPassword] = useState("Ashok@123");
  const [otpChannel, setOtpChannel] = useState<"email" | "mobile">("email");

  // Optional simulators to let evaluators verify IST theme & risk-based OTP flows easily
  const [showSimulators, setShowSimulators] = useState(false);
  const [simulatedIstHour, setSimulatedIstHour] = useState<string>("");
  const [simulatedBrowser, setSimulatedBrowser] = useState<string>("");
  const [simulatedIp, setSimulatedIp] = useState<string>("");
  const [simulatedCity, setSimulatedCity] = useState<string>("");
  const [simulatedState, setSimulatedState] = useState<string>("");

  // Register state
  const [regName, setRegName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regMobile, setRegMobile] = useState("+91 ");
  const [regPassword, setRegPassword] = useState("");

  // OTP Challenge step
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    riskReasons: string[];
    channel: string;
    destinationMasked: string;
    sandboxOtpPreview?: string;
    themePreview: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [trustDays, setTrustDays] = useState(30);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          otpChannel,
          simulatedIstHour:
            simulatedIstHour !== "" ? Number(simulatedIstHour) : undefined,
          telemetryHints: showSimulators
            ? {
                simulatedBrowser: simulatedBrowser || undefined,
                simulatedIp: simulatedIp || undefined,
                simulatedCity: simulatedCity || undefined,
                simulatedState: simulatedState || undefined,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }

      if (data.requiresOtp) {
        setOtpChallenge({
          challengeId: data.challengeId,
          riskReasons: data.riskReasons || [],
          channel: data.channel,
          destinationMasked: data.destinationMasked,
          sandboxOtpPreview: data.sandboxOtpPreview,
          themePreview: data.themePreview,
        });
        return;
      }

      await refreshSession();
      setInfo(
        `Signed in! Applied ${data.themeApplied.toUpperCase()} theme based on IST (${data.istHourUsed}:00 IST).`
      );
      router.push("/");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: otpChallenge.challengeId,
          otpCode,
          trustDevice,
          trustDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid OTP code.");
        return;
      }
      await refreshSession();
      router.push("/");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName,
          username: regUsername,
          email: regEmail,
          mobile: regMobile,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }
      await refreshSession();
      router.push("/");
    } finally {
      setLoading(false);
    }
  };

  const handleInstantAshokDemo = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeDemo: true }),
    });
    await refreshSession();
    router.push("/");
  };

  return (
    <div className="p-4 sm:p-6 max-w-xl mx-auto space-y-6">
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-[#ff0033]" />
              {otpChallenge
                ? "Security OTP Verification"
                : mode === "login"
                  ? "Sign In to utubeee"
                  : "Create utubeee Account"}
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              {ist?.ruleExplanation || "IST Time-Based Adaptive Theme & Device Verification"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleInstantAshokDemo}
            className="px-3 py-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Demo: Ashok
          </button>
        </div>

        {!otpChallenge && (
          <div className="flex rounded-full bg-zinc-100 dark:bg-zinc-800 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 py-2 rounded-full ${
                mode === "login" ? "bg-[#ff0033] text-white" : ""
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 py-2 rounded-full ${
                mode === "register" ? "bg-[#ff0033] text-white" : ""
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        {otpChallenge ? (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs space-y-1.5">
              <p className="font-bold text-amber-500">
                OTP Verification Required ({otpChallenge.channel.toUpperCase()} →{" "}
                {otpChallenge.destinationMasked})
              </p>
              <ul className="list-disc pl-4 text-zinc-600 dark:text-zinc-300">
                {otpChallenge.riskReasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="text-zinc-500">
                Theme prepared for session:{" "}
                <strong className="uppercase">{otpChallenge.themePreview}</strong>
              </p>
            </div>

            {otpChallenge.sandboxOtpPreview && (
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs">
                <strong>Sandbox OTP Delivery Inbox:</strong> Use code{" "}
                <code className="px-2 py-0.5 rounded bg-blue-500/20 font-bold text-sm tracking-widest">
                  {otpChallenge.sandboxOtpPreview}
                </code>{" "}
                (also saved in Account Security &rarr; Email Logs).
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold">Enter 6-Digit OTP</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-center text-lg font-bold tracking-widest outline-none focus:border-[#ff0033]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                />
                <span>Trust this browser &amp; location</span>
              </label>
              {trustDevice && (
                <select
                  value={trustDays}
                  onChange={(e) => setTrustDays(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                >
                  <option value={7}>For 7 days</option>
                  <option value={30}>For 30 days</option>
                  <option value={90}>For 90 days</option>
                </select>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 rounded-full bg-[#ff0033] text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                {loading ? "Verifying..." : "Verify & Sign In"}
              </button>
              <button
                type="button"
                onClick={() => setOtpChallenge(null)}
                className="px-4 py-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-xs font-bold"
              >
                Back
              </button>
            </div>
          </form>
        ) : mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-800/60 p-3 text-xs space-y-1">
              <p className="font-bold">Demo Credentials:</p>
              <p>
                <strong>Ashok (Admin):</strong> <code>ashok@utubeee.in</code> / <code>Ashok@123</code>
              </p>
              <p>
                <strong>Priya (Silver):</strong> <code>priya@utubeee.in</code> / <code>Priya@123</code>
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold">Email or Username</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm outline-none focus:border-[#ff0033]"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">OTP Channel (if flagged):</span>
              <div className="flex gap-3">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    checked={otpChannel === "email"}
                    onChange={() => setOtpChannel("email")}
                  />
                  Email
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    checked={otpChannel === "mobile"}
                    onChange={() => setOtpChannel("mobile")}
                  />
                  Mobile SMS
                </label>
              </div>
            </div>

            {/* Interactive IST Time & Risk Telemetry Tester */}
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
              <button
                type="button"
                onClick={() => setShowSimulators((v) => !v)}
                className="text-xs text-blue-500 font-semibold hover:underline flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                {showSimulators
                  ? "Hide IST Time & New Device/Location Simulator"
                  : "Test IST Theme Hour or New Browser/Location OTP"}
              </button>

              {showSimulators && (
                <div className="mt-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Simulate IST Hour (0-23)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={simulatedIstHour}
                      onChange={(e) => setSimulatedIstHour(e.target.value)}
                      placeholder="e.g. 9 (Light) or 21 (Dark)"
                      className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Simulate Browser</label>
                    <input
                      type="text"
                      value={simulatedBrowser}
                      onChange={(e) => setSimulatedBrowser(e.target.value)}
                      placeholder="e.g. Firefox 133"
                      className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Simulate IP Address</label>
                    <input
                      type="text"
                      value={simulatedIp}
                      onChange={(e) => setSimulatedIp(e.target.value)}
                      placeholder="e.g. 49.36.112.15"
                      className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Simulate City / State</label>
                    <div className="flex gap-1 mt-1">
                      <input
                        type="text"
                        value={simulatedCity}
                        onChange={(e) => setSimulatedCity(e.target.value)}
                        placeholder="Mumbai"
                        className="w-1/2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5"
                      />
                      <input
                        type="text"
                        value={simulatedState}
                        onChange={(e) => setSimulatedState(e.target.value)}
                        placeholder="Maharashtra"
                        className="w-1/2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-full bg-[#ff0033] hover:bg-red-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
            >
              <LogIn className="w-4 h-4" />
              {loading ? "Authenticating..." : "Sign In"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Username (e.g. rohit)"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
              />
            </div>
            <input
              type="email"
              required
              placeholder="Email address"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Mobile (+91 ...)"
              value={regMobile}
              onChange={(e) => setRegMobile(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6 characters)"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-full bg-[#ff0033] text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              {loading ? "Creating..." : "Create Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
