# AGENTS.md

Repository context and guidance for AI agents working with this codebase.

## What This Project Does

A web app that visualizes GitHub pull request dependencies as an interactive graph. Nodes represent branches/PRs and edges represent base-branch relationships. Users can browse owners and repositories, inspect branch dependencies, filter loaded PRs, refresh GitHub data, and export SVG or PNG diagrams.

## Commands

```bash
npm run start:dev   # Vite (9000) + Sails (1337), in parallel
npm start           # Build assets, then start production server
npm run build       # Vite production build (build:prod is also available)
npm run build:analyze # Build + interactive treemap at .tmp/analysis/bundle.html
npm run test:bundle # Build + check lazy boundaries and 500 kB JS chunk budget
npm run start-app   # NODE_ENV=production node app.js
npm run lint        # ESLint, zero warnings
npm test            # ESLint + Node built-in graph/filter tests
```

`custom-tests` runs `node --test test/*.test.mjs` (filtering and Dagre compatibility). ESLint 10 uses `eslint.config.mjs`, including JS, JSX, and Vite configuration. JSX unused-variable checking is disabled because core ESLint does not track component usages. Use Node 26.x (`.nvmrc`, package engines, Docker) and npm only.

Docker configuration lives in `Dockerfile`, `docker-compose.yml`, and `docker-entrypoint.sh`. Build with `docker build -t gh-pr-tree .` or `docker compose build`; run with `docker compose up -d`. The Node 26 image builds assets once and starts `node app.js` in production; Compose binds localhost:1337 and persists SQLite at `/data/app.sqlite` in the `data` volume. Old `tmp` volume databases require manual migration. SPA entry routes for the private app (`/`, `/config`, `/help`, `/tree`, `/tree/*`) serve the Vite index through `config/routes.js`. There is no `container:start` package script. Docker uses `npm ci` with `package-lock.json`, matching local npm dependency updates. Yarn lockfiles/configuration and the obsolete Yarn-only NeDB override were removed. `package-lock.json` is the only dependency lockfile; use `npm ci` for reproducible installs.

## Architecture

**Stack:** SailsJS ^1.5.18, React 19, React Router 7, Vite 8, React Flow 13 (`@xyflow/react`), Dagre 3, SCSS/Bootstrap, SQLite (`sails-sqlite`). Check `package.json` for current dependency declarations.

### Backend

- `app.js` — Sails entry point.
- `api/controllers/tree/index.js` — GitHub GraphQL PR query, token setup, and cache helpers shared with refresh. Requests open PRs with `last: 100` and descending creation order; do not assume this selects the most recent 100 without verifying pagination semantics.
- `api/controllers/tree/refresh.js` — Explicit refresh action.
- `api/controllers/owners/list.js` — Authenticated GitHub user and organizations.
- `api/controllers/owners/repos.js` — Paginated repository browsing.
- `api/models/Config.js` — Key/value configuration, including `github_token`.
- `api/models/Repo.js` — Cached repository PR payload; 30-minute TTL enforced in the tree controller.
- `config/routes.js` — API routes:
  - `GET /api/v1/tree` — Owners.
  - `GET /api/v1/tree/:owner` — Repositories.
  - `GET /api/v1/tree/:owner/:repo` — PR data.
  - `GET|POST /api/v1/tree/:owner/:repo/direct-updates` — Authenticated author-only, one-level merge. Primary action on a PR previews that PR by number; base-node More options exposes direct-child preview. Server checks the token user's GitHub ID against the live PR author and refuses shared head branches among open PRs in the repository before writing. Uses fresh GitHub data and the session user's credential. Checks both refs and SHAs, passes expected head SHA to GitHub. GitHub does not atomically guard the base SHA. Bulk preview refuses more than 100 direct PRs; single-PR preview does not enumerate siblings. A separate chain icon on a PR suggests a linear path from a known behind ancestor among the loaded PRs, including already-current intermediate branches. Discovery stops at foreign or ambiguous heads; siblings are never included. Each listed PR is freshly previewed and checked server-side; confirmed steps run sequentially with the previous verified head SHA as the next expected base. Pending or failed steps stop the chain without reverting prior merges. No forks, rebase, or local clone. The update icon only appears for an authored same-repository PR with confirmed missing base commits. Cache fills/Refresh compare the current branch tips (`baseRef.target.oid...headRef.target.oid`, `behind_by`), not PR snapshot OIDs; old cache entries and failed comparisons show no icon. Closing the results dialog revalidates after a changed/current/requested update.
  - `POST /api/v1/tree/:owner/:repo/refresh` — Refresh PR data.
- `config/blueprints.js` — Automatic blueprint routes disabled. Account/config/bookmark endpoints in `lib/account-routes.js`; `config/http.js` protects the API, sockets disabled.
- `config/policies.js` — No explicit access-control policies configured.
- `config/datastores.js` — SQLite at `.tmp/db.sqlite`.
- `config/bootstrap.js` + `lib/initialize-sqlite.js` — Create missing SQLite tables transactionally on startup, including with production `migrate: 'safe'`. Existing tables/data are preserved; future schema changes need explicit migrations.
- `config/env/production.js` — Production SQLite path supports `SQLITE_PATH`.

Legacy shared token and cache are discarded at startup. `/config` stores an AES-GCM token per account with a key derived from a local master key; cache namespaces rotate with credentials. Registration requires a one-use invitation and terms acceptance. Sessions default to eight fixed hours in dev/prod; the login/registration auto-renew checkbox opts into a 24-hour sliding inactivity window renewed by authenticated API requests, including the initial page session check but excluding automatic tree polls (`lib/session-lifetime.js`). Expiry is checked before renewal. Unexpired sessions can survive restarts when the SQLite database and master key are preserved (`lib/sqlite-session-store.js`, `lib/session-secret.js`). See README for local and TLS LAN setup. Never print or commit tokens, database files, or private repository payloads. Do not assume this application is safe to expose publicly without access-control hardening.

### Frontend

- `assets/src/Language.jsx` — English/Spanish context and language selector on navigation, account/terms and error screens. Saved localStorage `language` takes priority over the first supported `navigator.languages` locale; fallback is English. Updates `<html lang>` and switches text without resetting forms or filters. `assets/src/i18n/messages.mjs` stores bilingual source-phrase pairs; `core.mjs` handles detection, fallback and named interpolation. Translate UI at render time (keep message keys in state), not repository/PR content or filter syntax. Shared `Field` translates its label/hint keys. Unrecognized API errors use localized generic UI messages rather than exposing raw server text.

- `assets/src/Theme.jsx` — Shared System/Light/Dark preference, persisted in localStorage. Synchronizes Bootstrap `data-bs-theme` and React Flow 13's `forceColorMode`. Theme selector lives in Navigation. PR status backgrounds remain pastel with explicit dark text in both modes; SVG exports stay light and independent of the UI theme.

- `vite.config.mjs` — Frontend root `assets/src`, build output `.tmp/public` with a Vite manifest, `components` alias to `assets/src`, development `/api` proxy to Sails. `rollup-plugin-visualizer` runs only in analyze mode; its report stays outside public assets at `.tmp/analysis/bundle.html`.
- `assets/src/Pages/App.jsx` — React root; public account pages and private app shell use React.lazy + localized Suspense fallback with a chunk-error boundary. `PrivateApp.jsx` defines React Router lazy routes for Home, Config, owners, repositories and the graph, with initial-route and navigation loading states. Help is also lazy. Graph JS (React Flow/Dagre) and CSS load only on graph routes; avoid eager imports across these boundaries. Shared account requests live in `assets/src/account-api.js` to avoid importing account UI into navigation.
- `assets/src/Pages/Tree/Tree.jsx` — Lazy graph route and data loader; branch selection is frontend-side. Query-only revalidation behavior is retained by the lazy route.
- `assets/src/Pages/Tree/OwnersList.jsx`, `OwnerRepos.jsx` — Browsing screens.
- `assets/src/Pages/Home.jsx` and `Help.jsx` — Minimal landing page and bilingual guide at `/help` with post-install setup, graph and filter examples (including approval counts), security boundaries, and the browser/server/GitHub data flow.
- `assets/src/Pages/Config.jsx` — Token configuration UI.
- `assets/src/Pages/Tree/TreeRenderer.jsx` — React Flow graph, query state, filter UI, suggestions, and match count.
- `assets/src/Pages/Tree/PRNode.jsx` — Title, PR number to the left of the author, PR link, and branch-focused navigation. Live nodes have a left status stripe with a tooltip/accessibility label: draft gray (takes priority), review required yellow, approved green, changes requested red, and orange for unknown review status. Hovering/focusing the stripe shows each reviewer's latest submitted review from the last 100 reviews (with a truncation notice); cached payloads without reviews prompt a refresh. Conflict backgrounds remain independent. These stripes are not currently included in SVG exports.
- `assets/src/Pages/Tree/RefreshButton.jsx` — Manual refresh forces a GitHub fetch; automatic refresh checks the normal cached endpoint every 30 minutes while the tree tab is visible (an overdue check runs when returning). Automatic checks do not renew the login session, and failures keep the current graph visible.
- `assets/src/Pages/Tree/DependencyEdge.jsx` — Solid connectors with short rounded turns. The shared `helpers/dependencyPath.mjs` adapts the routing offset to the actual gap between handles so the split stays between levels in either orientation.
- `assets/src/Pages/Tree/DownloadButton.jsx` — SVG/PNG download menu. Generates SVG in graph coordinates from React Flow nodes and edges, independent of viewport clipping, and rasterizes that same diagram in the browser for PNG (downscaled if a side exceeds 4096 px). SVG retains links; PNG does not. Empty graphs cannot be exported.

### Graph and filtering pipeline

Helpers live in `assets/src/Pages/Tree/helpers/`:

1. `nodeReducer.js` builds branch-keyed nodes and dependency edges. PR backgrounds reflect mergeability.
2. `branchDelimiter.js` selects a branch's ancestors and descendants, when requested.
3. `prFilters.js` filters nodes and edges, retaining ancestors as dimmed context and highlighting matching PRs.
4. `collapseGraph.mjs` applies local branch collapse after filtering. Views start expanded; Collapse one level folds the deepest visible parents with outgoing edges first, and Expand all clears collapse without clearing the filter or branch focus. Hidden matches still count toward the filter total and are reported separately. Collapse survives filtering and refresh, but resets when entering another repository or branch view. Exports include only the visible nodes and edges.
5. `dagreSolver.mjs` computes a top-to-bottom layout by default, with a left-to-right option saved in localStorage (`tree-orientation`). It minimizes squared edge offsets across the layout axis while preserving sibling order and at least 24 px spacing within each level. Horizontal layout uses nominal 300 × 96 px nodes and a 72 px gap between levels; vertical uses 300 × 60 px and 50 px. `GraphViewport.jsx` updates after filtering (debounced), centering the full diagram at zoom 1. The visible canvas fills the window below the header. Finite navigation bounds use the maximum of viewport size and diagram size plus margins on each axis. Nodes cannot be dragged outside those bounds. Image export uses graph coordinates, independent of live pan/zoom.

The live query supports title text plus `number:`, `author:`, `assignee:`, `label:`, `base:`, `head:`, `draft:`, `review:`, `review-requested:`, `approvals:`, and `conflicts:`. Terms combine with AND; uppercase `OR` separates alternative AND groups (AND takes precedence). Quoted `"OR"` remains literal text; empty OR groups are ignored while typing and never match by themselves. Parentheses are not supported. Quoted values support spaces (e.g. `label:"needs review"`). Review values are `approved`, `changes_requested`, and `review_required`. Boolean values are `true`/`false`. Use `123` or `number:123` to match an exact PR number, without a `#` prefix; quote `"123"` to search for it in titles instead. `assignee:` matches any assigned GitHub login independently of the PR author. `review-requested:` matches pending individual requests from the first 100 review requests per PR, not team requests or submitted reviews. Both qualifiers support `@me`, which resolves to the account authenticated by the configured GitHub token (GraphQL `viewer.login`). Cache entries predating review request metadata are refetched. `approvals:2` matches an exact count of distinct identifiable reviewers with an approved latest decision; `approvals:>=2` is a minimum, and `approvals:<=1` is a maximum. Comments and pending reviews do not supersede decisions. When the latest 100 reviews are truncated, only proven minimums match. Suggestions use a native datalist and loaded repository values. The Quick filters select commits `q` immediately, just like Clear. Its mode is Replace by default; OR adds a separate alternative and AND adds the chosen term to each existing alternative. All loaded PRs always clears the query.

Filtering is local to loaded open PRs (currently at most 100), within the branch-delimited graph. It is not the full GitHub search language. `base:` selects direct targets, unlike branch-focused navigation which includes ancestors and descendants. `head:` selects by the full source branch name alone, without a fork owner prefix. Unknown qualifiers currently yield no matches.

## Pending Work / Backlog

These are observed gaps and proposed follow-ups, not implemented capabilities or authorization to expand an unrelated task.

### High priority — security and correctness

- [ ] Independently audit local multiuser controls before considering any public deployment.
- [ ] Fix/verify GitHub PR ordering (`last: 100` with descending order), add cursor pagination, and expose truncation/loaded totals clearly. Labels are also limited to the first 10 per PR; organization listing requests only the first 100.
- [ ] Extend existing graph/filter tests with branch delimiting, cache expiry, refresh, and GitHub error coverage.
- [ ] Address graph identity collisions: branch-only keys can conflate PRs from forks; replacing dots with underscores can also collide. Define stable identities and dependency resolution.
- [ ] Guard graph traversal against cycles. Filtering has a visited set, but branch delimiter recursion and ancestor traversal do not.
- [ ] Match live filter highlights in exported images.

### Medium priority — filtering and usability

- [ ] Validate unsupported qualifiers, invalid values, and unfinished quotes rather than showing an unexplained empty result.
- [ ] Test datalist behavior across browsers, keyboard navigation, screen readers, and mobile. Consider a dedicated accessible combobox for caret-aware suggestions and larger value lists (currently capped at 50).
- [x] Persist queries in URL search parameter `q` for shareable views and Back/Forward navigation. Typing pushes history after 400 ms idle; Clear commits immediately. Navigation restores the URL query and cancels pending edits; repository/branch links without `q` reset filters. Query-only changes skip loader revalidation; explicit refresh still revalidates.
- [ ] Consider team review requests if needed. Closed/merged states require backend query changes.
- [ ] Distinguish unknown mergeability from genuinely conflict-free PRs (`conflicts:false` currently includes UNKNOWN).
- [ ] Review viewport behavior for sparse matches, long titles, small screens, and filter/action panel overlap. Verify filtering together with refresh and SVG/PNG download in a browser.

### Maintenance and deployment

- [ ] Add React-aware unused-variable/hooks rules to JSX lint coverage; preserve the zero-warnings policy.
- [x] Standardize on npm, one lockfile, npm test scripts, and Node 26.
- [ ] Add CI checks for lint, real tests, and production builds.
- [ ] Refresh README setup/development/deployment documentation and review remaining legacy Grunt tooling and unused dependencies before removal.
- [x] Split frontend by route/feature with lazy loading and an opt-in asset analyzer. Baseline single JS chunk ~763.5 kB became ~235.3 kB entry, ~131.7 kB private shell and ~312.9 kB deferred graph (minified; remaining route/shared chunks are smaller). `npm run test:bundle` guards lazy boundaries and the 500 kB JS budget. The separate react-compiler-runtime `use no memo` bundler warning remains.
- [ ] Verify Docker production workflow, persistent SQLite volume/backups, and configuration. Database data defaults to `.tmp`; `npm run clean` now deletes only `.tmp/public`, preserving the database.
- [ ] Review GitHub client initialization (asynchronous module-level imports), rate-limit/error handling, concurrent refreshes, and cache invalidation when credentials change.

## Working Guidelines

- Keep changes scoped; preserve unrelated work in the working tree.
- Update this document when architecture, commands, filter semantics, or known limitations change.
- Run `npm run lint` and `npm run build` for code changes. Report test/build limitations honestly; the unit suite does not replace browser/API integration testing.
- For UI changes, manually check filtering, branch navigation, refresh, empty states, export, and narrow-screen behavior when a browser is available.
- Preserve dependency context when filtering; do not silently remove ancestors or claim local search covers all GitHub PRs.
