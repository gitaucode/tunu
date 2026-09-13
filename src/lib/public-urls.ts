export const MARKETING_URL = "https://jointunu.com";
export const APP_URL = "https://jointunu.com";
export const LEGACY_APP_URL = "https://app.jointunu.com";

export function appHref(path = "/") {
  return new URL(path, `${APP_URL}/`).toString();
}

export function marketingHref(path = "/") {
  return new URL(path, `${MARKETING_URL}/`).toString();
}
