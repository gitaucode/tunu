"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { prepareProfilePhoto } from "@/lib/client-image";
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

type PhotoItem = { file: File; url: string };

export default function PhotoForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [targetSlot, setTargetSlot] = useState<number | null>(null);
  const [visibility, setVisibility] = useState("public");
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");

  const canContinue = photos.length >= 2 && !loading && !preparing;
  const countText = useMemo(() => photos.length >= 4 ? `${photos.length} photos added. Looking good.` : `${photos.length}/6 added. Add at least 2 to continue.`, [photos.length]);

  function pickSlot(index: number) {
    if (preparing || loading) return;
    setTargetSlot(index);
    inputRef.current?.click();
  }

  function removePhoto(index: number) {
    if (preparing || loading) return;
    setPhotos((current) => {
      const selected = current[index];
      if (!selected) return current;
      URL.revokeObjectURL(selected.url);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
    setTargetSlot(null);
    setError("");
  }

  async function onChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || targetSlot === null) return;
    if (!(["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError("Use a JPG, PNG or WebP photo.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Each photo must be under 8 MB.");
      return;
    }

    setPreparing(true);
    setError("");
    try {
      const safeFile = await prepareProfilePhoto(file);
      const item = { file: safeFile, url: URL.createObjectURL(safeFile) };
      setPhotos((current) => {
        const next = [...current];
        if (targetSlot < next.length) {
          URL.revokeObjectURL(next[targetSlot].url);
          next[targetSlot] = item;
        } else if (next.length < 6) {
          next.push(item);
        }
        return next;
      });
    } catch {
      setError("We could not prepare that photo. Try another image.");
    } finally {
      setPreparing(false);
    }
  }

  async function submit() {
    if (!canContinue) return;
    setLoading(true);
    setError("");
    const form = new FormData();
    form.set("visibility", visibility);
    for (let index = 0; index < photos.length; index += 1) {
      const item = photos[index];
      form.append("photos", item.file, item.file.name);
      try {
        const preview = await createBlurredPreview(item.file);
        if (preview) form.append("privatePreviews", preview, `private-preview-${index}.jpg`);
      } catch {
        // Server creates a safe fallback preview when needed.
      }
    }

    try {
      const response = await fetch("/api/onboarding/photo", { method: "POST", body: form });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        if (response.status === 409) {
          router.push("/app/meet");
          router.refresh();
          return;
        }
        setError(data.error || "We could not upload your photos.");
        return;
      }
      router.push("/onboarding?continue=1");
      router.refresh();
    } catch {
      setError("We couldn’t confirm your photos were saved. Check your connection, then reopen TUNU or try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className={styles.photoHeader}>
        <button type="button" className={styles.iconBack} onClick={() => router.push("/onboarding?basics=1")} aria-label="Edit basic details">←</button>
        <div className={styles.progressTrack}><span style={{ width: "20%" }} /></div>
        <div />
        <h1>Add your recent pics</h1>
        <p>Upload 2 photos to start. Add 4 or more to make your profile stand out.</p>
      </header>

      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onChoose} />

      <div className={styles.photoGrid}>
        {[0,1,2,3,4,5].map((index) => (
          <div className={styles.photoSlotWrap} key={index}>
            <button type="button" className={styles.photoSlot} onClick={() => pickSlot(index)} disabled={preparing || loading} aria-label={photos[index] ? `Replace photo ${index + 1}` : `Add photo ${index + 1}`}>
              {photos[index] ? <img src={photos[index].url} alt="" /> : null}
              <span className={styles.photoPlus}>{photos[index] ? "↻" : "+"}</span>
            </button>
            {photos[index] ? (
              <button
                type="button"
                className={styles.photoRemove}
                onClick={() => removePhoto(index)}
                disabled={preparing || loading}
                aria-label={`Remove photo ${index + 1}`}
                title="Remove photo"
              >
                <X size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ))}
      </div>

      <p className={styles.photoCount}>{preparing ? "Preparing photo…" : countText}</p>

      <section className={styles.photoPrivacy}>
        <h2>Who can see your photos?</h2>
        <div className={styles.privacyOptions}>
          <label className={styles.privacyCard}><input type="radio" name="visibility" value="public" checked={visibility === "public"} onChange={(e) => setVisibility(e.target.value)} /><span><strong>Public</strong><small>Visible normally on your profile.</small></span></label>
          <label className={styles.privacyCard}><input type="radio" name="visibility" value="after_match" checked={visibility === "after_match"} onChange={(e) => setVisibility(e.target.value)} /><span><strong>After a match</strong><small>Blurred until you both like each other.</small></span></label>
          <label className={styles.privacyCard}><input type="radio" name="visibility" value="approval_required" checked={visibility === "approval_required"} onChange={(e) => setVisibility(e.target.value)} /><span><strong>Private</strong><small>Blurred until you approve access.</small></span></label>
        </div>
      </section>

      {error ? <p className={styles.flowError}>{error}</p> : null}

      <div className={styles.photoActions}>
        <button type="button" onClick={submit} disabled={!canContinue}>{preparing ? "Preparing…" : loading ? "Uploading…" : "Continue"}</button>
      </div>
    </>
  );
}
