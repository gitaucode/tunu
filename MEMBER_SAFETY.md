# Shared member safety / native API — 2026-10-03

This local checkpoint supports native Block/Report in `D:\01_Projects\Mobile Apps\tunu-mobile`. The full audit, Android evidence and replay instructions are in that repository's MEMBER_SAFETY.md. No push, deployment, remote migration, schema or dependency change.

## Shared implementation

- `src/lib/services/safety.ts` extracts the existing `/api/safety` report/block/unmatch persistence. The web route now delegates to it; existing web callers remain supported. Web unmatch remains available only in its existing contexts; native adds no unmatch/unblock flow.
- `src/lib/safety-reasons.ts` supplies the exact six existing reasons to the web menu and authenticated native configuration. Optional report details remain trimmed and limited to 1,000 characters.
- Block persists one composite-key row, ends active matches and revokes photo approvals in both directions. Interest and message/conversation records remain. Existing discovery/member/photo authorization excludes either block direction, and messages require a live match.
- Report persists an open report and excludes the target for the reporter under existing discovery rules. It does not block the reverse direction, change the account status, unmatch or revoke approvals. No moderation internals are returned to native.
- Self actions and missing targets are rejected. Target eligibility remains the existing different/existing account rule, allowing safety actions after a profile becomes inactive/hidden and allowing retries after exclusion. Actor identity comes solely from the authenticated session.
- The old web safety handler omitted the existing restricted-account check. The shared service now applies the same suspended/banned/deleted restriction policy as other mutations, including native routes. It does not invent new restrictions for paused/under-review safety actions. Strict validation rejects malformed/extra identity fields without changing valid web payloads.

## New authenticated endpoints

| Route | Contract |
| --- | --- |
| `GET /api/v1/safety` | Reasons, maxDetails=1000, random requestId; no-store |
| `POST /api/v1/members/:id/block` | Strict empty object; canonical persisted state |
| `POST /api/v1/members/:id/report` | category, optional details, UUID requestId; canonical persisted state |

Existing API-v1 session/header/origin/CSRF guards apply. Result data is `{ok, memberId, blocked, reported, unavailable}`. Blocked/reported describe the actor's records; unavailable also accounts for reverse blocks.

Native reports use the existing reports primary key with an actor-scoped request ID. Retrying identical content creates no extra report; a reused ID with a different target/category/details/conversation conflicts. Web reports without a request ID remain distinct submissions. No second safety store, moderation state machine, migration or DELETE/unblock endpoint.

## Checks and local QA

`npm test` includes `scripts/test-safety.cjs`, using real existing migrations and SQL against disposable in-memory SQLite. Coverage includes self/target checks, strict malformed/spoofed requests, authentication/CSRF/account restrictions, block/duplicate/bidirectional exclusion, match/approval consequences, interest preservation, report status/reasons/details, duplicate retry/conflict/distinct web reports, reporter-only exclusion, retained web unmatch and reporting an existing inactive target. Existing photo/Meet checks remain enabled. Backend tests/typecheck/build and native tests/typecheck/lint/Expo Doctor 21/21 pass.

Real local HTTP/SQL plus emulator-5554 confirmed A sees/opens B, saves interest, cancels/confirms Block, returns to Meet without B and sees unavailable on the old route. Duplicate block remains one row and reverse feed/detail access is denied. After resetting only disposable pair state, Harassment + optional details survived an intentional local connection failure, retried successfully and displayed Report submitted. One open report remained after retry, A's feed/member/photo access excluded B, and reverse member access remained available. No fatal native error in checked logs.

`node scripts/qa-native-safety.mjs prepare|verify-block|reset|verify-report` replays local checks around the manual Android actions. It uses the external temp credentials created by `TUNU_QA_KEEP=1 npm run test:meet:local` (PowerShell: set the environment variable first), or an external file selected with TUNU_QA_CREDENTIALS_PATH. It refuses nonlocal API hosts/remote bindings. Prepare/reset deliberately alter only disposable completed A/B fixture pair state; do not use real-member credentials. Verify-block expects A to have saved interest before blocking; verify-report expects Harassment. Credentials are never logged or committed.

Existing `dev:android` and generated `next-env.d.ts` local changes predate this milestone and remain preserved. package.json's added safety test command belongs to this milestone; keep the earlier dev script change separate at checkpoint time. Ignored local D1/R2, credentials, Metro bridge, device helpers and screenshots are excluded. iOS, physical Android, broad accessibility and production execution remain unverified. Stop after this safety milestone.
