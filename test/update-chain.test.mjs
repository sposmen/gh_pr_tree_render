import assert from 'node:assert/strict';
import test from 'node:test';
import { executeChain, withUpdateChains } from '../assets/src/Pages/Tree/helpers/updateChain.mjs';
const pr = (number, baseRefName, headRefName, behindBy = 0) => ({ number, baseRefName, headRefName, behindBy, viewerDidAuthor: true, isCrossRepository: false });
const branches = [pr(1, 'main', 'A', 3), pr(2, 'A', 'B'), pr(3, 'B', 'C'), pr(4, 'A', 'sibling')];

test('offers a path even at a current leaf, without adding siblings', () => {
  const nodes = withUpdateChains(branches);
  assert.equal(nodes[0].updateChain, undefined);
  assert.deepEqual(nodes[2].updateChain.map(p => p.number), [1, 2, 3]);
});
test('no suggestion through foreign, ambiguous, forked or cyclic branches', () => {
  for (const nodes of [branches.map((p,i) => i === 1 ? { ...p, viewerDidAuthor: false } : p),
    branches.map((p,i) => i === 1 ? { ...p, isCrossRepository: true } : p),
    [...branches, pr(5, 'elsewhere', 'B')], [pr(1,'C','A',2), ...branches.slice(1)]]) {
    assert.equal(withUpdateChains(nodes)[2].updateChain, undefined);
  }
});
test('pins the next base to the confirmed output and stops at a pending or failed step', async () => {
  const rows = [1,2,3].map(number => ({ number, headSha: `head${number}`, baseSha: `base${number}` }));
  for (const status of ['Requested; refresh to verify','Conflict','Changed','Already current']) {
    const calls = [];
    await executeChain(rows, async row => {
      calls.push(row.baseSha);
      return row.number === 1 ? { status:'Updated', verifiedHeadSha:'verified' } : { status };
    }, () => {}, new AbortController().signal);
    assert.deepEqual(calls, status === 'Already current' ? ['base1','verified','head2'] : ['base1','verified']);
  }
});
