"use client";

import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./profile.module.css";
import gallery from "./photo-gallery.module.css";

type Visibility = "public" | "after_match" | "approval_required";
type Photo = { id: string; visibility: Visibility; is_primary: number; position: number };

const visibilityLabel: Record<Visibility, string> = {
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

function VisibilityIcon({ visibility }: { visibility: Visibility }) {
  if (visibility === "approval_required") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>;
  }
  if (visibility === "after_match") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 5.9a5.2 5.2 0 0 0-7.4 0L12 7.3l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 22l8.8-8.7a5.2 5.2 0 0 0 0-7.4Z"/></svg>;
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.5 12h17M12 3c2.4 2.5 3.6 5.5 3.6 9S14.4 18.5 12 21M12 3C9.6 5.5 8.4 8.5 8.4 12s1.2 6.5 3.6 9"/></svg>;
}

export default function PhotoManager({ photos }: { photos: Photo[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [addSlot, setAddSlot] = useState<number | null>(null);
  const [addVisibility, setAddVisibility] = useState<Visibility>("public");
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
      const form = await buildPhotoForm(file, addVisibility);
      const response = await fetch("/api/profile/photos", { method: "POST", body: form });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not add this photo.");
      setAddSlot(null);
      setAddVisibility("public");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this photo.");
    } finally {
      setBusyId(null);
    }
  }

  function chooseReplacement(id: string) {
    if (busyId) return;
    setActivePhotoId(null);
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
    setActivePhotoId(null);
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
    setActivePhotoId(null);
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

              {activePhotoId === photo.id ? (
                <div className={gallery.editor}>
                  <button type="button" className={gallery.editorClose} onClick={() => setActivePhotoId(null)} aria-label="Close photo settings">×</button>
                  <strong>Photo settings</strong>
                  <span>Who can see this photo?</span>
                  <div className={gallery.visibilityChoices}>
                    {(["public", "after_match", "approval_required"] as Visibility[]).map((visibility) => (
                      <button
                        type="button"
                        key={visibility}
                        className={photo.visibility === visibility ? gallery.visibilityActive : ""}
                        onClick={() => patch(photo.id, { visibility })}
                        disabled={busyId === photo.id}
                      >
                        {visibilityLabel[visibility]}
                      </button>
                    ))}
                  </div>
                  {!photo.is_primary ? <button type="button" className={gallery.editorAction} onClick={() => patch(photo.id, { makePrimary: true })}>Set as main photo</button> : null}
                  {photos.length > 1 ? <button type="button" className={gallery.editorDanger} onClick={() => remove(photo.id)}>Remove photo</button> : null}
                </div>
              ) : null}
            </div>

            <button type="button" className={gallery.status} onClick={() => setActivePhotoId(photo.id)}>
              <VisibilityIcon visibility={photo.visibility} />
              <span>{visibilityLabel[photo.visibility]}</span>
              <span aria-hidden="true" className={gallery.statusArrow}>›</span>
            </button>
          </article>
        ) : (
          <div className={gallery.empty} key={`empty-${index}`}>
            {addSlot === index ? (
              <div className={gallery.addEditor}>
                <button type="button" className={gallery.editorClose} onClick={() => setAddSlot(null)} aria-label="Cancel adding photo">×</button>
                <strong>Add photo</strong>
                <span>Who can see it?</span>
                <div className={gallery.visibilityChoices}>
                  {(["public", "after_match", "approval_required"] as Visibility[]).map((visibility) => (
                    <button
                      type="button"
                      key={visibility}
                      className={addVisibility === visibility ? gallery.visibilityActive : ""}
                      onClick={() => setAddVisibility(visibility)}
                    >
                      {visibilityLabel[visibility]}
                    </button>
                  ))}
                </div>
                <button type="button" className={gallery.chooseFile} onClick={() => inputRef.current?.click()} disabled={busyId === "upload"}>{busyId === "upload" ? "Uploading…" : "Choose photo"}</button>
              </div>
            ) : (
              <button type="button" className={gallery.emptyTrigger} onClick={() => setAddSlot(index)} disabled={Boolean(busyId)} aria-label={`Add profile photo ${index + 1}`}>
                <span className={gallery.plus}>+</span>
                <strong>Add photo</strong>
              </button>
            )}
          </div>
        ))}
      </div>

      <input ref={inputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <input ref={replaceInputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} />
      {error ? <p className={gallery.error}>{error}</p> : null}
      <p className={gallery.help}>Your first photo is your main Discover photo. Add up to six photos.</p>
    </div>
  );
}
