import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import dagre from '@dagrejs/dagre';
import dagreSolver from '../assets/src/Pages/Tree/helpers/dagreSolver.mjs';
import { dependencyPath } from '../assets/src/Pages/Tree/helpers/dependencyPath.mjs';

// Frontend helpers are ESM in a CommonJS Sails project.
const source = await readFile(new URL('../assets/src/Pages/Tree/helpers/prFilters.js', import.meta.url), 'utf8');
const { matchesPR, filterGraph, filterSuggestions } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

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

test('filter preserves ancestors and excludes unrelated branches', () => {
  const nodes = [
    { id: 'main', data: {} },
    { id: 'fix', type: 'prNode', data: { title: 'Fix login' } },
    { id: 'other', type: 'prNode', data: { title: 'Other' } },
  ];
  const edges = [{ source: 'main', target: 'fix' }, { source: 'main', target: 'other' }];
  const filtered = filterGraph(nodes, edges, 'login');
  assert.deepEqual(filtered.nodes.map(node => node.id), ['main', 'fix']);
  assert.equal(filtered.count, 1);
  assert.equal(filtered.edges.length, 1);
  assert.equal(filterGraph(nodes, edges, 'missing').nodes.length, 0);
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
