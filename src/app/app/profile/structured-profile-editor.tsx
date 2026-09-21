"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ACTIVITY_OPTIONS,
  CHILDREN_OPTIONS,
  DATING_INTENTION_OPTIONS,
  DATING_PRIVACY_OPTIONS,
  DRINKING_OPTIONS,
  FAMILY_PLAN_OPTIONS,
  LANGUAGE_OPTIONS,
  ORIENTATION_OPTIONS,
  PET_OPTIONS,
  RELATIONSHIP_STYLE_OPTIONS,
  SMOKING_OPTIONS,
  type StructuredProfileInput,
} from "@/lib/profile-attributes";
import styles from "./profile.module.css";
import structuredStyles from "./structured-profile-editor.module.css";

type InitialData = Required<StructuredProfileInput>;

function Options({
  options,
  selected,
  onChange,
  multiple = false,
}: {
  options: ReadonlyArray<readonly [string, string]>;
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
}) {
  return <div className={structuredStyles.options}>{options.map(([id, label]) => {
    const active = selected.includes(id);
    return <button type="button" key={id} className={active ? structuredStyles.active : ""} onClick={() => onChange(multiple ? (active ? selected.filter((item) => item !== id) : [...selected, id]) : [id])} aria-pressed={active}><span>{label}</span><b aria-hidden="true">{active ? "✓" : multiple ? "+" : "○"}</b></button>;
  })}</div>;
}

export default function StructuredProfileEditor({ initialData }: { initialData: InitialData }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState(initialData);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update<K extends keyof InitialData>(key: K, value: InitialData[K]) {
    setData((current) => ({ ...current, [key]: value }));
    setError("");
  }

  async function save() {
    if (!data.datingIntentions.length || !data.relationshipStyles.length || !data.orientation) return setError("Complete your intentions, relationship style and identity.");
    if (!data.drinking || !data.smoking || !data.activityLevel || !data.pets.length || !data.childrenStatus || !data.familyPlans) return setError("Complete the lifestyle and family fields.");
    if (!data.languages.length || (data.languages.includes("other") && data.customLanguage.trim().length < 2) || !data.datingPrivacy) return setError("Complete languages and dating privacy.");
    setSaving(true); setError("");
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ structuredProfile: data }),
    });
    const result = await response.json().catch(() => ({})) as { error?: string };
    setSaving(false);
    if (!response.ok) return setError(result.error || "We could not save these details.");
    setEditing(false);
    router.refresh();
  }

  if (!editing) return <button className={styles.sectionEdit} type="button" onClick={() => setEditing(true)}><Pencil size={15} strokeWidth={2} aria-hidden="true" /><span>Edit</span></button>;

  return (
    <div className={structuredStyles.editor}>
      <section><h3>What are you looking for?</h3><small>Choose all that apply.</small><Options multiple options={DATING_INTENTION_OPTIONS} selected={data.datingIntentions} onChange={(value) => update("datingIntentions", value)} /></section>
      <section><h3>Relationship style</h3><small>Choose all that apply.</small><Options multiple options={RELATIONSHIP_STYLE_OPTIONS} selected={data.relationshipStyles} onChange={(value) => update("relationshipStyles", value)} /></section>
      <section><h3>Identity / orientation</h3><Options options={ORIENTATION_OPTIONS} selected={data.orientation ? [data.orientation] : []} onChange={(value) => update("orientation", value[0] || "")} />{data.orientation === "self_describe" ? <input value={data.orientationCustom} onChange={(event) => update("orientationCustom", event.target.value)} maxLength={60} placeholder="Your words" /> : null}{data.orientation && data.orientation !== "prefer_not_say" ? <label><input type="checkbox" checked={data.showOrientation} onChange={(event) => update("showOrientation", event.target.checked)} /> Show this on my profile</label> : null}<label><input type="checkbox" checked={data.showZodiac} onChange={(event) => update("showZodiac", event.target.checked)} /> Show my zodiac on my profile</label></section>
      <section><h3>Lifestyle</h3><small>Drinking</small><Options options={DRINKING_OPTIONS} selected={data.drinking ? [data.drinking] : []} onChange={(value) => update("drinking", value[0] || "")} /><small>Smoking</small><Options options={SMOKING_OPTIONS} selected={data.smoking ? [data.smoking] : []} onChange={(value) => update("smoking", value[0] || "")} /><small>Activity</small><Options options={ACTIVITY_OPTIONS} selected={data.activityLevel ? [data.activityLevel] : []} onChange={(value) => update("activityLevel", value[0] || "")} /></section>
      <section><h3>Pets and family</h3><small>Pets · choose all that apply</small><Options multiple options={PET_OPTIONS} selected={data.pets} onChange={(value) => update("pets", value)} /><small>Children</small><Options options={CHILDREN_OPTIONS} selected={data.childrenStatus ? [data.childrenStatus] : []} onChange={(value) => update("childrenStatus", value[0] || "")} /><small>Family plans</small><Options options={FAMILY_PLAN_OPTIONS} selected={data.familyPlans ? [data.familyPlans] : []} onChange={(value) => update("familyPlans", value[0] || "")} /></section>
      <section><h3>Languages</h3><Options multiple options={LANGUAGE_OPTIONS} selected={data.languages} onChange={(value) => update("languages", value)} />{data.languages.includes("other") ? <input value={data.customLanguage} onChange={(event) => update("customLanguage", event.target.value)} maxLength={60} placeholder="Other language" /> : null}</section>
      <section><h3>Dating privacy</h3><small>Sensitive · not displayed publicly</small><Options options={DATING_PRIVACY_OPTIONS} selected={data.datingPrivacy ? [data.datingPrivacy] : []} onChange={(value) => update("datingPrivacy", value[0] || "")} /></section>
      {error ? <p className={styles.inlineError}>{error}</p> : null}
      <div className={styles.inlineActions}><button type="button" className={styles.inlineCancel} onClick={() => { setData(initialData); setEditing(false); setError(""); }}>Cancel</button><button type="button" className={styles.inlineSave} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button></div>
    </div>
  );
}
