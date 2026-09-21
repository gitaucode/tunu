"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import styles from "./messages.module.css";
import liveStyles from "./live-thread.module.css";
import starterStyles from "./conversation-starters.module.css";

type ServerMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: number;
  read_at?: number | null;
};

type LiveMessage = ServerMessage & {
  status?: "sending" | "sent" | "failed";
};

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10.3009 13.6949L20.102 3.89742M10.5795 14.1355L12.8019 18.5804C13.339 19.6545 13.6075 20.1916 13.9458 20.3356C14.2394 20.4606 14.575 20.4379 14.8492 20.2747C15.1651 20.0866 15.3591 19.5183 15.7472 18.3818L19.9463 6.08434C20.2845 5.09409 20.4535 4.59896 20.3378 4.27142C20.2371 3.98648 20.013 3.76234 19.7281 3.66167C19.4005 3.54595 18.9054 3.71502 17.9151 4.05315L5.61763 8.2523C4.48114 8.64037 3.91289 8.83441 3.72478 9.15032C3.56153 9.42447 3.53891 9.76007 3.66389 10.0536C3.80791 10.3919 4.34498 10.6605 5.41912 11.1975L9.86397 13.42C10.041 13.5085 10.1295 13.5527 10.2061 13.6118C10.2742 13.6643 10.3352 13.7253 10.3876 13.7933C10.4468 13.87 10.491 13.9585 10.5795 14.1355Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function LiveThread({
  conversationId,
  currentUserId,
  otherDisplayName,
  initialMessages,
  conversationStarters,
}: {
  conversationId: string;
  currentUserId: string;
  otherDisplayName: string;
  initialMessages: ServerMessage[];
  conversationStarters: string[];
}) {
  const [messages, setMessages] = useState<LiveMessage[]>(initialMessages.map((message) => ({ ...message, status: "sent" })));
  const [body, setBody] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAt = useRef(0);
  const messageIdsRef = useRef(new Set(initialMessages.map((message) => message.id)));

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, typing]);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/messages/${conversationId}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { messages?: ServerMessage[]; typing?: boolean };
        const serverMessages = Array.isArray(data.messages) ? data.messages : [];
        const previousIds = messageIdsRef.current;
        const hasNewIncoming = serverMessages.some((message) => message.sender_id !== currentUserId && !previousIds.has(message.id));
        messageIdsRef.current = new Set(serverMessages.map((message) => message.id));

        setMessages((current) => {
          const serverIds = new Set(serverMessages.map((message) => message.id));
          const pending = current.filter((message) => (message.status === "sending" || message.status === "failed") && !serverIds.has(message.id));
          return [
            ...serverMessages.map((message) => ({ ...message, status: "sent" as const })),
            ...pending,
          ];
        });
        setTyping(Boolean(data.typing));

        if (hasNewIncoming) {
          void fetch(`/api/messages/${conversationId}`, { method: "PATCH" }).catch(() => undefined);
        }
      } catch {
        // Keep the existing thread visible if a poll fails. The next poll retries.
      }
    }

    void poll();
    const interval = window.setInterval(() => void poll(), 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void poll();
    };
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [conversationId, currentUserId]);

  useEffect(() => () => {
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    void fetch(`/api/messages/${conversationId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ typing: false }),
      keepalive: true,
    }).catch(() => undefined);
  }, [conversationId]);

  async function setTypingState(active: boolean) {
    try {
      await fetch(`/api/messages/${conversationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typing: active }),
      });
    } catch {}
  }

  function handleBodyChange(value: string) {
    setBody(value);
    const hasText = Boolean(value.trim());

    if (!hasText) {
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
      void setTypingState(false);
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentAt.current > 1800) {
      lastTypingSentAt.current = now;
      void setTypingState(true);
    }

    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => void setTypingState(false), 2200);
  }

  async function sendMessage(message: LiveMessage) {
    setMessages((current) => current.map((item) => item.id === message.id ? { ...item, status: "sending" } : item));
    setError("");

    try {
      const response = await fetch(`/api/messages/${conversationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: message.body, clientMessageId: message.id }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string; createdAt?: number };
      if (!response.ok) throw new Error(data.error || "Message could not be sent.");

      setMessages((current) => current.map((item) => item.id === message.id
        ? { ...item, created_at: data.createdAt || item.created_at, status: "sent" }
        : item));
      messageIdsRef.current.add(message.id);
    } catch (sendError) {
      setMessages((current) => current.map((item) => item.id === message.id ? { ...item, status: "failed" } : item));
      setError(sendError instanceof Error ? sendError.message : "Message could not be sent.");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;

    const optimistic: LiveMessage = {
      id: crypto.randomUUID(),
      sender_id: currentUserId,
      body: text,
      created_at: Math.floor(Date.now() / 1000),
      read_at: null,
      status: "sending",
    };

    setMessages((current) => [...current, optimistic]);
    setBody("");
    void setTypingState(false);
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    void sendMessage(optimistic);
  }

  return (
    <>
      <div className={styles.messages} aria-live="polite">
        {messages.length ? messages.map((message) => {
          const mine = message.sender_id === currentUserId;
          return (
            <div key={message.id} className={mine ? styles.messageMine : styles.messageTheirs}>
              <p>{message.body}</p>
              <span className={liveStyles.messageMeta}>
                {new Date(message.created_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                {mine && message.status === "sending" ? <i> · Sending</i> : null}
                {mine && message.status === "failed" ? (
                  <button type="button" onClick={() => void sendMessage(message)}>Not sent · Retry</button>
                ) : null}
              </span>
            </div>
          );
        }) : (
          <div className={styles.threadEmpty}>
            <span aria-hidden="true">💬</span>
            <h2>You matched.</h2>
            <p>Start with something from her profile, or make one of these your own.</p>
            <div className={starterStyles.starters} aria-label="Conversation starters">
              {conversationStarters.map((starter) => (
                <button
                  type="button"
                  key={starter}
                  onClick={() => {
                    setBody(starter);
                    window.setTimeout(() => composerRef.current?.focus(), 0);
                  }}
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {typing ? (
          <div className={liveStyles.typingRow} role="status" aria-label={`${otherDisplayName} is typing`}>
            <span /><span /><span />
            <small>{otherDisplayName} is typing…</small>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <form className={styles.composer} onSubmit={submit}>
        {error ? <p className={styles.composerError}>{error}</p> : null}
        <div className={styles.composerRow}>
          <textarea
            ref={composerRef}
            value={body}
            onChange={(event) => handleBodyChange(event.target.value)}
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
          <button type="submit" className={liveStyles.sendButton} disabled={!body.trim()} aria-label="Send message">
            <SendIcon />
          </button>
        </div>
      </form>
    </>
  );
}
