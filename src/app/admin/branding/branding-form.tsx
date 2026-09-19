"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BRAND_FONT_OPTIONS,
  BRAND_FONT_WEIGHT_OPTIONS,
  DEFAULT_BRAND_SETTINGS,
  contrastRatio,
  type BrandFont,
  type BrandFontWeight,
  type BrandSettings,
  type WordmarkMode,
} from "@/lib/brand-settings";
import styles from "./branding.module.css";

type Props = {
  initialSettings: BrandSettings;
  canEdit: boolean;
};

type AssetKind = "mark" | "wordmark";

const colorFields: Array<{ key: keyof Pick<BrandSettings, "primary" | "accent" | "background" | "surface" | "text" | "secondary">; label: string; note: string }> = [
  { key: "primary", label: "Primary", note: "Badges, highlights and signature accents" },
  { key: "accent", label: "Accent", note: "Links, emphasis and secondary actions" },
  { key: "background", label: "Background", note: "Main app canvas" },
  { key: "surface", label: "Surface", note: "Cards, menus and raised panels" },
  { key: "text", label: "Text", note: "Primary text and dark UI" },
  { key: "secondary", label: "Secondary", note: "Soft lilac surfaces and active states" },
];

function fontStack(font: BrandFont) {
  return `"${font}", Arial, sans-serif`;
}

function validHex(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export default function BrandingForm({ initialSettings, canEdit }: Props) {
  const [settings, setSettings] = useState(initialSettings);
  const [baseline, setBaseline] = useState(initialSettings);
  const [markFile, setMarkFile] = useState<File | null>(null);
  const [wordmarkFile, setWordmarkFile] = useState<File | null>(null);
  const [markPreview, setMarkPreview] = useState("");
  const [wordmarkPreview, setWordmarkPreview] = useState("");
  const [assetVersion, setAssetVersion] = useState(() => Date.now());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!markFile) {
      setMarkPreview("");
      return;
    }
    const url = URL.createObjectURL(markFile);
    setMarkPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [markFile]);

  useEffect(() => {
    if (!wordmarkFile) {
      setWordmarkPreview("");
      return;
    }
    const url = URL.createObjectURL(wordmarkFile);
    setWordmarkPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [wordmarkFile]);

  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(baseline) || Boolean(markFile || wordmarkFile),
    [settings, baseline, markFile, wordmarkFile],
  );

  const contrast = useMemo(() => {
    if (!validHex(settings.text) || !validHex(settings.background) || !validHex(settings.surface)) {
      return { background: 0, surface: 0, safe: false };
    }
    const background = contrastRatio(settings.text, settings.background);
    const surface = contrastRatio(settings.text, settings.surface);
    return { background, surface, safe: background >= 4.5 && surface >= 4.5 };
  }, [settings.background, settings.surface, settings.text]);

  function update<K extends keyof BrandSettings>(key: K, value: BrandSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  async function uploadAsset(asset: AssetKind, file: File) {
    const form = new FormData();
    form.set("asset", asset);
    form.set("file", file, file.name);
    const response = await fetch("/api/admin/branding/assets", { method: "POST", body: form });
    const data = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) throw new Error(data.error || `Could not upload ${asset}.`);
  }

  async function save() {
    if (!canEdit || !dirty || saving) return;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      if (!contrast.safe) throw new Error("Text needs stronger contrast against the background and card surface.");
      if (markFile) await uploadAsset("mark", markFile);
      if (wordmarkFile) await uploadAsset("wordmark", wordmarkFile);

      const response = await fetch("/api/admin/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings, note }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string; settings?: BrandSettings };
      if (!response.ok) throw new Error(data.error || "Could not save branding.");

      const next = data.settings || settings;
      setSettings(next);
      setBaseline(next);
      setMarkFile(null);
      setWordmarkFile(null);
      setAssetVersion(Date.now());
      setNote("");
      setMessage("Branding saved. New page requests will use the updated TUNU brand.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save branding.");
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!canEdit || saving) return;
    if (!window.confirm("Reset the app logo, wordmark, colors and fonts to the TUNU defaults?")) return;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true, note: "Reset branding from Admin" }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string; settings?: BrandSettings };
      if (!response.ok) throw new Error(data.error || "Could not reset branding.");
      const next = data.settings || DEFAULT_BRAND_SETTINGS;
      setSettings(next);
      setBaseline(next);
      setMarkFile(null);
      setWordmarkFile(null);
      setAssetVersion(Date.now());
      setNote("");
      setMessage("TUNU branding reset to defaults.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset branding.");
    } finally {
      setSaving(false);
    }
  }

  const previewStyle = {
    "--preview-primary": settings.primary,
    "--preview-accent": settings.accent,
    "--preview-background": settings.background,
    "--preview-surface": settings.surface,
    "--preview-text": settings.text,
    "--preview-secondary": settings.secondary,
    "--preview-ui-font": fontStack(settings.uiFont),
    "--preview-heading-font": fontStack(settings.headingFont),
    "--preview-wordmark-font": fontStack(settings.wordmarkFont),
    "--preview-wordmark-weight": String(settings.wordmarkWeight),
    "--preview-wordmark-color": settings.wordmarkColor,
  } as React.CSSProperties;

  return (
    <div className={styles.stack}>
      <section className={styles.intro}>
        <div>
          <span>BRANDING</span>
          <h2>Control how TUNU looks without redeploying.</h2>
          <p>Update the in-app logo, wordmark style, core palette and typography. The admin dashboard itself stays neutral and unchanged.</p>
        </div>
        <b>LIVE BRAND</b>
      </section>

      <div className={styles.columns}>
        <div className={styles.controls}>
          <section className={styles.panel}>
            <header><div><span>BRAND ASSETS</span><h3>Logo & wordmark</h3></div></header>
            <div className={styles.assetGrid}>
              <div className={styles.assetCard}>
                <span>Logo mark</span>
                <div className={styles.assetPreview}>
                  <img src={markPreview || `/api/brand/mark?v=${assetVersion}`} alt="Current TUNU logo mark" />
                </div>
                <small>PNG, JPG or WebP. Transparent PNG/WebP works best.</small>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.markEnabled}
                  className={settings.markEnabled ? styles.assetSwitchOn : styles.assetSwitchOff}
                  onClick={() => update("markEnabled", !settings.markEnabled)}
                  disabled={!canEdit || saving}
                >
                  <span><i /></span>
                  <b>{settings.markEnabled ? "Icon shown" : "Icon hidden"}</b>
                </button>
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!canEdit || saving} onChange={(event) => setMarkFile(event.target.files?.[0] || null)} />
                <b>{markFile ? markFile.name : "Replace logo mark"}</b>
              </div>

              <div className={styles.assetCard}>
                <span>Wordmark</span>
                <div className={styles.assetPreviewWide}>
                  {settings.wordmarkMode === "text" ? (
                    <strong style={{ fontFamily: fontStack(settings.wordmarkFont), fontWeight: settings.wordmarkWeight, color: settings.wordmarkColor }}>TUNU</strong>
                  ) : (
                    <img src={wordmarkPreview || `/api/brand/wordmark?v=${assetVersion}`} alt="Current TUNU wordmark" />
                  )}
                </div>
                <div className={styles.segmented}>
                  {(["image", "text"] as WordmarkMode[]).map((mode) => (
                    <button key={mode} type="button" className={settings.wordmarkMode === mode ? styles.segmentActive : ""} onClick={() => update("wordmarkMode", mode)} disabled={!canEdit || saving}>
                      {mode === "image" ? "Image" : "Text"}
                    </button>
                  ))}
                </div>
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!canEdit || saving || settings.wordmarkMode !== "image"} onChange={(event) => setWordmarkFile(event.target.files?.[0] || null)} />
                <b>{wordmarkFile ? wordmarkFile.name : settings.wordmarkMode === "image" ? "Replace image wordmark" : "Text wordmark uses the selected font"}</b>
              </div>
            </div>
          </section>

          <section className={styles.panel}>
            <header><div><span>TYPOGRAPHY</span><h3>App fonts</h3></div></header>
            <div className={styles.fontGrid}>
              <label><span>App / UI font</span><small>Body text, navigation, forms and controls</small><select value={settings.uiFont} disabled={!canEdit || saving} onChange={(e) => update("uiFont", e.target.value as BrandFont)}>{BRAND_FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select></label>
              <label><span>Heading font</span><small>Page titles and major section headings</small><select value={settings.headingFont} disabled={!canEdit || saving} onChange={(e) => update("headingFont", e.target.value as BrandFont)}>{BRAND_FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select></label>
              <label><span>Text wordmark font</span><small>Used only when Wordmark is set to Text</small><select value={settings.wordmarkFont} disabled={!canEdit || saving} onChange={(e) => update("wordmarkFont", e.target.value as BrandFont)}>{BRAND_FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select></label>
              <label><span>Wordmark weight</span><small>Controls how light or bold the text logo appears</small><select value={settings.wordmarkWeight} disabled={!canEdit || saving || settings.wordmarkMode !== "text"} onChange={(e) => update("wordmarkWeight", Number(e.target.value) as BrandFontWeight)}>{BRAND_FONT_WEIGHT_OPTIONS.map((weight) => <option key={weight} value={weight}>{weight}</option>)}</select></label>
              <label><span>Wordmark color</span><small>Independent color for the text logo</small><div className={styles.fontColorControl}><input type="color" value={validHex(settings.wordmarkColor) ? settings.wordmarkColor : "#000000"} disabled={!canEdit || saving || settings.wordmarkMode !== "text"} onChange={(e) => update("wordmarkColor", e.target.value)} /><input type="text" value={settings.wordmarkColor} maxLength={7} disabled={!canEdit || saving || settings.wordmarkMode !== "text"} onChange={(e) => update("wordmarkColor", e.target.value)} /></div></label>
            </div>
          </section>

          <section className={styles.panel}>
            <header><div><span>COLOR SYSTEM</span><h3>Core app palette</h3></div><small>Hex colors only</small></header>
            <div className={styles.colorGrid}>
              {colorFields.map((field) => (
                <label key={field.key} className={styles.colorRow}>
                  <input type="color" value={validHex(settings[field.key]) ? settings[field.key] : "#000000"} disabled={!canEdit || saving} onChange={(e) => update(field.key, e.target.value)} />
                  <span><strong>{field.label}</strong><small>{field.note}</small></span>
                  <input type="text" value={settings[field.key]} maxLength={7} disabled={!canEdit || saving} onChange={(e) => update(field.key, e.target.value)} />
                </label>
              ))}
            </div>
            <div className={contrast.safe ? styles.contrastOk : styles.contrastBad}>
              <strong>{contrast.safe ? "Contrast check passed" : "Contrast needs attention"}</strong>
              <span>Text/background {contrast.background.toFixed(1)}:1 · text/surface {contrast.surface.toFixed(1)}:1 · minimum 4.5:1</span>
            </div>
          </section>
        </div>

        <aside className={styles.previewPanel} style={previewStyle}>
          <div className={styles.previewTop}>
            <span>LIVE PREVIEW</span>
            <small>Unsaved changes</small>
          </div>
          <div className={styles.previewCanvas}>
            <header className={styles.previewHeader}>
              <div className={styles.previewBrand}>
{settings.markEnabled ? <img src={markPreview || `/api/brand/mark?v=${assetVersion}`} alt="" /> : null}
                {settings.wordmarkMode === "text" ? <strong style={{ color: settings.wordmarkColor, fontWeight: settings.wordmarkWeight }}>TUNU</strong> : settings.markEnabled ? null : <img className={styles.previewWordmarkImage} src={wordmarkPreview || `/api/brand/wordmark?v=${assetVersion}`} alt="TUNU" />}
              </div>
              <span>Discover</span>
            </header>
            <div className={styles.previewBody}>
              <span className={styles.previewEyebrow}>TUNU</span>
              <h3>Meet your <em>next spark.</em></h3>
              <p>One person at a time. Find someone who feels worth knowing.</p>
              <article>
                <div className={styles.previewAvatar}>A</div>
                <div><strong>Amina, 29</strong><span>Mombasa · 4 km away</span></div>
                <b>Like</b>
              </article>
              <div className={styles.previewActions}><button>Pass</button><button>Say hello</button></div>
            </div>
          </div>
          <p>Preview shows the selected palette and fonts. Uploaded logo files appear here before saving.</p>
        </aside>
      </div>

      <section className={styles.saveBar}>
        <div><strong>{canEdit ? "Runtime branding" : "Read-only branding"}</strong><span>{canEdit ? "Brand settings apply on new page requests after saving." : "Only full admins can change the TUNU brand."}</span></div>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Optional change note" disabled={!canEdit || saving} />
        <button type="button" className={styles.resetButton} onClick={() => void reset()} disabled={!canEdit || saving}>Reset defaults</button>
        <button
          type="button"
          className={dirty && !saving ? styles.saveButton : styles.savedButton}
          onClick={() => void save()}
          disabled={!canEdit || !dirty || saving}
          aria-live="polite"
        >
          {saving ? "Saving…" : dirty ? "Save branding" : "✓ Saved"}
        </button>
        {message ? <p className={styles.success}>{message}</p> : null}
        {error ? <p className={styles.error}>{error}</p> : null}
      </section>
    </div>
  );
}
