import axios from 'axios';
import { executeChain } from './helpers/updateChain.mjs';
import { ThreeDots } from 'react-bootstrap-icons';
import { Handle } from '@xyflow/react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useParams, useRevalidator } from 'react-router-dom';
import { useLanguage } from '../../Language';
import SubtreeToggle from './SubtreeToggle';

export const OpenPreview = createContext(null);
export function BaseNode({ id, data, sourcePosition }) {
  const open = useContext(OpenPreview);
  const { t } = useLanguage();
  const options = useRef(null);
  return <div className="base-node">
    <span className="base-node-label">{data.label}</span>
    <details ref={options} className="base-options nodrag nopan">
      <summary aria-label={t('More options')} title={t('More options')}><ThreeDots aria-hidden="true" /></summary>
      <button type="button" onClick={() => {
        options.current.open = false;
        options.current.querySelector('summary').focus();
        open({ base: data.label });
      }}>{t('Review direct children')}</button>
    </details>
    <SubtreeToggle id={id} subtree={data.subtree} />
    <Handle type="source" position={sourcePosition} />
  </div>;
}

export function DirectUpdates({ base, number, chain, close }) {
  const { owner, repo } = useParams();
  const revalidator = useRevalidator();
  const { t } = useLanguage();
  const url = `/api/v1/tree/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/direct-updates`;
  const dialog = useRef(null);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lifetime = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    dialog.current.showModal();
    async function load() {
      const plan = [];
      for (const step of chain || [{ base, number }]) {
        const { data } = await axios.get(url, { params: { base: step.base, number: step.number, compare: chain ? true : undefined }, signal: controller.signal });
        if (data.error) { setError(data.error); return; }
        if (!chain) { setRows(data.rows); return; }
        const row = data.rows[0];
        if (!row || row.number !== step.number || row.head !== step.head ||
            (plan.length && (plan.at(-1).head !== step.base || plan.at(-1).headSha !== row.baseSha))) {
          setError('Changed'); return;
        }
        plan.push({ ...row, base: step.base });
      }
      setRows(plan);
    }
    load().catch(() => { if (!controller.signal.aborted) setError('Could not verify with GitHub'); });
    return () => controller.abort();
  }, [url, base, number, chain]);

  const eligible = (rows || []).filter(row => row.status === 'Eligible');
  const canApply = eligible.length > 0 && (!chain || (eligible.length === rows.length && rows.some(row => row.behindBy > 0)));
  async function apply() {
    if (busy) return;
    setBusy(true);
    const signal = lifetime.current.signal;
    async function update(row) {
      try {
        const { data } = await axios.post(url, { compare: Boolean(chain), base: row.base ?? base, number: row.number, head: row.head,
          baseSha: row.baseSha, headSha: row.headSha }, { signal, headers: { 'X-App-Request': '1' } });
        return { ...data, status: data.status || data.error };
      } catch { return { status: 'Could not verify with GitHub' }; }
    }
    function report(pr, status) { setRows(items => items.map(item => item.number === pr ? { ...item, status } : item)); }
    if (chain) {
      await executeChain(rows, update, report, signal);
      setRows(items => items.map(item => item.status === 'Eligible' ? { ...item, status: 'Not attempted' } : item));
    } else for (const row of eligible) {
      if (signal.aborted) break;
      report(row.number, (await update(row)).status);
    }
    setBusy(false);
  }
  function dismiss() {
    if (busy) return;
    if (rows?.some(row => ['Updated', 'Already current', 'Requested; refresh to verify', 'Changed'].includes(row.status))) {
      revalidator.revalidate();
    }
    close();
  }
  return <dialog className="direct-update-dialog" ref={dialog} aria-labelledby="direct-title" onCancel={event => { event.preventDefault(); dismiss(); }}>
    <header>
      <h2 id="direct-title">{chain ? t('Review ancestor updates') : number ? t('Update PR #{number}', { number }) : t('Review direct children')}</h2>
      <small>{owner}/{repo} · {base}</small>
    </header>
    {chain && <p>{t('Only the PRs listed below are checked, in order. If a step cannot be verified, the chain stops.')}</p>}
    {!number && <p>{t('Includes direct PRs hidden by filters. Grandchildren and the base branch are not updated.')} {t('Only the PR author can update it')}</p>}
    {error ? <p role="alert">{t(error)}</p> : !rows ? <p role="status">{t('Loading...')}</p> : <>
      {!rows.length && <p>{t('No open direct PRs')}</p>}
      {!!rows.length && <ul aria-live="polite">{rows.map(row => <li key={row.number}>
        <strong>{(!number || chain) && `#${row.number} · `}{row.base ?? base} → {row.head}</strong>
        <small>{chain && row.status === 'Eligible' ? (row.behindBy ? t('Missing base commits: {count}', { count: row.behindBy }) : t('Current; recheck after previous step')) : t(row.status)}</small>
      </li>)}</ul>}
    </>}
    <footer>
      <button className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={dismiss}>{t('Close')}</button>
      {!!rows?.length && <button className="btn btn-sm btn-primary" disabled={!canApply || busy} onClick={apply}>
        {chain ? t('Confirm chain') : number ? t('Confirm merge') : t('Merge into eligible children ({count})', { count: eligible.length })}
      </button>}
    </footer>
  </dialog>;
}
