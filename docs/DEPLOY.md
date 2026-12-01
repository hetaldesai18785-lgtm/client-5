# Deploying to Cloudflare — Workers Builds (static assets)

## What this project actually uses

The connected Cloudflare build runs:

```
npm run build      → vite build → dist/
npx wrangler deploy  → Workers static-assets deploy
```

That is a **Worker with static assets**, deployed by **Workers Builds** — *not* Cloudflare Pages.
The distinction matters because the two use different config keys and different redirect mechanisms.

## Why the live URL served "Hello World!"

Two separate faults stacked:

1. A Worker named **`client-5`** was created from Cloudflare's default template, which returns the
   literal string `Hello World!`. Workers Builds was then connected to this repo to replace it.
2. **Every deploy failed**, so the template response was never replaced. The failure was a
   `_redirects` validation error:

   ```
   Invalid _redirects configuration:
   Line 2: Infinite loop detected in this rule. This would cause a redirect to strip
   `.html` or `/index` and end up triggering this rule again. [code: 100324]
   ```

   The offending rule was `/*  /index.html  200`. That is the **Pages** way to do SPA fallback.
   Workers static assets reject it, because `/index.html` itself matches `/*`, so the rewrite
   re-triggers forever.

   On Workers, SPA fallback is declared in `wrangler.toml` instead:

   ```toml
   [assets]
   directory = "./dist"
   not_found_handling = "single-page-application"
   ```

Because the deploy errored *after* the build succeeded, the build log looks healthy right up to the
final `Failed: error occurred while running deploy command` line. Always read to the end of the log.

## Current config

`wrangler.toml`:

```toml
name = "client-5"
compatibility_date = "2026-12-01"

[assets]
directory = "./dist"
not_found_handling = "single-page-application"
```

### `name` must match the Worker

Workers Builds overrides a mismatched name and warns:

> Failed to match Worker name. Your config file is using the Worker name "apex-auto-workshop",
> but the CI system expected "client-5". Overriding using the CI provided Worker name.
> Workers Builds connected builds will attempt to open a pull request to resolve this config name mismatch.

Setting `name = "client-5"` removes the warning and stops Cloudflare opening unsolicited PRs.
If you rename the Worker in the dashboard, rename it here too.

### Files that support the deploy

| File | Purpose | Status |
|---|---|---|
| `wrangler.toml` | Worker name, assets dir, SPA fallback | ✅ required |
| `.nvmrc` | Pins Node 22 for the build image | ✅ CI previously used Node 24.22.1; both build fine |
| `public/_headers` → `dist/_headers` | Immutable caching for `/assets/*`, nosniff, referrer & permissions policy | ✅ supported by Workers assets |
| `public/_redirects` | — | ❌ **removed** — the `/* → /index.html 200` rule is rejected by Workers (code 100324) |
| `vite.config.js` | Build target `es2020` | ✅ |

Vite copies `public/` into `dist/`, so `_headers` is picked up automatically.

### Do not reintroduce

- **`pages_build_output_dir`** — marks the repo as a Pages project and conflicts with `wrangler deploy`.
- **An `_redirects` file containing `/*  /index.html  200`** — fails validation, blocks every deploy.
  This site has no client-side router, so no rewrite rules are needed at all.

## Dashboard settings (Worker → Settings → Builds & deployments)

| Field | Value |
|---|---|
| Build command | `npm run build` |
| Build output directory | `dist` |
| Deploy command | `npx wrangler deploy` |
| Production branch | `main` |
| Node version | `22` (from `.nvmrc`), or leave the default — both verified working |

## Verify a deployment succeeded

1. The build log must end with a **`Current Version ID`** / success line — not
   `Failed: error occurred while running deploy command`.
2. It should report reading ~11 files from `dist` and uploading them.
3. Then check the live URL:

   ```bash
   curl -s https://client-5.<your-subdomain>.workers.dev | grep -o "<title>[^<]*</title>"
   # expect: <title>APEX AUTO — Precision Repair Workshop | Ahmedabad</title>
   # if you get "Hello World!" the deploy did not land
   ```

## Deploying manually from a terminal

```bash
npm install
npm run build
npx wrangler deploy
```

## Note on `npm audit`

The build log reports 2 vulnerabilities (1 moderate, 1 high). Both are **build-time only**:

- `vite` (high) — path traversal in optimized-deps `.map` handling; affects the **dev server**
- `esbuild` (moderate) — dev-server CORS; affects the **dev server**

`vite` is a devDependency and neither package is shipped to browsers — `dist/` contains only bundled
static output. The deployed site is unaffected. Clearing them means a Vite major upgrade, which should
be done as its own change with a full re-test, not folded into a deploy fix.
