"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import OfficialBadge from "@/components/official-badge";
import styles from "./messages.module.css";
import systemStyles from "./system-inbox.module.css";

type Conversation = {
  id: string;
  display_name: string;
  photo_id: string | null;
  last_message: string | null;
  last_message_at: number | null;
  unread_count: number;
  system?: boolean;
};

export default function ConversationList({ conversations, activeId }: { conversations: Conversation[]; activeId?: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unreadTotal = conversations.reduce((sum, item) => sum + item.unread_count, 0);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter((item) => {
      if (filter === "unread" && item.unread_count < 1) return false;
      if (!term) return true;
      return item.display_name.toLowerCase().includes(term) || (item.last_message || "").toLowerCase().includes(term);
    });
  }, [conversations, query, filter]);

  return (
    <aside className={styles.conversationPane}>
      <div className={styles.listHeader}>
        <strong>Messages</strong>
        <span>{conversations.length} conversation{conversations.length === 1 ? "" : "s"}</span>
      </div>
      <label className={styles.searchBox}>
        <Search size={17} strokeWidth={1.8} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
      </label>
      <div className={styles.messageFilters} aria-label="Message filters">
        <button type="button" className={filter === "all" ? styles.messageFilterActive : styles.messageFilter} onClick={() => setFilter("all")}>All</button>
        <button type="button" className={filter === "unread" ? styles.messageFilterActive : styles.messageFilter} onClick={() => setFilter("unread")}>Unread{unreadTotal ? <b>{unreadTotal > 9 ? "9+" : unreadTotal}</b> : null}</button>
      </div>
      <div className={styles.conversationList}>
        {filtered.length ? filtered.map((conversation) => (
          <Link
            prefetch={false}
            aria-current={conversation.id === activeId ? "page" : undefined}
            key={conversation.id}
            href={`/app/messages?conversation=${conversation.id}`}
            className={`${conversation.id === activeId ? styles.conversationActive : styles.conversation} ${conversation.system ? systemStyles.systemConversation : ""}`}
          >
            <div className={`${styles.avatar} ${conversation.system ? systemStyles.systemAvatar : ""}`}>
              {conversation.system
                ? <img src="/pwa/tunu-192.png?v=2" alt="" />
                : conversation.photo_id
                  ? <img src={`/api/photos/${conversation.photo_id}`} alt="" />
                  : conversation.display_name.charAt(0)}
            </div>
            <div className={styles.conversationCopy}>
              <div className={styles.conversationTop}>
                <strong className={conversation.system ? systemStyles.officialName : undefined}>
                  {conversation.display_name}
                  {conversation.system ? <span className={systemStyles.officialBadge} aria-label="Official TUNU account" title="Official TUNU account"><OfficialBadge size={14} /></span> : null}
                </strong>
                <span>{conversation.system ? "Official" : conversation.last_message_at ? new Date(conversation.last_message_at * 1000).toLocaleDateString([], { month: "short", day: "numeric" }) : ""}</span>
              </div>
              <div className={styles.previewLine}>
                <span>{conversation.last_message || "You matched. Say hello."}</span>
                {conversation.unread_count > 0 ? <b>{conversation.unread_count > 9 ? "9+" : conversation.unread_count}</b> : null}
              </div>
            </div>
          </Link>
        )) : <p className={styles.noSearchResults}>{query ? `No conversations match “${query}”.` : "No unread conversations."}</p>}
      </div>
    </aside>
  );
}
