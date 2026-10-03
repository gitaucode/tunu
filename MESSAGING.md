# Core text messaging — local milestone

2026-10-04. Baseline backend `e463fe5`, native `1de17f0`. This verified milestone is included in a local checkpoint; it remains unpushed. No new schema/dependencies, remote migrations, deployment or push.

## Existing product rules

Reciprocal interests already create the canonical match and one conversation (`conversations.match_id` is unique). Existing introduction carry-over is preserved. Resolve never creates a second conversation. Only participants in an unended match may use its message history or send text. Block ends matches/revokes photo access through the existing shared safety service. Old conversation IDs cannot bypass either-direction blocks. Suspended, banned, deleted or missing accounts cannot participate. Paused/under-review/discovery-hidden accounts and changed search preferences do not terminate existing web conversations. Reports hide profiles from the reporter's discovery/connections surfaces but do not end matches or existing messaging.

Text is trimmed, 1–2000 JavaScript characters, rendered as text. There is no existing dedicated messaging quota/profanity filter; this milestone adds none. Web polls once per second while visible; its unused ChatRoom Durable Object is not connected. Native uses focused/foreground sequential polling and does not introduce websocket infrastructure. Existing typing remains web-only. Messages/read markers/notifications stay in existing tables; deleted messages are excluded, and retained history cannot be read after unmatch/block. No new edit/delete or retention policy.

## Shared service and API

- `services/messaging.ts`: shared membership/account/block SQL, ordering, text validation, send/retry, read and existing web typing operations. Web messages page and legacy API adapter call it.
- `services/native-messaging.ts`: explicit safe DTOs and scoped keyset cursors. Messages contain only ID, mine, body, canonical createdAt. Conversations contain member ID/name, permitted primary-photo descriptor, preview/time/unread count. No email, DOB, precise coordinates, sender identity, read receipt or storage key.
- GET `/api/v1/conversations`: limit 1–20, optional cursor. Activity descending/conversation ID ascending, including empty real conversations.
- GET `/api/v1/conversations/:id/messages`: limit 1–50, optional older cursor; ascending message timestamp/ID within each page. `olderCursor` and server-issued UUID `requestId` returned.
- POST same route: strict `{body, clientMessageId?}`. Canonical safe message and fresh requestId returned. Same sender/conversation/text/ID retries return stored timestamp without duplicate row/activity/notification; conflicting or deleted IDs return 409. Atomic conditional insertion rechecks live authorization at write time.
- PATCH same route: strict `{throughMessageId}`; mark existing incoming unread messages through the displayed tuple. Retains existing notification read behavior.
- GET `/api/v1/members/:id/conversation`: resolves existing live-match conversation.
- GET `/api/v1/conversations/:id/photo`: authenticates and rechecks conversation, ownership, live match/block and existing public/after_match/approval_required policy before reading R2. Photos for valid reported conversations remain available according to the existing web rule. Locked photos get null URLs and no binary read.

Session determines sender/viewer; strict request schemas reject client identity injection. Native mutation guard and no-store envelopes are reused. Cursors are versioned and scoped to viewer/thread; removed anchors do not invalidate tuple pagination. Conversation activity can change between pages, so native deduplicates list pages and fresh refresh resets list cursors.

## Validation and local environment

`npm test` includes `scripts/test-messaging.cjs`, which executes actual SQLite migrations, shared SQL and native/web adapters. Covers membership/nonmatch/outsider, both restrictions/blocks, ended match, write-time block/restricted-recipient/ended-match races, report/paused/hidden semantics, trim/length/spoofing, retry/conflict/deleted ID, stable order/cursors/deleted anchors, unread cutoff, auth/CSRF/malformed queries, no-store safe DTOs and R2 privacy.

Local QA uses the existing `.wrangler/state` D1/R2 and emulator-5554 with reverse ports 3000/8081. Only previously generated completed A/B accounts are reset/seeded. Credentials and fixture-dependent replay scripts live in OS-temp; screenshots, helpers and credentials are not milestone source files. Full Android evidence and remaining limitations are recorded in the native repository's `MESSAGING.md`.

Pre-existing `package.json` dev:android, generated development `next-env.d.ts` and untracked `scripts/qa-native-connections.mjs` are preserved. Only the messaging test-chain addition belongs to this milestone's package diff.

Final checks pass: full backend tests, typecheck and one-worker production build. Existing Better Auth prerender schema warnings are retained, not suppressed. Local Android A/B replies, unread, older history, offline retry, reopen and native profile Block/stale-link denial are complete. Actual both-account GET/POST/PATCH/photo/resolve requests return 404 after block, lists omit the pair, and all 59 historical messages remain with no blocked insertion. Real authenticated local R2 privacy denial/allowed bytes and canonical retry timestamp/notification deduplication were verified. No remote operations. See native MESSAGING.md for emulator environment limitations and unverified iOS/physical/production behavior.
