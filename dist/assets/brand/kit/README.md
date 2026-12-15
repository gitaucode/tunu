# TUNU logo kit

Exports of the existing gem-heart logo. Nothing here is redrawn: every file is built
from `../gem-heart.svg` (the heart) and `../wordmark-text.svg` (the "TUNU" lettering),
so it stays identical to the app. The app itself still reads the files in `../`;
this folder is for the website, stores, social media and print.

Colours: coral `#FF5A5F`, ink `#191919`, white `#FFFFFF`.

## svg/

| File | Use |
|---|---|
| `tunu-heart-coral.svg`, `-white.svg`, `-ink.svg` | The heart on its 1024 master canvas, in each colour |
| `tunu-heart-coral-tight.svg` | The heart cropped to its edges, for placing in layouts |
| `tunu-wordmark-ink.svg`, `-white.svg`, `-coral.svg` | "TUNU" lettering alone |
| `tunu-lockup-horizontal.svg` | Coral heart + ink lettering, for light backgrounds |
| `tunu-lockup-horizontal-on-dark.svg` | Coral heart + white lettering, for dark backgrounds |
| `tunu-lockup-horizontal-white.svg` | All white, for photos or coral backgrounds |
| `tunu-lockup-stacked.svg`, `-on-dark.svg` | Heart above the lettering |
| `favicon.svg` | Coral heart centred in a square, for browsers |

## png/

| File | Use |
|---|---|
| `app-icon-1024.png` | Store listing icon (same as `../gem-heart-icon.png`) |
| `app-icon-512.png` | Google Play listing icon |
| `app-icon-192.png`, `app-icon-180.png` | Web app icon, Apple touch icon |
| `android-adaptive-foreground-1024.png` | Android adaptive icon foreground (white heart in the safe zone) |
| `android-adaptive-background-1024.png` | Android adaptive icon background (coral) |
| `android-adaptive-monochrome-1024.png` | Android 13+ themed icon |
| `splash-heart-1024.png` | Coral heart on transparent, for splash screens |
| `social-avatar-800.png` | Profile picture for social accounts (crops safely to a circle) |
| `favicon-16.png`, `-32.png`, `-48.png` | Browser tab icons |
| `lockup-horizontal-1200.png`, `-on-dark-1200.png` | Logo with lettering, transparent background, for documents and email |

## Rules

- Keep clear space around the heart of at least a quarter of its width.
- Don't rotate, stretch, outline or recolour the heart outside the three colours above.
- On coral, use the white heart; on white or ink, use the coral heart.
