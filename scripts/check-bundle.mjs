import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const output = new URL('../.tmp/public/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('.vite/manifest.json', output), 'utf8'));
const tree = 'Pages/Tree/Tree.jsx';
const account = 'Pages/Account.jsx';
const shell = 'Pages/PrivateApp.jsx';
const help = 'Pages/Help.jsx';
const routes = ['Pages/Home.jsx', 'Pages/Config.jsx', help, 'Pages/Tree/OwnersList.jsx', 'Pages/Tree/OwnerRepos.jsx', tree];

function dependencies(key, seen = new Set()) {
  if (seen.has(key)) return seen;
  assert.ok(manifest[key], `Missing manifest entry: ${key}`);
  seen.add(key);
  for (const imported of manifest[key].imports || []) dependencies(imported, seen);
  return seen;
}

for (const key of [account, shell, ...routes]) {
  assert.ok(manifest[key]?.isDynamicEntry, `${key} must remain a lazy entry`);
}
assert.ok(!dependencies('index.html').has(account), 'Account must load through Suspense');
assert.ok(!dependencies(account).has(shell), 'Login must not load the private router');
for (const key of ['index.html', account, shell, ...routes.filter(route => route !== help)]) {
  assert.ok(!dependencies(key).has(help), `${key} must not eagerly load Help`);
}
for (const key of ['index.html', account, shell, ...routes.filter(route => route !== tree)]) {
  assert.ok(!dependencies(key).has(tree), `${key} must not eagerly load the graph`);
}
const graphCss = manifest[tree].css || [];
assert.ok(graphCss.length, 'Graph CSS must remain deferred with the graph');
for (const key of dependencies('index.html')) {
  assert.ok(!(manifest[key].css || []).some(css => graphCss.includes(css)), 'Graph CSS must not enter the initial bundle');
}
for (const entry of Object.values(manifest)) {
  if (!entry.file.endsWith('.js')) continue;
  const { size } = await stat(new URL(entry.file, output));
  assert.ok(size < 500_000, `${entry.file} exceeds the 500 kB chunk budget (${size} bytes)`);
}
console.log('Bundle checks passed: lazy routes, isolated graph/CSS, and all JS chunks below 500 kB.');
