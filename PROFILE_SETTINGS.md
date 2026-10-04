# Profile, Preferences and Privacy management

Local milestone, 2026-10-04. Included in the local milestone checkpoint; no push, deploy or remote migration. Existing tables, account/session model and production configuration are retained.

## Existing web rules and native scope

Audited the existing web profile page, structured editor, photo manager, discovery preferences, location control, settings/data controls, API handlers, attributes, current-user, photo-access and TUNU+ services before implementation.

- Completed profile editing uses sections: About me (display name, city, bio), Interests, Prompts and Profile details. Birthday/age source and country remain read-only after onboarding. Display name is trimmed 2–40 characters; city 1–80; bio 20–500. Changing city clears stale precise coordinates; keeping the same city retains them. Server coordinate updates require both bounded numbers.
- Interests are 5–8 distinct supported IDs. Current groups are server-provided; existing legacy selections stay editable. Prompts are 2–3 distinct supported keys, with trimmed answers 2–180 characters. Onboarding's separate two-prompt rule remains unchanged.
- Existing multi-select intentions/relationship styles, identity/self-description and identity visibility, zodiac visibility, lifestyle, pets/family, languages/custom language and sensitive dating privacy are edited through the existing fields/options. Sensitive dating privacy is own-account data, not a public member field. Prefer-not-to-say identity cannot be shown.
- Ordinary discovery preferences: integer ages 18–99, maximum age >= minimum age, distance 1–500 km, include private-photo profiles. City is edited in About me. Existing distance/location fallback is retained.
- Advanced intention/shared-interest/verified/new-member/complete-profile filters require active TUNU+ server-side. Expired/inactive entitlements mask persisted premium filters. Native premium inputs are visibly and natively disabled for free members. There is no native checkout.
- Privacy: Appear in Meet (isDiscoverable), approximate distance, existing introductions preference, bulk/per-photo public/after-match/approval-required privacy, active-Plus Incognito. Incognito retains the existing only-women-you-like discovery rule. Hiding does not end an existing conversation. Birthday, account deletion/export/password and notification controls are not expanded into this milestone.
- Photo limits are intentionally different: onboarding requires 2–6; the existing completed web photo manager permits 1–6 and refuses removal of the last photo. New photos inherit primary-photo privacy. Replacement keeps the same photo ID, position/main flag and privacy. Reorder requires every owned photo exactly once and makes position zero primary. Existing single-photo web makePrimary behavior is retained. Removal selects a remaining main photo when necessary; existing position gaps after removal are allowed until the next reorder.
- Image rules remain JPG/PNG/WebP, 8 MB maximum with MIME/signature checks; optional private JPEG preview <=2 MB otherwise the existing private SVG fallback. Native reuses the verified picker/compression and SDK 57 File-with-bytes multipart transport. Originals use authenticated application photo routes, never raw R2 URLs. Native locked member-photo routes deny original access; the legacy web photo endpoint may serve the protected blurred preview instead.

## Shared backend implementation

`profile-settings.ts` extracts existing web validation/SQL into shared updates, adds strict whitelists and completed/restricted-account guards, and assembles canonical own settings using the existing current-user service. `profile-photos.ts` centralizes ownership/count/order/privacy and R2 handling. `profile-settings-response.ts` adapts web/native authentication, mutation security and response shapes. Web successes retain `{ok:true, photoId?}`. Native mutations return refreshed canonical own profile/configuration/preferences; responses are no-store. Client user identities, birthday/country edits, unknown JSON/multipart fields, malformed requests and unowned photo IDs are rejected.

New native endpoints:

| Method | Path | Purpose |
| --- | --- | --- |
| GET / PATCH | /api/v1/profile | Own editing state / whitelisted profile and privacy updates |
| PATCH | /api/v1/preferences | Ordinary and gated discovery preferences |
| PUT | /api/v1/profile/prompts | Replace 2–3 prompt answers |
| POST | /api/v1/profile/photos | Add one photo |
| PUT / PATCH / DELETE | /api/v1/profile/photos/[photoId] | Replace / privacy or primary / remove owned photo |
| POST | /api/v1/profile/photos/reorder | Complete owned order, first becomes main |

Existing equivalent `/api/profile...` and `/api/preferences` handlers now use the same services. No migration or schema change. `/api/v1/me` continues using the same canonical current-user response; only the native TypeScript definition adds fields that it already returned.

Replacement uses immutable new R2 keys, waits for all object writes, rolls back new objects on upload/D1 failure, then removes old original/private/thumbnail objects after commit. Failed old-object cleanup logs the failure without reporting a committed replacement as failed. Add enforces the six-photo limit and reads current main-photo privacy inside its INSERT. Removal conditionally retains at least one and rejects a concurrent replacement instead of deleting its newly committed asset. Both concurrency cases have SQL regression coverage. No permanent image is overwritten before successful persistence.

## Native UX and runtime fixes

Profile and Settings link to section-based editing, photos, preferences and privacy. Existing TUNU controls, safe areas and keyboard-aware scrolling are reused. Explicit saves accept only canonical owner-scoped responses. Failed saves retain drafts/pending photos and display actionable errors; busy guards prevent repeated taps. Unsaved photo previews and discard/save remain separate from saved rows. Replacement refreshes the photo manager image. My Profile refreshes owner-photo requests on focus; a refresh timestamp query on the same authenticated photo route bypasses the legacy public-photo HTTP cache when a replacement keeps its ID/URL. No storage key or raw R2 URL is exposed.

Device QA reproduced an Android Fabric child-already-parented error when the busy form wrapper changed its pointer-events state. Keeping that wrapper and other dynamic control containers `collapsable={false}` preserves their native identity; repeated save/return then succeeds. A trial scroll-clipping change did not solve the problem and was removed. The existing universal switch host also squeezed labels into one-letter columns: full form width with vertical-only content measurement fixes its native layout. Premium Switch/Picker controls now use their actual disabled/enabled props as well as visual states, including accessibility.

## Verification

Automated: backend test suite and TypeScript pass; one-worker production build passes with the existing Better Auth prerender database-schema warnings. Native tests, TypeScript and lint pass; Expo Doctor 21/21 passes. New tests cover owner scoping, auth/CSRF/strict fields, birthday/country immutability, text/interest/prompt bounds, coordinates, malformed multipart/JSON, restricted/incomplete accounts, all free/active/expired Plus gates, hide/show with existing chat, safe DTOs, photo ownership/count/order/main/privacy, signature validation, immutable replacement and partial R2/D1 failures. Existing onboarding/Meet/safety/connections/messaging suites still pass. Native tests cover settings DTO validation, explicit mutation payloads, cancellation, owner mismatch, failed request/retry and immutable photo ordering.

Android/local D1/R2 verification: bio save -> My Profile -> force-stop/reopen; structured profile editor save/return; interest and prompt changes persist canonically; native age/distance save -> empty Meet, broader values -> real member reappears; native photo add (2 -> 3), replacement (same ID/new immutable asset key), reorder/main and confirmed removal (3 -> 2); native hide/approval privacy reflected in another account's discovery/original-photo denial, then native show/public restored; native free controls report disabled, server free gates reject while active Plus saves; actual B/C hidden/show retains its existing conversation; pre-existing A/B block still denies member/chat. Local authenticated uploads permit six and reject seventh, then extra QA photos are removed. Active-Plus native filters are enabled; disconnecting emulator port forwarding preserves a changed selection and shows a connection error. Restoring forwarding and saving again persists the canonical filter and returns to Settings. Both forwarding rules and the normal emulator keyboard setting are restored. Final B force-stop/reopen restores the same own profile and authenticated discovery. Older local fixtures can share display names; canonical IDs confirm self-exclusion.

Local configuration remains localhost:3000 through ADB reverse; Metro 8081 uses the existing dev client. No new dependency/APK is required. The expired disposable local Plus fixture was extended only in local D1. A local dev D1 connection stall required restarting the backend; build warnings remain the known pre-existing observation. The emulator is the existing emulator-5554/software-rendered AVD; previous cold-start ANR limitations remain documented in MESSAGING.md. Screenshots, helpers and credentials remain OS-temp/external/ignored, never milestone files.

## Limitations and excluded work

Android emulator/local services only; iOS, physical devices and production-scale behavior are unverified. Native supports city changes and retains existing precise coordinates, but does not add a new GPS-permission/device-location module in this milestone; the web's optional browser location acquisition remains available. Photo approval request/administration is not expanded; existing enforcement is reused. No notifications, advanced messaging, subscription checkout, Google auth, unrelated redesign or production work. Network-ambiguous photo adds retain the existing web retry semantics (there is no new server idempotency schema); normal failed-upload rollback/retry is covered. R2 cleanup errors are logged for subsequent operational cleanup.

Backend pre-existing `dev:android`, generated `next-env.d.ts` development imports and `scripts/qa-native-connections.mjs` remain intact. Only the appended profile-settings test command in package.json belongs to this milestone. Native baseline was eac6eaba1ebf8a978c175372daf203a5bb7575c4; backend baseline 3a483c257ecf527e3d77afd10275e15156b3da70. The verified milestone is included in the local checkpoint on each existing branch. Pre-existing backend changes are excluded from the checkpoint and remain uncommitted.
