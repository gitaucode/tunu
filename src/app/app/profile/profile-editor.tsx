"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./profile.module.css";

const ALL_INTERESTS = [
  ["coffee", "Coffee"], ["books", "Books"], ["travel", "Travel"], ["photography", "Photography"],
  ["music", "Music"], ["movies", "Movies"], ["art", "Art"], ["food", "Food"],
  ["fitness", "Fitness"], ["hiking", "Hiking"], ["beach", "Beach days"], ["gaming", "Gaming"],
  ["pets", "Pets"], ["nightlife", "Nightlife"], ["quiet_nights", "Quiet nights"],
] as const;

type Props = {
  initialBio: string;
  initialIntention: string;
  initialInterestIds: string[];
  initialVisibility: "public" | "after_match" | "approval_required";
  initialDiscoverable: boolean;
  initialShowDistance: boolean;
};

export default function ProfileEditor({
  initialBio,
  initialIntention,
  initialInterestIds,
  initialVisibility,
  initialDiscoverable,
  initialShowDistance,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bio, setBio] = useState(initialBio);
  const [datingIntention, setDatingIntention] = useState(initialIntention || "dating");
  const [interests, setInterests] = useState<string[]>(initialInterestIds);
  const [photoVisibility, setPhotoVisibility] = useState(initialVisibility);
  const [isDiscoverable, setIsDiscoverable] = useState(initialDiscoverable);
  const [showDistance, setShowDistance] = useState(initialShowDistance);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function toggleInterest(id: string) {
    setInterests((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 8) return current;
      return [...current, id];
    });
  }

  async function save() {
    setSaving(true);
    setError("");
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bio, datingIntention, interests, photoVisibility, isDiscoverable, showDistance }),
    });
    const data = await response.json().catch(() => ({}));
    setSaving(false);

    if (!response.ok) {
      setError(data.error || "We could not save your changes.");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button className={styles.editButton} type="button" onClick={() => setOpen(true)}>Edit profile</button>
      {open ? (
        <div className={styles.editorBackdrop} role="presentation" onMouseDown={() => setOpen(false)}>
          <section className={styles.editor} role="dialog" aria-modal="true" aria-label="Edit Violet profile" onMouseDown={(event) => event.stopPropagation()}>
            <div className={styles.editorHeader}>
              <div>
                <span className={styles.eyebrow}>EDIT PROFILE</span>
                <h2>Keep it current.</h2>
              </div>
              <button className={styles.closeButton} type="button" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </div>

            <label className={styles.editorLabel}>
              About you
              <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={4} maxLength={500} />
              <small>{bio.length}/500</small>
            </label>

            <label className={styles.editorLabel}>
              What are you looking for?
              <select value={datingIntention} onChange={(event) => setDatingIntention(event.target.value)}>
                <option value="long_term">Long-term relationship</option>
                <option value="dating">Dating and seeing where it goes</option>
                <option value="casual">Something casual</option>
                <option value="friendship">Friendship first</option>
              </select>
            </label>

            <fieldset className={styles.editorFieldset}>
              <legend>Interests <span>Choose 3 to 8</span></legend>
              <div className={styles.editorChips}>
                {ALL_INTERESTS.map(([id, label]) => (
                  <button key={id} type="button" className={interests.includes(id) ? styles.editorChipActive : styles.editorChip} onClick={() => toggleInterest(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.editorFieldset}>
              <legend>Photo privacy</legend>
              <div className={styles.privacyGrid}>
                <label className={photoVisibility === "public" ? styles.privacySelected : styles.privacyChoice}>
                  <input type="radio" name="privacy" checked={photoVisibility === "public"} onChange={() => setPhotoVisibility("public")} />
                  <span><strong>Public</strong><small>Visible normally in Discover.</small></span>
                </label>
                <label className={photoVisibility === "after_match" ? styles.privacySelected : styles.privacyChoice}>
                  <input type="radio" name="privacy" checked={photoVisibility === "after_match"} onChange={() => setPhotoVisibility("after_match")} />
                  <span><strong>After match</strong><small>Blurred until you both like each other.</small></span>
                </label>
                <label className={photoVisibility === "approval_required" ? styles.privacySelected : styles.privacyChoice}>
                  <input type="radio" name="privacy" checked={photoVisibility === "approval_required"} onChange={() => setPhotoVisibility("approval_required")} />
                  <span><strong>Private</strong><small>Blurred until you approve access.</small></span>
                </label>
              </div>
            </fieldset>

            <fieldset className={styles.editorFieldset}>
              <legend>Visibility</legend>
              <div className={styles.toggleList}>
                <label>
                  <span><strong>Appear in Discover</strong><small>Allow other women to find your profile.</small></span>
                  <input type="checkbox" checked={isDiscoverable} onChange={(event) => setIsDiscoverable(event.target.checked)} />
                </label>
                <label>
                  <span><strong>Show distance</strong><small>Show an approximate distance on your profile.</small></span>
                  <input type="checkbox" checked={showDistance} onChange={(event) => setShowDistance(event.target.checked)} />
                </label>
              </div>
            </fieldset>

            {error ? <p className={styles.editorError}>{error}</p> : null}
            <div className={styles.editorActions}>
              <button type="button" className={styles.secondaryButton} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className={styles.saveButton} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
