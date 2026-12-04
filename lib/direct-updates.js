// Read GitHub directly: the display graph is cached, filtered and keyed by branch name.
const { behindBy } = require('./branch-comparison');
const fields = 'number state viewerDidAuthor headRefName headRef { target { oid } } baseRefName baseRef { target { oid } } mergeable headRepository { id }';
const singleQuery = `query($owner:String!, $repo:String!, $number:Int!) {
  repository(owner:$owner,name:$repo) { id pullRequest(number:$number) { ${fields} } }
}`;
const query = `query($owner:String!, $repo:String!, $base:String!) {
  repository(owner:$owner,name:$repo) {
    id pullRequests(states:OPEN,baseRefName:$base,first:100) {
      pageInfo { hasNextPage }
      nodes { ${fields} }
    }
  }
}`;

async function preview(client, params) {
  const { owner, repo, base, number } = params;
  const single = number !== undefined && number !== null;
  const { repository } = single ? await client.graphql(singleQuery, { owner, repo, number })
    : await client.graphql(query, { owner, repo, base });
  if (!single && repository.pullRequests.pageInfo.hasNextPage) return { error: 'Too many direct PRs' };
  const nodes = single ? [repository.pullRequest].filter(Boolean) : repository.pullRequests.nodes;
  const rows = nodes.map(pr => ({ number: pr.number, head: pr.headRefName,
    headSha: pr.headRef?.target?.oid, baseSha: pr.baseRef?.target?.oid,
    status: pr.viewerDidAuthor !== true ? 'Only the PR author can update it'
      : pr.state !== 'OPEN' ? 'Changed'
      : pr.headRepository?.id !== repository.id ? 'Fork skipped'
      : pr.baseRefName !== params.base || pr.headRefName === params.base ? 'Changed'
      : !pr.headRef?.target?.oid || !pr.baseRef?.target?.oid ? 'Unknown'
      : pr.mergeable === 'CONFLICTING' ? 'Conflict'
      : pr.mergeable === 'MERGEABLE' ? 'Eligible' : 'Unknown'
  }));
  if (single && params.compare && rows[0]?.status === 'Eligible') {
    rows[0].behindBy = await behindBy(client, owner, repo, rows[0].baseSha, rows[0].headSha);
  }
  return { rows };
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function updateChild(client, { owner, repo, base, number, head, headSha, baseSha, compare }, verified = () => {}) {
  const route = { owner, repo, pull_number: number };
  const get = async () => (await client.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', route)).data;
  const containsBase = async sha => await behindBy(client, owner, repo, baseSha, sha) === 0;
  let pr = await get();
  // GitHub recalculates mergeability asynchronously when a parent moves.
  for (let n = 0; compare && pr.mergeable === null && n < 3; n++) {
    await pause(1000);
    pr = await get();
  }
  if (!pr.head.repo || pr.head.repo.id !== pr.base.repo.id) return 'Fork skipped';
  if (pr.state !== 'open' || pr.base.ref !== base || pr.head.ref !== head || head === base ||
      pr.head.sha !== headSha) return 'Changed';
  if (pr.mergeable === false) return 'Conflict';
  if (pr.mergeable !== true) return 'Unknown';
  const { data: viewer } = await client.request('GET /user');
  if (!viewer.id || viewer.id !== pr.user?.id) return 'Only the PR author can update it';
  // Updating a shared head would also change another PR, even with a different base.
  const { data: sameHead } = await client.request('GET /repos/{owner}/{repo}/pulls', {
    owner, repo, state: 'open', head: `${pr.head.repo.owner.login}:${head}`, per_page: 2
  });
  if (sameHead.length !== 1 || sameHead[0].number !== number) return 'Could not isolate this PR branch';
  const { data: liveBase } = await client.request('GET /repos/{owner}/{repo}/branches/{branch}', { owner, repo, branch: base });
  if (liveBase.name !== base || liveBase.commit?.sha !== baseSha) return 'Changed';
  if (await containsBase(headSha)) return 'Already current';
  await client.request('PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch',
    { ...route, expected_head_sha: headSha });
  // A 202 is not completion. Check containment rather than just a changed SHA.
  let after = await get();
  for (let n = 0; compare && after.head.sha === headSha && n < 3; n++) {
    await pause(1000);
    after = await get();
  }
  if (after.state === 'open' && after.base.ref === base && after.head.ref === head && after.head.sha !== headSha && await containsBase(after.head.sha)) {
    verified(after.head.sha);
    return 'Updated';
  }
  return 'Requested; refresh to verify';
}

module.exports = { preview, updateChild };
