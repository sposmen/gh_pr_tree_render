// https://reactflow.dev/examples/layout/dagre
import dagre from '@dagrejs/dagre';

const nodeWidth = 300;
const nodeHeight = 60;
const nodeGap = 24;

function shortenHorizontalEdges(graph) {
  const rows = new Map();
  for (const id of graph.nodes()) {
    const node = graph.node(id);
    if (!rows.has(node.y)) rows.set(node.y, []);
    const neighbors = (graph.neighbors(id) || []).map(other => graph.node(other))
      .filter(other => other.y !== node.y);
    rows.get(node.y).push({ node, neighbors });
  }
  const ranks = [...rows.keys()].sort((a, b) => a - b)
    .map(y => rows.get(y).sort((a, b) => a.node.x - b.node.x));
  const stride = nodeWidth + nodeGap;
  // Fit each row to the neighboring rows. Subtracting i * stride turns the
  // minimum spacing constraint into a nondecreasing order constraint.
  for (let pass = 0; pass < 30; pass++) {
    let movement = 0;
    for (const row of ranks) {
      const blocks = [];
      row.forEach(({ node, neighbors }, i) => {
        const weight = neighbors.length || 1;
        const target = neighbors.length
          ? neighbors.reduce((sum, other) => sum + other.x, 0) / weight
          : node.x;
        const block = { start: i, end: i, weight, sum: (target - i * stride) * weight };
        while (blocks.length) {
          const previous = blocks.at(-1);
          if (previous.sum / previous.weight <= block.sum / block.weight) break;
          // Move crowded siblings as a block instead of trapping them in place.
          blocks.pop();
          block.start = previous.start;
          block.sum += previous.sum;
          block.weight += previous.weight;
        }
        blocks.push(block);
      });
      for (const { start, end, sum, weight } of blocks) {
        for (let i = start; i <= end; i++) {
          const x = sum / weight + i * stride;
          movement = Math.max(movement, Math.abs(row[i].node.x - x));
          row[i].node.x = x;
        }
      }
    }
    if (movement < 0.1) break;
    ranks.reverse();
  }
}

export default (nodes, edges) => {
  const dagreGraph = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: 'TB', nodesep: nodeGap, ranksep: 50 });
  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  // Recalculate for the render
  dagre.layout(dagreGraph);
  shortenHorizontalEdges(dagreGraph);

  return nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });
};
