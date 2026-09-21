"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PROFILE_PROMPT_GROUPS, PROFILE_PROMPTS } from "@/lib/profile-prompts";
import styles from "./profile.module.css";
import qualityStyles from "./profile-quality.module.css";

type Prompt = { prompt_key: string; answer: string };

const promptActionStyle = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 46, padding: "0 16px" } as const;

export default function PromptsEditor({ initialPrompts }: { initialPrompts: Prompt[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<Prompt[]>(initialPrompts.length ? initialPrompts : [{ prompt_key: "perfect_sunday", answer: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(index: number, patch: Partial<Prompt>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  function addPrompt() {
    if (items.length >= 3) return;
    const used = new Set(items.map((item) => item.prompt_key));
    const nextKey = PROFILE_PROMPTS.find(([key]) => !used.has(key))?.[0];
    if (nextKey) setItems((current) => [...current, { prompt_key: nextKey, answer: "" }]);
  }

  function removePrompt(index: number) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function save() {
    setSaving(true);
    setError("");
    const prompts = items.filter((item) => item.answer.trim()).map((item) => ({ promptKey: item.prompt_key, answer: item.answer.trim() }));
    if (prompts.length < 2) {
      setError("Complete at least two prompts.");
      setSaving(false);
      return;
    }
    const response = await fetch("/api/profile/prompts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompts }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setSaving(false);
    if (!response.ok) {
      setError(data.error || "We could not save your prompts.");
      return;
    }
    setEditing(false);
    router.refresh();
  }

  if (!editing) return (
    <button type="button" className={styles.sectionEdit} style={promptActionStyle} onClick={() => setEditing(true)}>
      {initialPrompts.length ? <Pencil size={15} strokeWidth={2} aria-hidden="true" /> : <Plus size={17} strokeWidth={2.2} aria-hidden="true" />}
      <span>{initialPrompts.length ? "Edit" : "Add"}</span>
    </button>
  );

  return (
    <div className={styles.promptEditor}>
      <p className={qualityStyles.fieldHint}>Specific answers give someone an easy, natural way to start a conversation.</p>
      <div className={styles.promptEditorList}>
        {items.map((item, index) => (
          <div className={styles.promptEditorRow} key={`${item.prompt_key}-${index}`}>
            <select value={item.prompt_key} onChange={(event) => update(index, { prompt_key: event.target.value })}>
              {PROFILE_PROMPT_GROUPS.map(([group, prompts]) => (
                <optgroup label={group} key={group}>
                  {prompts.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </optgroup>
              ))}
            </select>
            <textarea rows={2} maxLength={180} value={item.answer} onChange={(event) => update(index, { answer: event.target.value })} placeholder="Your answer" />
            <div className={styles.promptEditorMeta}><span>{item.answer.length}/180</span><button type="button" onClick={() => removePrompt(index)}>Remove</button></div>
          </div>
        ))}
      </div>
      {items.length < 3 ? <button type="button" className={styles.addPrompt} onClick={addPrompt}><Plus size={14} strokeWidth={2} aria-hidden="true" /> Add another prompt</button> : null}
      {error ? <p className={styles.inlineError}>{error}</p> : null}
      <div className={styles.inlineActions}>
        <button type="button" className={styles.inlineCancel} onClick={() => setEditing(false)}>Cancel</button>
        <button type="button" className={styles.inlineSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
