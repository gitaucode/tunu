import { apiV1Success } from "@/lib/api-v1";

export const dynamic = "force-dynamic";

export function GET() {
  return apiV1Success({
    name: "TUNU API",
    version: "v1",
  });
}
