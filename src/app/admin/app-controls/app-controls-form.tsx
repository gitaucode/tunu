"use client";

import { useMemo, useState } from "react";
import type { AppSettings } from "@/lib/app-settings";
import styles from "../admin.module.css";

type Props = {
  initialSettings: AppSettings;
  canEdit: boolean;
};

type ToggleKey =
  | "maintenanceMode"
  | "plusEnabled"
  | "referralsEnabled"
  | "replayEnabled"
  | "introductionsEnabled"
  | "seededProfilesEnabled";

const toggleRows: Array<{ key: ToggleKey; title: string; description: string }> = [
  {
    key: "maintenanceMode",
    title: "Maintenance mode",
    description: "Temporarily replace the member app with a maintenance notice. Admin stays available.",
  },
  {
    key: "plusEnabled",
    title: "TUNU+",
    description: "Show the TUNU+ experience, waitlist and premium prompts to members.",
  },
  {
    key: "referralsEnabled",
    title: "Referral programme",
    description: "Allow invite codes and referral rewards when new members complete onboarding.",
  },
  {
    key: "replayEnabled",
    title: "Replay passed profiles",
    description: "Allow members to restore profiles they previously passed.",
  },
  {
    key: "introductionsEnabled",
    title: "Introductions",
    description: "Allow pre-match introduction messages for members who opt in.",
  },
  {
    key: "seededProfilesEnabled",
    title: "Seeded beta profiles",
    description: "Use seeded profiles to fill discovery when the real-member pool is still small.",
  },
];

export default function AppControlsForm({ initialSettings, canEdit }: Props) {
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

  function toggle(key: ToggleKey) {
    if (!canEdit) return;
    setSettings((current) => ({ ...current, [key]: !current[key] }));
    setMessage("");
  }

  async function save() {
    if (!canEdit || !dirty || saving) return;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/app-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note,
          settings: {
            maintenance_mode: settings.maintenanceMode,
            maintenance_message: settings.maintenanceMessage,
            plus_enabled: settings.plusEnabled,
            referrals_enabled: settings.referralsEnabled,
            replay_enabled: settings.replayEnabled,
            introductions_enabled: settings.introductionsEnabled,
            seeded_profiles_enabled: settings.seededProfilesEnabled,
            referral_reward_days: settings.referralRewardDays,
            waitlist_reward_days: settings.waitlistRewardDays,
          },
        }),
      });

      const data = await response.json().catch(() => ({})) as {
        error?: string;
        settings?: AppSettings;
      };
      if (!response.ok) {
        setError(data.error || "Could not save app controls.");
        return;
      }

      const next = data.settings || settings;
      setSettings(next);
      setBaseline(next);
      setNote("");
      setMessage("App controls saved. New requests will use these settings immediately.");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.controlStack}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionLabel}>RUNTIME FEATURES</span>
            <h2>Feature controls</h2>
          </div>
          <span className={styles.panelHint}>Changes are stored in D1 and do not require a redeploy.</span>
        </div>

        <div className={styles.controlList}>
          {toggleRows.map((item) => {
            const enabled = settings[item.key];
            return (
              <div className={styles.controlRow} key={item.key}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  className={enabled ? styles.switchOn : styles.switchOff}
                  onClick={() => toggle(item.key)}
                  disabled={!canEdit || saving}
                >
                  <span />
                  <b>{enabled ? "On" : "Off"}</b>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionLabel}>GROWTH & REWARDS</span>
            <h2>Reward controls</h2>
          </div>
        </div>
        <div className={styles.controlFields}>
          <label>
            <span>Referral reward days</span>
            <small>Days of TUNU+ granted to both people after a successful referral.</small>
            <input
              type="number"
              min={1}
              max={365}
              value={settings.referralRewardDays}
              disabled={!canEdit || saving}
              onChange={(event) => setSettings((current) => ({
                ...current,
                referralRewardDays: Number(event.target.value),
              }))}
            />
          </label>
          <label>
            <span>Waitlist reward days</span>
            <small>Complimentary TUNU+ days granted for joining the beta waitlist. Use 0 for no reward.</small>
            <input
              type="number"
              min={0}
              max={365}
              value={settings.waitlistRewardDays}
              disabled={!canEdit || saving}
              onChange={(event) => setSettings((current) => ({
                ...current,
                waitlistRewardDays: Number(event.target.value),
              }))}
            />
          </label>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionLabel}>MAINTENANCE</span>
            <h2>Member-facing message</h2>
          </div>
        </div>
        <div className={styles.controlMessage}>
          <label>
            <span>Maintenance message</span>
            <textarea
              maxLength={240}
              value={settings.maintenanceMessage}
              disabled={!canEdit || saving}
              onChange={(event) => setSettings((current) => ({
                ...current,
                maintenanceMessage: event.target.value,
              }))}
            />
          </label>
          <small>This message is only shown while maintenance mode is on.</small>
        </div>
      </section>

      <section className={styles.controlSaveBar}>
        <div>
          <strong>{canEdit ? "Runtime control plane" : "Read-only access"}</strong>
          <span>{canEdit ? "These settings change live app behaviour." : "Only full admins can change app controls."}</span>
        </div>
        <div className={styles.controlSaveActions}>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            placeholder="Optional change note"
            disabled={!canEdit || saving}
          />
          <button type="button" onClick={() => void save()} disabled={!canEdit || !dirty || saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
        {message ? <p className={styles.controlSuccess}>{message}</p> : null}
        {error ? <p className={styles.controlError}>{error}</p> : null}
      </section>
    </div>
  );
}
