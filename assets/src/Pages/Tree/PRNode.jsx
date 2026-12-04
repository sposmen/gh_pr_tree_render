import { OpenPreview } from './DirectUpdates';
import { useContext, useId } from 'react';
import { useLanguage } from '../../Language';
import { Handle, Position } from '@xyflow/react';
import { BoxArrowInDown, BoxArrowInUpRight, Link45deg, Search } from "react-bootstrap-icons";
import { Link, useParams } from "react-router-dom";

const handleStyle = { left: 10 };
const reviewStatuses = {
  REVIEW_REQUIRED: { color: '#eab308', label: 'Review required' },
  APPROVED: { color: '#16a34a', label: 'Approved' },
  CHANGES_REQUESTED: { color: '#dc2626', label: 'Changes requested' },
};

export function PRNode({ data: node }) {
  const { t } = useLanguage();
  const { owner, repo } = useParams();
  const {headRefName: branch} = node;
  const tooltipId = useId();
  const updateTipId = useId();
  const focusTipId = useId();
  const githubTipId = useId();
  const open = useContext(OpenPreview);
  const reviewers = new Map();
  for (const review of node.reviews?.nodes || []) {
    if (review.state !== 'PENDING') {
      reviewers.set(review.author?.login || 'Deleted user', review.state);
    }
  }
  const reviewLabels = {
    APPROVED: 'Approved',
    CHANGES_REQUESTED: 'Changes requested',
    COMMENTED: 'Commented',
    DISMISSED: 'Dismissed',
  };
  const status = node.isDraft
    ? { color: '#6b7280', label: 'Draft' }
    : reviewStatuses[node.reviewDecision] || { color: '#f97316', label: 'No review status' };
  return (
    <>
      <Handle type="target" position={Position.Top} />
      <div className={'pr-node'}>
        <span className="pr-status-container">
          <span
            className="pr-status-stripe nodrag"
            style={{ backgroundColor: status.color }}
            tabIndex={0}
            role="img"
            aria-label={t(status.label)}
            aria-describedby={tooltipId}
          />
          <span className="pr-review-popover" role="tooltip" id={tooltipId}>
            <strong>{t(status.label)}</strong>
            <span>{t('Latest review per person')}</span>
            {!node.reviews
              ? <span>{t('Refresh to load reviews.')}</span>
              : reviewers.size === 0
                ? <span>{t('No submitted reviews.')}</span>
                : [...reviewers].map(([login, state]) => (
                  <span key={login}>
                    {state === 'APPROVED'
                      ? t('Approved by @{login}', { login: login === 'Deleted user' ? t(login) : login })
                      : `@${login === 'Deleted user' ? t(login) : login}: ${t(reviewLabels[state] || state)}`}
                  </span>
                ))}
            {node.reviews?.pageInfo?.hasPreviousPage && (
              <span>{t('Only the latest 100 reviews are included.')}</span>
            )}
          </span>
        </span>
        <div className="pr-description">
          {[node.title, node.number && `#${node.number}`, node.author?.login && `@${node.author.login}`].filter(Boolean).join(' · ')}
        </div>
        <div className="pr-node-actions nodrag nopan">
          <span className="pr-action-tip">
            <Link to={`/tree/${owner}/${repo}/${branch}`} reloadDocument aria-label={t('Focus branch')} aria-describedby={focusTipId}>
              <Search aria-hidden="true" />
            </Link>
            <span className="pr-action-popover" role="tooltip" id={focusTipId}>
              {t('Show {branch} with its ancestors and descendants.', { branch })}
            </span>
          </span>
          <span className="pr-action-tip">
            <a href={node.url} target="_blank" rel="noreferrer" aria-label={t('Open pull request')} aria-describedby={githubTipId}>
              <BoxArrowInUpRight aria-hidden="true" />
            </a>
            <span className="pr-action-popover" role="tooltip" id={githubTipId}>
              {t('Open this PR on GitHub in a new tab.')}
            </span>
          </span>
          {node.viewerDidAuthor === true && Number.isInteger(node.behindBy) && node.behindBy > 0 && <span className="pr-action-tip">
            <button type="button" aria-label={t('Update this PR from its base')}
              aria-describedby={updateTipId} aria-haspopup="dialog"
              onClick={() => open({ base: node.baseRefName, number: node.number })}>
              <BoxArrowInDown size={16} aria-hidden="true" />
            </button>
            <span className="pr-action-popover" role="tooltip" id={updateTipId}>
              {t('Preview merging {base} into this PR. Nothing changes until you confirm.', { base: node.baseRefName })}
            </span>
          </span>}
          {node.updateChain && <button type="button" aria-haspopup="dialog" title={t('Review ancestor updates')}
            aria-label={t('Review ancestor updates')} onClick={() => open({ base: node.baseRefName, number: node.number, chain: node.updateChain })}>
            <Link45deg size={16} aria-hidden="true" />
          </button>}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} id="a" />
      <Handle
        type="source"
        position={Position.Bottom}
        id="b"
        style={handleStyle}
      />
    </>
  );
}
