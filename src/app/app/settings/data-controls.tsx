"use client";

import { Download, Images, Trash2 } from "lucide-react";
import { useState } from "react";
import styles from "./settings.module.css";

export default function DataControls() {
  const [deletingPhotos, setDeletingPhotos] = useState(false);
  const [photoConfirm, setPhotoConfirm] = useState(false);
  const [accountConfirm, setAccountConfirm] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [error, setError] = useState("");

  function downloadData() {
    window.location.assign("/api/account/export");
  }

  async function deletePhotos() {
    if (deletingPhotos) return;
    if (!photoConfirm) {
      setPhotoConfirm(true);
      setError("");
      return;
    }

    setDeletingPhotos(true);
    setError("");
    try {
      const response = await fetch("/api/account/photos", { method: "DELETE" });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not delete your photos.");
        return;
      }
      window.location.assign("/onboarding/photos");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setDeletingPhotos(false);
    }
  }

  async function deleteAccount() {
    if (deletingAccount || accountConfirm.trim().toUpperCase() !== "DELETE") return;
    setDeletingAccount(true);
    setError("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: accountConfirm }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not delete your account.");
        return;
      }

      try {
        window.localStorage.removeItem("tunu:pwa-installed");
        window.localStorage.removeItem("tunu:pwa-install-dismissed-at");
      } catch {}
      window.location.replace("/");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className={styles.dataControls}>
      <div className={styles.dataAction}>
        <span className={styles.dataIcon}><Download size={19} strokeWidth={1.9} /></span>
        <div>
          <strong>Download my data</strong>
          <small>Get a JSON copy of your profile, preferences, activity, messages and TUNU account data. Passwords and provider tokens are never included.</small>
        </div>
        <button type="button" className={styles.dataButton} onClick={downloadData}>Download</button>
      </div>

      <div className={styles.dataAction}>
        <span className={styles.dataIcon}><Images size={19} strokeWidth={1.9} /></span>
        <div>
          <strong>Delete all profile photos</strong>
          <small>This removes the stored photo files and hides your profile until you add the required photos again.</small>
        </div>
        <button
          type="button"
          className={photoConfirm ? styles.dangerButton : styles.dataButton}
          onClick={() => void deletePhotos()}
          disabled={deletingPhotos}
        >
          {deletingPhotos ? "Deleting…" : photoConfirm ? "Confirm delete" : "Delete photos"}
        </button>
      </div>
      {photoConfirm && !deletingPhotos ? (
        <button type="button" className={styles.cancelConfirm} onClick={() => setPhotoConfirm(false)}>Cancel photo deletion</button>
      ) : null}

      <div className={styles.accountDeletion}>
        <div className={styles.dataAction}>
          <span className={[styles.dataIcon, styles.dangerIcon].join(" ")}><Trash2 size={19} strokeWidth={1.9} /></span>
          <div>
            <strong>Delete my TUNU account</strong>
            <small>Permanently removes your account, profile, photos, matches, messages, reports, referrals and other data tied to your account. This cannot be undone.</small>
          </div>
        </div>
        <label className={styles.deleteConfirmLabel}>
          <span>Type DELETE to confirm</span>
          <input
            value={accountConfirm}
            onChange={(event) => setAccountConfirm(event.target.value)}
            placeholder="DELETE"
            autoComplete="off"
          />
        </label>
        <button
          type="button"
          className={styles.deleteAccountButton}
          onClick={() => void deleteAccount()}
          disabled={deletingAccount || accountConfirm.trim().toUpperCase() !== "DELETE"}
        >
          {deletingAccount ? "Deleting account…" : "Delete account permanently"}
        </button>
      </div>

      {error ? <p className={styles.formError}>{error}</p> : null}
    </div>
  );
}
