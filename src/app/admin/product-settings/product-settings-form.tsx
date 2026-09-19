"use client";

import { useMemo, useState } from "react";
import {
  PRODUCT_INTEREST_OPTIONS,
  PRODUCT_INTENTION_OPTIONS,
  PRODUCT_PROMPT_OPTIONS,
  type ProductInterestId,
  type ProductIntentionId,
  type ProductPromptKey,
  type ProductSettings,
} from "@/lib/product-settings";
import styles from "./product-settings.module.css";

type Props = {
  initialSettings: ProductSettings;
  canEdit: boolean;
};

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={checked ? styles.switchOn : styles.switchOff}
      onClick={onChange}
      disabled={disabled}
    >
      <span />
      <b>{checked ? "On" : "Off"}</b>
    </button>
  );
}

export default function ProductSettingsForm({ initialSettings, canEdit }: Props) {
  const [settings, setSettings] = useState(initialSettings);
  const [baseline, setBaseline] = useState(initialSettings);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(baseline),
    [settings, baseline],
  );

  function update<K extends keyof ProductSettings>(key: K, value: ProductSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  function toggleList<T extends ProductInterestId | ProductIntentionId>(
    key: "onboardingInterestIds" | "onboardingIntentionIds",
    value: T,
  ) {
    const current = settings[key] as T[];
    const removing = current.includes(value);
    const next = removing
      ? current.filter((item) => item !== value)
      : [...current, value];

    if (key === "onboardingIntentionIds" && next.length === 0) return;

    setSettings((state) => {
      if (key === "onboardingIntentionIds") {
        const intentionIds = next as ProductIntentionId[];
        const defaultStillEnabled = intentionIds.includes(state.onboardingDefaultIntention);
        return {
          ...state,
          onboardingIntentionIds: intentionIds,
          onboardingDefaultIntention: defaultStillEnabled
            ? state.onboardingDefaultIntention
            : intentionIds[0],
        };
      }
      return { ...state, onboardingInterestIds: next as ProductInterestId[] };
    });
    setMessage("");
    setError("");
  }

  async function save() {
    if (!canEdit || !dirty || saving) return;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/product-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings, note }),
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        settings?: ProductSettings;
      };
      if (!response.ok) throw new Error(data.error || "Could not save product settings.");

      const next = data.settings || settings;
      setSettings(next);
      setBaseline(next);
      setNote("");
      setMessage("Product settings saved. New requests will use them immediately.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.stack}>
      <section className={styles.intro}>
        <div>
          <span>PRODUCT SETTINGS</span>
          <h2>Run TUNU without changing code for every product decision.</h2>
          <p>Discovery, onboarding, free-member limits and the member announcement are controlled here at runtime.</p>
        </div>
        <b>LIVE SETTINGS</b>
      </section>

      <section className={styles.panel}>
        <header>
          <div><span>DISCOVERY</span><h3>Deck behaviour</h3></div>
          <small>Ranking logic stays in code. These settings only control pool and delivery size.</small>
        </header>
        <div className={styles.fieldGrid}>
          <label>
            <span>Discovery pool target</span>
            <small>How many eligible profiles TUNU tries to assemble before trimming the deck.</small>
            <input type="number" min={5} max={100} value={settings.discoveryPoolTarget} disabled={!canEdit || saving} onChange={(e) => update("discoveryPoolTarget", Number(e.target.value))} />
          </label>
          <label>
            <span>Profiles per swipe deck</span>
            <small>Cards sent to the client at one time. Smaller decks keep the page lighter.</small>
            <input type="number" min={2} max={12} value={settings.swipeDeckSize} disabled={!canEdit || saving} onChange={(e) => update("swipeDeckSize", Number(e.target.value))} />
          </label>
        </div>
      </section>

      <section className={styles.panel}>
        <header>
          <div><span>ONBOARDING</span><h3>Defaults & choices</h3></div>
          <small>Changes affect new onboarding sessions, not existing member profile data.</small>
        </header>

        <div className={styles.fieldGrid}>
          <label>
            <span>Default distance</span>
            <small>Initial distance preference shown to a new member.</small>
            <div className={styles.unitInput}><input type="number" min={5} max={250} value={settings.onboardingDefaultDistanceKm} disabled={!canEdit || saving} onChange={(e) => update("onboardingDefaultDistanceKm", Number(e.target.value))} /><b>km</b></div>
          </label>
          <label>
            <span>Default minimum age</span>
            <small>Initial lower age preference.</small>
            <input type="number" min={18} max={98} value={settings.onboardingDefaultMinAge} disabled={!canEdit || saving} onChange={(e) => update("onboardingDefaultMinAge", Number(e.target.value))} />
          </label>
          <label>
            <span>Default maximum age</span>
            <small>Initial upper age preference.</small>
            <input type="number" min={19} max={99} value={settings.onboardingDefaultMaxAge} disabled={!canEdit || saving} onChange={(e) => update("onboardingDefaultMaxAge", Number(e.target.value))} />
          </label>
          <label>
            <span>Minimum interests</span>
            <small>Required before onboarding can continue.</small>
            <input type="number" min={1} max={10} value={settings.onboardingMinInterests} disabled={!canEdit || saving} onChange={(e) => update("onboardingMinInterests", Number(e.target.value))} />
          </label>
          <label>
            <span>Maximum interests</span>
            <small>Maximum interests a new member can select.</small>
            <input type="number" min={1} max={PRODUCT_INTEREST_OPTIONS.length} value={settings.onboardingMaxInterests} disabled={!canEdit || saving} onChange={(e) => update("onboardingMaxInterests", Number(e.target.value))} />
          </label>
          <label>
            <span>Profile prompt</span>
            <small>The optional prompt shown on the final onboarding step.</small>
            <select value={settings.onboardingPromptKey} disabled={!canEdit || saving} onChange={(e) => update("onboardingPromptKey", e.target.value as ProductPromptKey)}>
              {PRODUCT_PROMPT_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Default dating intention</span>
            <small>Preselected option for a new onboarding session.</small>
            <select value={settings.onboardingDefaultIntention} disabled={!canEdit || saving} onChange={(e) => update("onboardingDefaultIntention", e.target.value as ProductIntentionId)}>
              {PRODUCT_INTENTION_OPTIONS.filter(([id]) => settings.onboardingIntentionIds.includes(id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>

        <div className={styles.choiceSection}>
          <div><strong>Available dating intentions</strong><span>Choose which options appear during onboarding.</span></div>
          <div className={styles.chips}>
            {PRODUCT_INTENTION_OPTIONS.map(([id, label]) => {
              const active = settings.onboardingIntentionIds.includes(id);
              return <button type="button" key={id} className={active ? styles.chipActive : styles.chip} disabled={!canEdit || saving} onClick={() => toggleList("onboardingIntentionIds", id)}>{label}</button>;
            })}
          </div>
        </div>

        <div className={styles.choiceSection}>
          <div><strong>Available interests</strong><span>Disabled interests disappear from new-member onboarding.</span></div>
          <div className={styles.chips}>
            {PRODUCT_INTEREST_OPTIONS.map(([id, label]) => {
              const active = settings.onboardingInterestIds.includes(id);
              return <button type="button" key={id} className={active ? styles.chipActive : styles.chip} disabled={!canEdit || saving} onClick={() => toggleList("onboardingInterestIds", id)}>{label}</button>;
            })}
          </div>
        </div>
      </section>

      <section className={styles.panel}>
        <header>
          <div><span>FREE MEMBER LIMITS</span><h3>Usage guardrails</h3></div>
          <small>TUNU+ members are not limited. Use 0 for unlimited.</small>
        </header>
        <div className={styles.fieldGrid}>
          <label>
            <span>Likes per day</span>
            <small>Maximum real-member likes a free account can send in a UTC day.</small>
            <input type="number" min={0} max={500} value={settings.freeDailyLikes} disabled={!canEdit || saving} onChange={(e) => update("freeDailyLikes", Number(e.target.value))} />
          </label>
          <label>
            <span>Introductions per day</span>
            <small>Maximum pre-match introductions a free account can send in a UTC day.</small>
            <input type="number" min={0} max={100} value={settings.freeDailyIntroductions} disabled={!canEdit || saving} onChange={(e) => update("freeDailyIntroductions", Number(e.target.value))} />
          </label>
        </div>
      </section>

      <section className={styles.panel}>
        <header>
          <div><span>MEMBER ANNOUNCEMENT</span><h3>Global in-app notice</h3></div>
          <Toggle checked={settings.announcementEnabled} disabled={!canEdit || saving} onChange={() => update("announcementEnabled", !settings.announcementEnabled)} />
        </header>
        <div className={styles.announcementGrid}>
          <label>
            <span>Title</span>
            <input type="text" maxLength={80} value={settings.announcementTitle} disabled={!canEdit || saving} onChange={(e) => update("announcementTitle", e.target.value)} />
          </label>
          <label>
            <span>Message</span>
            <textarea maxLength={280} value={settings.announcementMessage} disabled={!canEdit || saving} onChange={(e) => update("announcementMessage", e.target.value)} />
          </label>
          <div className={styles.dismissRow}>
            <div><strong>Allow members to dismiss it</strong><span>Dismissal is remembered in that browser until the announcement copy changes.</span></div>
            <Toggle checked={settings.announcementDismissible} disabled={!canEdit || saving} onChange={() => update("announcementDismissible", !settings.announcementDismissible)} />
          </div>
          <div className={styles.announcementPreview}>
            <span>PREVIEW</span>
            <strong>{settings.announcementTitle || "Announcement title"}</strong>
            <p>{settings.announcementMessage || "Announcement message"}</p>
          </div>
        </div>
      </section>

      <section className={styles.saveBar}>
        <div>
          <strong>{canEdit ? "Runtime product controls" : "Read-only product controls"}</strong>
          <span>{canEdit ? "Settings apply to new requests immediately after saving." : "Only full admins can change product settings."}</span>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Optional change note" disabled={!canEdit || saving} />
        <button type="button" className={dirty && !saving ? styles.saveButton : styles.savedButton} onClick={() => void save()} disabled={!canEdit || !dirty || saving}>
          {saving ? "Saving…" : dirty ? "Save settings" : "✓ Saved"}
        </button>
        {message ? <p className={styles.success}>{message}</p> : null}
        {error ? <p className={styles.error}>{error}</p> : null}
      </section>
    </div>
  );
}
