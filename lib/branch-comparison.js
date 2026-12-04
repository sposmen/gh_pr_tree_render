// Compare commits, not branch names: a PR can be ahead of its base without
// missing anything. Only behind_by counts commits present solely on the base.
async function behindBy(client, owner, repo, baseSha, headSha) {
  if (baseSha === headSha) return 0;
  const { data } = await client.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    owner, repo, basehead: `${baseSha}...${headSha}`, per_page: 1
  });
  if (!Number.isSafeInteger(data.behind_by) || data.behind_by < 0) throw new Error('Unknown comparison');
  return data.behind_by;
}

async function annotateUpdateIcons(client, owner, repo, repository) {
  // Only compare actionable local branches. Run sequentially, on cache fills
  // (not on graph renders); comparison failures must not break read-only use.
  for (const pr of repository.pullRequests.nodes) {
    const base = pr.baseRef?.target?.oid;
    const head = pr.headRef?.target?.oid;
    if (!pr.viewerDidAuthor || pr.isCrossRepository !== false || !base || !head) continue;
    try {
      pr.behindBy = await behindBy(client, owner, repo, base, head);
    } catch (error) {
      if ([401, 403, 429].includes(error.status)) break;
    }
  }
}

module.exports = { behindBy, annotateUpdateIcons };
