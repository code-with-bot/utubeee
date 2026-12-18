import crypto from "node:crypto";

export interface ClientTelemetry {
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
}

export interface ClientHintOverrides {
  deviceFingerprint?: string;
  deviceModel?: string;
  simulatedIp?: string;
  simulatedBrowser?: string;
  simulatedCity?: string;
  simulatedState?: string;
  simulatedCountry?: string;
  simulatedDeviceType?: "Desktop" | "Mobile" | "Tablet";
}

function parseUserAgent(ua: string): {
  browserName: string;
  browserVersion: string;
  os: string;
  deviceType: "Desktop" | "Mobile" | "Tablet";
  deviceModel: string;
} {
  let browserName = "Unknown Browser";
  let browserVersion = "1.0";

  if (/Edg\/([\d.]+)/i.test(ua)) {
    browserName = "Edge";
    browserVersion = ua.match(/Edg\/([\d.]+)/i)?.[1] ?? "131.0";
  } else if (/OPR\/([\d.]+)/i.test(ua) || /Opera\/([\d.]+)/i.test(ua)) {
    browserName = "Opera";
    browserVersion = ua.match(/(?:OPR|Opera)\/([\d.]+)/i)?.[1] ?? "114.0";
  } else if (/Firefox\/([\d.]+)/i.test(ua)) {
    browserName = "Firefox";
    browserVersion = ua.match(/Firefox\/([\d.]+)/i)?.[1] ?? "133.0";
  } else if (/Chrome\/([\d.]+)/i.test(ua) && !/Chromium/i.test(ua)) {
    browserName = "Chrome";
    browserVersion = ua.match(/Chrome\/([\d.]+)/i)?.[1] ?? "131.0";
  } else if (/Safari\/([\d.]+)/i.test(ua) && /Version\/([\d.]+)/i.test(ua)) {
    browserName = "Safari";
    browserVersion = ua.match(/Version\/([\d.]+)/i)?.[1] ?? "18.0";
  }

  let os = "Unknown OS";
  if (/Windows NT 10\.0/i.test(ua)) os = "Windows 10/11";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Android ([\d.]+)/i.test(ua)) os = `Android ${ua.match(/Android ([\d.]+)/i)?.[1] ?? ""}`.trim();
  else if (/iPhone OS ([\d_]+)/i.test(ua)) os = `iOS ${(ua.match(/iPhone OS ([\d_]+)/i)?.[1] ?? "").replace(/_/g, ".")}`;
  else if (/iPad/i.test(ua)) os = "iPadOS";
  else if (/Mac OS X ([\d_]+)/i.test(ua)) os = `macOS ${(ua.match(/Mac OS X ([\d_]+)/i)?.[1] ?? "").replace(/_/g, ".")}`;
  else if (/Linux/i.test(ua)) os = "Linux";

  let deviceType: "Desktop" | "Mobile" | "Tablet" = "Desktop";
  if (/iPad|Tablet|PlayBook|Silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = "Tablet";
  } else if (/Mobile|iPhone|Android.*Mobile|Windows Phone/i.test(ua)) {
    deviceType = "Mobile";
  }

  let deviceModel =
    deviceType === "Desktop" ? "PC / Laptop" : deviceType === "Tablet" ? "Tablet" : "Smartphone";
  const androidModel = ua.match(/Android [^;]+;\s*([^)]+)\)/i);
  if (androidModel?.[1]) {
    deviceModel = androidModel[1].replace(/Build\/.*$/i, "").trim();
  } else if (/iPhone/i.test(ua)) {
    deviceModel = "Apple iPhone";
  } else if (/iPad/i.test(ua)) {
    deviceModel = "Apple iPad";
  } else if (/Macintosh/i.test(ua)) {
    deviceModel = "Apple Mac";
  }

  return { browserName, browserVersion, os, deviceType, deviceModel };
}

function parseNetlifyGeo(headerVal: string | null): {
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
} {
  if (!headerVal) return {};
  try {
    const decoded = headerVal.trim().startsWith("{")
      ? JSON.parse(headerVal)
      : JSON.parse(Buffer.from(headerVal, "base64").toString("utf8"));
    return {
      city: decoded.city,
      state: decoded.subdivision?.name || decoded.subdivision?.code,
      country: decoded.country?.name || decoded.country?.code,
      latitude: decoded.latitude,
      longitude: decoded.longitude,
    };
  } catch {
    return {};
  }
}

export function extractClientTelemetry(
  req: Request,
  overrides?: ClientHintOverrides
): ClientTelemetry {
  const headers = req.headers;
  const ua = headers.get("user-agent") || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0";
  const parsed = parseUserAgent(ua);

  const rawIp =
    overrides?.simulatedIp?.trim() ||
    headers.get("x-nf-client-connection-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "103.21.124.88";

  const ipAddress = rawIp === "::1" || rawIp === "127.0.0.1" ? "103.21.124.88" : rawIp;

  const nfGeo = parseNetlifyGeo(headers.get("x-nf-geo"));
  const city =
    overrides?.simulatedCity?.trim() ||
    nfGeo.city ||
    headers.get("x-vercel-ip-city") ||
    "Bengaluru";
  const state =
    overrides?.simulatedState?.trim() ||
    nfGeo.state ||
    headers.get("x-vercel-ip-country-region") ||
    "Karnataka";
  const country =
    overrides?.simulatedCountry?.trim() ||
    nfGeo.country ||
    headers.get("x-vercel-ip-country") ||
    "India";

  let browserName = parsed.browserName;
  let browserVersion = parsed.browserVersion;
  if (overrides?.simulatedBrowser?.trim()) {
    const [bName, bVer] = overrides.simulatedBrowser.trim().split(/\s+/);
    browserName = bName || browserName;
    browserVersion = bVer || "132.0";
  }

  const deviceType = overrides?.simulatedDeviceType || parsed.deviceType;
  const deviceModel = overrides?.deviceModel?.trim() || parsed.deviceModel;

  const fpSource =
    overrides?.deviceFingerprint?.trim() ||
    `${browserName}|${parsed.os}|${deviceType}|${deviceModel}`;
  const deviceFingerprint = overrides?.deviceFingerprint?.trim()
    ? overrides.deviceFingerprint.trim()
    : crypto.createHash("sha256").update(fpSource).digest("hex").slice(0, 24);

  const coordSuffix =
    typeof nfGeo.latitude === "number" && typeof nfGeo.longitude === "number"
      ? ` (${nfGeo.latitude.toFixed(2)}, ${nfGeo.longitude.toFixed(2)})`
      : "";
  const approxLocation = `${city}, ${state}, ${country}${coordSuffix}`;

  return {
    ipAddress,
    browserName,
    browserVersion,
    os: parsed.os,
    deviceType,
    deviceModel,
    deviceFingerprint,
    city,
    state,
    country,
    approxLocation,
  };
}
