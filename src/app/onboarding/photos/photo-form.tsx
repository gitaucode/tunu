"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../onboarding.module.css";

export default function PhotoForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);

    setLoading(true);
    const response = await fetch("/api/onboarding/photo", {
      method: "POST",
      body: formData,
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "We could not upload your photo.");
      return;
    }

    router.push("/app/discover");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <label>
        Profile photo
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          onChange={(event) => setFileName(event.target.files?.[0]?.name || "")}
        />
        <small>{fileName || "JPG, PNG or WebP. Maximum 8 MB."}</small>
      </label>

      <fieldset className={styles.fieldset}>
        <legend>Who can see this photo?</legend>
        <div className={styles.privacyOptions}>
          <label className={styles.privacyCard}>
            <input type="radio" name="visibility" value="public" defaultChecked />
            <span><strong>Public</strong><small>Visible normally on your Violet profile.</small></span>
          </label>
          <label className={styles.privacyCard}>
            <input type="radio" name="visibility" value="after_match" />
            <span><strong>After a match</strong><small>Hidden in Discover and revealed after you both like each other.</small></span>
          </label>
          <label className={styles.privacyCard}>
            <input type="radio" name="visibility" value="approval_required" />
            <span><strong>Private</strong><small>You choose which matched women can see it.</small></span>
          </label>
        </div>
      </fieldset>

      <div className={styles.notice}>
        Private photos are stored in Violet&apos;s private R2 bucket. Other members receive a private-photo placeholder unless access is allowed.
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      <button className={styles.primary} type="submit" disabled={loading}>{loading ? "Uploading…" : "Finish profile"}</button>
    </form>
  );
}
