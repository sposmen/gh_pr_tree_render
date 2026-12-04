import assert from 'node:assert/strict';
import test from 'node:test';
import comparison from '../lib/branch-comparison.js';

const ref = oid => ({ target: { oid } });
const pr = { viewerDidAuthor: true, isCrossRepository: false, baseRef: ref('base'), headRef: ref('head'), baseRefOid: 'previous-base' };
test('only missing base commits signal an update, not head-only commits or incomparable branches', async () => {
  const nodes = [pr, { ...pr, headRef: ref('ahead') }, { ...pr, headRef: ref('base') },
    { ...pr, headRef: ref('unknown') }, { ...pr, baseRef: null }, { ...pr, viewerDidAuthor: false }, { ...pr, isCrossRepository: true }].map(p => ({ ...p }));
  const pairs = [];
  await comparison.annotateUpdateIcons({ async request(route, { basehead }) {
    pairs.push(basehead);
    const behind_by = { 'base...head': 3, 'base...ahead': 0 }[basehead];
    return { data: { behind_by, ahead_by: 7 } };
  } }, 'owner', 'repo', { pullRequests: { nodes } });
  assert.deepEqual(pairs, ['base...head', 'base...ahead', 'base...unknown']);
  assert.deepEqual(nodes.map(node => node.behindBy), [3, 0, 0, undefined, undefined, undefined, undefined]);
});

test('a permission or rate failure does not break the graph or continue issuing comparisons', async () => {
  let calls = 0;
  const nodes = [{ ...pr }, { ...pr }];
  await comparison.annotateUpdateIcons({ async request() { calls++; throw Object.assign(new Error(), { status: 403 }); } },
    'owner', 'repo', { pullRequests: { nodes } });
  assert.equal(calls, 1);
  assert.ok(nodes.every(node => node.behindBy === undefined));
});
