import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import MessageComposer from "./message-composer";
import styles from "./messages.module.css";

type SearchParams = Promise<{ conversation?: string }>;

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const conversations = await env.DB.prepare(`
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
      ) AS last_message
    FROM conversations c
    JOIN matches m ON m.id = c.match_id
    JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE m.unmatched_at IS NULL
      AND (m.user_a_id = ? OR m.user_b_id = ?)
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
  `).bind(session.user.id, session.user.id, session.user.id, session.user.id).all<{
    id: string;
    last_message_at: number | null;
    other_user_id: string;
    display_name: string;
    photo_id: string | null;
    last_message: string | null;
  }>();

  const requested = (await searchParams).conversation;
  const active = requested && conversations.results.some((item) => item.id === requested)
    ? requested
    : conversations.results[0]?.id;

  let activePerson: { display_name: string; photo_id: string | null } | null = null;
  let messages: Array<{ id: string; sender_id: string; body: string; created_at: number }> = [];

  if (active) {
    const convo = conversations.results.find((item) => item.id === active);
    activePerson = convo ? { display_name: convo.display_name, photo_id: convo.photo_id } : null;
    const rows = await env.DB.prepare(`
      SELECT id, sender_id, body, created_at
      FROM messages
      WHERE conversation_id = ? AND deleted_at IS NULL
      ORDER BY created_at ASC
      LIMIT 200
    `).bind(active).all<{ id: string; sender_id: string; body: string; created_at: number }>();
    messages = rows.results;
  }

  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>MESSAGES</span>
          <h1>Conversations</h1>
        </div>
        {conversations.results.length ? <span className={styles.count}>{conversations.results.length}</span> : null}
      </header>

      {conversations.results.length ? (
        <section className={styles.messagingShell}>
          <aside className={styles.conversationPane}>
            <div className={styles.listHeader}>
              <strong>Messages</strong>
              <span>{conversations.results.length} conversation{conversations.results.length === 1 ? "" : "s"}</span>
            </div>
            <div className={styles.searchBox}>⌕ <span>Search conversations</span></div>
            <div className={styles.conversationList}>
              {conversations.results.map((conversation) => (
                <Link
                  key={conversation.id}
                  href={`/app/messages?conversation=${conversation.id}`}
                  className={conversation.id === active ? styles.conversationActive : styles.conversation}
                >
                  <div className={styles.avatar}>
                    {conversation.photo_id ? <img src={`/api/photos/${conversation.photo_id}`} alt="" /> : conversation.display_name.charAt(0)}
                  </div>
                  <div className={styles.conversationCopy}>
                    <div className={styles.conversationTop}>
                      <strong>{conversation.display_name}</strong>
                      {conversation.last_message_at ? <span>{new Date(conversation.last_message_at * 1000).toLocaleDateString([], { month: "short", day: "numeric" })}</span> : null}
                    </div>
                    <span>{conversation.last_message || "You matched. Say hello."}</span>
                  </div>
                </Link>
              ))}
            </div>
          </aside>

          <div className={styles.thread}>
            {active && activePerson ? (
              <>
                <header className={styles.threadHeader}>
                  <div className={styles.avatarSmall}>
                    {activePerson.photo_id ? <img src={`/api/photos/${activePerson.photo_id}`} alt="" /> : activePerson.display_name.charAt(0)}
                  </div>
                  <div><strong>{activePerson.display_name}</strong><span>Matched on Violet</span></div>
                  <button className={styles.threadMenu} aria-label="Conversation options">•••</button>
                </header>

                <div className={styles.messages}>
                  {messages.length ? messages.map((message) => (
                    <div key={message.id} className={message.sender_id === session.user.id ? styles.messageMine : styles.messageTheirs}>
                      <p>{message.body}</p>
                      <span>{new Date(message.created_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                  )) : (
                    <div className={styles.threadEmpty}>
                      <span>✳</span>
                      <h2>You matched.</h2>
                      <p>Start with something you noticed on her profile.</p>
                    </div>
                  )}
                </div>

                <MessageComposer conversationId={active} />
              </>
            ) : null}
          </div>
        </section>
      ) : (
        <section className={styles.emptyState}>
          <div className={styles.emptyIcon}>✳</div>
          <div>
            <span className={styles.eyebrow}>NO CONVERSATIONS YET</span>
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
