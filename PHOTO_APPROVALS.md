# Native photo approval management

Local milestone, 2026-10-04. Included in the local checkpoint; no push, deploy or remote migration. Existing photo_access persistence and privacy rules are reused; no dependency/schema changes.

## Web rule audit

Audited /api/photo-access, Matches/PhotoAccessButton, connections, photo-access, native-meet, original-photo handlers and safety services.

- The owner explicitly shares with an active match from web Matches. There is no request-creation interaction, pending queue, denial operation, TUNU+ restriction or approval/revocation notification. Not shared is not a pending request.
- photo_access is directional, per owner/viewer pair, not per photo. Approval reveals that owner's approval_required originals only while an active match exists. Public photos remain public; after_match photos still require a match. Owners always see their own photos.
- Revocation sets revoked_at; duplicate approval/revoke is safe. Privacy changes preserve intentional per-member grants, as the web already does. A change back to approval_required still requires the live grant and active match. Changing a photo to public deliberately reveals it under public rules.
- Block ends the match and revokes grants in both directions. Unmatch also revokes both directions. Even a stale unrevoked row cannot bypass the live match/block checks. Rematching after unmatch requires fresh approval.
- Reports retain matches and approval rows under existing web semantics. The reporting member's matches/profile list excludes the reported member; native original-photo routes also enforce those viewer-specific exclusions. Reports are not redesigned into automatic bilateral blocks. The legacy web photo route retains its existing preview/original rules; native routes additionally enforce eligible account/member access.
- Existing web match eligibility filters hidden/seeded/incomplete/inactive members, bidirectional blocks and owner-originated reports. Native management reuses these same filters, rather than exposing inaccessible member identities. Stored grants for ineligible relationships are not represented as currently available matches.

## Shared implementation and APIs

photo-approvals.ts reuses getNativeConnections/getConnectionRows, safe public member DTOs, requireMeetViewer, the existing photo_access table and live access guards. The write rechecks active match, active accounts, blocks, owner-originated reports and approval-protected photos in SQL. Existing web PATCH now calls the same service; its successful {ok:true,allowed} shape is preserved. Strict validation rejects owner spoofing, self, malformed/unknown fields and invalid actions. No new notification calls.

GET /api/v1/photo-access?limit=10&cursor=... returns owner-scoped approvalPhotoCount, eligible match previews, allowed status and nextCursor. Limit 1–20; cursor is scoped by viewer and matches kind using the existing stable keyset pagination.

PATCH /api/v1/photo-access accepts only {viewerUserId,allow:boolean}. Session supplies the owner. Response is canonical {ownerId,viewerUserId,allowed}; no optimistic success and no raw R2 keys/URLs. Authenticated/CSRF guards, restricted/incomplete accounts and no-store JSON responses reuse existing infrastructure.

## Native workflow

Photos and Privacy link to Photo access, without a bottom tab. Eligible matches display Has access or Not shared; no protected photos explains the prerequisite and links to Photos. Approve shares all approval-protected photos with that match. Revoke has confirmation and clear public-photo explanation. Loading, empty, error/retry, duplicate-tap prevention, pagination, refresh and canonical status are included. Requests cancel on blur/unmount and remain owner-scoped. Safety events clear stale members; focus/foreground refetches. Viewed member profiles offer Refresh photo access to recheck another account's grant/revoke. Images continue using authenticated routes with cachePolicy none; native originals are private/no-store.

## Verification

Automated: backend full tests and TypeScript pass; native full tests, TypeScript and lint pass; Expo Doctor passes 21/21. New regression tests exercise ownership/spoofing, strict/malformed/unauthenticated/CSRF requests, restricted accounts, duplicate grant/revoke, canonical lists, owner-scoped pagination, shared web success shape, direct native originals and legacy blurred fallback, privacy transitions, ended matches, bidirectional blocks and intentionally stale grant rows. A block injected between preflight and INSERT cannot create a grant. Native tests cover DTO bounds/owner/status, cancellation, explicit action payloads, canonical mismatch, failed retry and deduplicating page merge.

Android emulator-5554/local D1/R2: A's approval-protected photos initially locked for B; existing active match makes B eligible, not a pending request. A's native Photos -> Photo access displays B Not shared. Native Approve -> Has access; canonical API and B's original routes reveal A's photos. A force-stop/reopen -> management retains Has access. B logs in, opens matched A, sees the actual uploaded protected photos, force-stops/reopens and still sees them. A returns, Revoke -> confirmation. Removing backend port forwarding -> explicit connection error, retained Has access and confirmation. Restoring forwarding -> Confirm revoke succeeds, Not shared and canonical old original URL denial. Native screenshots are saved outside repositories.

Local authenticated API/SQL replay additionally verifies public/after_match/approval_required transitions, old URL denial, web unmatch revoking grants, rematch requiring fresh approval, native reverse-direction block ending the match/revoking access, and blocked entries removed from management. The initial CLI web unmatch request was rejected by the existing dev origin guard; replay used the existing local CLI transport without Origin. No production origin/security changes were made. Disposable A/B's pre-QA block, ended match, grant rows and per-photo privacy were restored exactly; historical conversations remain intact. Both ADB reverse ports are restored. Existing development launcher startup/inspector state required reconnecting to Metro; no new native crash or ANR was reproduced by approval actions.

Backend optimized build passes (one worker), including build-time TypeScript and all 69 static pages. It emits the known pre-existing Better Auth prerender database-schema warnings; no migration or schema change was attempted.

## Limits and exclusions

No pending/denial feature is invented, subscription checkout, push notification or notification infrastructure, Google auth, redesign, deployment, new dependency/APK or remote migration. Access enforcement changes immediately on the server. A mounted viewer screen obtains external changes on refresh/focus/foreground; there is no unsolicited push synchronization. iOS and physical-device QA remain unverified. Existing backend prerender-schema warnings and emulator startup limitations are separate observations.

Pre-existing backend package.json dev:android, next-env.d.ts development imports and scripts/qa-native-connections.mjs remain intact and outside milestone scope. QA screenshots/helpers/credentials are external or ignored. Local A/B fixture relationship state was saved outside the repos and restored after QA.
