<div align="center">

# 🌳 GitHub PR Tree

**See how your pull requests connect.**

Explore branch dependencies, find the PRs that matter, and share your repository's tree as an SVG or PNG.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Sails](https://img.shields.io/badge/Sails-1.5-14ACC2?logo=sails.js&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)

[Quick start](#-quick-start) · [Filtering](#-filter-your-tree) · [Development](#-development) · [Limitations](#-current-limitations)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/images/gh_tree_example_dark.png">
  <img src="assets/images/gh_tree_example.png" alt="GitHub PR Tree showing five stacked easyNIS pull requests branching from main" width="720">
</picture>

*Thanks to the [easyNIS contributors](https://github.com/MSaadAsif/easyNIS) for the real-world example of stacked pull requests shown above.*

</div>

## ✨ Features

- **Interactive dependency graph** — Understand how open PRs build on one another, with pan and zoom controls.
- **Branch-focused views** — Follow a branch's ancestors and descendants.
- **Live filtering** — Search titles and combine GitHub-style qualifiers, with suggestions as you type.
- **Dependency context** — Matching PRs are highlighted; their ancestors remain visible and dimmed.
- **Mergeability colors** — Green for mergeable PRs, red for conflicts, yellow for unknown status.
- **Repository browsing** — Explore your GitHub user, organizations, and repositories.
- **Automatic and manual refresh** — Check for updated PRs every 30 minutes while the tree tab is visible, reusing fresh cache entries. The refresh button fetches fresh data on demand.
- **Image export** — Download the filtered diagram as an SVG with links to PRs and branch views, or as a PNG for sharing.
- **English / Español** — Browser-language detection with a language selector on navigation and account screens. Your selection is saved on this browser; unsupported browser languages fall back to English. PR/repository content and filter qualifiers remain unchanged.

## 🚀 Quick start

### Requirements

- **Node.js 26.x**, matching `.nvmrc`, `package.json`, and the Docker image.
- **npm** (included with Node.js).
- A **GitHub personal access token** with access to the repositories you want to visualize. Organization repositories may require additional authorization under your organization's policies.

### Install and run

```bash
git clone https://github.com/sposmen/gh_pr_tree_render.git
cd gh_pr_tree_render
npm ci
node scripts/invite.js
# Run the printed export command in this shell, then:
npm start
```

`npm start` builds the frontend and starts the production server.

1. Register at `/register` using the invitation, then open `/config`. For each additional account, generate a fresh invitation and restart with its exported hash. Without an invitation registration is closed.
2. Save your [GitHub personal access token](https://github.com/settings/tokens).
3. Go to **[localhost:1337/tree](http://localhost:1337/tree)** and select an owner and repository.

Once signed in, open **[Help](http://localhost:1337/help)** for a walkthrough of token setup, a sample dependency tree, and what the app stores and protects.

> [!WARNING]
> First startup after upgrading removes the legacy shared token and shared cache. Revoke the old token, including any copies in backups. Each account sets its own token. Back up SQLite and the separate `~/.gh-pr-tree/master.key` (override with `APP_KEY_FILE`) securely. The service can decrypt tokens; PR cache contents are not encrypted. Sessions expire after eight fixed hours in development and production. Opting into “Auto-renovar sesión” at login or registration instead uses a 24-hour inactivity timeout: authenticated API requests (including the initial page session check, but excluding automatic tree refreshes) renew both the server deadline and cookie for another 24 hours. Expired sessions cannot be renewed. Unexpired sessions can survive restarts if the SQLite database and master key are preserved.

**Trusted LAN (optional):** keep Vite local. Build and run the Sails server with `APP_LAN_HOST=192.168.1.10 APP_TLS_CERT=/path/to/cert.pem APP_TLS_KEY=/path/to/key.pem npm start` (replace the address and paths). Use a certificate trusted by clients with the LAN hostname/IP in its SAN. Open `https://<host>:1337`, restrict the firewall to the intended network, and do not forward this port on the router. Without TLS configuration the native server binds to loopback.

### Open a tree directly

```text
http://localhost:1337/tree/<OWNER>/<REPO>
http://localhost:1337/tree/<OWNER>/<REPO>/<BRANCH>
```

The optional branch path focuses the graph on that branch's ancestors and descendants.

### Asset analysis and lazy loading

Run `npm run build:analyze`, then open `.tmp/analysis/bundle.html` in a browser (on macOS: `open .tmp/analysis/bundle.html`). The report includes module contributions and gzip/Brotli estimates; it is not included in served production assets.

Account screens and the private app shell load with `React.lazy` and a translated `Suspense` fallback. Private pages load through React Router lazy routes. React Flow, Dagre and graph CSS are downloaded only when opening a repository graph—not on login, Home, Help, Config or repository browsing. Router loading states handle route/data loading; `Suspense` alone does not split code or handle ordinary API requests. Failed chunk downloads show the error screen.

## 🔎 Filter your tree

Pick a **Quick filter** for PRs assigned to you, your review requests, PRs you opened, conflicts, drafts, or fewer than two approvals. A preset replaces the current query by default. Choose **OR** to add an alternative or **AND** to require the preset in every existing alternative. You can edit the resulting query or share its URL. **All loaded PRs** always clears it.

Type in the filter field to update the graph immediately. Suggestions include supported qualifiers and authors, assignees, labels, requested reviewers, and branch names from the loaded PRs.

| Filter | Example | Matches |
| --- | --- | --- |
| Title | `login` | PRs whose titles contain the text |
| Author | `author:octocat` | PRs opened by a user |
| Assignee | `assignee:octocat` or `assignee:@me` | PRs assigned to a user, regardless of who opened them. `@me` uses the GitHub account connected in Settings. |
| Label | `label:bug` | PRs with a label |
| Base branch | `base:main` | PRs targeting that branch directly |
| Head branch | `head:feature/login` | PRs from that branch name (without a fork owner prefix) |
| Requested reviewer | `review-requested:octocat` or `review-requested:@me` | PRs with a pending review request for that individual user, not a team. `@me` uses the connected GitHub account. |
| Draft status | `draft:false` | PRs that are not drafts |
| Review decision | `review:approved` | PRs with an approved review decision |
| Approval count | `approvals:2`, `approvals:>=2`, `approvals:<=1` | Exactly two, at least two, or at most one distinct reviewer whose latest decision is an approval |
| Conflicts | `conflicts:true` | PRs reported as conflicting |

**Combine terms with spaces (AND)** — all terms must match within a group. Use uppercase **OR** for alternatives; AND takes precedence:

```text
author:octocat draft:false
base:main label:bug
label:"needs review" login
review:changes_requested
author:ana OR label:bug
author:ana draft:false OR label:urgent
```

The last example matches non-draft PRs by Ana **or** any urgent PR. Quoted `"OR"` is literal title text. Empty OR groups are ignored while typing (a trailing `OR` keeps the preceding group active); parentheses are not supported.

Review values: `approved`, `changes_requested`, `review_required`. Approval counts ignore comments and pending reviews. A later request for changes or dismissal supersedes an approval. If the review history is truncated at 100, only a minimum proven by the loaded reviews can match. Counts are not a check of GitHub’s branch protection rules.

The counter shows matching PRs, not the additional ancestor nodes retained for context. Use **Clear** to return to the full branch/repository view.

> [!NOTE]
> This is local filtering over the loaded open PRs, not GitHub's complete search language. Unknown qualifiers return no matches. `conflicts:false` currently includes PRs with unknown mergeability.

## 🐳 Docker

Build the image and run it with persistent SQLite storage:

```bash
docker build -t gh-pr-tree .
docker run -d --name gh-pr-tree \
  -p 127.0.0.1:1337:1337 \
  -e APP_INVITE_HASH -e sails_explicitHost=0.0.0.0 \
  -e APP_KEY_FILE=/keys/master.key -v gh-pr-tree-keys:/keys \
  -v gh-pr-tree-data:/data \
  --restart unless-stopped \
  gh-pr-tree
```

Open [localhost:1337/config](http://localhost:1337/config) to configure your token.
The image installs dependencies with `npm ci` using `package-lock.json`, then builds frontend assets once; startup does not reinstall dependencies or rebuild. npm is the only supported package manager; Yarn configuration and lockfiles have been removed.
The database is stored at `/data/app.sqlite` in the named volume.

```bash
docker logs -f gh-pr-tree
docker stop gh-pr-tree
docker start gh-pr-tree
```

Alternatively, use Compose (choose this or the standalone container, not both on the same port):

```bash
docker compose build
docker compose up -d
docker compose logs -f
docker compose down
```

Compose preserves its data volume on `down`; **`down -v` deletes it, including your saved token**.
Both examples bind to localhost only. Existing databases from the old Compose `tmp` volume are not automatically migrated to the new `data` volume; back them up before switching. Do not mount the source directory or host `node_modules` over this production image.

## 🛠 Development

```bash
npm run start:dev
```

Runs **Vite at [localhost:9000](http://localhost:9000)** and **Sails at localhost:1337** in parallel. Vite proxies `/api` requests to Sails.

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | Frontend and backend development servers |
| `npm start` | Build and start in production mode |
| `npm run build` | Create production assets in `.tmp/public` |
| `npm run build:analyze` | Build and generate an interactive asset treemap at `.tmp/analysis/bundle.html` |
| `npm run test:bundle` | Build and check lazy route boundaries, deferred graph CSS and the 500 kB JS chunk budget |
| `npm run start-app` | Start the production server with existing assets |
| `npm run lint` | ESLint with zero warnings |
| `npm test` | Run lint and Node's built-in test runner |

Tests cover filter matching, ancestor preservation, empty results, and Dagre layout compatibility. ESLint 10 uses `eslint.config.mjs` and checks JavaScript, JSX, and Vite configuration. Core unused-variable checks are disabled for JSX because they do not recognize component usages.

### Project map

```text
api/
  controllers/       GitHub queries, browsing, cache and refresh
  models/            Token configuration and repository cache
assets/src/
  Pages/Tree/        Graph UI, filters, navigation and image export
    helpers/         Graph construction, layout and query matching
config/              Sails routes, database and server configuration
vite.config.mjs      Frontend build and development proxy
test/                Automated graph/filter tests
```

**How it works:** GitHub GraphQL → SQLite-backed cache → branch graph → optional branch focus → Dagre layout → live filters → React Flow.

See [AGENTS.md](AGENTS.md) for detailed architecture, working guidelines, and the prioritized technical backlog.

### Storage

SQLite defaults to `.tmp/db.sqlite`. In production, set `SQLITE_PATH` to use another location:

```bash
SQLITE_PATH=/path/to/data/app.sqlite npm run start-app
```

Ensure the parent directory exists and is writable. Back up the database if you want to preserve configuration and cached data.

> [!CAUTION]
> `npm run clean` removes only `.tmp/public` (generated assets), preserving the SQLite database. Treat the database as sensitive because it contains your GitHub token.

## 🚧 Current limitations

- The PR query loads **up to 100 open PRs**, without pagination. Its ordering needs verification before relying on it to select the most recent PRs.
- Only the first **10 labels per PR** are fetched, which can affect label filtering.
- Branch-based identities can collide for PRs from forks; graph traversal also needs cycle hardening.
- Filter queries are not yet persisted in URLs.
- Image exports do not reproduce all live graph styles, such as review stripes.
- Public deployment requires security hardening; broader automated coverage and CI are pending.

## 🤝 Contributing

Bug reports and focused improvements are welcome. Include reproduction steps for issues, but **never share tokens or private repository data**.

For code changes, run:

```bash
npm run lint
npm run build
```

For UI changes, also check branch navigation, filtering, refresh, empty states, SVG/PNG export, and narrow-screen layouts.

---

Built with [Sails](https://sailsjs.com/), [React](https://react.dev/), [React Flow](https://reactflow.dev/), [Dagre](https://github.com/dagrejs/dagre), and [Vite](https://vite.dev/).
