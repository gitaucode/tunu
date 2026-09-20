"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import styles from "./invite.module.css";

export default function InviteActions({
  code,
  inviteUrl,
  rewardDays,
}: {
  code: string;
  inviteUrl: string;
  rewardDays: number;
}) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);

  async function copy(value: string, type: "code" | "link") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(type);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {}
  }

  async function share() {
    const text = `Join me on TUNU. Complete your profile and we both get ${rewardDays} days of TUNU+ free.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join me on TUNU", text, url: inviteUrl });
        return;
      } catch {}
    }
    await copy(inviteUrl, "link");
  }

  return (
    <div className={styles.actions}>
      <button type="button" className={styles.primaryAction} onClick={() => void share()}>
        {copied === "link" ? <Check size={18} strokeWidth={2} aria-hidden="true" /> : <Share2 size={18} strokeWidth={1.9} aria-hidden="true" />}
        {copied === "link" ? "Invite link copied" : "Share invite"}
      </button>

      <div className={styles.linkRow}>
        <div className={styles.inviteLink}>
          <span>Invite link</span>
          <strong>{inviteUrl.replace("https://", "")}</strong>
        </div>
        <button type="button" className={styles.copyButton} onClick={() => void copy(inviteUrl, "link")} aria-label="Copy invite link">
          {copied === "link" ? <Check size={17} strokeWidth={2} aria-hidden="true" /> : <Copy size={17} strokeWidth={1.9} aria-hidden="true" />}
        </button>
      </div>

      <button type="button" className={styles.codeAction} onClick={() => void copy(code, "code")}>
        {copied === "code" ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.9} aria-hidden="true" />}
        <span>{copied === "code" ? "Code copied" : `Or copy code ${code}`}</span>
      </button>
    </div>
  );
}
