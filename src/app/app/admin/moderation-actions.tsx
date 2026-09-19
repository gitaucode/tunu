"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./admin.module.css";

export function ReportAction({ reportId, currentStatus }: { reportId: string; currentStatus: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (saving || status === currentStatus) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "report_status", reportId, status, notes }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not update report.");
        return;
      }
      setNotes("");
      router.refresh();
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.actionBox}>
      <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={saving}>
        <option value="open">Open</option>
        <option value="reviewing">Reviewing</option>
        <option value="resolved">Resolved</option>
        <option value="dismissed">Dismissed</option>
      </select>
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional note" maxLength={500} />
      <button type="button" onClick={() => void save()} disabled={saving || status === currentStatus}>
        {saving ? "Saving…" : "Update"}
      </button>
      {error ? <span className={styles.inlineError}>{error}</span> : null}
    </div>
  );
}

export function UserStatusAction({
  userId,
  currentStatus,
  canManage,
}: {
  userId: string;
  currentStatus: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!canManage) return <span className={styles.readOnly}>Admin required to change status</span>;

  async function save() {
    if (saving || status === currentStatus) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "user_status", targetUserId: userId, status, notes }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not update account.");
        return;
      }
      setNotes("");
      router.refresh();
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.actionBox}>
      <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={saving}>
        <option value="active">Active</option>
        <option value="paused" disabled>Paused</option>
        <option value="under_review">Under review</option>
        <option value="suspended">Suspended</option>
        <option value="banned">Banned</option>
      </select>
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Reason / note" maxLength={500} />
      <button type="button" onClick={() => void save()} disabled={saving || status === currentStatus}>
        {saving ? "Saving…" : "Apply"}
      </button>
      {error ? <span className={styles.inlineError}>{error}</span> : null}
    </div>
  );
}


export function EmailTestButton({ configured }: { configured: boolean }) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  async function sendTest() {
    if (sending || !configured) return;
    setSending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/email-test", { method: "POST" });
      const data = await response.json().catch(() => ({})) as { error?: string };
      setMessage(response.ok ? "Test email sent." : data.error || "Test failed.");
    } catch {
      setMessage("Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <span className={styles.emailTest}>
      <button type="button" onClick={() => void sendTest()} disabled={!configured || sending}>
        {sending ? "Sending…" : "Send test email"}
      </button>
      {message ? <small>{message}</small> : null}
    </span>
  );
}
