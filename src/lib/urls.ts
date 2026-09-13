function normalizeUrl(value: string) {
  return value.replace(/\/+$/, "");
}

export const MARKETING_URL = normalizeUrl(
  process.env.NEXT_PUBLIC_MARKETING_URL || "https://jointunu.com",
);

export const APP_URL = normalizeUrl(
  process.env.NEXT_PUBLIC_APP_URL || "https://app.jointunu.com",
);

export function appUrl(path = "") {
  if (!path) return APP_URL;
  return `${APP_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function marketingUrl(path = "") {
  if (!path) return MARKETING_URL;
  return `${MARKETING_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
