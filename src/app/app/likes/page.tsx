import { redirect } from "next/navigation";

export default async function LikesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const params = await searchParams;
  redirect(params.tab === "outgoing" ? "/app/matches?tab=sent" : "/app/matches?tab=likes");
}
