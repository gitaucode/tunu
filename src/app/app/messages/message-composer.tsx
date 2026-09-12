"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./messages.module.css";

export default function MessageComposer({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;

    setSending(true);
    setError("");
    const response = await fetch(`/api/messages/${conversationId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setSending(false);

    if (!response.ok) {
      setError(data.error || "Message could not be sent.");
      return;
    }

    setBody("");
    router.refresh();
  }

  return (
    <form className={styles.composer} onSubmit={submit}>
      {error ? <p className={styles.composerError}>{error}</p> : null}
      <div className={styles.composerRow}>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Write a message..."
          maxLength={2000}
          rows={1}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" disabled={sending || !body.trim()}>{sending ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}
