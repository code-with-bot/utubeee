"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { DownloadQuotaSummary } from "@/lib/repos/downloads-repo";
import type {
  EmailLogRecord,
  SubscriptionRecord,
  ThemeMode,
  ThemePreference,
  UserProfile,
} from "@/lib/types";

export type SafeUser = Omit<UserProfile, "passwordHash">;

export interface IstInfo {
  hour: number;
  minute: number;
  formattedTime: string;
  dateKey: string;
  monthKey: string;
  recommendedTheme: ThemePreference;
  ruleExplanation: string;
}

export interface PublicUserSummary {
  id: string;
  name: string;
  username: string;
  avatarUrl: string;
  location: string;
  preferredLanguage: string;
  role: "user" | "admin";
}

interface AppContextValue {
  user: SafeUser | null;
  subscription: SubscriptionRecord | null;
  quota: DownloadQuotaSummary | null;
  ist: IstInfo | null;
  emailLogs: EmailLogRecord[];
  publicUsers: PublicUserSummary[];
  theme: ThemePreference;
  themeMode: ThemeMode;
  loadingAuth: boolean;
  isDefaultDemoFallback: boolean;
  refreshSession: () => Promise<void>;
  setThemePreference: (theme: ThemePreference, mode?: ThemeMode) => Promise<void>;
  updatePreferences: (updates: Partial<SafeUser>) => Promise<void>;
  registerActivePlayer: (
    playerId: string,
    pauseCallback: () => void
  ) => () => void;
  notifyPlayerStarted: (playerId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [quota, setQuota] = useState<DownloadQuotaSummary | null>(null);
  const [ist, setIst] = useState<IstInfo | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>([]);
  const [publicUsers, setPublicUsers] = useState<PublicUserSummary[]>([]);
  const [theme, setTheme] = useState<ThemePreference>("dark");
  const [themeMode, setThemeMode] = useState<ThemeMode>("auto_ist");
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [isDefaultDemoFallback, setIsDefaultDemoFallback] = useState(false);

  const playerCallbacksRef = useRef<Map<string, () => void>>(new Map());
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const applyThemeToDom = useCallback((nextTheme: ThemePreference) => {
    setTheme(nextTheme);
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      if (nextTheme === "dark") {
        root.classList.add("dark");
        root.classList.remove("light");
      } else {
        root.classList.remove("dark");
        root.classList.add("light");
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setSubscription(data.subscription ?? null);
      setQuota(data.quota ?? null);
      setIst(data.ist ?? null);
      setEmailLogs(data.emailLogs ?? []);
      setPublicUsers(data.publicUsers ?? []);
      setIsDefaultDemoFallback(Boolean(data.isDefaultDemoFallback));

      if (data.user) {
        setThemeMode(data.user.themeMode || "auto_ist");
        applyThemeToDom(data.user.themePreference || "dark");
      } else if (data.ist?.recommendedTheme) {
        applyThemeToDom(data.ist.recommendedTheme);
      }
    } finally {
      setLoadingAuth(false);
    }
  }, [applyThemeToDom]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Cross-tab player synchronization: pause other players when one starts playing
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("utubeee-player-sync");
    broadcastRef.current = ch;
    ch.onmessage = (ev) => {
      if (ev.data?.type === "PLAY_STARTED" && ev.data?.playerId) {
        for (const [id, pauseFn] of playerCallbacksRef.current.entries()) {
          if (id !== ev.data.playerId) pauseFn();
        }
      }
    };
    return () => {
      ch.close();
      broadcastRef.current = null;
    };
  }, []);

  const registerActivePlayer = useCallback(
    (playerId: string, pauseCallback: () => void) => {
      playerCallbacksRef.current.set(playerId, pauseCallback);
      return () => {
        playerCallbacksRef.current.delete(playerId);
      };
    },
    []
  );

  const notifyPlayerStarted = useCallback((playerId: string) => {
    for (const [id, pauseFn] of playerCallbacksRef.current.entries()) {
      if (id !== playerId) pauseFn();
    }
    broadcastRef.current?.postMessage({ type: "PLAY_STARTED", playerId });
  }, []);

  const setThemePreference = useCallback(
    async (nextTheme: ThemePreference, nextMode: ThemeMode = "manual") => {
      applyThemeToDom(nextTheme);
      setThemeMode(nextMode);
      if (user) {
        const res = await fetch("/api/user/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ themePreference: nextTheme, themeMode: nextMode }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            applyThemeToDom(data.user.themePreference);
          }
        }
      }
    },
    [applyThemeToDom, user]
  );

  const updatePreferences = useCallback(
    async (updates: Partial<SafeUser>) => {
      if (!user) return;
      const res = await fetch("/api/user/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
          applyThemeToDom(data.user.themePreference);
          setThemeMode(data.user.themeMode);
        }
      }
    },
    [applyThemeToDom, user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        subscription,
        quota,
        ist,
        emailLogs,
        publicUsers,
        theme,
        themeMode,
        loadingAuth,
        isDefaultDemoFallback,
        refreshSession,
        setThemePreference,
        updatePreferences,
        registerActivePlayer,
        notifyPlayerStarted,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used within AppProvider");
  }
  return ctx;
}
