# Meet migration audit

Date: 2026-09-21

## Current state

TUNU's primary discovery experience is now **Meet**, a vertical profile feed. Scrolling past a profile is neutral. Interest and messaging are explicit actions. The existing matching, likes, messages, safety, billing, referrals, and admin systems remain in place.

A rollback branch from before the Meet migration remains available:

`rollback-before-meet-feed-2026-09-21`

## Cleanups included in this branch

- TUNU+ intro nudge now runs on `/app/meet` instead of the old `/app/swipe` path.
- TUNU+ nudge copy no longer advertises replaying passed profiles.
- TUNU+ plan copy no longer lists replaying passed profiles as a current benefit.
- Admin analytics uses Meet-era wording while preserving historical pass counts.
- Meet photo preloading is limited to the first nearby cards instead of preloading adjacent photos for every card in the feed batch.

## Compatibility intentionally preserved

The following legacy names and components are intentionally **not removed yet**:

- `/app/swipe`
- `SwipeExperience`
- `SwipeDeck`
- `SwipeableCard`
- rewind API and replay-passes API
- `passes` database records
- `first_swipe` analytics event
- `tunu:swipe-*` browser event names
- `swipeDeckSize` product setting
- swipe-named CSS classes used by the shared immersive profile card

These are now compatibility/legacy internals rather than the member-facing interaction model. Removing or renaming them immediately would create avoidable risk and would break continuity in historical analytics.

## Recommended later cleanup

After Meet has been stable in production for a few days:

1. Move the Meet page implementation out of the legacy `/app/swipe` folder.
2. Turn `/app/swipe` into a compatibility redirect to `/app/meet`.
3. Confirm no production code imports `SwipeExperience`, `SwipeDeck`, `SwipeableCard`, or `ReplayPassedButton`, then delete those files.
4. Decide whether legacy passes should remain indefinitely for analytics or be archived.
5. Replace `first_swipe` with a new Meet-era analytics event while keeping historical reporting compatible.
6. Rename internal browser events and product settings only as a separate refactor.
7. Revisit the 20-profile server batch once real usage data shows typical session depth and photo bandwidth.

## Performance note

The Meet page currently loads profile metadata for up to 20 candidates and up to six photo records per candidate. Browser images use lazy loading, but the photo carousel also had explicit adjacent-photo preloading enabled on every visible card component. This branch limits that explicit preloading to the first two priority cards so a new Meet session does not immediately start fetching adjacent images for the entire batch.

## Data semantics

- Scrolling past a profile does not create a pass.
- Legacy swipe-left pass records no longer exclude profiles from Meet.
- An explicit Interested action clears a conflicting legacy pass before saving the like.
- Existing likes still exclude that profile from the Meet feed.
- Blocks, reports, discoverability, account status, incognito rules, age, distance, and TUNU+ discovery filters continue to apply.
