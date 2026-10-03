import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { conversationRows, messageRows } from "@/lib/services/messaging";
import { buildConversationStarters } from "@/lib/conversation-starters";
import { ArrowLeftIcon } from "@/components/directional-icons";
import OfficialBadge from "@/components/official-badge";
import SafetyMenu from "../safety-menu";
import ConversationList from "./conversation-list";
import MessageReadState from "./message-read-state";
import LiveThread from "./live-thread";
import styles from "./messages.module.css";
import systemStyles from "./system-inbox.module.css";

type SearchParams = Promise<{ conversation?: string }>;

const TUNU_TEAM_CONVERSATION_ID = "tunu-team";

type MessageRow = {
  id: string;
  sender_id: string;
  body: string;
  created_at: number;
  read_at: number | null;
};

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const rows = { results: (await conversationRows(env, session.user.id)).map(row => ({ ...row, other_user_id: row.recipient_id })) };

  const requested = (await searchParams).conversation;
  const active = requested === TUNU_TEAM_CONVERSATION_ID
    ? TUNU_TEAM_CONVERSATION_ID
    : requested && rows.results.some((item) => item.id === requested)
      ? requested
      : undefined;

  let activePerson: { user_id: string; display_name: string; photo_id: string | null; interest_label: string | null; prompt_answer: string | null } | null = null;
  let messages: MessageRow[] = [];

  if (active && active !== TUNU_TEAM_CONVERSATION_ID) {
    const convo = rows.results.find((item) => item.id === active);
    activePerson = convo ? {
      user_id: convo.other_user_id,
      display_name: convo.display_name,
      photo_id: convo.photo_id,
      interest_label: convo.interest_label,
      prompt_answer: convo.prompt_answer,
    } : null;

    messages = await messageRows(env, session.user.id, active);
  }

  const conversations = [
    {
      id: TUNU_TEAM_CONVERSATION_ID,
      display_name: "TUNU Team",
      photo_id: null,
      last_message: "Welcome to TUNU. Start here.",
      last_message_at: null,
      unread_count: 0,
      system: true,
    },
    ...rows.results.map((item) => ({
      ...item,
      unread_count: Number(item.unread_count || 0),
      system: false,
    })),
  ];

  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <h1>Messages</h1>
        <span className={styles.count}>{conversations.length}</span>
      </header>

      <section className={`${styles.messagingShell} ${active ? styles.hasActive : ""}`}>
        <ConversationList conversations={conversations} activeId={active} />

        <div className={styles.thread}>
          {active === TUNU_TEAM_CONVERSATION_ID ? (
            <>
              <header className={styles.threadHeader}>
                <Link href="/app/messages" className={styles.backToList} aria-label="Back to conversations"><ArrowLeftIcon size={17} /></Link>
                <div className={`${styles.avatarSmall} ${systemStyles.systemAvatar}`}>
                  <img src="/pwa/tunu-192.png?v=2" alt="" />
                </div>
                <div className={systemStyles.threadIdentity}>
                  <strong className={systemStyles.officialName}>TUNU Team <span className={systemStyles.officialBadge} aria-label="Official TUNU account" title="Official TUNU account"><OfficialBadge size={15} /></span></strong>
                  <span>Official TUNU account</span>
                </div>
              </header>

              <div className={`${styles.messages} ${systemStyles.systemMessages}`}>
                <article className={systemStyles.systemMessageCard}>
                  <div className={systemStyles.systemMessageLabel}><OfficialBadge size={15} /> Official TUNU message</div>
                  <h2>Welcome to TUNU.</h2>
                  <p>This is your official TUNU inbox. We’ll use this thread to share useful tips, safety reminders and important updates as you use the app.</p>
                  <div className={systemStyles.systemActions}>
                    <Link href="/app/profile" className={systemStyles.systemAction}><strong>Build your profile</strong><span>Make sure your profile feels like you.</span></Link>
                    <Link href="/app/meet" className={systemStyles.systemAction}><strong>Start discovering</strong><span>See who’s waiting to meet someone like you.</span></Link>
                    <Link href="/app/settings" className={systemStyles.systemAction}><strong>Your settings</strong><span>Manage your account and preferences.</span></Link>
                  </div>
                </article>
              </div>

              <div className={systemStyles.systemReplyNotice}>Official TUNU updates · Replies aren’t available in this thread.</div>
            </>
          ) : active && activePerson ? (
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

              <LiveThread
                conversationId={active}
                currentUserId={session.user.id}
                otherDisplayName={activePerson.display_name}
                initialMessages={messages}
                conversationStarters={buildConversationStarters({
                  interestLabel: activePerson.interest_label,
                  promptAnswer: activePerson.prompt_answer,
                })}
              />
            </>
          ) : <div className={styles.threadWelcome}><span aria-hidden="true"><Inbox size={30} strokeWidth={1.7} /></span><h2>A little hello.<br />A lot of possibility.</h2><p>Choose a conversation to pick up where you left off.</p></div>}
        </div>
      </section>
    </main>
  );
}
