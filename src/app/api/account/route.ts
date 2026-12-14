import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { getCloudflareEnv } from '@/lib/cloudflare';
import { rejectCrossSiteMutation } from '@/lib/request-security';
import { AccountDeletionError, deleteOwnAccount } from '@/lib/services/account-deletion';

export async function DELETE(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null) as { confirmation?: string } | null;
  if (String(body?.confirmation || '').trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json({ error: 'Type "DELETE" to confirm account deletion.' }, { status: 400 });
  }
  try {
    await deleteOwnAccount(await getCloudflareEnv(), session.user.id);
    const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    try {
      const signedOut = await auth.api.signOut({ headers: request.headers, asResponse: true });
      for (const cookie of signedOut.headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
    } catch { /* Deletion succeeded; cookie cleanup cannot undo it. */ }
    return response;
  } catch (error) {
    if (error instanceof AccountDeletionError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Couldn’t finish deleting your account. Please try again.' }, { status: 503 });
  }
}
