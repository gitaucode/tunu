"use client";

import {
  ChangeEvent,
  DragEvent as ReactDragEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { Camera, Plus, X } from "lucide-react";
import { prepareProfilePhoto } from "@/lib/client-image";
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

const iconProps = { strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };
const ALLOWED_UPLOAD_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_UPLOAD_SIZE = 8 * 1024 * 1024;
const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_TOLERANCE = 24;

function normalizeOrder(photos: Photo[]) {
  return photos.map((photo, index) => ({
    ...photo,
    position: index,
    is_primary: index === 0 ? 1 : 0,
  }));
}

export default function PhotoManager({ photos }: { photos: Photo[] }) {
  const router = useRouter();
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const orderRef = useRef<Photo[]>(normalizeOrder(photos));
  const dragStartOrderRef = useRef<Photo[]>(normalizeOrder(photos));
  const lastTargetRef = useRef<string | null>(null);
  const dropCommittedRef = useRef(false);
  const touchDragIdRef = useRef<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [orderedPhotos, setOrderedPhotos] = useState<Photo[]>(normalizeOrder(photos));
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const next = normalizeOrder(photos);
    setOrderedPhotos(next);
    orderRef.current = next;
  }, [photos]);

  useEffect(() => () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  }, []);

  function cancelLongPress() {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
    longPressStartRef.current = null;
  }

  async function buildPhotoForm(file: File) {
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) throw new Error("Use a JPG, PNG or WebP photo.");
    if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE) throw new Error("Profile photos must be under 8 MB.");

    const safeFile = await prepareProfilePhoto(file);
    const form = new FormData();
    form.append("photo", safeFile, safeFile.name);
    try {
      const preview = await createBlurredPreview(safeFile);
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

  function requestRemove(id: string) {
    if (busyId || orderedPhotos.length <= 1) return;
    setPendingDeleteId(id);
  }

  async function confirmRemove() {
    const id = pendingDeleteId;
    if (!id || busyId || orderedPhotos.length <= 1) return;

    setBusyId(id);
    setError("");
    const response = await fetch(`/api/profile/photos/${id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setBusyId(null);
    if (!response.ok) {
      setError(data.error || "Could not remove this photo.");
      return;
    }
    setPendingDeleteId(null);
    router.refresh();
  }

  function reorderPhotos(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    setOrderedPhotos((current) => {
      const sourceIndex = current.findIndex((photo) => photo.id === sourceId);
      const targetIndex = current.findIndex((photo) => photo.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;

      const next = [...current];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      const normalized = normalizeOrder(next);
      orderRef.current = normalized;
      return normalized;
    });
  }

  async function persistOrder() {
    const next = orderRef.current;
    if (next.length < 2) return;

    setBusyId("reorder");
    setError("");
    const response = await fetch("/api/profile/photos/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photoIds: next.map((photo) => photo.id) }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setBusyId(null);

    if (!response.ok) {
      const fallback = normalizeOrder(photos);
      orderRef.current = fallback;
      setOrderedPhotos(fallback);
      setError(data.error || "Could not save your photo order.");
      return;
    }

    router.refresh();
  }

  function handleDragStart(event: ReactDragEvent<HTMLElement>, id: string) {
    if (!managing || busyId || orderedPhotos.length < 2) {
      event.preventDefault();
      return;
    }
    dragStartOrderRef.current = orderRef.current;
    lastTargetRef.current = null;
    dropCommittedRef.current = false;
    setDraggingId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  }

  function handleDragEnter(event: ReactDragEvent<HTMLElement>, targetId: string) {
    event.preventDefault();
    if (!draggingId || draggingId === targetId || lastTargetRef.current === targetId) return;
    lastTargetRef.current = targetId;
    setDragOverId(targetId);
    reorderPhotos(draggingId, targetId);
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();
    if (!draggingId) return;
    dropCommittedRef.current = true;
    setDraggingId(null);
    setDragOverId(null);
    lastTargetRef.current = null;
    void persistOrder();
  }

  function handleDragEnd() {
    if (!dropCommittedRef.current) {
      orderRef.current = dragStartOrderRef.current;
      setOrderedPhotos(dragStartOrderRef.current);
    }
    setDraggingId(null);
    setDragOverId(null);
    lastTargetRef.current = null;
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>, id: string) {
    if (event.pointerType === "mouse" || busyId) return;
    if ((event.target as HTMLElement).closest("button")) return;

    if (!managing) {
      if (orderedPhotos.length <= 1) return;
      cancelLongPress();
      longPressStartRef.current = { id, x: event.clientX, y: event.clientY };
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
      longPressTimerRef.current = setTimeout(() => {
        const active = longPressStartRef.current;
        if (!active || active.id !== id) return;
        longPressTimerRef.current = null;
        longPressStartRef.current = null;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(18);
        requestRemove(id);
      }, LONG_PRESS_MS);
      return;
    }

    if (orderedPhotos.length < 2) return;
    event.preventDefault();
    cancelLongPress();
    dragStartOrderRef.current = orderRef.current;
    touchDragIdRef.current = id;
    lastTargetRef.current = null;
    setDraggingId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const pressStart = longPressStartRef.current;
    if (pressStart && longPressTimerRef.current) {
      const dx = event.clientX - pressStart.x;
      const dy = event.clientY - pressStart.y;
      if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_TOLERANCE) cancelLongPress();
      return;
    }

    const sourceId = touchDragIdRef.current;
    if (!sourceId) return;
    event.preventDefault();

    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-photo-id]");
    const targetId = target?.dataset.photoId;
    if (!targetId || targetId === sourceId || lastTargetRef.current === targetId) return;

    lastTargetRef.current = targetId;
    setDragOverId(targetId);
    reorderPhotos(sourceId, targetId);
  }

  function handlePointerUp() {
    cancelLongPress();
    if (!touchDragIdRef.current) return;
    touchDragIdRef.current = null;
    setDraggingId(null);
    setDragOverId(null);
    lastTargetRef.current = null;
    void persistOrder();
  }

  function handlePointerCancel() {
    cancelLongPress();
    if (!touchDragIdRef.current) return;
    touchDragIdRef.current = null;
    orderRef.current = dragStartOrderRef.current;
    setOrderedPhotos(dragStartOrderRef.current);
    setDraggingId(null);
    setDragOverId(null);
    lastTargetRef.current = null;
  }

  const slots = Array.from({ length: 6 }, (_, index) => orderedPhotos[index] || null);

  return (
    <div className={styles.photoManager}>
      <div className={gallery.grid}>
        {slots.map((photo, index) => photo ? (
          <article
            className={`${gallery.tile} ${draggingId === photo.id ? gallery.dragging : ""} ${dragOverId === photo.id ? gallery.dropTarget : ""}`}
            key={photo.id}
            data-photo-id={photo.id}
            data-managing={managing ? "true" : "false"}
            draggable={managing && orderedPhotos.length > 1 && !busyId}
            onDragStart={(event) => handleDragStart(event, photo.id)}
            onDragEnter={(event) => handleDragEnter(event, photo.id)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            onDragEnd={handleDragEnd}
            onPointerDown={(event) => handlePointerDown(event, photo.id)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onContextMenu={(event) => {
              event.preventDefault();
              if (!managing) requestRemove(photo.id);
            }}
            title={orderedPhotos.length > 1 ? (managing ? "Drag to rearrange" : "Remove or change photo") : "Change photo"}
          >
            <div className={gallery.image}>
              <img src={`/api/photos/${photo.id}`} alt={`Profile photo ${index + 1}`} draggable={false} />
              {photo.is_primary ? <span className={gallery.mainBadge}>Main</span> : null}

              <button
                type="button"
                className={gallery.change}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => chooseReplacement(photo.id)}
                disabled={Boolean(busyId)}
                aria-label={`Change profile photo ${index + 1}`}
                title="Change photo"
              >
                <Camera size={17} {...iconProps} />
              </button>

              {orderedPhotos.length > 1 ? (
                <button
                  type="button"
                  className={gallery.remove}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => requestRemove(photo.id)}
                  disabled={busyId === photo.id}
                  aria-label={`Remove profile photo ${index + 1}`}
                  title="Remove photo"
                >
                  <X size={16} {...iconProps} />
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
            <span className={gallery.plus}><Plus size={18} {...iconProps} /></span>
            <strong>{busyId === "upload" ? "Preparing…" : "Add photo"}</strong>
          </button>
        ))}
      </div>

      <div className={gallery.footer}>
        <p>{orderedPhotos.length > 1 ? (managing ? "Drag photos into the order you want. The first photo becomes your main Discover photo." : "Use × to remove a photo. Reorder to choose which photo appears first.") : "Your first photo is your main Discover photo. Add up to six photos."}</p>
        {orderedPhotos.length > 1 ? <button type="button" onClick={() => setManaging((value) => !value)}>{managing ? "Done" : "Reorder"}</button> : null}
      </div>

      {pendingDeleteId ? (
        <div className={gallery.confirmBackdrop} role="presentation" onMouseDown={() => !busyId && setPendingDeleteId(null)}>
          <section className={gallery.confirmDialog} role="dialog" aria-modal="true" aria-labelledby="remove-photo-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className={gallery.confirmClose} onClick={() => setPendingDeleteId(null)} disabled={Boolean(busyId)} aria-label="Close remove photo dialog"><X size={18} {...iconProps} /></button>
            <div className={gallery.confirmPreview}><img src={`/api/photos/${pendingDeleteId}`} alt="Photo selected for removal" /></div>
            <span className={gallery.confirmKicker}>REMOVE PHOTO</span>
            <h3 id="remove-photo-title">Remove this photo?</h3>
            <p>It will disappear from your TUNU profile. Your remaining photos will stay in their current order.</p>
            <div className={gallery.confirmActions}>
              <button type="button" className={gallery.confirmKeep} onClick={() => setPendingDeleteId(null)} disabled={Boolean(busyId)}>Keep photo</button>
              <button type="button" className={gallery.confirmRemove} onClick={confirmRemove} disabled={Boolean(busyId)}>{busyId === pendingDeleteId ? "Removing…" : "Remove"}</button>
            </div>
          </section>
        </div>
      ) : null}

      <input ref={addInputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <input ref={replaceInputRef} className={gallery.hidden} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} />
      {error ? <p className={gallery.error}>{error}</p> : null}
    </div>
  );
}