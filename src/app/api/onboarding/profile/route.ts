import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import {
  type OnboardingInput,
  saveOnboardingProfile,
} from "@/lib/services/onboarding";

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const body = await request.json().catch(() => ({})) as OnboardingInput;
  const referralCode = readCookie(request, "tunu_ref");

  const result = await saveOnboardingProfile(
    env,
    session.user.id,
    body,
    referralCode,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  if (result.stage === "basics") {
    return NextResponse.json({ ok: true, zodiac: result.zodiac });
  }

  const response = NextResponse.json({ ok: true });
  if (result.clearReferralCookie) {
    response.cookies.set("tunu_ref", "", { path: "/", maxAge: 0 });
  }
  return response;
}
