# Deploying to Cloudflare Pages

## Why the site showed "Hello World!"

`wrangler.toml` had an `[assets]` block and no `pages_build_output_dir`. That combination makes
wrangler treat the repo as a **Cloudflare Worker with static assets** rather than a **Pages project**.
A Worker created from Cloudflare's template returns the literal string `Hello World!` — which is what
the live URL was serving. The site itself was never broken; it was never deployed to that URL.

Two things had to be true for a Pages deploy to work:

1. `pages_build_output_dir = "./dist"` present in `wrangler.toml` (marks it as a Pages project)
2. The Pages dashboard build settings pointing at `npm run build` → `dist`

`dist/` is git-ignored and only exists after a build, so if the dashboard build command is blank,
Pages uploads nothing and keeps serving the last successful deployment.

## Dashboard settings (Pages project → Settings → Builds & deployments)

| Field | Value |
|---|---|
| Production branch | `main` |
| Framework preset | **Vite** |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |
| Node version | `22` — set by `.nvmrc`, or add env var `NODE_VERSION = 22` |

Then **Deployments → Retry deployment** (or push any commit) to trigger a fresh build.

## Verify a deployment actually contains the site

The build log must show Vite emitting `dist/index.html` and four files under `dist/assets/`.
If the log shows no build step, the dashboard settings above were not saved.

After deploy, check the live URL returns the real page, not the Worker default:

```bash
curl -s https://<your-pages-domain> | grep -o "<title>[^<]*</title>"
# expect: <title>APEX AUTO — Precision Repair Workshop | Ahmedabad</title>
```

## CLI deploy (alternative to Git integration)

```bash
npm install
npm run build
npx wrangler pages deploy dist
```

## Files that support the deploy

| File | Purpose |
|---|---|
| `wrangler.toml` | Pages project marker + output dir |
| `.nvmrc` | Pins Node 22 for the Pages build image |
| `public/_headers` | Immutable caching for hashed `/assets/*`, nosniff, referrer & permissions policy |
| `public/_redirects` | `/* → /index.html 200` SPA fallback |
| `vite.config.js` | Build target `es2020`, dev/preview host config |

Vite copies everything in `public/` into `dist/`, so `_headers` and `_redirects` are picked up by
Pages automatically. No `not_found_handling` key is needed — that is a Workers-assets setting.

## If you actually want a Worker instead of Pages

Then keep an `[assets]` block **and** add a worker entry point, and remove
`pages_build_output_dir` — but do not mix the two. Pages is the simpler fit for this static site.
