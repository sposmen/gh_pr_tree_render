import test from 'node:test';
import assert from 'node:assert/strict';
import service from '../lib/direct-updates.js';

const args = { owner: 'acme', repo: 'r', base: 'main', head: 'child', number: 12, headSha: 'old', baseSha: 'base' };
const pr = { user: { id: 7 }, state: 'open', mergeable: true, base: { ref: 'main', sha: 'base', repo: { id: 1 } },
  head: { ref: 'child', sha: 'old', repo: { id: 1, owner: { login: 'acme' } } } };
function mock(current, behind, updated = false, sameHead = [{ number: 12 }]) {
  const writes = [];
  return { writes, async request(route, params) {
    if (route === 'GET /user') return { data: { id: 7 } };
    if (route.includes('/branches/')) return { data: { name: current.base.ref, commit: { sha: current.liveBaseSha ?? current.base.sha } } };
    if (route.endsWith('/pulls')) return { data: sameHead };
    if (route.startsWith('PUT')) { writes.push(params); return { status: 202 }; }
    if (route.includes('/compare/')) return { data: { behind_by: params.basehead.endsWith('new') ? 0 : behind } };
    return { data: updated && writes.length ? { ...current, head: { ...current.head, sha: 'new' } } : current };
  } };
}

test('preview lists only direct open PRs and refuses a truncated scope', async () => {
  const node = { baseRef: { target: { oid: 'base' } }, headRef: { target: { oid: 'old' } }, state: 'OPEN', viewerDidAuthor: true, number: 12, headRepository: { id: 1 }, baseRefName: 'main', headRefName: 'child', mergeable: 'MERGEABLE' };
  const result = hasNextPage => service.preview({ async graphql(query, params) {
    assert.match(query, /states:OPEN,baseRefName:\$base/);
    assert.equal(params.base, 'main');
    return { repository: { id: 1, pullRequests: { pageInfo: { hasNextPage }, nodes: [node,
      { ...node, viewerDidAuthor: false }, { ...node, headRepository: null }, { ...node, mergeable: 'CONFLICTING' }, { ...node, mergeable: 'UNKNOWN' }] } } };
  } }, { base: args.base, owner: args.owner, repo: args.repo });
  assert.deepEqual((await result(false)).rows.map(row => row.status), ['Eligible', 'Only the PR author can update it', 'Fork skipped', 'Conflict', 'Unknown']);
  assert.ok((await result(true)).error);
});

test('child preview fetches just the selected PR, including for intermediate branches', async () => {
  const result = await service.preview({ async graphql(query, vars) {
    assert.match(query, /pullRequest\(number:\$number\)/);
    assert.doesNotMatch(query, /pullRequests\(/);
    assert.equal(vars.number, 12);
    return { repository: { id: 1, pullRequest: { number: 12, state: 'OPEN', viewerDidAuthor: true,
      baseRefOid: 'previous', baseRef: { target: { oid: 'live' } }, headRef: { target: { oid: 'child-tip' } },
      headRepository: { id: 1 }, baseRefName: 'middle', headRefName: 'child', mergeable: 'MERGEABLE' } } };
  } }, { ...args, base: 'middle' });
  assert.deepEqual(result.rows.map(row => [row.number, row.status, row.baseSha, row.headSha]), [[12, 'Eligible', 'live', 'child-tip']]);
});

test('a second open PR on the same branch blocks the write', async () => {
  const client = mock(pr, 1, false, [{ number: 12 }, { number: 20 }]);
  assert.equal(await service.updateChild(client, args), 'Could not isolate this PR branch');
  assert.deepEqual(client.writes, []);
});

test('never writes on stale preview, indirect relationship, fork, conflict, unknown, closed or current PR', async () => {
  for (const [patch, behind, expected] of [
    [{ head: { ...pr.head, sha: 'changed' } }, 1, 'Changed'], [{ base: { ...pr.base, sha: 'changed' } }, 1, 'Changed'],
    [{ base: { ...pr.base, ref: 'other' } }, 1, 'Changed'], [{ head: { ...pr.head, repo: { id: 2 } } }, 1, 'Fork skipped'],
    [{ user: { id: 8 } }, 1, 'Only the PR author can update it'], [{ user: null }, 1, 'Only the PR author can update it'],
    [{ mergeable: false }, 1, 'Conflict'], [{ mergeable: null }, 1, 'Unknown'],
    [{ state: 'closed' }, 1, 'Changed'], [{}, 0, 'Already current']]) {
    const client = mock({ ...pr, ...patch }, behind);
    assert.equal(await service.updateChild(client, args), expected);
    assert.deepEqual(client.writes, []);
  }
});

test('guards the head SHA and distinguishes accepted from confirmed', async () => {
  for (const updated of [true, false]) {
    const client = mock({ ...pr, base: { ...pr.base, sha: 'previous' }, liveBaseSha: 'base' }, 1, updated);
    assert.equal(await service.updateChild(client, args), updated ? 'Updated' : 'Requested; refresh to verify');
    assert.deepEqual(client.writes, [{ owner: 'acme', repo: 'r', pull_number: 12, expected_head_sha: 'old' }]);
  }
});
