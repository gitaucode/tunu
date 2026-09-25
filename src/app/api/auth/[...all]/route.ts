import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

function withExpoOrigin(request: Request) {
  const expoOrigin = request.headers.get("expo-origin");
  if (!expoOrigin || request.headers.get("origin")) return request;

  const headers = new Headers(request.headers);
  headers.set("origin", expoOrigin);
  return new Request(request, { headers });
}

export async function GET(request: Request) {
  const auth = await getAuth();
  return auth.handler(withExpoOrigin(request));
}

export async function POST(request: Request) {
  const auth = await getAuth();
  return auth.handler(withExpoOrigin(request));
}
