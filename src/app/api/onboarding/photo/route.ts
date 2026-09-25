import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import { saveOnboardingPhotos } from "@/lib/services/onboarding-photos";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const photos = form
    .getAll("photos")
    .filter((item): item is File => item instanceof File);
  const privatePreviews = form
    .getAll("privatePreviews")
    .filter((item): item is File => item instanceof File);
  const visibility = String(form.get("visibility") || "public");

  const env = await getCloudflareEnv();
  const result = await saveOnboardingPhotos(env, session.user.id, {
    photos,
    privatePreviews,
    visibility,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ ok: true, count: result.count });
}
