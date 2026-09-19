import { getBrandSettings, googleFontsUrl } from "@/lib/brand-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function GET() {
  const env = await getCloudflareEnv();
  const settings = await getBrandSettings(env.DB);
  const fontUrl = googleFontsUrl(settings);
  const imageDisplay = settings.wordmarkMode === "image" ? "block" : "none";
  const textDisplay = settings.wordmarkMode === "text" ? "inline-flex" : "none";

  const css = `@import url("${fontUrl}");
:root{
  --tunu-pink:${settings.primary};
  --tunu-violet:${settings.accent};
  --tunu-violet-deep:color-mix(in srgb,${settings.accent} 82%,#000);
  --tunu-bg:${settings.background};
  --tunu-surface:${settings.surface};
  --tunu-plum:${settings.text};
  --tunu-charcoal:${settings.text};
  --tunu-lilac:${settings.secondary};
  --tunu-lilac-strong:color-mix(in srgb,${settings.secondary} 78%,${settings.accent});
  --tunu-muted:color-mix(in srgb,${settings.text} 68%,${settings.background});
  --tunu-border:color-mix(in srgb,${settings.text} 10%,transparent);
  --tunu-border-strong:color-mix(in srgb,${settings.text} 16%,transparent);
  --tunu-font-ui:"${settings.uiFont}",Arial,sans-serif;
  --tunu-font-heading:"${settings.headingFont}",Arial,sans-serif;
  --tunu-font-wordmark:"${settings.wordmarkFont}",Arial,sans-serif;
  --tunu-wordmark-image-display:${imageDisplay};
  --tunu-wordmark-text-display:${textDisplay};
  --tunu-wordmark-weight:${settings.wordmarkWeight};
  --tunu-wordmark-color:${settings.wordmarkColor};
}`;

  return new Response(css, {
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
