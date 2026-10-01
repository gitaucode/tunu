import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import {
  authenticateApiV1Request,
  rejectApiV1Mutation,
} from "@/lib/api-v1-request";
import { saveOnboardingPhotos } from "@/lib/services/onboarding-photos";
import { getCurrentUserResponse } from "@/lib/services/current-user-response";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;

  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiV1Error(
      "ONBOARDING_PHOTO_FORM_INVALID",
      "Choose your profile photos and try again.",
      400,
    );
  }

  const photos = form
    .getAll("photos")
    .filter((item): item is File => item instanceof File);
  const privatePreviews = form
    .getAll("privatePreviews")
    .filter((item): item is File => item instanceof File);
  const visibility = String(form.get("visibility") || "public");

  const result = await saveOnboardingPhotos(
    auth.env,
    auth.session.user.id,
    {
      photos,
      privatePreviews,
      visibility,
    },
  );

  if (!result.ok) {
    return apiV1Error(result.code, result.error, result.status);
  }

  return apiV1Success({
    count: result.count,
    photoIds: result.photoIds,
    current: await getCurrentUserResponse(auth.env, auth.session),
  });
}
