import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getCloudflareEnv } from '@/lib/cloudflare';
import { syncPlayNotification, PLAY_PACKAGE } from '@/lib/google-play';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export async function POST(request: Request) {
  const env = await getCloudflareEnv();
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!env.GOOGLE_PLAY_PUBSUB_EMAIL || !token) return new Response(null, { status: 401 });
  try {
    const { payload } = await jwtVerify(token, googleKeys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: `${(env.APP_URL || 'https://jointunu.com').replace(/\/$/, '')}/api/webhooks/google-play`,
    });
    if (payload.email !== env.GOOGLE_PLAY_PUBSUB_EMAIL || payload.email_verified !== true) return new Response(null, { status: 403 });
  } catch { return new Response(null, { status: 401 }); }
  try {
    const envelope = await request.json() as { message?: { data?: string } };
    if (!envelope.message?.data || envelope.message.data.length > 24000) return new Response(null, { status: 400 });
    const event = JSON.parse(atob(envelope.message.data)) as { packageName?: string; subscriptionNotification?: { purchaseToken?: string }; testNotification?: object };
    if (event.packageName !== PLAY_PACKAGE) return new Response(null, { status: 400 });
    const purchaseToken = event.subscriptionNotification?.purchaseToken;
    if (!purchaseToken) return new Response(null, { status: 204 });
    await syncPlayNotification(env, purchaseToken);
    return new Response(null, { status: 204 });
  } catch { return new Response(null, { status: 503 }); } // Pub/Sub retries transient failures.
}
