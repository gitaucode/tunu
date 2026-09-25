import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import {
  authenticateApiV1Request,
  rejectApiV1Mutation,
} from "@/lib/api-v1-request";
import {
  type OnboardingInput,
  saveOnboardingProfile,
} from "@/lib/services/onboarding";

export const dynamic = "force-dynamic";

type NativeOnboardingBody = OnboardingInput & {
  referralCode?: string;
};

function onboardingErrorCode(status: number) {
  if (status === 409) return "ONBOARDING_ALREADY_COMPLETE";
  return "ONBOARDING_INVALID";
}

export async function POST(request: Request) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;

  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({})) as NativeOnboardingBody;
  const referralCode = String(body.referralCode || "");

  const result = await saveOnboardingProfile(
    auth.env,
    auth.session.user.id,
    body,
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
    });
  }

  return apiV1Success({
    stage: "complete" as const,
    completed: true,
  });
}
