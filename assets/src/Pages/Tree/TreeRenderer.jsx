import '@xyflow/react/dist/style.css';
import { Background, Controls, Panel, ReactFlow } from '@xyflow/react';
import { BaseNode, DirectUpdates, OpenPreview } from './DirectUpdates';
import DependencyEdge from './DependencyEdge';
import GraphViewport from './GraphViewport';
import { useTheme } from '../../Theme';
import { useLanguage } from '../../Language';
import DownloadButton from "components/Pages/Tree/DownloadButton";
import RefreshButton from "components/Pages/Tree/RefreshButton";
import branchDelimiter from "components/Pages/Tree/helpers/branchDelimiter";
import dagreSolver from './helpers/dagreSolver.mjs';
import nodeReducer from "components/Pages/Tree/helpers/nodeReducer";
import './styles/index.scss';
import { PRNode } from "components/Pages/Tree/PRNode";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyQuickFilter, filterGraph, filterSuggestions, getQuickFilters } from './helpers/prFilters';
import { useLocation, useParams, useSearchParams } from "react-router-dom";

import { withUpdateChains } from './helpers/updateChain.mjs';

const defaultViewport = { x: 0, y: 0, zoom: 1 };
const edgeTypes = { dependency: DependencyEdge };
const defaultEdgeOptions = { type: 'dependency', style: { strokeLinecap: 'round', strokeWidth: 1.25 } };

export default function TreeRenderer({ rawNodes, viewerLogin }) {
  const { t } = useLanguage();
  const { repo, '*': branch } = useParams();
  const [preview, setPreview] = useState(null);
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [quickFilterMode, setQuickFilterMode] = useState('replace');
  const pendingQuery = useRef(null);

  // Navigation (including Back/Forward) wins over any pending edit.
  useEffect(() => {
    clearTimeout(pendingQuery.current);
    setQuery(new URLSearchParams(location.search).get('q') || '');
    return () => clearTimeout(pendingQuery.current);
  }, [location]);

  function updateQuery(value, immediate = false) {
    setQuery(value);
    clearTimeout(pendingQuery.current);
    const commit = () => {
      const next = new URLSearchParams(searchParams);
      if (value) next.set('q', value);
      else next.delete('q');
      if (next.toString() !== searchParams.toString()) {
        setSearchParams(next, { preventScrollReset: true });
      }
    };
    if (immediate) commit();
    else pendingQuery.current = setTimeout(commit, 400);
  }
  const { theme } = useTheme();
  const graph = useMemo(() => {
    const { nodes } = withUpdateChains(rawNodes).reduce(nodeReducer, { nodes: {}, edges: [] });
    return branchDelimiter(nodes, branch);
  }, [rawNodes, branch]);
  const { nodes, edges, count } = useMemo(() => {
    const filtered = filterGraph(graph.nodes, graph.edges, query, viewerLogin);
    return { ...filtered, nodes: dagreSolver(filtered.nodes, filtered.edges) };
  }, [graph, query, viewerLogin]);
  const suggestions = useMemo(() => filterSuggestions(rawNodes, query, viewerLogin), [rawNodes, query, viewerLogin]);
  const quickFilters = getQuickFilters(viewerLogin);
  const selectedPreset = quickFilterMode === 'replace' && query && quickFilters.some(([, value]) => value === query)
    ? query : 'custom';

  const nodeTypes = useMemo(
    () => (
      {
        baseNode: BaseNode,
        prNode: PRNode
      }
    ), []);

  return (
    <div id="app">
      {preview && <DirectUpdates {...preview} close={() => setPreview(null)} />}
      <OpenPreview.Provider value={setPreview}>
      <ReactFlow
        forceColorMode={theme}
        ariaLabelConfig={{
          'controls.ariaLabel': t('Graph controls'),
          'controls.zoomIn.ariaLabel': t('Zoom in'),
          'controls.zoomOut.ariaLabel': t('Zoom out'),
          'controls.fitView.ariaLabel': t('Fit view'),
          'controls.interactive.ariaLabel': t('Toggle interactivity'),
          'node.a11yDescription.default': t('Press Enter or Space to select a node. Press Escape to cancel.'),
          'node.a11yDescription.keyboardDisabled': t('Press Enter or Space to select a node. Press Escape to cancel.'),
          'edge.a11yDescription.default': t('Press Enter or Space to select an edge. Press Escape to cancel.'),
          'handle.ariaLabel': t('Edge'),
        }}
        nodes={nodes}
        edges={edges}
        defaultViewport={defaultViewport}
        minZoom={0.01}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        attributionPosition="bottom-left"
        className="download-image"
        nodeTypes={nodeTypes}
        nodesDraggable={false}
      >
        <Panel position="top-left" className="pr-filter nodrag nopan nowheel">
          <div className="pr-filter-header">
            <label htmlFor="pr-filter-input">{t('Filter pull requests')}</label>
            <div className="pr-filter-presets">
              <select aria-label={t('Quick filters')} aria-describedby="pr-quick-filter-help"
                value={selectedPreset} onChange={event => updateQuery(applyQuickFilter(query, event.target.value, quickFilterMode), true)}>
                <option value="custom" disabled>{t('Quick filters')}</option>
                {quickFilters.map(([label, value]) => <option key={label} value={value}>{t(label)}</option>)}
              </select>
              <select className="pr-filter-mode" aria-label={t('How to apply quick filters')} value={quickFilterMode}
                onChange={event => setQuickFilterMode(event.target.value)}>
                <option value="replace">{t('Replace')}</option>
                <option value="or">OR</option>
                <option value="and">AND</option>
              </select>
            </div>
          </div>
          <div className="pr-filter-input">
            <input id="pr-filter-input" type="search" list="pr-filter-suggestions"
              value={query} onChange={event => updateQuery(event.target.value)}
              placeholder={t('Title, PR number (123), author:, label:…')}
              aria-describedby="pr-filter-help" autoComplete="off" />
            <button type="button" onClick={() => updateQuery('', true)} disabled={!query}>{t('Clear')}</button>
          </div>
          <datalist id="pr-filter-suggestions">
            {suggestions.map(value => <option key={value} value={value} />)}
          </datalist>
          <small id="pr-filter-help">
            <span id="pr-quick-filter-help">{t('Quick filters can replace the search or combine with it using OR or AND.')}</span>
            <br />{t('Spaces = AND. Use OR for alternatives: author:ana OR label:bug.')}
            <br />{t('Quote values with spaces: label:"needs review".')}
            <br />{t('Only loaded open PRs (up to 100). Ancestors remain dimmed.')}
          </small>
          <div role="status" aria-live="polite">
            {count ? t('{count} matching PRs', { count }) : t('No matching PRs')}
          </div>
        </Panel>
        <GraphViewport nodes={nodes} />
        <Controls />
        <Background gap={15} />
        <Panel position="top-right" className="tree-actions">
          <RefreshButton />
          <DownloadButton fileNameBase={branch ? `${repo}.${branch}` : repo} disabled={!nodes.some(node => !node.hidden)} />
        </Panel>
      </ReactFlow>
      </OpenPreview.Provider>
    </div>
  );
}
