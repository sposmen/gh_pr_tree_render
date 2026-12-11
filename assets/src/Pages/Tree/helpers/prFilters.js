const tokenize = (query) => query.match(/(?:[^\s"]+|"[^"]*"?)+/g) || [];
const normalize = (value) => String(value || '').toLowerCase();
const quote = (value) => /\s/.test(value) ? `"${value}"` : value;
const prNumberPattern = /^\d+$/;
const hasPRNumber = (pr) => Number.isInteger(pr.number) && pr.number > 0;
const resolveLogin = (value, viewerLogin) => value === '@me' ? normalize(viewerLogin) : value;

function matchesApprovals(reviews, value) {
  const match = /^(>=|<=)?(\d+)$/.exec(value);
  if (!match || !Array.isArray(reviews?.nodes)) return false;
  const target = Number(match[2]);
  if (!Number.isSafeInteger(target)) return false;

  // Reviews arrive oldest to newest. A comment is not a new review decision.
  const decisions = new Map();
  for (const review of reviews.nodes) {
    const login = normalize(review?.author?.login);
    if (login && ['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state)) {
      decisions.set(login, review.state);
    }
  }
  const count = [...decisions.values()].filter(state => state === 'APPROVED').length;
  // A truncated history can prove a minimum, but not a maximum or an exact count.
  if (match[1] === '>=') return count >= target;
  if (reviews.pageInfo?.hasPreviousPage !== false) return false;
  return match[1] === '<=' ? count <= target : count === target;
}

// OR separates AND groups. Quoted "OR" remains literal title text.
function groupTerms(tokens) {
  const groups = [[]];
  for (const token of tokens) {
    if (token === 'OR') { groups.push([]); }
    else { groups[groups.length - 1].push(token); }
  }
  return groups.filter(group => group.length);
}

export function applyQuickFilter(query, preset, mode) {
  if (!preset || mode === 'replace') return preset;
  const groups = groupTerms(tokenize(query));
  if (!groups.length) return preset;
  // Close an unfinished quote before adding a new term; the existing match is unchanged.
  const complete = token => (token.match(/"/g)?.length || 0) % 2 ? `${token}"` : token;
  const terms = groups.map(group => group.map(complete));
  if (mode === 'or') {
    if (!terms.some(group => group.length === 1 && group[0] === preset)) terms.push([preset]);
  } else {
    // (A OR B) AND P is A P OR B P in the query language (no parentheses).
    for (const group of terms) {
      if (!group.includes(preset)) group.push(preset);
    }
  }
  return terms.map(group => group.join(' ')).join(' OR ');
}

export function matchesPR(pr, query, viewerLogin) {
  const tokens = tokenize(query);
  if (!tokens.length) { return true; }
  // Ignore unfinished empty groups while typing, never treat them as matches.
  return groupTerms(tokens).some(group => group.every((token) => {
    const separator = token.indexOf(':');
    const key = separator < 0 ? '' : normalize(token.slice(0, separator));
    const value = normalize((separator < 0 ? token : token.slice(separator + 1)).replaceAll('"', ''));
    if (key === 'number' || (separator < 0 && prNumberPattern.test(token))) {
      return hasPRNumber(pr) && prNumberPattern.test(value) && pr.number === Number(value);
    }
    switch (key) {
      case 'author': return normalize(pr.author?.login) === value;
      case 'assignee': {
        const login = resolveLogin(value, viewerLogin);
        return Boolean(login) && (pr.assignees?.nodes || []).some(assignee => normalize(assignee?.login) === login);
      }
      case 'label': return (pr.labels?.nodes || []).some(label => normalize(label.name) === value);
      case 'base': return normalize(pr.baseRefName) === value;
      case 'head': return Boolean(value) && normalize(pr.headRefName) === value;
      case 'review-requested': {
        const login = resolveLogin(value, viewerLogin);
        return Boolean(login) && (pr.reviewRequests?.nodes || []).some(request => normalize(request?.requestedReviewer?.login) === login);
      }
      case 'draft': return ['true', 'false'].includes(value) && Boolean(pr.isDraft) === (value === 'true');
      case 'review': return normalize(pr.reviewDecision) === value;
      case 'approvals': return matchesApprovals(pr.reviews, value);
      case 'conflicts': return ['true', 'false'].includes(value) && (pr.mergeable === 'CONFLICTING') === (value === 'true');
      case '': return normalize(pr.title).includes(value);
      default: return false;
    }
  }));
}

export function filterGraph(nodes, edges, query, viewerLogin) {
  const matches = nodes.filter(node => node.type === 'prNode' && matchesPR(node.data, query, viewerLogin));
  const matched = new Set(matches.map(node => node.id));
  if (!query.trim()) { return { nodes, edges, count: matches.length, matchedIds: matched }; }
  const visible = new Set(matched);
  const parents = new Map();
  edges.forEach(edge => parents.set(edge.target, [...(parents.get(edge.target) || []), edge.source]));
  const pending = [...matched];
  while (pending.length) {
    (parents.get(pending.pop()) || []).forEach(id => {
      if (!visible.has(id)) { visible.add(id); pending.push(id); }
    });
  }
  return {
    count: matches.length,
    matchedIds: matched,
    nodes: nodes.filter(node => visible.has(node.id)).map(node => ({
      ...node,
      style: { ...node.style, opacity: matched.has(node.id) ? 1 : 0.35,
        boxShadow: matched.has(node.id) ? '0 0 0 2px #2563eb' : 'none' }
    })),
    edges: edges.filter(edge => visible.has(edge.source) && visible.has(edge.target))
  };
}

export function getQuickFilters(viewerLogin) {
  const personal = viewerLogin ? [
    ['Assigned to me', 'assignee:@me'],
    ['Review requested from me', 'review-requested:@me'],
    ['Opened by me', `author:${viewerLogin}`]
  ] : [];
  return [
    ['All loaded PRs', ''],
    ...personal,
    ['With conflicts', 'conflicts:true'],
    ['Drafts', 'draft:true'],
    ['Fewer than 2 approvals', 'approvals:<=1']
  ];
}

export function filterSuggestions(prs, query, viewerLogin) {
  const tokens = tokenize(query);
  const current = /\s$/.test(query) ? '' : (tokens.pop() || '');
  const prefix = /\s$/.test(query) ? query : query.slice(0, query.length - current.length);
  const options = ['number:', 'author:', 'assignee:', 'label:', 'base:', 'head:', 'draft:true', 'draft:false',
    'review:approved', 'review:changes_requested', 'review:review_required', 'review-requested:',
    'approvals:', 'approvals:0', 'approvals:1', 'approvals:2', 'approvals:>=2', 'approvals:<=1', 'conflicts:true', 'conflicts:false'];
  if (viewerLogin) { options.push('assignee:@me', 'review-requested:@me'); }
  if (tokens.length && tokens[tokens.length - 1] !== 'OR') { options.unshift('OR'); }
  prs.forEach(pr => {
    if (hasPRNumber(pr)) { options.push(String(pr.number), `number:${pr.number}`); }
    if (pr.author?.login) { options.push(`author:${quote(pr.author.login)}`); }
    (pr.assignees?.nodes || []).forEach(assignee => {
      if (assignee?.login) { options.push(`assignee:${assignee.login}`); }
    });
    (pr.reviewRequests?.nodes || []).forEach(request => {
      const login = request?.requestedReviewer?.login;
      if (login) { options.push(`review-requested:${login}`); }
    });
    options.push(`base:${quote(pr.baseRefName)}`);
    if (pr.headRefName) { options.push(`head:${quote(pr.headRefName)}`); }
    (pr.labels?.nodes || []).forEach(label => options.push(`label:${quote(label.name)}`));
  });
  return [...new Set(options)].filter(option => normalize(option).startsWith(normalize(current)))
    .slice(0, 50).map(option => prefix + option);
}
