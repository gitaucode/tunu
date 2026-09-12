"use client";

import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./profile.module.css";

type Visibility = "public" | "after_match" | "approval_required";
type Photo = { id: string; visibility: Visibility; is_primary: number; position: number };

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

export default function PhotoManager({ photos }: { photos: Photo[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function buildPhotoForm(file: File, visibility?: Visibility) {
    const form = new FormData();
    form.append("photo", file);
    if (visibility) form.append("visibility", visibility);
    try {
      const preview = await createBlurredPreview(file);
      if (preview) form.append("privatePreview", preview, "private-preview.jpg");
    } catch {
      // Server falls back to a safe non-photo private preview.
    }
    return form;
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setBusyId("upload");
    setError("");
    try {
      const form = await buildPhotoForm(file, "public");
      const response = await fetch("/api/profile/photos", { method: "POST", body: form });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not add this photo.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this photo.");
    } finally {
      setBusyId(null);
    }
  }

  function chooseReplacement(id: string) {
    if (busyId) return;
    setReplaceId(id);
    replaceInputRef.current?.click();
  }

  async function replace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const id = replaceId;
    setReplaceId(null);
    if (!file || !id) return;

    setBusyId(id);
    setError("");
    try {
      const form = await buildPhotoForm(file);
      const response = await fetch(`/api/profile/photos/${id}`, { method: "PUT", body: form });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not replace this photo.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not replace this photo.");
    } finally {
      setBusyId(null);
    }
  }

  async function patch(id: string, payload: Record<string, unknown>) {
    if (busyId) return;
    setBusyId(id);
    setError("");
    const response = await fetch(`/api/profile/photos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not update this photo.");
      return;
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (busyId) return;
    if (!window.confirm("Remove this photo from your profile?")) return;

    setBusyId(id);
    setError("");
    const response = await fetch(`/api/profile/photos/${id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not remove this photo.");
      return;
    }
    router.refresh();
  }

  const slots = Array.from({ length: 6 }, (_, index) => photos[index] || null);

  return (
    <div className={styles.photoManager}>
      <div className={styles.photoGrid}>
        {slots.map((photo, index) => photo ? (
          <article className={styles.photoTile} key={photo.id}>
            <div className={styles.photoTileImage}>
              <img src={`/api/photos/${photo.id}`} alt={`Profile photo ${index + 1}`} />
              {photo.is_primary ? <span className={styles.primaryBadge}>Main</span> : null}
              <button
                type="button"
                className={styles.changePhotoIcon}
                onClick={() => chooseReplacement(photo.id)}
                disabled={Boolean(busyId)}
                aria-label={`Change profile photo ${index + 1}`}
                title="Change photo"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M8.5 7 10 5h4l1.5 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2.5Z" />
                  <circle cx="12" cy="13" r="3.25" />
                </svg>
              </button>
            </div>

            <div className={styles.photoCompactBar}>
              <select
                value={photo.visibility}
                aria-label={`Privacy for photo ${index + 1}`}
                disabled={busyId === photo.id}
                onChange={(event) => patch(photo.id, { visibility: event.target.value })}
              >
                <option value="public">Public</option>
                <option value="after_match">After match</option>
                <option value="approval_required">Private</option>
              </select>

              <details className={styles.photoMenu}>
                <summary aria-label={`Actions for photo ${index + 1}`}>•••</summary>
                <div>
                  {!photo.is_primary ? (
                    <button type="button" onClick={() => patch(photo.id, { makePrimary: true })} disabled={busyId === photo.id}>Make main</button>
                  ) : null}
                  <button type="button" onClick={() => chooseReplacement(photo.id)} disabled={Boolean(busyId)}>Change photo</button>
                  <button type="button" className={styles.photoMenuDanger} onClick={() => remove(photo.id)} disabled={photos.length <= 1 || busyId === photo.id}>Remove photo</button>
                </div>
              </details>
            </div>
          </article>
        ) : (
          <button
            type="button"
            className={styles.emptyPhotoSlot}
            key={`empty-${index}`}
            onClick={() => inputRef.current?.click()}
            disabled={Boolean(busyId)}
            aria-label={`Add profile photo ${index + 1}`}
          >
            <span className={styles.emptyPhotoPlus}>+</span>
            <strong>{busyId === "upload" ? "Uploading…" : "Add photo"}</strong>
            <small>Photo {index + 1}</small>
          </button>
        ))}
      </div>

      <input ref={inputRef} className={styles.hiddenInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <input ref={replaceInputRef} className={styles.hiddenInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} />
      {error ? <p className={styles.photoError}>{error}</p> : null}
      <p className={styles.photoHelp}>Your first photo is your main Discover photo. Add up to six photos and set privacy individually.</p>
    </div>
  );
}
