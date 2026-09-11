# Violet

A responsive homepage concept for a lesbian dating brand.

## Current direction

The homepage is intentionally modern, friendly and product-led rather than editorial. It uses bold sans-serif typography, warm cream and plum foundations, coral/violet accents, strong calls to action, and more photography throughout.

The additional diversity photography is loaded from free-to-use Pexels image URLs in the static prototype. The original locally bundled hero image remains in `dist/assets/couple.png`.

## Run locally

Serve the `dist` directory with any static web server, for example:

```bash
python -m http.server 4173 --directory dist
```

This is still a homepage-stage prototype. Account buttons explain that registration has not opened, and planned safety features are described as planned rather than already available.

## Cloudflare Pages

This is a static site and can be deployed directly to Cloudflare Pages.

Recommended Git integration settings:

- Framework preset: None
- Build command: `exit 0`
- Build output directory: `dist`
- Root directory: repository root

Once the repository is connected, Cloudflare Pages will deploy new commits automatically and provide preview URLs for non-production branches.
