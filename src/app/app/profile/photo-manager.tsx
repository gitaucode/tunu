"use client";

import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./profile.module.css";

type Visibility = "public" | "after_match" | "approval_required";
type Photo = { id: string; visibility: Visibility; is_primary: number; position: number };

const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: "Public",
  after_match: "After match",
  approval_required: "Private",
};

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
  const [uploadVisibility, setUploadVisibility] = useState<Visibility>("public");
  const [adding, setAdding] = useState(false);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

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
      const form = await buildPhotoForm(file, uploadVisibility);
      const response = await fetch("/api/profile/photos", { method: "POST", body: form });
      const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
      if (!response.ok) throw new Error(data.error || "Could not add this photo.");
      setAdding(false);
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
      const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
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
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not update this photo.");
      return;
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (busyId) return;
    setBusyId(id);
    setError("");
    const response = await fetch(`/api/profile/photos/${id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not remove this photo.");
      return;
    }
    setConfirmDelete(null);
    router.refresh();
  }

  return (
    <div className={styles.photoManager}>
      <div className={styles.photoGrid}>
        {photos.map((photo, index) => (
          <article className={styles.photoTile} key={photo.id}>
            <div className={styles.photoTileImage}>
              <img src={`/api/photos/${photo.id}`} alt={`Profile photo ${index + 1}`} />
              {photo.is_primary ? <span className={styles.primaryBadge}>Main</span> : null}
              <button
                type="button"
                onClick={() => chooseReplacement(photo.id)}
                disabled={Boolean(busyId)}
                aria-label={`Change profile photo ${index + 1}`}
                style={{
                  position: "absolute",
                  left: 10,
                  right: 10,
                  bottom: 10,
                  minHeight: 36,
                  border: "1px solid rgba(255,255,255,.6)",
                  borderRadius: 999,
                  background: "rgba(46,32,48,.82)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  padding: "8px 12px",
                  fontSize: 12,
                  fontWeight: 900,
                  backdropFilter: "blur(8px)",
                  cursor: busyId ? "wait" : "pointer",
                }}
              >
                <span aria-hidden="true">↻</span>
                {busyId === photo.id ? "Changing…" : "Change photo"}
              </button>
            </div>
            <div className={styles.photoTileControls}>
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
              {!photo.is_primary ? <button type="button" onClick={() => patch(photo.id, { makePrimary: true })} disabled={busyId === photo.id}>Make main</button> : <span>{VISIBILITY_LABELS[photo.visibility]}</span>}
              {confirmDelete === photo.id ? (
                <div className={styles.deleteConfirm}><button type="button" onClick={() => setConfirmDelete(null)}>Keep</button><button type="button" onClick={() => remove(photo.id)} disabled={busyId === photo.id}>Delete</button></div>
              ) : <button type="button" className={styles.removePhoto} onClick={() => setConfirmDelete(photo.id)} disabled={photos.length <= 1}>Remove</button>}
            </div>
          </article>
        ))}

        {photos.length < 6 ? (
          <div className={styles.addPhotoTile}>
            {adding ? (
              <div className={styles.addPhotoPanel}>
                <strong>Add another photo</strong>
                <label>Who can see it?
                  <select value={uploadVisibility} onChange={(event) => setUploadVisibility(event.target.value as Visibility)}>
                    <option value="public">Public</option>
                    <option value="after_match">After match</option>
                    <option value="approval_required">Private until approved</option>
                  </select>
                </label>
                <div><button type="button" onClick={() => setAdding(false)}>Cancel</button><button type="button" onClick={() => inputRef.current?.click()} disabled={busyId === "upload"}>{busyId === "upload" ? "Uploading…" : "Choose photo"}</button></div>
              </div>
            ) : <button type="button" className={styles.addPhotoButton} onClick={() => setAdding(true)}><span>+</span><strong>Add photo</strong><small>{photos.length}/6 photos</small></button>}
          </div>
        ) : null}
      </div>
      <input ref={inputRef} className={styles.hiddenInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <input ref={replaceInputRef} className={styles.hiddenInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} />
      {error ? <p className={styles.photoError}>{error}</p> : null}
      <p className={styles.photoHelp}>Use Change photo directly on any image to replace it without changing its privacy or position. Your main photo is the first image shown in Discover.</p>
    </div>
  );
}
