// Apply collapse after branch focus and filtering, without changing which PRs match.
export function collapseGraph({ nodes, edges, matchedIds }, collapsedIds) {
  const children = new Map(nodes.map(({ id }) => [id, []]));
  const roots = new Set(children.keys());
  const graphEdges = edges.filter(({ source, target }) => children.has(source) && children.has(target));
  for (const { source, target } of graphEdges) {
    children.get(source).push(target);
    roots.delete(target);
  }

  function walk(start, stopAt = new Set()) {
    const visited = new Set();
    const pending = [...start];
    while (pending.length) {
      const id = pending.pop();
      if (visited.has(id)) continue;
      visited.add(id);
      if (!stopAt.has(id)) pending.push(...children.get(id));
    }
    return visited;
  }

  // Nodes reachable through another expanded parent stay visible. Leave rootless
  // components alone rather than hiding a malformed cycle with no way to reopen it.
  const reachable = walk(roots);
  const active = new Set([...collapsedIds].filter(id => reachable.has(id) && children.get(id).length));
  const visible = active.size ? walk(roots, active) : reachable;
  const hidden = new Set([...reachable].filter(id => !visible.has(id)));

  // Walk the displayed levels in order. The last level with outgoing edges
  // is the next one to collapse; leaves and already collapsed nodes are skipped.
  let collapseNext = [];
  const seen = new Set(roots);
  let level = [...roots];
  while (level.length) {
    const parents = level.filter(id => !active.has(id) && children.get(id).length);
    if (parents.length) collapseNext = parents;
    level = [];
    for (const id of parents) {
      for (const child of children.get(id)) {
        if (!seen.has(child)) { seen.add(child); level.push(child); }
      }
    }
  }

  return {
    collapseNext,
    nodes: nodes.filter(({ id }) => !hidden.has(id)).map(node => {
      const { id } = node;
      if (!reachable.has(id) || !children.get(id).length) return node;
      const collapsed = active.has(id);
      const hiddenMatches = collapsed
        ? [...walk(children.get(id), visible)].filter(child => hidden.has(child) && matchedIds.has(child)).length
        : 0;
      return { ...node, data: { ...node.data, subtree: { collapsed, hiddenMatches } } };
    }),
    edges: graphEdges.filter(({ source, target }) => !active.has(source) && !hidden.has(source) && !hidden.has(target)),
    hiddenMatches: [...hidden].filter(id => matchedIds.has(id)).length,
  };
}
