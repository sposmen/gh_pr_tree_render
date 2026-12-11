import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLanguage } from '../../Language';
import axios from 'axios';
import { ArrowClockwise } from 'react-bootstrap-icons';
import { useParams, useRevalidator } from 'react-router-dom';

const AUTO_REFRESH_MS = 30 * 60_000;

function RefreshButton({ onAutoRefresh }) {
  const { t } = useLanguage();
  const [error, setError] = useState(false);
  const { owner, repo } = useParams();
  const revalidator = useRevalidator();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dueAt, setDueAt] = useState(() => Date.now() + AUTO_REFRESH_MS);
  const pending = useRef(null);
  const spinning = isRefreshing || revalidator.state === 'loading';

  useEffect(() => () => pending.current?.abort(), []);

  async function refresh(automatic) {
    if (pending.current || spinning || !owner || !repo) return;
    const request = new AbortController();
    pending.current = request;
    setIsRefreshing(true);
    setError(false);
    const url = `/api/v1/tree/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    try {
      const { data } = automatic
        ? await axios.get(url, { signal: request.signal, headers: { 'X-Tree-Poll': '1' } })
        : await axios.post(`${url}/refresh`, {}, { signal: request.signal, headers: { 'X-App-Request': '1' } });
      if (request.signal.aborted) return;
      if (data.error || !Array.isArray(data.nodes)) setError(true);
      else if (automatic) onAutoRefresh(data);
      else await revalidator.revalidate();
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      pending.current = null;
      if (!request.signal.aborted) {
        setDueAt(Date.now() + AUTO_REFRESH_MS);
        setIsRefreshing(false);
      }
    }
  }

  const poll = useEffectEvent(() => {
    if (!document.hidden) void refresh(true);
  });

  useEffect(() => {
    if (spinning) return;
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(poll, Math.max(0, dueAt - Date.now()));
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [dueAt, spinning]);

  return (
    <>
    {error && <span role="alert">{t('Could not refresh PR data.')}</span>}
    <button
      className="tree-action-btn"
      onClick={() => refresh(false)}
      disabled={spinning}
      title={t('Refresh PR data (automatic every 30 minutes)')}
      aria-label={t('Refresh PR data')}
    >
      <ArrowClockwise className={spinning ? 'spin' : ''} />
    </button>
    </>
  );
}

export default RefreshButton;