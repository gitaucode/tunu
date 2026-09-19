export const BRAND_FONT_OPTIONS = [
  "Manrope",
  "Outfit",
  "Inter",
  "DM Sans",
  "Plus Jakarta Sans",
  "Poppins",
] as const;

export type BrandFont = typeof BRAND_FONT_OPTIONS[number];
export type WordmarkMode = "image" | "text";
export const BRAND_FONT_WEIGHT_OPTIONS = [400, 500, 600, 700, 800] as const;
export type BrandFontWeight = typeof BRAND_FONT_WEIGHT_OPTIONS[number];

export type BrandSettings = {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  secondary: string;
  uiFont: BrandFont;
  headingFont: BrandFont;
  wordmarkFont: BrandFont;
  wordmarkMode: WordmarkMode;
  markEnabled: boolean;
  wordmarkWeight: BrandFontWeight;
  wordmarkColor: string;
  markKey: string | null;
  wordmarkKey: string | null;
};

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  primary: "#f18aa4",
  accent: "#8f67b5",
  background: "#fef6f4",
  surface: "#fffdf9",
  text: "#33203a",
  secondary: "#f0e4f6",
  uiFont: "Manrope",
  headingFont: "Manrope",
  wordmarkFont: "Outfit",
  wordmarkMode: "image",
  markEnabled: true,
  wordmarkWeight: 800,
  wordmarkColor: "#33203a",
  markKey: null,
  wordmarkKey: null,
};

export const BRAND_SETTING_KEYS = {
  primary: "brand_primary",
  accent: "brand_accent",
  background: "brand_background",
  surface: "brand_surface",
  text: "brand_text",
  secondary: "brand_secondary",
  uiFont: "brand_ui_font",
  headingFont: "brand_heading_font",
  wordmarkFont: "brand_wordmark_font",
  wordmarkMode: "brand_wordmark_mode",
  markEnabled: "brand_mark_enabled",
  wordmarkWeight: "brand_wordmark_weight",
  wordmarkColor: "brand_wordmark_color",
  markKey: "brand_mark_key",
  wordmarkKey: "brand_wordmark_key",
} as const;

const HEX = /^#[0-9a-f]{6}$/i;
const FONT_SET = new Set<string>(BRAND_FONT_OPTIONS);
const FONT_WEIGHT_SET = new Set<number>(BRAND_FONT_WEIGHT_OPTIONS);

function color(value: string | undefined, fallback: string) {
  const normalized = String(value || "").trim().toLowerCase();
  return HEX.test(normalized) ? normalized : fallback;
}

function font(value: string | undefined, fallback: BrandFont): BrandFont {
  return FONT_SET.has(String(value || "")) ? String(value) as BrandFont : fallback;
}

export function brandSettingsFromRows(rows: Array<{ key: string; value: string }>): BrandSettings {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return {
    primary: color(values.get(BRAND_SETTING_KEYS.primary), DEFAULT_BRAND_SETTINGS.primary),
    accent: color(values.get(BRAND_SETTING_KEYS.accent), DEFAULT_BRAND_SETTINGS.accent),
    background: color(values.get(BRAND_SETTING_KEYS.background), DEFAULT_BRAND_SETTINGS.background),
    surface: color(values.get(BRAND_SETTING_KEYS.surface), DEFAULT_BRAND_SETTINGS.surface),
    text: color(values.get(BRAND_SETTING_KEYS.text), DEFAULT_BRAND_SETTINGS.text),
    secondary: color(values.get(BRAND_SETTING_KEYS.secondary), DEFAULT_BRAND_SETTINGS.secondary),
    uiFont: font(values.get(BRAND_SETTING_KEYS.uiFont), DEFAULT_BRAND_SETTINGS.uiFont),
    headingFont: font(values.get(BRAND_SETTING_KEYS.headingFont), DEFAULT_BRAND_SETTINGS.headingFont),
    wordmarkFont: font(values.get(BRAND_SETTING_KEYS.wordmarkFont), DEFAULT_BRAND_SETTINGS.wordmarkFont),
    wordmarkMode: values.get(BRAND_SETTING_KEYS.wordmarkMode) === "text" ? "text" : "image",
    markEnabled: values.get(BRAND_SETTING_KEYS.markEnabled) !== "false",
    wordmarkWeight: FONT_WEIGHT_SET.has(Number(values.get(BRAND_SETTING_KEYS.wordmarkWeight))) ? Number(values.get(BRAND_SETTING_KEYS.wordmarkWeight)) as BrandFontWeight : DEFAULT_BRAND_SETTINGS.wordmarkWeight,
    wordmarkColor: color(values.get(BRAND_SETTING_KEYS.wordmarkColor), DEFAULT_BRAND_SETTINGS.wordmarkColor),
    markKey: values.get(BRAND_SETTING_KEYS.markKey)?.trim() || null,
    wordmarkKey: values.get(BRAND_SETTING_KEYS.wordmarkKey)?.trim() || null,
  };
}

export async function getBrandSettings(db: D1Database): Promise<BrandSettings> {
  try {
    const keys = Object.values(BRAND_SETTING_KEYS);
    const placeholders = keys.map(() => "?").join(",");
    const rows = await db.prepare(
      `SELECT key, value FROM app_settings WHERE key IN (${placeholders})`,
    ).bind(...keys).all<{ key: string; value: string }>();
    return brandSettingsFromRows(rows.results);
  } catch (error) {
    console.warn("TUNU branding settings unavailable; using defaults.", error);
    return DEFAULT_BRAND_SETTINGS;
  }
}

export function validateBrandSettings(input: Partial<BrandSettings>): BrandSettings {
  const next: BrandSettings = {
    ...DEFAULT_BRAND_SETTINGS,
    ...input,
    markKey: input.markKey ?? DEFAULT_BRAND_SETTINGS.markKey,
    wordmarkKey: input.wordmarkKey ?? DEFAULT_BRAND_SETTINGS.wordmarkKey,
  };

  for (const key of ["primary", "accent", "background", "surface", "text", "secondary"] as const) {
    if (!HEX.test(next[key])) throw new Error(`${key} must be a 6-digit hex color.`);
    next[key] = next[key].toLowerCase();
  }
  for (const key of ["uiFont", "headingFont", "wordmarkFont"] as const) {
    if (!FONT_SET.has(next[key])) throw new Error("Choose one of the supported TUNU fonts.");
  }
  if (next.wordmarkMode !== "image" && next.wordmarkMode !== "text") {
    throw new Error("Choose image or text wordmark mode.");
  }
  if (typeof next.markEnabled !== "boolean") throw new Error("Logo mark visibility must be on or off.");
  if (!FONT_WEIGHT_SET.has(next.wordmarkWeight)) throw new Error("Choose a supported wordmark font weight.");
  if (!HEX.test(next.wordmarkColor)) throw new Error("Wordmark font color must be a 6-digit hex color.");
  next.wordmarkColor = next.wordmarkColor.toLowerCase();

  if (contrastRatio(next.text, next.background) < 4.5 || contrastRatio(next.text, next.surface) < 4.5) {
    throw new Error("Text needs stronger contrast against the background and surface colors.");
  }

  return next;
}

function hexRgb(hex: string) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function luminance(hex: string) {
  const { r, g, b } = hexRgb(hex);
  const channel = (value: number) => {
    const x = value / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string) {
  const first = luminance(a);
  const second = luminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export function fontStack(fontName: BrandFont) {
  return `"${fontName}", Arial, sans-serif`;
}

export function googleFontsUrl(settings: Pick<BrandSettings, "uiFont" | "headingFont" | "wordmarkFont">) {
  const families = Array.from(new Set(["Manrope", settings.uiFont, settings.headingFont, settings.wordmarkFont]));
  const query = families
    .map((family) => `family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@400;500;600;700;800`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

export function brandCssVariables(settings: BrandSettings) {
  return {
    "--tunu-pink": settings.primary,
    "--tunu-violet": settings.accent,
    "--tunu-violet-deep": `color-mix(in srgb, ${settings.accent} 82%, #000)`,
    "--tunu-bg": settings.background,
    "--tunu-surface": settings.surface,
    "--tunu-plum": settings.text,
    "--tunu-charcoal": settings.text,
    "--tunu-lilac": settings.secondary,
    "--tunu-lilac-strong": `color-mix(in srgb, ${settings.secondary} 78%, ${settings.accent})`,
    "--tunu-muted": `color-mix(in srgb, ${settings.text} 68%, ${settings.background})`,
    "--tunu-border": `color-mix(in srgb, ${settings.text} 10%, transparent)`,
    "--tunu-border-strong": `color-mix(in srgb, ${settings.text} 16%, transparent)`,
    "--tunu-font-ui": fontStack(settings.uiFont),
    "--tunu-font-heading": fontStack(settings.headingFont),
    "--tunu-font-wordmark": fontStack(settings.wordmarkFont),
    "--tunu-wordmark-weight": String(settings.wordmarkWeight),
    "--tunu-wordmark-color": settings.wordmarkColor,
  } as const;
}
