"use client";

import { SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PRODUCT_INTEREST_OPTIONS, PRODUCT_INTENTION_OPTIONS } from "@/lib/product-settings";
import PlusUpgradeNudge from "../plus-upgrade-nudge";
import styles from "./discover.module.css";

type Props = {
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  showPrivatePhotoProfiles: boolean;
  hasPreciseLocation: boolean;
  plusActive: boolean;
  plusIntention: string | null;
  plusInterestId: string | null;
  plusVerifiedOnly: boolean;
  plusNewMembersOnly: boolean;
  plusCompleteProfilesOnly: boolean;
};

export default function DiscoverPreferences({
  minAge,
  maxAge,
  maxDistanceKm,
  showPrivatePhotoProfiles,
  hasPreciseLocation,
  plusActive,
  plusIntention,
  plusInterestId,
  plusVerifiedOnly,
  plusNewMembersOnly,
  plusCompleteProfilesOnly,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(minAge);
  const [max, setMax] = useState(maxAge);
  const [distance, setDistance] = useState(maxDistanceKm);
  const [showPrivate, setShowPrivate] = useState(showPrivatePhotoProfiles);
  const [intention, setIntention] = useState(plusIntention || "");
  const [interestId, setInterestId] = useState(plusInterestId || "");
  const [verifiedOnly, setVerifiedOnly] = useState(plusVerifiedOnly);
  const [newMembersOnly, setNewMembersOnly] = useState(plusNewMembersOnly);
  const [completeProfilesOnly, setCompleteProfilesOnly] = useState(plusCompleteProfilesOnly);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [upgradeNudgeOpen, setUpgradeNudgeOpen] = useState(false);

  async function save() {
    setSaving(true);
    setError("");
    const response = await fetch("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        minAge: min,
        maxAge: max,
        maxDistanceKm: distance,
        showPrivatePhotoProfiles: showPrivate,
        plusIntention: plusActive ? intention || null : null,
        plusInterestId: plusActive ? interestId || null : null,
        plusVerifiedOnly: plusActive ? verifiedOnly : false,
        plusNewMembersOnly: plusActive ? newMembersOnly : false,
        plusCompleteProfilesOnly: plusActive ? completeProfilesOnly : false,
      }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setSaving(false);
    if (!response.ok) {
      setError(data.error || "We could not save your filters.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" className={styles.filter} onClick={() => setOpen(true)} aria-label="Discovery filters">
        <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
        <span>Filters</span>
      </button>
      {open ? (
        <div className={styles.filterBackdrop} onMouseDown={() => setOpen(false)}>
          <section className={styles.filterPanel} role="dialog" aria-modal="true" aria-label="Discovery filters" onMouseDown={(event) => event.stopPropagation()}>
            <div className={styles.filterHeader}>
              <div><span className={styles.eyebrow}>DISCOVERY</span><h2>Who would you like to meet?</h2></div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close filters"><X size={19} strokeWidth={1.8} aria-hidden="true" /></button>
            </div>

            <div className={styles.filterSection}>
              <div className={styles.filterTitle}><strong>Age range</strong><span>{min}–{max}</span></div>
              <div className={styles.ageInputs}>
                <label>From<input type="number" min={18} max={99} value={min} onChange={(e) => setMin(Number(e.target.value))} /></label>
                <label>To<input type="number" min={18} max={99} value={max} onChange={(e) => setMax(Number(e.target.value))} /></label>
              </div>
            </div>

            <div className={styles.filterSection}>
              <div className={styles.filterTitle}><strong>Distance</strong><span>Within {distance} km</span></div>
              <select value={distance} onChange={(e) => setDistance(Number(e.target.value))}>
                <option value={10}>10 km</option>
                <option value={25}>25 km</option>
                <option value={50}>50 km</option>
                <option value={100}>100 km</option>
                <option value={250}>250 km</option>
                <option value={500}>500 km</option>
              </select>
              {!hasPreciseLocation ? <p className={styles.filterHint}>Distance is applied once you choose to share an approximate device location. Until then TUNU still uses your age and privacy preferences.</p> : null}
            </div>

            <label className={styles.filterToggle}>
              <span><strong>Include private-photo profiles</strong><small>You may see a blurred photo until you match or get approval.</small></span>
              <input type="checkbox" checked={showPrivate} onChange={(e) => setShowPrivate(e.target.checked)} />
            </label>

            <section className={styles.plusFilters}>
              <div className={styles.plusFiltersHeader}>
                <span><Sparkles size={16} />TUNU+ FILTERS</span>
              </div>

              {plusActive ? (
                <>
                  <div className={styles.filterSection}>
                    <div className={styles.filterTitle}><strong>Dating intention</strong><span>Optional</span></div>
                    <select value={intention} onChange={(e) => setIntention(e.target.value)}>
                      <option value="">Any intention</option>
                      {PRODUCT_INTENTION_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </div>

                  <div className={styles.filterSection}>
                    <div className={styles.filterTitle}><strong>Shared interest</strong><span>Optional</span></div>
                    <select value={interestId} onChange={(e) => setInterestId(e.target.value)}>
                      <option value="">Any interest</option>
                      {PRODUCT_INTEREST_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </div>

                  <label className={styles.filterToggle}>
                    <span><strong>Verified profiles only</strong><small>Only show profiles that TUNU has verified.</small></span>
                    <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
                  </label>
                  <label className={styles.filterToggle}>
                    <span><strong>New members only</strong><small>Only show real members who joined in the last 30 days.</small></span>
                    <input type="checkbox" checked={newMembersOnly} onChange={(e) => setNewMembersOnly(e.target.checked)} />
                  </label>
                  <label className={styles.filterToggle}>
                    <span><strong>More complete profiles</strong><small>Only show members with at least three profile photos.</small></span>
                    <input type="checkbox" checked={completeProfilesOnly} onChange={(e) => setCompleteProfilesOnly(e.target.checked)} />
                  </label>
                </>
              ) : (
                <div className={styles.plusFiltersLocked}>
                  <strong>Find people more precisely.</strong>
                  <p>Filter by dating intention, interests, verification, new members and profile completeness.</p>
                  <button type="button" onClick={() => setUpgradeNudgeOpen(true)}>Explore advanced filters</button>
                </div>
              )}
            </section>

            {error ? <p className={styles.filterError}>{error}</p> : null}
            <div className={styles.filterActions}>
              <button type="button" className={styles.filterCancel} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className={styles.filterSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Apply filters"}</button>
            </div>
          </section>
        </div>
      ) : null}

      <PlusUpgradeNudge
        open={upgradeNudgeOpen}
        onClose={() => setUpgradeNudgeOpen(false)}
        title="Fine-tune who you discover"
        description="Advanced filters help you narrow discovery by intention, interests, verification, new members and profile completeness. They are included with TUNU+."
      />
    </>
  );
}
