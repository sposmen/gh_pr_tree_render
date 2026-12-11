import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, Book, BoxArrowUpRight, BrowserChrome, Database,
  Diagram3, Github, Key, PersonCheck, Server, ShieldLock,
} from 'react-bootstrap-icons';
import { useLanguage } from '../Language';
import './Help.scss';

const protections = [
  { Icon: PersonCheck, title: 'Your account', body: 'Registration requires a single-use invitation. The app stores an Argon2id password hash, not your password. Repository and settings requests require a signed-in session.' },
  { Icon: Key, title: 'Your GitHub token', body: 'The server stores the token encrypted with AES-GCM using a key derived per account. Settings never show the token again, but the server can decrypt it to query GitHub. Use only an installation you trust.' },
  { Icon: ShieldLock, title: 'Your session', body: 'By default, sessions expire 8 hours after sign-in. If you opt in to auto-renew, they expire after 24 hours without an authenticated request. Only enable it on trusted devices.' },
];

const flow = [
  { Icon: BrowserChrome, title: 'Browser', body: 'React builds the tree from PR metadata. Branch focus, filtering and image export run in the browser.' },
  { Icon: Server, title: 'App server', body: 'Sails checks your session, reads the cache and uses your token when it needs to query GitHub.' },
  { Icon: Github, title: 'GitHub', body: 'The app uses GraphQL to read repository and PR metadata. It does not merge PRs, push commits or change GitHub settings.' },
];

function Section({ id, title, children }) {
  const { t } = useLanguage();
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="help-section">
      <h2 id={`${id}-title`} className="h3 fw-bold mb-3">{t(title)}</h2>
      {children}
    </section>
  );
}

function GettingStarted() {
  const { t } = useLanguage();
  const steps = [
    {
      title: 'Create a GitHub token',
      body: 'Set an expiration and grant only the access you need. For a classic token, private repos usually need repo (a broad scope that includes write access). Organization discovery may need read:org, not admin:org. Your organization may require approval or SSO authorization.',
      action: <a className="link-offset-2" href="https://github.com/settings/tokens" target="_blank" rel="noreferrer">
        {t('Manage tokens on GitHub')} <BoxArrowUpRight aria-hidden="true" size={12} />
      </a>,
    },
    {
      title: 'Save it in Settings',
      body: 'Once signed in, open Settings → GitHub connection. Paste the token into GitHub token and select Save token. “Token saved” confirms storage; try opening a repository to verify access.',
      action: <Link className="link-offset-2" to="/config">{t('Open settings')}</Link>,
    },
    {
      title: 'Open your first tree',
      body: 'Choose an owner and repository in Tree, or try the public facebook/react repository. If a repository fails to load, check the token’s expiration, permissions and organization access.',
      action: <><Link className="link-offset-2" to="/tree">{t('Browse repositories')}</Link>
        <Link className="link-offset-2" to="/tree/facebook/react"><code>facebook/react</code></Link></>,
    },
  ];
  return (
    <ol className="row row-cols-1 row-cols-lg-3 g-3 list-unstyled mb-0" role="list">
      {steps.map(({ title, body, action }, index) => (
        <li className="col" key={title}>
          <div className="help-card d-flex flex-column h-100">
            <span className="help-tile mb-3" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <h3 className="h5 fw-semibold">{t(title)}</h3>
            <p className="text-body-secondary">{t(body)}</p>
            <div className="d-flex flex-wrap gap-3 mt-auto">{action}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function GraphGuide() {
  const { t } = useLanguage();
  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <div className="help-card h-100">
          <h3 className="h5 fw-semibold">{t('Follow a chain of PRs')}</h3>
          <p className="text-body-secondary">{t('Each node represents a branch. An arrow connects a PR’s base branch to the branch it would merge from. Here, feature/ui targets feature/api, which in turn targets main.')}</p>
          <p>{t('Update your PR from its base on the PR node. The base node also lists direct children under More options; only your own PRs can be updated. For a fine-grained token, allow Contents: read for comparisons and Pull requests: write to update branches. Write access is not needed for browsing.')}</p>
          <div className="help-example mb-3" aria-hidden="true">
            <code>main</code><ArrowRight /><code>feature/api</code><ArrowRight /><code>feature/ui</code>
          </div>
          <p className="mb-2">{t('Use the search icon on a PR node to focus on that branch and its dependencies.')}</p>
          <p className="mb-2">{t('The graph is vertical and fully expanded by default. You can switch to Horizontal or use Collapse one level to fold the deepest branches first. Use the control on a node to hide or show its descendants, or Expand all to reopen every branch without clearing the filter. The filter count includes hidden matches.')}</p>
          <p className="mb-0 text-body-secondary">
            {t('Find non-draft PRs targeting main with')} <code>base:main draft:false</code>. {t('Filters only search loaded open PRs (up to 100), not the whole repository.')}
          </p>
        </div>
      </div>
      <div className="col-lg-5">
        <div className="help-card h-100">
          <h3 className="h5 fw-semibold">{t('Node color legend')}</h3>
          <p className="text-body-secondary">{t('The node background shows whether GitHub reports merge conflicts:')}</p>
          <ul className="list-unstyled d-flex flex-wrap gap-2">
            <li className="help-status help-status--mergeable">{t('Mergeable')}</li>
            <li className="help-status help-status--conflicting">{t('Conflicting')}</li>
            <li className="help-status help-status--unknown">{t('Unknown')}</li>
          </ul>
          <p className="mb-2">{t('The left stripe shows draft or review status. Hover over it or focus it with the keyboard to see review details.')}</p>
          <p className="mb-2">{t('PR data refreshes every 30 minutes while the tree is visible. Use Refresh to fetch fresh data immediately.')}</p>
          <p className="text-body-secondary mb-0">{t('Use the download menu to export the tree as an SVG with links or a PNG image.')}</p>
        </div>
      </div>
    </div>
  );
}

const filterExamples = [
  ['login', 'PRs with “login” in the title.'],
  ['number:123', 'Find PR number 123 exactly.'],
  ['author:ana', 'PRs opened by Ana.'],
  ['assignee:@me', 'PRs assigned to you, even if someone else opened them.'],
  ['review-requested:@me', 'PRs with a pending review request for you.'],
  ['label:"needs review"', 'PRs with the label “needs review”. Use quotes for labels with spaces.'],
  ['head:feature/login base:main', 'PRs from feature/login that target main. Both conditions must match.'],
  ['review:approved draft:false', 'PRs approved by GitHub’s review decision that are not drafts.'],
  ['assignee:@me OR conflicts:true', 'PRs assigned to you or with merge conflicts. Either condition can match.'],
];

function FilterExamples({ examples }) {
  const { t } = useLanguage();
  return (
    <ul className="ps-3 mb-3">
      {examples.map(([query, description]) => (
        <li className="mb-1" key={query}><code>{query}</code> — {t(description)}</li>
      ))}
    </ul>
  );
}

function FilterGuide() {
  const { t } = useLanguage();
  return (
    <div className="help-card">
      <p className="mb-2">{t('Type a query in the tree’s filter box. Spaces combine conditions with AND; uppercase OR adds alternatives.')}</p>
      <FilterExamples examples={filterExamples} />
      <p className="mb-2">{t('In Quick filters, use Replace to start a new search, OR to add an alternative, or AND to narrow the current search.')}</p>
      <p className="mb-0 text-body-secondary">{t('Filters only search loaded open PRs (up to 100), not the whole repository.')}</p>
    </div>
  );
}

const approvalExamples = [
  ['approvals:>=2', 'At least two approvals. Use this if your team requires two.'],
  ['approvals:<=1', 'Zero or one approval. Find PRs that still need to reach two.'],
  ['approvals:2', 'Exactly two approvals.'],
  ['approvals:<=2', 'At most two approvals, including PRs with exactly two.'],
  ['base:main approvals:>=2', 'At least two approvals and targeting main.'],
];

function ApprovalGuide() {
  const { t } = useLanguage();
  return (
    <div className="help-card">
      <p className="mb-2">{t('Paste one of these queries into the tree filter, or choose “Fewer than 2 approvals” from Quick filters to find PRs with zero or one approval.')}</p>
      <FilterExamples examples={approvalExamples} />
      <p className="mb-0 text-body-secondary">{t('The count uses each reviewer’s latest decision. Exact and maximum counts require the full review history to be loaded. This filter does not check GitHub branch protection rules.')}</p>
    </div>
  );
}

function SecurityGuide() {
  const { t } = useLanguage();
  return (
    <>
      <div className="row row-cols-1 row-cols-lg-3 g-3">
        {protections.map(({ Icon, title, body }) => (
          <div className="col" key={title}>
            <div className="help-card h-100">
              <span className="help-tile mb-3"><Icon aria-hidden="true" /></span>
              <h3 className="h5 fw-semibold">{t(title)}</h3>
              <p className="text-body-secondary mb-0">{t(body)}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="help-note mt-3">
        <h3 className="h6 fw-bold">{t('What you can do')}</h3>
        <ul className="ps-3 mb-0">
          <li>{t('If you no longer need access, remove the token in Settings and revoke it on GitHub. Removing it here does not revoke it on GitHub.')}</li>
          <li>{t('Sign out on shared devices. Image exports of private trees can contain PR titles, and SVGs can also contain links.')}</li>
          <li>{t('Use the app locally or over HTTPS on a trusted network. This installation is not intended for direct public exposure.')}</li>
        </ul>
      </div>
    </>
  );
}

function RuntimeGuide() {
  const { t } = useLanguage();
  return (
    <>
      <ol className="help-flow list-unstyled mb-3" role="list">
        {flow.map(({ Icon, title, body }, index) => (
          <li className="help-card position-relative" key={title}>
            {index > 0 && <span className="help-flow-arrow" aria-hidden="true">
              <ArrowDown className="d-lg-none" /><ArrowRight className="d-none d-lg-inline" />
            </span>}
            <Icon className="text-primary mb-2" size={22} aria-hidden="true" />
            <h3 className="h5 fw-semibold">{t(title)}</h3>
            <p className="text-body-secondary mb-0">{t(body)}</p>
          </li>
        ))}
      </ol>
      <div className="help-note d-flex align-items-start gap-3">
        <Database className="text-primary flex-shrink-0 mt-1" size={20} aria-hidden="true" />
        <div>
          <h3 className="h6 fw-bold">{t('Local storage: SQLite')}</h3>
          <p className="mb-2">{t('The server stores accounts, sessions, encrypted tokens and a separate PR cache for each account. Cached PR metadata is not encrypted; the administrator should protect the database, backups and the separate master key.')}</p>
          <p className="mb-0">{t('The server reuses PR results for up to 30 minutes before fetching them again on request. Refresh bypasses that wait. The 30 minutes control freshness, not when stored data is deleted.')}</p>
        </div>
      </div>
    </>
  );
}

const sections = [
  { id: 'setup', title: 'Getting started', Guide: GettingStarted },
  { id: 'graph', title: 'Read the tree', Guide: GraphGuide },
  { id: 'filters', title: 'Filter the tree', Guide: FilterGuide },
  { id: 'approvals', title: 'Filter by approvals', Guide: ApprovalGuide },
  { id: 'security', title: 'Security and privacy', Guide: SecurityGuide },
  { id: 'architecture', title: 'How it works', Guide: RuntimeGuide },
];

export function Component() {
  const { t } = useLanguage();
  return (
    <article className="help-page d-grid gap-4 py-2 pb-4">
      <header className="help-hero rounded-4 p-4 p-sm-5">
        <div>
          <p className="help-kicker small fw-semibold text-uppercase mb-2"><Book className="me-2" aria-hidden="true" />{t('User guide')}</p>
          <h1 className="display-5 fw-bold mb-2">{t('Help')}</h1>
          <p className="lead mb-0">{t('Connect GitHub, explore your first tree and see how the app handles your data.')}</p>
        </div>
        <Diagram3 className="help-hero-icon d-none d-md-block" aria-hidden="true" />
      </header>
      <nav className="d-flex flex-wrap gap-2" aria-label={t('On this page')}>
        {sections.map(({ id, title }) => <a className="btn btn-sm btn-outline-secondary rounded-pill px-3" key={id} href={`#${id}`}>{t(title)}</a>)}
      </nav>
      {sections.map(({ id, title, Guide }) => <Section id={id} title={title} key={id}><Guide /></Section>)}
    </article>
  );
}
