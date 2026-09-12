"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../onboarding.module.css";

async function createBlurredPreview(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  const x = (canvas.width - width) / 2;
  const y = (canvas.height - height) / 2;

  ctx.filter = "blur(20px)";
  ctx.drawImage(bitmap, x - 24, y - 24, width + 48, height + 48);
  ctx.filter = "none";
  ctx.fillStyle = "rgba(46,32,48,.12)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  bitmap.close();

  return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.68));
}

export default function PhotoForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const photo = formData.get("photo");

    setLoading(true);
    if (photo instanceof File) {
      try {
        const preview = await createBlurredPreview(photo);
        if (preview) formData.append("privatePreview", preview, "private-preview.jpg");
      } catch {
        // The server has a safe non-photo fallback if preview generation fails.
      }
    }

    const response = await fetch("/api/onboarding/photo", {
      method: "POST",
      body: formData,
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "We could not upload your photo.");
      return;
    }

    router.push("/onboarding/complete");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <label>
        Main profile photo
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
            <span><strong>After a match</strong><small>A blurred preview appears until you both like each other.</small></span>
          </label>
          <label className={styles.privacyCard}>
            <input type="radio" name="visibility" value="approval_required" />
            <span><strong>Private</strong><small>A blurred preview appears until you approve access.</small></span>
          </label>
        </div>
      </fieldset>

      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.formNav}>
        <button type="button" className={styles.secondary} onClick={() => router.push("/onboarding")}>Back</button>
        <button className={styles.primary} type="submit" disabled={loading}>{loading ? "Uploading…" : "Review profile"}</button>
      </div>
    </form>
  );
}
