"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleCheck, ShieldCheck, X } from "lucide-react";
import styles from "./safety-menu.module.css";

type Props = {
  targetUserId: string;
  displayName: string;
  conversationId?: string | null;
  allowUnmatch?: boolean;
  returnTo?: string;
  variant?: "default" | "overlay";
};

const iconProps = { strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };

export default function SafetyMenu({ targetUserId, displayName, conversationId = null, allowUnmatch = false, returnTo, variant = "default" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"block" | "unmatch" | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [category, setCategory] = useState("safety_concern");
  const [details, setDetails] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reported, setReported] = useState(false);

  async function action(actionName: "block" | "unmatch") {
    if (loading) return;
    setLoading(true);
    setError("");
    const response = await fetch("/api/safety", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action: actionName, conversationId }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setLoading(false);
    if (!response.ok) {
      setError(data.error || "That action could not be completed.");
      return;
    }
    setOpen(false);
    setReportOpen(false);
    setReported(false);
    setConfirmAction(null);
    if (actionName === "block") {
      window.dispatchEvent(new CustomEvent("tunu:swipe-committed", { detail: { targetUserId } }));
    }
    if (returnTo) router.push(returnTo);
    else router.refresh();
  }

  async function report() {
    if (loading) return;
    setLoading(true);
    setError("");
    const response = await fetch("/api/safety", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action: "report", category, details, conversationId }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setLoading(false);
    if (!response.ok) {
      setError(data.error || "Your report could not be sent.");
      return;
    }
    setReported(true);
  }

  function finishReport() {
    setReportOpen(false);
    setReported(false);
    window.dispatchEvent(new CustomEvent("tunu:swipe-committed", { detail: { targetUserId } }));
    router.refresh();
  }

  return (
    <div className={styles.wrap}>
      <button type="button" className={`${styles.trigger} ${variant === "overlay" ? styles.overlayTrigger : ""}`} onClick={() => { setOpen((value) => !value); setConfirmAction(null); setError(""); }} aria-label={`Safety options for ${displayName}`} aria-expanded={open} title="Safety options"><ShieldCheck size={19} {...iconProps} /></button>
      {open ? (
        <div className={styles.menu}>
          {confirmAction ? (
            <div className={styles.confirm}>
              <strong>{confirmAction === "block" ? `Block ${displayName}?` : `Unmatch with ${displayName}?`}</strong>
              <p>{confirmAction === "block" ? "You will stop seeing each other on TUNU. Any active match ends immediately, and they will not be notified." : "Your match and conversation access will end. This cannot be undone from here."}</p>
              {error ? <span className={styles.error}>{error}</span> : null}
              <div>
                <button type="button" className={styles.cancel} onClick={() => setConfirmAction(null)}>Cancel</button>
                <button type="button" className={styles.danger} onClick={() => action(confirmAction)} disabled={loading}>{loading ? "Working…" : confirmAction === "block" ? "Block" : "Unmatch"}</button>
              </div>
            </div>
          ) : (
            <>
              {allowUnmatch ? <button type="button" onClick={() => setConfirmAction("unmatch")}><span>Unmatch</span><small>End this match</small></button> : null}
              <button type="button" onClick={() => { setReportOpen(true); setOpen(false); setReported(false); setError(""); }}><span>Report</span><small>Tell TUNU about a concern</small></button>
              <button type="button" className={styles.blockItem} onClick={() => setConfirmAction("block")}><span>Block</span><small>Stop seeing each other</small></button>
            </>
          )}
        </div>
      ) : null}

      {reportOpen ? (
        <div className={styles.backdrop} onMouseDown={() => setReportOpen(false)}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-label={`Report ${displayName}`} onMouseDown={(event) => event.stopPropagation()}>
            {reported ? (
              <div className={styles.reported}>
                <CircleCheck size={28} {...iconProps} />
                <h2>Report sent.</h2>
                <p>Thank you. The report is available for TUNU&apos;s safety review, and this profile will no longer appear in Meet.</p>
                {error ? <p className={styles.error}>{error}</p> : null}
                <footer>
                  <button type="button" className={styles.cancel} onClick={finishReport}>Done</button>
                  <button type="button" className={styles.danger} onClick={() => void action("block")} disabled={loading}>{loading ? "Working…" : "Block too"}</button>
                </footer>
              </div>
            ) : (
              <>
                <header><div><span>SAFETY</span><h2>Report {displayName}</h2></div><button type="button" onClick={() => setReportOpen(false)} aria-label="Close"><X size={19} {...iconProps} /></button></header>
                <label>What&apos;s the concern?
                  <select value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="safety_concern">Safety concern</option>
                    <option value="harassment">Harassment</option>
                    <option value="fake_profile">Fake or misleading profile</option>
                    <option value="spam">Spam or solicitation</option>
                    <option value="inappropriate_content">Inappropriate content</option>
                    <option value="other">Something else</option>
                  </select>
                </label>
                <label>Anything else we should know? <small>Optional</small>
                  <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1000} rows={4} placeholder="Add useful context without sharing information you don't need to." />
                </label>
                {error ? <p className={styles.error}>{error}</p> : null}
                <footer><button type="button" className={styles.cancel} onClick={() => setReportOpen(false)}>Cancel</button><button type="button" className={styles.submit} onClick={report} disabled={loading}>{loading ? "Sending…" : "Send report"}</button></footer>
              </>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
