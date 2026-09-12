# Violet MVP Codex Handover

**Repository:** `gitaucode/violet-dating`  
**Branch:** `main`  
**Latest checked commit:** `ff573416e557bb1be4835a5f681bd0790253f3c8`  
**Commit message:** `Style distance location control`  
**Stack:** Next.js App Router, React, TypeScript, Better Auth, Cloudflare/OpenNext, D1

## Read this first

Violet is a lesbian dating web app. The core MVP has moved well beyond the original static homepage prototype and now has a real Next.js application under `src/app`.

The immediate goal is **not to add a new wave of features yet**. First:

1. Pull the latest `main`.
2. Run the app locally.
3. Fix compile/runtime issues.
4. Wire the real marketing homepage into `/`.
5. Complete the small unfinished location-control styling hookup.
6. Do a product-level QA pass through the full user journey.

Do not redesign working screens or make major product decisions unless a real bug requires it.

---

# CRITICAL ISSUE: Homepage is not wired into the Next.js app

The current root route is **only a temporary placeholder**.

Current file:

`src/app/page.tsx`

It renders:

- `VIOLET`
- `The real app is taking shape.`
- text explaining that the old homepage remains in the repository
- `Open app shell` linking to `/app/discover`

That is exactly what is visible in the current browser screenshot. This is **not the intended public homepage**.

The actual Violet marketing homepage prototype still exists in:

`dist/index.html`

with its supporting files such as:

- `dist/style.css`
- `dist/style-1.css`
- `dist/style-2.css`
- `dist/style-3.css`
- `dist/style-4.css`
- `dist/app.js`
- `dist/assets/...`

The prototype includes the real Violet homepage design and copy, including:

- Violet wordmark/navigation
- `Meet women. Feel the spark.`
- lesbian-specific positioning
- Why Violet
- How it works
- Safety
- signup/login CTAs
- the custom Violet visual language and illustrations

## Homepage task

Port the existing homepage faithfully into the real Next.js application.

**Do not** simply keep the placeholder page.  
**Do not** iframe the static `dist/index.html`.  
**Do not** replace it with a generic AI-style SaaS landing page.

Use the existing static homepage as the source of truth for visual direction, hierarchy and copy, then implement it properly in the Next.js app.

Recommended approach:

- replace `src/app/page.tsx` with the real homepage
- move/reuse homepage styles cleanly in the Next app
- migrate required local assets from `dist/assets`
- convert static JS/dialog behaviour into React/Next behaviour
- make `Log in` go to `/login`
- make signup/create-profile CTAs go to `/signup`
- preserve responsive behaviour
- preserve the distinctive cream/plum Violet brand system
- preserve lesbian-specific messaging
- check that homepage navigation anchors still work
- do not break `/app/*`

Keep `dist/` intact until the Next.js homepage has been visually verified.

---

# Current MVP state

## Discover

Discover is substantially functional.

Implemented:

- age filter
- distance filter
- private-photo filter
- shared-interest ranking
- location-aware matching for users who opt in
- profile prompts
- Like
- Pass
- reporting
- blocking
- multi-photo carousel
- loading all eligible profile photos rather than only the primary photo

Important: private-photo rules must continue to be respected when browsing profile photos.

---

## Profile

Profile is now split into independent editable sections instead of the obsolete all-in-one editor.

Implemented:

- independent section editing
- profile prompts
- up to 6 photos
- add photos directly
- remove photos
- choose main photo
- per-photo privacy
- privacy preview
- discoverability toggle
- distance visibility
- device-location support

The obsolete `profile-editor.tsx` was removed intentionally. Do not restore it.

---

## Private photos

Per-photo privacy supports:

- `Public`
- `After match`
- `Approval required`

Approval can be granted or revoked for individual matches.

The current logic also supports multiple approval-only photos rather than assuming only one private image.

When touching photo code, verify:

- approval rules are applied per image
- match-only photos only appear after a match
- manual approval is revoked when appropriate
- block/unmatch removes access as expected

---

## Likes

Implemented:

- Like back
- Not for me
- profile details
- interests
- private-photo awareness
- report
- block

---

## Matches

Implemented:

- improved match cards
- entry point into messaging
- private-photo sharing controls
- Unmatch
- Block
- Report

---

## Messages

Implemented:

- real conversation search
- unread counts
- read state when a conversation opens
- DB-backed message notifications
- Unmatch
- Block
- Report

---

## Navigation

Implemented:

- live badge for new Likes
- live badge for unread Messages
- desktop app navigation
- mobile bottom navigation

The mobile bottom navigation was added because hiding the desktop sidebar previously left mobile users stranded. Do not regress this.

---

## Settings

Settings now exists and includes:

- account information
- privacy summary
- safety link
- real sign out

---

## Profile prompts

Implemented as a real feature.

- up to 3 prompts
- independently editable
- stored using the existing `profile_prompts` table
- shown in Profile preview
- shown in Discover

---

## Safety

Backend actions are real, not placeholders.

Implemented:

- reporting creates report records
- blocking removes the relationship/content from view
- unmatching ends a match
- private-photo access is revoked appropriately

When changing social graph logic, preserve these safety side effects.

---

# Data consistency fix already made

Changing a user's city could previously leave old GPS coordinates attached to the new city.

That was fixed so stale coordinates are cleared when the city changes.

Do not reintroduce city/coordinate mismatch.

---

# Small unfinished item: location control styling

The functionality exists.

Files:

- `src/app/app/profile/location-control.tsx`
- `src/app/app/profile/location-control.module.css`

The latest commit added the new CSS module, but `location-control.tsx` is still importing:

```ts
import styles from "./profile.module.css";
```

and still uses:

```tsx
<div className={styles.locationControl}>
```

So the new `location-control.module.css` is currently not actually wired into the component.

## Fix

Import the dedicated module and use its `.control` class, for example:

```ts
import styles from "./location-control.module.css";
```

and:

```tsx
<div className={styles.control}>
```

Confirm this does not create a styling regression on mobile.

This is primarily cosmetic. The geolocation update functionality itself is already present.

---

# First local run

Start by checking the current repository rather than assuming the previous session's changes compile cleanly.

```bash
git pull
npm install
npm run dev
```

Then run:

```bash
npm run build
```

The previous work was committed through GitHub without a local runtime build verification, so a clean compile/build must be treated as an explicit task.

The repository scripts currently include:

```bash
npm run dev
npm run build
npm run preview
npm run deploy
npm run db:migrate:local
npm run db:migrate:remote
```

If the current Next.js version makes `npm run lint` invalid/deprecated, do not waste time preserving an obsolete lint script. Use the toolchain appropriate to the installed version.

---

# Required QA sequence

Use preferably **two accounts** so matching, private-photo permissions and messaging can be tested properly.

Walk through this order:

## 1. Public homepage

Verify:

- `/` shows the real Violet homepage, not the placeholder
- Log in -> `/login`
- signup/create-profile CTA -> `/signup`
- anchor navigation works
- mobile layout works
- homepage does not interfere with authenticated app routing

## 2. Authentication

Verify:

- signup
- login
- sign out
- unauthenticated app-route handling
- authenticated redirects where applicable

## 3. Onboarding

Verify:

- new account can complete onboarding
- profile data persists
- no dead-end screen
- route into Discover works

## 4. Discover

Verify:

- cards load
- filters work independently and together
- distance filter behaves sensibly with and without geolocation
- interests influence ranking
- carousel works across multiple photos
- private photos remain protected
- Like works
- Pass works
- Block removes user
- Report records correctly

## 5. Likes

With account A liking account B:

- B sees the like
- badge count updates
- profile details open correctly
- Like back creates a match
- Not for me behaves correctly
- private-photo restrictions remain correct

## 6. Matches

Verify:

- match appears for both users
- messaging entry works
- photo sharing approval works
- revoke works
- Unmatch works
- Block works
- Report works

## 7. Messages

Verify:

- messages send and appear
- unread count increments
- opening conversation marks appropriate messages read
- navigation badge updates
- conversation search works
- Unmatch/Block/Report work from messaging context
- blocked/unmatched conversations do not leak restricted content

## 8. Profile

Verify:

- each section can be edited independently
- prompts persist
- maximum 3 prompts enforced
- photo maximum 6 enforced
- add/remove/main-photo controls work
- privacy can be set independently per photo
- discoverability toggle works
- distance visibility works
- location update works
- dedicated location-control CSS is actually applied
- city change clears stale coordinates

## 9. Settings

Verify:

- account info displays correctly
- privacy summary is accurate
- safety link works
- sign out actually signs out

## 10. Mobile

Explicitly test mobile widths.

Verify:

- bottom navigation remains visible and usable
- no hidden sidebar dependency
- Discover controls fit
- profile editors fit
- modals/sheets do not overflow
- photo carousel works with touch
- message composer remains usable above mobile browser UI/keyboard

---

# Product/design direction

Violet should feel like a friendly, modern dating product, not a generic dashboard or enterprise SaaS.

Core visual language:

- warm cream backgrounds
- deep plum typography
- pink/orange/violet accents
- subtle gradients
- playful but polished
- rounded forms/cards where appropriate
- clean spacing
- strong editorial typography
- diverse women in visuals
- lesbian-specific, not generic dating imagery

The public homepage already establishes this language. Auth, onboarding and the app shell should feel like the same product.

Avoid:

- generic AI landing-page sections
- unnecessary sidebars on auth pages
- stock enterprise SaaS styling
- random new colours
- overly busy cards
- changing established copy without reason
- adding features merely because space exists

---

# Product scope

Violet is a **lesbian dating web app**.

The app direction already agreed:

- lesbian-only product positioning
- dating-first
- easy, friendly and modern
- safety and privacy are first-class features
- users can decide who sees private photos
- desktop and mobile web must both be usable
- matching should feel lightweight, not like a complex social network

Do not dilute the product into a generic LGBTQ+ network or general-purpose community app unless explicitly requested.

---

# Suggested priority order

1. `git pull`
2. install dependencies
3. `npm run dev`
4. `npm run build`
5. fix any compile/runtime problems
6. wire `location-control.module.css`
7. port the real `dist/index.html` homepage into `src/app/page.tsx`
8. verify login/signup CTA routing
9. do two-account end-to-end QA
10. fix bugs found during QA
11. only then consider new product features

---

# Known stopping point

The stopping commit is:

```text
ff573416e557bb1be4835a5f681bd0790253f3c8
```

Latest change:

```text
Style distance location control
```

The key unfinished state at that commit is:

- the CSS module for the profile distance-location control exists
- the React component is still importing `profile.module.css`
- the public `/` route is still a temporary migration placeholder
- the actual homepage prototype remains in `dist/`
- no clean local build had yet been confirmed after the large MVP pass

---

# Definition of "ready for the next feature"

Do not call this pass complete until all of these are true:

- `npm run build` succeeds
- `/` is the real Violet homepage
- auth routes work
- two users can onboard
- Discover works
- Like -> Match works
- Match -> Message works
- unread/read state works
- private-photo permissions work across multiple photos
- Block/Report/Unmatch work
- profile editing works
- location update works and is styled correctly
- Settings/sign out works
- mobile bottom navigation works
- no obvious desktop/mobile overflow or dead-end states

After that, stop and report what was fixed, what remains uncertain, and any product decisions that need approval.
