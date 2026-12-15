# TUNU gem-heart branding

`gem-heart.svg` is the coral symbol master; `gem-heart-white.svg` has the identical path in white. Both use the approved rounded angular gem-heart direction without lettering, folds or facets. Keep the path geometry synchronized when exporting color variants.

Native exports are 1024 px PNGs:

- `gem-heart-icon.png`: opaque coral tile with the white symbol, for legacy Android, iOS and the configured favicon. No baked-in rounded tile corners.
- `gem-heart-adaptive.png`: transparent, padded white symbol inside Android's circular safe zone, for adaptive and themed icons; background color comes from app.json.
- `gem-heart-splash.png`: transparent coral symbol, displayed at 180 dp on white. The React loading screen uses the same master and centered canvas size.

`wordmark-text.svg` is the separate text-only TUNU footer. `splash-wordmark.png` places it in a transparent 200 × 80 dp native branding slot (exported at 4×). The `with-splash-wordmark` config plugin appends this below the centered symbol on Android 12+ and iOS; React loading retains the same footer. Older Android versions use the centered native icon, then the React footer. Launcher icons remain symbol-only.

These are clean vector-derived exports, not the rough generated preview PNGs. Older icon/wordmark files remain in source for recovery but are no longer referenced by the mobile app's branding configuration or components. The web production application is outside this change.

Icon and native splash changes require native resource regeneration from `app.json` and a rebuilt APK/app binary. Restarting Metro alone does not update an installed native splash or launcher icon. The QA build regenerates these resources in its isolated workspace; the older ignored native directory in the source checkout is not the branding source of truth.
