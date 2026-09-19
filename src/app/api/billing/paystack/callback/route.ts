import { NextResponse } from "next/server";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { applySuccessfulPaystackCharge, verifyPaystackTransaction } from "@/lib/paystack";

function plusUrl(request: Request, state: string) {
  const current = new URL(request.url);
  return new URL(`/app/plus?payment=${encodeURIComponent(state)}`, current.origin);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = String(url.searchParams.get("reference") || url.searchParams.get("trxref") || "").trim();
  if (!reference) return NextResponse.redirect(plusUrl(request, "missing_reference"));

  const env = await getCloudflareEnv();
  if (!env.PAYSTACK_SECRET_KEY?.trim()) {
    return NextResponse.redirect(plusUrl(request, "configuration_error"));
  }

  try {
    const verified = await verifyPaystackTransaction(env, reference);
    if (verified.data.status === "success") {
      const result = await applySuccessfulPaystackCharge(env, verified.data);
      return NextResponse.redirect(plusUrl(request, result.handled ? "success" : "review"));
    }

    await env.DB.prepare(
      "UPDATE billing_transactions SET status = ?, updated_at = ? WHERE reference = ? AND status = 'pending'",
    ).bind(
      verified.data.status === "abandoned" ? "abandoned" : "failed",
      Math.floor(Date.now() / 1000),
      reference,
    ).run();

    return NextResponse.redirect(plusUrl(request, "failed"));
  } catch (error) {
    console.error("TUNU Paystack callback verification failed", error);
    return NextResponse.redirect(plusUrl(request, "processing"));
  }
}
