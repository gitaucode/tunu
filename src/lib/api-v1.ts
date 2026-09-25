import { NextResponse } from "next/server";

export const API_V1 = "v1";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  "CDN-Cache-Control": "no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
};

export function apiV1Success<T>(data: T, status = 200) {
  return NextResponse.json(
    {
      data,
      meta: { apiVersion: API_V1 },
    },
    {
      status,
      headers: NO_STORE_HEADERS,
    },
  );
}

export function apiV1Error(code: string, message: string, status: number) {
  return NextResponse.json(
    {
      error: { code, message },
      meta: { apiVersion: API_V1 },
    },
    {
      status,
      headers: NO_STORE_HEADERS,
    },
  );
}
