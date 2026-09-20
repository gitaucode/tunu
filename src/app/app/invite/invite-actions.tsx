"use client";

import { useState } from "react";
import { Copy, Share2 } from "lucide-react";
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
    const text = `I’m on TUNU. Join with my invite and we both get ${rewardDays} days of TUNU+ free: ${inviteUrl}`;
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
      <button type="button" onClick={() => void copy(code, "code")}>
        <Copy size={17} strokeWidth={1.9} aria-hidden="true" />
        {copied === "code" ? "Code copied" : "Copy code"}
      </button>
      <button type="button" className={styles.primaryAction} onClick={() => void share()}>
        <Share2 size={17} strokeWidth={1.9} aria-hidden="true" />
        {copied === "link" ? "Link copied" : "Share invite"}
      </button>
    </div>
  );
}
