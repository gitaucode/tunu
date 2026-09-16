"use client";

// Do not force a full server refresh when the PWA regains focus. Individual
// actions and pages already refresh the data they mutate; refreshing the whole
// active route after a few minutes in the background made returning to TUNU
// feel like a cold page load.
export default function AppRefresh() {
  return null;
}
