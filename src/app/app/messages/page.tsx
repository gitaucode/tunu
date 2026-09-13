import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Inbox, MessageCircle } from "lucide-react";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { ArrowLeftIcon } from "@/components/directional-icons";
import SafetyMenu from "../safety-menu";
import ConversationList from "./conversation-list";
import MessageReadState from "./message-read-state";
import MessageComposer from "./message-composer";
import styles from "./messages.module.css";

type SearchParams = Promise<{ conversation?: string }>;

type ConversationRow = {
  id: string;
  last_message_at: number | null;
  other_user_id: string;
  display_name: string;
  photo_id: string | null;
  last_message: string | null;
  unread_count: number;
};

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const rows = await env.DB.prepare(`
    SELECT
      c.id,
      c.last_message_at,
      CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END AS other_user_id,
      p.display_name,
      pp.id AS photo_id,
      (
        SELECT msg.body
        FROM messages msg
        WHERE msg.conversation_id = c.id AND msg.deleted_at IS NULL
        ORDER BY msg.created_at DESC
        LIMIT 1
      ) AS last_message,
      (
        SELECT COUNT(*)
        FROM messages unread
        WHERE unread.conversation_id = c.id
          AND unread.sender_id <> ?
          AND unread.read_at IS NULL
          AND unread.deleted_at IS NULL
      ) AS unread_count
    FROM conversations c
    JOIN matches m ON m.id = c.match_id
    JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE m.unmatched_at IS NULL
      AND (m.user_a_id = ? OR m.user_b_id = ?)
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
  `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<ConversationRow>();

  const requested = (await searchParams).conversation;
  const active = requested && rows.results.some((item) => item.id === requested)
    ? requested
    : undefined;

  let activePerson: { user_id: string; display_name: string; photo_id: string | null } | null = null;
  let messages: Array<{ id: string; sender_id: string; body: string; created_at: number }> = [];

  if (active) {
    const convo = rows.results.find((item) => item.id === active);
    activePerson = convo ? { user_id: convo.other_user_id, display_name: convo.display_name, photo_id: convo.photo_id } : null;

    const messageRows = await env.DB.prepare(`
      SELECT id, sender_id, body, created_at
      FROM messages
      WHERE conversation_id = ? AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 200
    `).bind(active).all<{ id: string; sender_id: string; body: string; created_at: number }>();
    messages = messageRows.results.reverse();
  }

  const conversations = rows.results.map((item) => ({
    ...item,
    unread_count: Number(item.unread_count || 0),
  }));

  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <h1>Messages</h1>
        {conversations.length ? <span className={styles.count}>{conversations.length}</span> : null}
      </header>

      {conversations.length ? (
        <section className={`${styles.messagingShell} ${active ? styles.hasActive : ""}`}>
          <ConversationList conversations={conversations} activeId={active} />

          <div className={styles.thread}>
            {active && activePerson ? (
              <>
                <MessageReadState conversationId={active} lastMessageId={messages.at(-1)?.id} />
                <header className={styles.threadHeader}>
                  <Link href="/app/messages" className={styles.backToList} aria-label="Back to conversations"><ArrowLeftIcon size={17} /></Link>
                  <div className={styles.avatarSmall}>
                    {activePerson.photo_id ? <img src={`/api/photos/${activePerson.photo_id}`} alt="" /> : activePerson.display_name.charAt(0)}
                  </div>
                  <div><strong>{activePerson.display_name}</strong><span>Matched on TUNU</span></div>
                  <SafetyMenu
                    targetUserId={activePerson.user_id}
                    displayName={activePerson.display_name}
                    conversationId={active}
                    allowUnmatch
                    returnTo="/app/messages"
                  />
                </header>

                <div className={styles.messages}>
                  {messages.length ? messages.map((message) => (
                    <div key={message.id} className={message.sender_id === session.user.id ? styles.messageMine : styles.messageTheirs}>
                      <p>{message.body}</p>
                      <span>{new Date(message.created_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                  )) : (
                    <div className={styles.threadEmpty}>
                      <span><MessageCircle size={30} strokeWidth={1.7} aria-hidden="true" /></span>
                      <h2>You matched.</h2>
                      <p>Start with something you noticed on her profile.</p>
                    </div>
                  )}
                </div>

                <MessageComposer conversationId={active} />
              </>
            ) : <div className={styles.threadWelcome}><span aria-hidden="true"><Inbox size={30} strokeWidth={1.7} /></span><h2>A little hello.<br />A lot of possibility.</h2><p>Choose a conversation to pick up where you left off.</p></div>}
          </div>
        </section>
      ) : (
        <section className={styles.emptyState}>
          <div className={styles.emptyIcon}><Inbox size={31} strokeWidth={1.7} aria-hidden="true" /></div>
          <div>
            <h2>When you match, this is where the good part starts.</h2>
            <p>Your conversations will stay here so you can pick up where you left off.</p>
            <div className={styles.emptyActions}>
              <Link href="/app/discover" className={styles.primaryAction}>Discover women</Link>
              <Link href="/app/matches" className={styles.secondaryAction}>View matches</Link>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
