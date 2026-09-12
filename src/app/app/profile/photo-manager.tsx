"use client";

import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./profile.module.css";
import gallery from "./photo-gallery.module.css";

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
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function buildPhotoForm(file: File) {
    const form = new FormData();
    form.append("photo", file);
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
      const form = await buildPhotoForm(file);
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

  async function makeMain(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError("");
    const response = await fetch(`/api/profile/photos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ makePrimary: true }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not make this your main photo.");
      return;
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (busyId || photos.length <= 1) return;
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
      <div className={gallery.grid}>
        {slots.map((photo, index) => photo ? (
          <article className={gallery.tile} key={photo.id}>
            <div className={gallery.image}>
              <img src={`/api/photos/${photo.id}`} alt={`Profile photo ${index + 1}`} />
              {photo.is_primary ? <span className={gallery.mainBadge}>Main</span> : null}

              <button
                type="button"
                className={gallery.change}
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

              {managing && !photo.is_primary ? (
                <button type="button" className={gallery.makeMain} onClick={() => makeMain(photo.id)} disabled={busyId === photo.id}>Make main</button>
              ) : null}

              {managing && photos.length > 1 ? (
                <button type="button" className={gallery.remove} onClick={() => remove(photo.id)} disabled={busyId === photo.id} aria-label={`Remove profile photo ${index + 1}`} title="Remove photo">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M8 10v7M12 10v7M16 10v7M6 7l1 13h10l1-13" /></svg>
                </button>
              ) : null}
            </div>
          </article>
        ) : (
          <button
            type="button"
            className={gallery.empty}
            key={`empty-${index}`}
            onClick={() => addInputRef.current?.click()}
            disabled={Boolean(busyId)}
            aria-label={`Add profile photo ${index + 1}`}
          >
            <span className={gallery.plus}>+</span>
            <strong>{busyId === "upload" ? "Uploading…" : "Add photo"}</strong>
          </button>
        ))}
      </div>

      <div className={gallery.footer}>
        <p>Your first photo is your main Discover photo. Add up to six photos.</p>
        {photos.length > 1 ? <button type="button" onClick={() => setManaging((value) => !value)}>{managing ? "Done" : "Manage photos"}</button> : null}
      </div>

      <input ref={addInputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <input ref={replaceInputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} />
      {error ? <p className={gallery.error}>{error}</p> : null}
    </div>
  );
}
