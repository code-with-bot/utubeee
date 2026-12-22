"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Globe,
  Laptop,
  LogOut,
  Mail,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ClientTelemetry } from "@/lib/request-telemetry";
import type {
  EmailLogRecord,
  LoginAttemptRecord,
  TrustedDeviceRecord,
  UserSessionRecord,
} from "@/lib/types";

export default function SecurityPage() {
  const [telemetry, setTelemetry] = useState<ClientTelemetry | null>(null);
  const [loginAttempts, setLoginAttempts] = useState<LoginAttemptRecord[]>([]);
  const [trustedDevices, setTrustedDevices] = useState<TrustedDeviceRecord[]>([]);
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/security", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data.currentTelemetry);
        setLoginAttempts(data.loginAttempts || []);
        setTrustedDevices(data.trustedDevices || []);
        setSessions(data.sessions || []);
        setEmailLogs(data.emailLogs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const runAction = async (
    action: "revoke_device" | "revoke_session" | "revoke_all_sessions",
    id?: string
  ) => {
    await fetch("/api/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id }),
    });
    await loadSecurity();
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#ff0033]" /> Account Security &amp; Login Audit
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Review trusted devices, login attempts (IP, browser, OS, device type/model, city/state/country), OTP verifications, and active sessions.
          </p>
        </div>
        <Link
          href="/login"
          className="px-4 py-2 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-bold"
        >
          Test New Browser / Location OTP
        </Link>
      </div>

      {/* Current Connection Telemetry */}
      {telemetry && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-zinc-500 font-bold uppercase">Public IP Address</p>
            <p className="font-bold text-sm mt-0.5">{telemetry.ipAddress}</p>
          </div>
          <div>
            <p className="text-zinc-500 font-bold uppercase">Browser &amp; OS</p>
            <p className="font-bold text-sm mt-0.5">
              {telemetry.browserName} {telemetry.browserVersion} · {telemetry.os}
            </p>
          </div>
          <div>
            <p className="text-zinc-500 font-bold uppercase">Device Type &amp; Model</p>
            <p className="font-bold text-sm mt-0.5">
              {telemetry.deviceType} · {telemetry.deviceModel}
            </p>
          </div>
          <div>
            <p className="text-zinc-500 font-bold uppercase">Approximate Location</p>
            <p className="font-bold text-sm mt-0.5">{telemetry.approxLocation}</p>
          </div>
        </div>
      )}

      {/* Trusted Devices + Active Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" /> Trusted Devices ({trustedDevices.length})
          </h2>
          {trustedDevices.length === 0 ? (
            <p className="text-xs text-zinc-500">No trusted devices recorded.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {trustedDevices.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold">
                      {d.browserName} · {d.os} ({d.deviceType} / {d.deviceModel})
                    </p>
                    <p className="text-zinc-500">
                      {d.city}, {d.state}, {d.country} · IP: {d.ipAddress}
                    </p>
                    <p className="text-zinc-500">
                      {d.revoked
                        ? "Revoked"
                        : `Trusted until ${new Date(d.trustedUntil).toLocaleDateString("en-IN")}`}
                    </p>
                  </div>
                  {!d.revoked && (
                    <button
                      type="button"
                      onClick={() => runAction("revoke_device", d.id)}
                      className="px-3 py-1 rounded-full bg-red-500/10 text-red-500 font-bold shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Laptop className="w-4 h-4 text-blue-500" /> Active Sessions ({sessions.length})
            </h2>
            {sessions.some((s) => s.isActive) && (
              <button
                type="button"
                onClick={() => runAction("revoke_all_sessions")}
                className="text-xs text-red-500 font-bold hover:underline flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" /> Revoke All
              </button>
            )}
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Using default demo preview session. Sign in via /login to create audited sessions.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold">
                      {s.browserName} · {s.os} ({s.deviceType})
                    </p>
                    <p className="text-zinc-500">
                      {s.location} · IP: {s.ipAddress}
                    </p>
                    <p className="text-zinc-500">
                      Status:{" "}
                      <strong className={s.isActive ? "text-emerald-500" : "text-red-500"}>
                        {s.isActive ? "Active" : "Revoked"}
                      </strong>
                    </p>
                  </div>
                  {s.isActive && (
                    <button
                      type="button"
                      onClick={() => runAction("revoke_session", s.id)}
                      className="p-2 rounded-lg hover:bg-red-500/10 text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Complete Login History Table */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#ff0033]" /> Login Attempts &amp; OTP Audit History ({loginAttempts.length})
        </h2>

        {loading ? (
          <p className="text-xs text-zinc-500">Loading security records...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <th className="py-2 pr-3">Timestamp (IST)</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 pr-3">Browser / OS / Device</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2 pr-3">Theme</th>
                  <th className="py-2">Risk Notes</th>
                </tr>
              </thead>
              <tbody>
                {loginAttempts.map((a) => (
                  <tr
                    key={a.id}
                    className="border-b border-zinc-200/70 dark:border-zinc-800/70"
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {new Date(a.loginTimestamp).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                          a.status === "success" || a.status === "otp_verified"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : a.status === "otp_required"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-red-500/15 text-red-500"
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{a.ipAddress}</td>
                    <td className="py-2.5 pr-3">
                      {a.browserName} {a.browserVersion} · {a.os} ({a.deviceType} / {a.deviceModel})
                    </td>
                    <td className="py-2.5 pr-3">{a.approxLocation}</td>
                    <td className="py-2.5 pr-3 uppercase font-semibold">{a.themeApplied}</td>
                    <td className="py-2.5 text-zinc-500">
                      {a.riskReasons.length > 0 ? a.riskReasons.join(", ") : "Trusted match"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Security & Invoice Email Logs */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Mail className="w-4 h-4 text-blue-500" /> Recent Security &amp; Confirmation Emails ({emailLogs.length})
        </h2>
        {emailLogs.length === 0 ? (
          <p className="text-xs text-zinc-500">No OTP or invoice emails logged yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {emailLogs.map((e) => (
              <div
                key={e.id}
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1"
              >
                <div className="flex justify-between gap-2">
                  <span className="font-bold">{e.subject}</span>
                  <span className="text-zinc-500">
                    {e.deliveryStatus} · {new Date(e.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-zinc-500 whitespace-pre-line">{e.textBody}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
