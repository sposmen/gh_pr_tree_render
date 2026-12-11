import { createContext, useContext } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'react-bootstrap-icons';
import { useLanguage } from '../../Language';

export const SubtreeControls = createContext(null);

export default function SubtreeToggle({ id, subtree }) {
  const controls = useContext(SubtreeControls);
  const { t } = useLanguage();
  if (!subtree || !controls) return null;

  const { collapsed, hiddenMatches } = subtree;
  const action = t(collapsed ? 'Expand branch' : 'Collapse branch');
  const count = hiddenMatches > 0 ? t(controls.filtering ? 'Hidden matches: {count}' : 'Hidden PRs: {count}', { count: hiddenMatches }) : '';
  const label = count ? `${action} · ${count}` : action;
  const Icon = controls.orientation === 'horizontal'
    ? (collapsed ? Plus : ChevronRight)
    : (collapsed ? ChevronRight : ChevronDown);
  return (
    <button type="button" className="subtree-toggle nodrag nopan nokey" aria-expanded={!collapsed}
      aria-label={label} title={label} onClick={event => { event.stopPropagation(); controls.toggle(id); }}>
      <Icon size={10} aria-hidden="true" />
      {hiddenMatches > 0 && <span aria-hidden="true">+{hiddenMatches}</span>}
    </button>
  );
}
