import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { PROFILE_PROMPTS } from "@/lib/profile-prompts";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

const ALLOWED_PROMPTS = new Set<string>(PROFILE_PROMPTS.map(([key]) => key));

export async function PUT(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const body = await request.json().catch(() => ({})) as {
    prompts?: Array<{ promptKey?: string; answer?: string }>;
  };

  const prompts = (body.prompts || []).map((item) => ({
    promptKey: String(item.promptKey || ""),
    answer: String(item.answer || "").trim(),
  })).filter((item) => item.promptKey || item.answer);

  if (prompts.length < 2 || prompts.length > 3) {
    return NextResponse.json({ error: "Choose at least two and up to three prompts." }, { status: 400 });
  }
  if (new Set(prompts.map((item) => item.promptKey)).size !== prompts.length) {
    return NextResponse.json({ error: "Choose different prompts." }, { status: 400 });
  }
  for (const prompt of prompts) {
    if (!ALLOWED_PROMPTS.has(prompt.promptKey)) {
      return NextResponse.json({ error: "Choose a valid prompt." }, { status: 400 });
    }
    if (prompt.answer.length < 2 || prompt.answer.length > 180) {
      return NextResponse.json({ error: "Prompt answers must be between 2 and 180 characters." }, { status: 400 });
    }
  }

  const statements = [
    env.DB.prepare("DELETE FROM profile_prompts WHERE user_id = ?").bind(session.user.id),
    ...prompts.map((prompt, position) => env.DB.prepare(`
      INSERT INTO profile_prompts (id, user_id, prompt_key, answer, position)
      VALUES (?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), session.user.id, prompt.promptKey, prompt.answer, position)),
  ];
  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
