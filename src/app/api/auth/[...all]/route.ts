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
  const normalizedRequest = withExpoOrigin(request);
  const response = await auth.handler(normalizedRequest);

  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/expo-authorization-proxy")) {
    const location = response.headers.get("location");
    let redirectTarget: string | null = null;
    if (location) {
      try {
        const url = new URL(location);
        redirectTarget = `${url.origin}${url.pathname}`;
      } catch {
        redirectTarget = "invalid-location";
      }
    }

    console.log("TUNU Expo OAuth proxy", {
      status: response.status,
      redirectTarget,
      origin: normalizedRequest.headers.get("origin"),
      expoOrigin: request.headers.get("expo-origin"),
    });
  }

  return response;
}

export async function POST(request: Request) {
  const auth = await getAuth();
  return auth.handler(withExpoOrigin(request));
}
