import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import {
  authenticateApiV1Request,
  rejectApiV1Mutation,
} from "@/lib/api-v1-request";
import { saveOnboardingProfile } from "@/lib/services/onboarding";
import { getCurrentUserResponse } from "@/lib/services/current-user-response";
import { getOnboardingConfiguration, getOnboardingDraft, onboardingRequestSchema } from "@/lib/services/onboarding-draft";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const [current, configuration, draft] = await Promise.all([
    getCurrentUserResponse(auth.env, auth.session),
    getOnboardingConfiguration(auth.env),
    getOnboardingDraft(auth.env, auth.session.user.id),
  ]);
  return apiV1Success({ current, configuration, draft: current.onboarding.complete ? null : draft });
}

function onboardingErrorCode(status: number) {
  if (status === 409) return "ONBOARDING_ALREADY_COMPLETE";
  return "ONBOARDING_INVALID";
}

export async function POST(request: Request) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;

  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;

  const parsed = onboardingRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiV1Error("ONBOARDING_INVALID", parsed.error.issues[0]?.message || "Invalid onboarding data.", 400);
  const body = parsed.data;
  if (body.stage === "draft") {
    const current = await getCurrentUserResponse(auth.env, auth.session);
    if (current.onboarding.complete) return apiV1Error("ONBOARDING_ALREADY_COMPLETE", "Your profile is already complete.", 409);
    if (!current.profile) return apiV1Error("ONBOARDING_INVALID", "Complete your basic details first.", 400);
    const { stage: _stage, step = 2, referralCode: _referral, ...answers } = body;
    await auth.env.DB.prepare(`INSERT INTO onboarding_drafts (user_id, answers_json, step, updated_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET answers_json = excluded.answers_json,
      step = excluded.step, updated_at = excluded.updated_at`)
      .bind(auth.session.user.id, JSON.stringify(answers), step, Math.floor(Date.now() / 1000)).run();
    return apiV1Success({ current, draft: { answers, step } });
  }
  const referralCode = String(body.referralCode || "");

  const result = await saveOnboardingProfile(
    auth.env,
    auth.session.user.id,
    { ...body, stage: body.stage },
    referralCode,
  );

  if (!result.ok) {
    return apiV1Error(
      onboardingErrorCode(result.status),
      result.error,
      result.status,
    );
  }

  if (result.stage === "basics") {
    return apiV1Success({
      stage: "basics" as const,
      zodiac: result.zodiac,
      current: await getCurrentUserResponse(auth.env, auth.session),
    });
  }

  await auth.env.DB.prepare("DELETE FROM onboarding_drafts WHERE user_id = ?").bind(auth.session.user.id).run();

  return apiV1Success({
    stage: "complete" as const,
    completed: true,
    current: await getCurrentUserResponse(auth.env, auth.session),
  });
}
