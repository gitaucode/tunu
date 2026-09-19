import { NextResponse } from "next/server";
import { getCloudflareEnv } from "@/lib/cloudflare";
import {
  processPaystackWebhook,
  type PaystackWebhookEvent,
  verifyPaystackSignature,
} from "@/lib/paystack";

export async function POST(request: Request) {
  const env = await getCloudflareEnv();
  const secret = env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) return NextResponse.json({ error: "Payments not configured" }, { status: 503 });

  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  const valid = await verifyPaystackSignature(secret, rawBody, signature);
  if (!valid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: PaystackWebhookEvent;
  try {
    event = JSON.parse(rawBody) as PaystackWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  try {
    await processPaystackWebhook(env, event);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("TUNU Paystack webhook processing failed", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
