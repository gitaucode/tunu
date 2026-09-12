"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "./messages.module.css";

type Conversation = {
  id: string;
  display_name: string;
  photo_id: string | null;
  last_message: string | null;
  last_message_at: number | null;
  unread_count: number;
};

export default function ConversationList({ conversations, activeId }: { conversations: Conversation[]; activeId?: string }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((item) =>
      item.display_name.toLowerCase().includes(term) || (item.last_message || "").toLowerCase().includes(term),
    );
  }, [conversations, query]);

  return (
    <aside className={styles.conversationPane}>
      <div className={styles.listHeader}>
        <strong>Messages</strong>
        <span>{conversations.length} conversation{conversations.length === 1 ? "" : "s"}</span>
      </div>
      <label className={styles.searchBox}>
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
      </label>
      <div className={styles.conversationList}>
        {filtered.length ? filtered.map((conversation) => (
          <Link
            prefetch={false}
            aria-current={conversation.id === activeId ? "page" : undefined}
            key={conversation.id}
            href={`/app/messages?conversation=${conversation.id}`}
            className={conversation.id === activeId ? styles.conversationActive : styles.conversation}
          >
            <div className={styles.avatar}>
              {conversation.photo_id ? <img src={`/api/photos/${conversation.photo_id}`} alt="" /> : conversation.display_name.charAt(0)}
            </div>
            <div className={styles.conversationCopy}>
              <div className={styles.conversationTop}>
                <strong>{conversation.display_name}</strong>
                <span>{conversation.last_message_at ? new Date(conversation.last_message_at * 1000).toLocaleDateString([], { month: "short", day: "numeric" }) : ""}</span>
              </div>
              <div className={styles.previewLine}>
                <span>{conversation.last_message || "You matched. Say hello."}</span>
                {conversation.unread_count > 0 ? <b>{conversation.unread_count > 9 ? "9+" : conversation.unread_count}</b> : null}
              </div>
            </div>
          </Link>
        )) : <p className={styles.noSearchResults}>No conversations match “{query}”.</p>}
      </div>
    </aside>
  );
}
