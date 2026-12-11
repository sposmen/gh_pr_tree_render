import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import dagre from '@dagrejs/dagre';
import dagreSolver from '../assets/src/Pages/Tree/helpers/dagreSolver.mjs';
import { collapseGraph } from '../assets/src/Pages/Tree/helpers/collapseGraph.mjs';
import { dependencyPath } from '../assets/src/Pages/Tree/helpers/dependencyPath.mjs';

// Frontend helpers are ESM in a CommonJS Sails project.
const source = await readFile(new URL('../assets/src/Pages/Tree/helpers/prFilters.js', import.meta.url), 'utf8');
const { matchesPR, filterGraph, filterSuggestions, getQuickFilters, applyQuickFilter } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const treeNodes = ['main', 'api', 'ui', 'docs'].map(id => ({
  id, type: id === 'main' ? 'baseNode' : 'prNode', data: { title: id }
}));
const treeEdges = [['main', 'api'], ['api', 'ui'], ['main', 'docs']].map(([source, target]) => ({ source, target }));

test('collapse keeps the parent and siblings, and expand all restores the full graph', () => {
  const filtered = filterGraph(treeNodes, treeEdges, '');
  const expanded = collapseGraph(filtered, new Set());
  assert.deepEqual(expanded.nodes.map(node => node.id), ['main', 'api', 'ui', 'docs']);
  assert.equal(expanded.nodes[2].data.subtree, undefined);
  assert.deepEqual(expanded.edges, treeEdges);
  const collapsed = collapseGraph(filtered, new Set(['api']));
  assert.deepEqual(collapsed.nodes.map(node => node.id), ['main', 'api', 'docs']);
  assert.deepEqual(collapsed.edges, [treeEdges[0], treeEdges[2]]);
  assert.deepEqual(collapsed.nodes[1].data.subtree, { collapsed: true, hiddenMatches: 1 });
  assert.equal(collapsed.hiddenMatches, 1);
  assert.deepEqual(collapseGraph(filtered, new Set()), expanded);
});

test('nested collapse persists and hidden matches do not change the filter total', () => {
  const filtered = filterGraph(treeNodes, treeEdges, 'ui');
  const rootCollapsed = collapseGraph(filtered, new Set(['main', 'api']));
  assert.equal(filtered.count, 1);
  assert.deepEqual(rootCollapsed.nodes.map(node => node.id), ['main']);
  assert.deepEqual(rootCollapsed.nodes[0].data.subtree, { collapsed: true, hiddenMatches: 1 });
  assert.equal(rootCollapsed.hiddenMatches, 1);
  const rootReopened = collapseGraph(filtered, new Set(['api']));
  assert.deepEqual(rootReopened.nodes.map(node => node.id), ['main', 'api']);
  assert.equal(rootReopened.hiddenMatches, 1);
  assert.deepEqual(collapseGraph(filtered, new Set()).nodes.map(node => node.id), ['main', 'api', 'ui']);
  const empty = collapseGraph(filterGraph(treeNodes, treeEdges, 'missing'), new Set(['main']));
  assert.deepEqual(empty, { nodes: [], edges: [], hiddenMatches: 0, collapseNext: [] });
});

test('collapse one level progresses from the deepest expanded parents toward the roots', () => {
  const nodes = [...treeNodes, ...['examples', 'ui-fix'].map(id => ({ id, type: 'prNode', data: { title: id } }))];
  const edges = [...treeEdges, { source: 'docs', target: 'examples' }, { source: 'ui', target: 'ui-fix' }];
  const filtered = filterGraph(nodes, edges, '');
  const collapsed = new Set();
  for (const expected of [['ui'], ['api', 'docs'], ['main']]) {
    const view = collapseGraph(filtered, collapsed);
    assert.deepEqual(view.collapseNext, expected);
    expected.forEach(id => collapsed.add(id));
  }
  const atRoot = collapseGraph(filtered, collapsed);
  assert.deepEqual(atRoot.collapseNext, []);
  assert.deepEqual(atRoot.nodes.map(node => node.id), ['main']);
  assert.equal(atRoot.hiddenMatches, 5);
  assert.deepEqual(collapseGraph(filterGraph(nodes, edges, 'examples'), new Set()).collapseNext, ['docs']);
});

test('collapse leaves descendants visible via expanded paths and does not hide rootless cycles', () => {
  const edges = [...treeEdges, { source: 'docs', target: 'ui' }];
  const shared = collapseGraph(filterGraph(treeNodes, edges, ''), new Set(['api']));
  assert.deepEqual(shared.nodes.map(node => node.id), ['main', 'api', 'ui', 'docs']);
  assert.deepEqual(shared.edges, [treeEdges[0], treeEdges[2], edges[3]]);
  assert.equal(shared.hiddenMatches, 0);
  const cycle = [...treeEdges, { source: 'ui', target: 'main' }];
  assert.deepEqual(collapseGraph(filterGraph(treeNodes, cycle, ''), new Set(['api'])).edges, cycle);
});

test('combined PR filters and quoted labels', () => {
  const pr = { title: 'Fix login', author: { login: 'ana' }, isDraft: false, labels: { nodes: [{ name: 'needs review' }] } };
  assert.equal(matchesPR(pr, 'author:ana draft:false label:"needs review" login'), true);
  assert.equal(matchesPR(pr, 'draft:true'), false);
});

test('PR number filters match exactly and combine with other terms', () => {
  const pr = { number: 123, title: 'Fix #12', author: { login: 'ana' } };
  assert.equal(matchesPR(pr, '123 author:ana'), true);
  assert.equal(matchesPR(pr, 'number:123'), true);
  assert.equal(matchesPR(pr, 'number:#123'), false);
  assert.equal(matchesPR(pr, '12 OR number:12'), false);
  assert.equal(matchesPR(pr, '"12"'), true);
  assert.equal(matchesPR(pr, '#123'), false);
  assert.equal(matchesPR({}, 'number:'), false);
  assert.ok(filterSuggestions([pr], '1').includes('123'));
  assert.deepEqual(filterSuggestions([pr], '#1'), []);
  assert.ok(filterSuggestions([pr], 'author:ana number:1').includes('author:ana number:123'));
});

test('assignee filters match any assigned user independently of the author', () => {
  const pr = { author: { login: 'ana' }, assignees: { nodes: [{ login: 'bob' }, { login: 'Carla' }] } };
  assert.equal(matchesPR(pr, 'assignee:CARLA author:ana'), true);
  assert.equal(matchesPR(pr, 'assignee:bob'), true);
  assert.equal(matchesPR(pr, 'assignee:ana OR assignee:car'), false);
  assert.equal(matchesPR(pr, 'assignee:@me', 'carla'), true);
  assert.equal(matchesPR(pr, 'assignee:@me', 'ana'), false);
  assert.equal(matchesPR(pr, 'assignee:@me'), false);
  assert.equal(matchesPR(pr, 'assignee:'), false);
  assert.equal(matchesPR({}, 'assignee:bob'), false);
  assert.equal(matchesPR({ assignees: { nodes: [] } }, 'assignee:@me', 'bob'), false);
  assert.ok(filterSuggestions([pr], 'ass').includes('assignee:'));
  assert.deepEqual(filterSuggestions([pr], 'author:ana assignee:c'), ['author:ana assignee:Carla']);
  assert.ok(filterSuggestions([pr], 'assignee:', 'bob').includes('assignee:@me'));
});

test('head matches the full source branch name, not the target', () => {
  const pr = { headRefName: 'feature/login', baseRefName: 'main' };
  assert.equal(matchesPR(pr, 'head:feature/login base:main'), true);
  assert.equal(matchesPR(pr, 'head:main OR head:login'), false);
  assert.equal(matchesPR(pr, 'head:octocat:feature/login'), false);
  assert.equal(matchesPR({}, 'head:'), false);
  assert.deepEqual(filterSuggestions([pr], 'base:main head:f'), ['base:main head:feature/login']);
});

test('review-requested matches pending individual requests, not submitted reviews', () => {
  const pr = {
    reviewRequests: { nodes: [null, { requestedReviewer: null }, { requestedReviewer: {} }, { requestedReviewer: { login: 'Alice' } }] },
    reviews: { nodes: [{ author: { login: 'bob' }, state: 'APPROVED' }] },
    assignees: { nodes: [{ login: 'carla' }] }
  };
  assert.equal(matchesPR(pr, 'review-requested:alice assignee:carla'), true);
  assert.equal(matchesPR(pr, 'review-requested:@me', 'alice'), true);
  assert.equal(matchesPR(pr, 'review-requested:bob OR review-requested:carla'), false);
  assert.equal(matchesPR(pr, 'review-requested:@me'), false);
  assert.equal(matchesPR(pr, 'review-requested:'), false);
  assert.equal(matchesPR({}, 'review-requested:alice'), false);
  assert.deepEqual(filterSuggestions([pr], 'review-requested:'), ['review-requested:', 'review-requested:Alice']);
  assert.ok(filterSuggestions([], 'review-requested:@', 'alice').includes('review-requested:@me'));
});

test('approval filters count each reviewer’s latest decision, not each submission', () => {
  const review = (login, state) => ({ author: { login }, state });
  const pr = { reviews: { pageInfo: { hasPreviousPage: false }, nodes: [
    review('alice', 'APPROVED'), review('ALICE', 'APPROVED'), review('alice', 'COMMENTED'),
    review('bob', 'APPROVED'), review('bob', 'PENDING'),
    review('carla', 'APPROVED'), review('carla', 'CHANGES_REQUESTED'),
    review('dan', 'APPROVED'), review('dan', 'DISMISSED'), { author: null, state: 'APPROVED' }
  ] } };
  assert.equal(matchesPR(pr, 'approvals:2'), true);
  assert.equal(matchesPR(pr, 'approvals:>=2'), true);
  assert.equal(matchesPR(pr, 'approvals:>=3'), false);
  assert.equal(matchesPR(pr, 'approvals:<=2'), true);
  assert.equal(matchesPR(pr, 'approvals:<=3'), true);
  assert.equal(matchesPR(pr, 'approvals:<=1'), false);
  assert.equal(matchesPR(pr, 'approvals:1 OR approvals:-2 OR approvals:two'), false);
  assert.equal(matchesPR({}, 'approvals:0'), false);
  assert.equal(matchesPR({ reviews: { nodes: [], pageInfo: { hasPreviousPage: false } } }, 'approvals:0'), true);
  pr.reviews.pageInfo.hasPreviousPage = true;
  assert.equal(matchesPR(pr, 'approvals:2'), false);
  assert.equal(matchesPR(pr, 'approvals:>=2'), true);
  assert.equal(matchesPR(pr, 'approvals:<=2'), false);
  assert.ok(filterSuggestions([], 'approvals:>').includes('approvals:>=2'));
  assert.ok(filterSuggestions([], 'approvals:<').includes('approvals:<=1'));
});

test('quick filters use editable queries and omit personal presets without a viewer', () => {
  const queries = login => getQuickFilters(login).map(([, query]) => query);
  assert.deepEqual(queries(), ['', 'conflicts:true', 'draft:true', 'approvals:<=1']);
  assert.deepEqual(queries('alice'), [
    '', 'assignee:@me', 'review-requested:@me', 'author:alice', 'conflicts:true', 'draft:true', 'approvals:<=1'
  ]);
});

test('quick filter modes replace, add an alternative, or constrain every alternative', () => {
  const query = 'author:ana OR label:"needs review"';
  const preset = 'conflicts:true';
  assert.equal(applyQuickFilter(query, preset, 'replace'), preset);
  assert.equal(applyQuickFilter(`${query} OR `, preset, 'or'), `${query} OR ${preset}`);
  assert.equal(applyQuickFilter('label:"needs review', preset, 'and'), `label:"needs review" ${preset}`);
  const combined = applyQuickFilter(query, preset, 'and');
  assert.equal(combined, `author:ana ${preset} OR label:"needs review" ${preset}`);
  assert.equal(matchesPR({ author: { login: 'ana' } }, combined), false);
  assert.equal(matchesPR({ author: { login: 'ana' }, mergeable: 'CONFLICTING' }, combined), true);
  assert.equal(applyQuickFilter(combined, preset, 'and'), combined);
  assert.equal(applyQuickFilter('', preset, 'and'), preset);
  assert.equal(applyQuickFilter(query, '', 'or'), '');
});

test('filter preserves ancestors and excludes unrelated branches', () => {
  const nodes = [
    { id: 'main', data: {} },
    { id: 'fix', type: 'prNode', data: { title: 'Fix login', assignees: { nodes: [{ login: 'bob' }] } } },
    { id: 'other', type: 'prNode', data: { title: 'Other' } },
  ];
  const edges = [{ source: 'main', target: 'fix' }, { source: 'main', target: 'other' }];
  const filtered = filterGraph(nodes, edges, 'login');
  assert.deepEqual(filtered.nodes.map(node => node.id), ['main', 'fix']);
  assert.equal(filtered.count, 1);
  assert.equal(filtered.edges.length, 1);
  assert.equal(filterGraph(nodes, edges, 'missing').nodes.length, 0);
  assert.deepEqual(filterGraph(nodes, edges, 'assignee:@me', 'bob'), filtered);
});

test('OR alternatives with AND precedence', () => {
  const query = 'author:ana draft:false OR label:urgent';
  assert.equal(matchesPR({ author: { login: 'ana' }, isDraft: false }, query), true);
  assert.equal(matchesPR({ author: { login: 'ana' }, isDraft: true }, query), false);
  assert.equal(matchesPR({ author: { login: 'bob' }, isDraft: true, labels: { nodes: [{ name: 'urgent' }] } }, query), true);
  assert.equal(matchesPR({ author: { login: 'bob' } }, query), false);
  assert.equal(matchesPR({ title: 'third' }, 'first OR second OR third'), true);
});

test('quoted OR stays literal and unfinished groups do not match everything', () => {
  assert.equal(matchesPR({ title: 'either OR both' }, '"OR"'), true);
  assert.equal(matchesPR({ title: 'nothing' }, '"OR"'), false);
  assert.equal(matchesPR({ labels: { nodes: [{ name: 'bug OR feature' }] } }, 'label:"bug OR feature"'), true);
  assert.equal(matchesPR({ title: 'login' }, 'login OR'), true);
  assert.equal(matchesPR({ title: 'unrelated' }, 'login OR'), false);
  assert.equal(matchesPR({ title: 'anything' }, 'OR OR'), false);
  assert.equal(matchesPR({}, ''), true);
});

test('OR suggestions and graph union retain ancestors without duplicate nodes', () => {
  assert.ok(filterSuggestions([], 'author:ana ').includes('author:ana OR'));
  assert.ok(filterSuggestions([], 'author:ana O').includes('author:ana OR'));
  assert.ok(!filterSuggestions([], 'author:ana OR ').includes('author:ana OR OR'));
  const nodes = [
    { id: 'main', data: {} },
    { id: 'a', type: 'prNode', data: { title: 'login' } },
    { id: 'b', type: 'prNode', data: { title: 'search' } },
  ];
  const edges = [{ source: 'main', target: 'a' }, { source: 'main', target: 'b' }];
  const result = filterGraph(nodes, edges, 'login OR search OR login');
  assert.equal(result.count, 2);
  assert.deepEqual(result.nodes.map(node => node.id), ['main', 'a', 'b']);
  assert.equal(result.edges.length, 2);
});

test('graph layout compacts sibling spacing and keeps children below parents', () => {
  const leafIds = Array.from({ length: 10 }, (_, i) => `leaf-${i}`);
  const nodes = ['main', 'wide', 'narrow', 'fork', 'single', ...leafIds].map(id => ({ id }));
  const edges = [
    { source: 'main', target: 'wide' },
    { source: 'main', target: 'narrow' },
    { source: 'wide', target: 'fork' },
    { source: 'narrow', target: 'single' },
    ...leafIds.map(target => ({ source: 'fork', target })),
  ];
  const positions = new Map(dagreSolver(nodes, edges).map(node => [node.id, node.position]));
  assert.equal(positions.size, nodes.length);
  for (const { source, target } of edges) {
    assert.ok(Number.isFinite(positions.get(target).x));
    assert.equal(positions.get(target).y - positions.get(source).y, 60 + 50);
  }
  const siblings = leafIds.map(id => positions.get(id).x).sort((a, b) => a - b);
  assert.equal(siblings.at(-1) - siblings[0], 9 * (300 + 24));
  assert.ok(siblings.every((x, i) => i === 0 || x - siblings[i - 1] >= 300));
  assert.deepEqual(dagreSolver([], []), []);
});

test('horizontal layout puts children to the right and separates siblings vertically', () => {
  const nodes = new Map(dagreSolver(treeNodes, treeEdges, 'horizontal').map(node => [node.id, node]));
  for (const { source, target } of treeEdges) {
    assert.equal(nodes.get(target).position.x - nodes.get(source).position.x, 300 + 72);
    assert.equal(nodes.get(source).sourcePosition, 'right');
    assert.equal(nodes.get(target).targetPosition, 'left');
  }
  assert.equal(Math.abs(nodes.get('docs').position.y - nodes.get('api').position.y), 96 + 24);
});

test('horizontal dependency edges stay in the gap between columns', () => {
  for (const targetY of [22, 240]) {
    const path = dependencyPath({ sourceX: 300, sourceY: 150, targetX: 317, targetY, sourcePosition: 'right', targetPosition: 'left' });
    const points = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
    const xs = points.filter((_, i) => i % 2 === 0);
    assert.ok(xs.every((x, i) => i === 0 || x >= xs[i - 1]));
    assert.deepEqual(points.slice(0, 2), [300, 150]);
    assert.deepEqual(points.slice(-2), [317, targetY]);
    assert.equal((path.match(/Q/g) || []).length, 2);
  }
});

test('dependency edges split in the gap above the children even when rows are close', () => {
  const sourceX = 416;
  const sourceY = 24;
  const targetY = 41;
  for (const targetX of [154, 687]) {
    const path = dependencyPath({ sourceX, sourceY, targetX, targetY });
    const points = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
    const ys = points.filter((_, i) => i % 2 === 1);
    assert.ok(ys.every((y, i) => i === 0 || y >= ys[i - 1]));
    assert.deepEqual(points.slice(0, 2), [sourceX, sourceY]);
    assert.deepEqual(points.slice(-2), [targetX, targetY]);
    const [, , , , , , , splitY] = points;
    assert.equal(splitY, (sourceY + targetY) / 2);
    assert.equal((path.match(/Q/g) || []).length, 2);
  }
  assert.equal(dependencyPath({ sourceX, sourceY, targetX: sourceX, targetY }), 'M416 24L416 41');
});

test('a wide subtree does not pull sparse outer siblings as far away from their parent', () => {
  const pairs = [
    ['main', 'left'], ['main', 'middle'], ['main', 'right'],
    ['left', 'left-stack'], ['middle', 'middle-stack'], ['right', 'right-stack'],
    ...Array.from({ length: 8 }, (_, i) => ['middle-stack', `leaf-${i}`]),
    ['left-stack', 'left-tip'], ['right-stack', 'right-tip'],
  ];
  const nodes = [...new Set(pairs.flat())].map(id => ({ id }));
  const edges = pairs.map(([source, target]) => ({ source, target }));
  const baseline = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  baseline.setGraph({ rankdir: 'TB', nodesep: 24, ranksep: 50 });
  for (const { id } of nodes) baseline.setNode(id, { width: 300, height: 60 });
  for (const { source, target } of edges) baseline.setEdge(source, target);
  dagre.layout(baseline);

  const positions = new Map(dagreSolver(nodes, edges).map(node => [node.id, node.position]));
  for (const id of ['left', 'right']) {
    const before = Math.abs(baseline.node(id).x - baseline.node('main').x);
    const after = Math.abs(positions.get(id).x - positions.get('main').x);
    assert.ok(after < before / 2, `${id}: ${after} vs ${before}`);
  }
  const rows = new Map();
  for (const { id } of nodes) {
    const { x, y } = positions.get(id);
    assert.equal(y, baseline.node(id).y - 30);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ id, x });
  }
  for (const row of rows.values()) {
    row.sort((a, b) => baseline.node(a.id).x - baseline.node(b.id).x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].x - row[i - 1].x >= 324 - 1e-6);
  }
});
