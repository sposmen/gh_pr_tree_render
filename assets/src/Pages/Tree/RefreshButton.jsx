import React, { useState } from 'react';
import { useLanguage } from '../../Language';
import axios from 'axios';
import { ArrowClockwise } from 'react-bootstrap-icons';
import { useParams, useRevalidator } from 'react-router-dom';

function RefreshButton() {
  const { t } = useLanguage();
  const [error, setError] = useState(false);
  const { owner, repo } = useParams();
  const revalidator = useRevalidator();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onClick = async () => {
    if (isRefreshing || !owner || !repo) return;
    setIsRefreshing(true);
    setError(false);
    try {
      const { data } = await axios.post(`/api/v1/tree/${owner}/${repo}/refresh`, {}, { headers: { 'X-App-Request': '1' } });
      if (data.error) { setError(true); }
      else { revalidator.revalidate(); }
    } catch {
      setError(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  const spinning = isRefreshing || revalidator.state === 'loading';

  return (
    <>
    {error && <span role="alert">{t('Could not refresh PR data.')}</span>}
    <button
      className="tree-action-btn"
      onClick={onClick}
      disabled={spinning}
      title={t('Refresh PR data')}
      aria-label={t('Refresh PR data')}
    >
      <ArrowClockwise className={spinning ? 'spin' : ''} />
    </button>
    </>
  );
}

export default RefreshButton;