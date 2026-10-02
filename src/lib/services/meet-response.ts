import { apiV1Error } from "@/lib/api-v1";
import { MeetError } from "@/lib/services/native-meet";
export function meetFailure(error: unknown) {
  if (error instanceof MeetError) return apiV1Error(error.code, error.message, error.status);
  console.error("TUNU Meet request failed", error);
  return apiV1Error("MEET_UNAVAILABLE", "Meet could not load. Please try again.", 503);
}
