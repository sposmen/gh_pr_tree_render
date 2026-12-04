// The loaded tree supplies suggestions, never authority to write. Only follow
// unambiguous same-repository PR edges; do not traverse someone else's PR.
export function withUpdateChains(prs) {
  const heads = new Map();
  for (const pr of prs) {
    if (pr.isCrossRepository === false) heads.set(pr.headRefName, heads.has(pr.headRefName) ? null : pr);
  }
  return prs.map(pr => {
    const path = [], seen = new Set();
    let start = -1;
    for (let p = pr; p && heads.get(p.headRefName) === p && p.viewerDidAuthor === true; p = heads.get(p.baseRefName)) {
      if (seen.has(p.headRefName) || seen.has(p.baseRefName) || p.headRefName === p.baseRefName) return pr;
      seen.add(p.headRefName);
      path.push({ number: p.number, base: p.baseRefName, head: p.headRefName });
      if (p.behindBy > 0) start = path.length - 1;
    }
    return start > 0 ? { ...pr, updateChain: path.slice(0, start + 1).reverse() } : pr;
  });
}

// Each downstream base is pinned to the verified output of its predecessor.
// Never adopt an arbitrary new branch tip after the user has confirmed.
export async function executeChain(rows, update, report, signal) {
  let tip;
  for (const row of rows) {
    if (signal.aborted) return;
    const result = await update({ ...row, baseSha: tip ?? row.baseSha });
    report(row.number, result.status);
    if (result.status === 'Already current') tip = row.headSha;
    else if (result.status === 'Updated' && result.verifiedHeadSha) tip = result.verifiedHeadSha;
    else return;
  }
}
