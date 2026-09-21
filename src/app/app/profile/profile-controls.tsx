"use client";

import Link from "next/link";
import { LockKeyhole, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DATING_INTENTION_OPTIONS,
  LEGACY_PROFILE_INTEREST_OPTIONS,
  MAX_PROFILE_INTERESTS,
  MIN_PROFILE_INTERESTS,
  PROFILE_INTEREST_OPTIONS,
} from "@/lib/profile-attributes";
import styles from "./profile.module.css";
import privacyStyles from "./photo-privacy.module.css";
import qualityStyles from "./profile-quality.module.css";

async function patchProfile(payload: Record<string, unknown>) {
  const response = await fetch("/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
  if (!response.ok) throw new Error(data.error || "We could not save your changes.");
}

const editButtonStyle = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 46, padding: "0 16px" } as const;

function EditButton({ onClick }: { onClick: () => void }) {
  return <button className={styles.sectionEdit} style={editButtonStyle} type="button" onClick={onClick}><Pencil size={15} strokeWidth={2} aria-hidden="true" /><span>Edit</span></button>;
}

export function AboutEditor({ displayName, city, bio }: { displayName: string; city: string; bio: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(displayName);
  const [location, setLocation] = useState(city);
  const [about, setAbout] = useState(bio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(`.${styles.heroPhoto}`);
    if (!hero) return;
    const size = "clamp(86px, 14vw, 102px)";
    hero.style.width = size;
    hero.style.height = size;
    hero.style.aspectRatio = "1 / 1";
    hero.style.flex = "0 0 auto";
    hero.style.borderRadius = "50%";
    const image = hero.querySelector<HTMLImageElement>("img");
    if (image) {
      image.style.width = "100%";
      image.style.height = "100%";
      image.style.aspectRatio = "1 / 1";
      image.style.objectFit = "cover";
      image.style.borderRadius = "50%";
    }
  }, []);

  async function save() {
    setSaving(true); setError("");
    try {
      await patchProfile({ displayName: name, city: location, bio: about });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally { setSaving(false); }
  }

  if (!editing) return <EditButton onClick={() => setEditing(true)} />;

  return (
    <div className={styles.inlineEditor}>
      <label><span>Display name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
      <label><span>City</span><input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} /></label>
      <label className={styles.fullField}>
        <span>Bio</span>
        <textarea rows={4} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} />
        <small className={qualityStyles.fieldHint}><em>Include one detail someone can ask about. Aim for 80+ characters.</em><b>{about.length}/500</b></small>
      </label>
      {error ? <p className={styles.inlineError}>{error}</p> : null}
      <div className={styles.inlineActions}>
        <button type="button" className={styles.inlineCancel} onClick={() => setEditing(false)}>Cancel</button>
        <button type="button" className={styles.inlineSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}

export function InterestsEditor({ initialIds }: { initialIds: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(initialIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const availableInterests = [
    ...PROFILE_INTEREST_OPTIONS,
    ...LEGACY_PROFILE_INTEREST_OPTIONS.filter(([id]) => initialIds.includes(id)),
  ];

  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < MAX_PROFILE_INTERESTS ? [...current, id] : current);
  }

  async function save() {
    setSaving(true); setError("");
    if (selected.length < MIN_PROFILE_INTERESTS) {
      setError(`Choose at least ${MIN_PROFILE_INTERESTS} interests.`);
      setSaving(false);
      return;
    }
    try {
      await patchProfile({ interests: selected });
      setEditing(false);
      router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save interests."); }
    finally { setSaving(false); }
  }

  if (!editing) return <EditButton onClick={() => setEditing(true)} />;

  return (
    <div className={styles.inlinePanel}>
      <div className={styles.inlineChips}>
        {availableInterests.map(([id, label]) => (
          <button key={id} type="button" className={selected.includes(id) ? styles.inlineChipActive : styles.inlineChip} onClick={() => toggle(id)}>{label}</button>
        ))}
      </div>
      <div className={styles.inlineFooter}><span>{selected.length}/{MAX_PROFILE_INTERESTS} selected</span><div>{error ? <em>{error}</em> : null}<button type="button" className={styles.inlineCancel} onClick={() => setEditing(false)}>Cancel</button><button type="button" className={styles.inlineSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button></div></div>
    </div>
  );
}

export function DatingEditor({ initialValue }: { initialValue: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true); setError("");
    try { await patchProfile({ datingIntention: value }); setEditing(false); router.refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save." ); }
    finally { setSaving(false); }
  }

  if (!editing) return <EditButton onClick={() => setEditing(true)} />;

  return (
    <div className={styles.inlineSelectEditor}>
      <select value={value} onChange={(e) => setValue(e.target.value)}>
        {DATING_INTENTION_OPTIONS.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select>
      {error ? <span className={styles.inlineError}>{error}</span> : null}
      <button type="button" className={styles.inlineCancel} onClick={() => setEditing(false)}>Cancel</button>
      <button type="button" className={styles.inlineSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
    </div>
  );
}

export function PhotoPrivacyEditor({ initialValue }: { initialValue: "public" | "after_match" | "approval_required" }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [lastPrivateMode, setLastPrivateMode] = useState<"after_match" | "approval_required">(initialValue === "after_match" ? "after_match" : "approval_required");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isPrivate = value !== "public";

  async function choose(next: typeof value) {
    if (next === value || saving) return;
    const previous = value;
    setValue(next);
    if (next !== "public") setLastPrivateMode(next);
    setSaving(true);
    setError("");
    try {
      await patchProfile({ photoVisibility: next });
      router.refresh();
    } catch (err) {
      setValue(previous);
      setError(err instanceof Error ? err.message : "Could not update photo privacy.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={privacyStyles.control}>
      <div className={privacyStyles.mode} aria-label="Photo visibility">
        <button type="button" className={!isPrivate ? privacyStyles.active : ""} onClick={() => choose("public")} disabled={saving}>Public</button>
        <button type="button" className={isPrivate ? privacyStyles.active : ""} onClick={() => choose(isPrivate ? value : lastPrivateMode)} disabled={saving}>Private</button>
      </div>

      {isPrivate ? (
        <div className={privacyStyles.privateOptions}>
          <span>Reveal private photos</span>
          <div className={privacyStyles.reveal}>
            <button type="button" className={value === "after_match" ? privacyStyles.active : ""} onClick={() => choose("after_match")} disabled={saving}>After matching</button>
            <button type="button" className={value === "approval_required" ? privacyStyles.active : ""} onClick={() => choose("approval_required")} disabled={saving}>Ask me first</button>
          </div>
        </div>
      ) : null}

      {saving ? <span className={privacyStyles.status}>Saving…</span> : error ? <span className={privacyStyles.error}>{error}</span> : null}
    </div>
  );
}

export function SettingToggle({ field, initialValue, label }: { field: "isDiscoverable" | "showDistance" | "allowIntroductions"; initialValue: boolean; label: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);

  async function toggle() {
    if (saving) return;
    const next = !value;
    setValue(next); setSaving(true);
    try { await patchProfile({ [field]: next }); router.refresh(); }
    catch { setValue(!next); }
    finally { setSaving(false); }
  }

  return <button type="button" className={`${styles.switch} ${value ? styles.switchOn : ""}`} onClick={toggle} aria-pressed={value} aria-label={label} disabled={saving}><span /></button>;
}


export function IncognitoToggle({ initialValue, plusActive }: { initialValue: boolean; plusActive: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(plusActive && initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (!plusActive || saving) return;
    const next = !value;
    setValue(next);
    setSaving(true);
    setError("");
    try {
      await patchProfile({ incognitoMode: next });
      router.refresh();
    } catch (err) {
      setValue(!next);
      setError(err instanceof Error ? err.message : "Could not update Incognito mode.");
    } finally {
      setSaving(false);
    }
  }

  if (!plusActive) {
    return (
      <Link href="/app/plus" className={styles.plusLockedControl}>
        <LockKeyhole size={14} strokeWidth={2} aria-hidden="true" />
        <span>TUNU+</span>
      </Link>
    );
  }

  return (
    <span className={styles.incognitoControl}>
      <button
        type="button"
        className={`${styles.switch} ${value ? styles.switchOn : ""}`}
        onClick={toggle}
        aria-pressed={value}
        aria-label="Incognito mode"
        disabled={saving}
      >
        <span />
      </button>
      {error ? <small>{error}</small> : null}
    </span>
  );
}
