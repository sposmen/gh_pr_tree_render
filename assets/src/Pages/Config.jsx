import { useRef, useState } from 'react';
import { Link, useLoaderData } from 'react-router-dom';
import { AccountCard, Field, passwordHint } from '../Components/AccountForm';
import { post } from '../account-api';
import { useLanguage } from '../Language';

function Notice({ notice }) {
  const { t } = useLanguage();
  if (!notice) { return null; }
  return <p className={`alert alert-${notice.error ? 'danger' : 'success'} mb-0`} role={notice.error ? 'alert' : 'status'}>{t(notice.text)}</p>;
}

function TokenSettings({ initial }) {
  const { t } = useLanguage();
  const form = useRef(null);
  const [configured, setConfigured] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  async function save(token) {
    if (busy) { return; }
    setBusy(true); setNotice(null);
    try {
      if (!(await post('config', { token })).ok) { throw Error(); }
      setConfigured(Boolean(token)); form.current.reset();
      setNotice({ text: token ? 'Token guardado.' : 'Token eliminado.' });
    } catch { setNotice({ error: true, text: 'No se pudo actualizar el token. Inténtalo de nuevo.' }); }
    finally { setBusy(false); }
  }

  return <AccountCard>
    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
      <h2 className="h4 fw-bold mb-0">{t('Conexión con GitHub')}</h2>
      <span className={`badge rounded-pill ${configured ? 'text-bg-success' : 'text-bg-secondary'}`}>{t(configured ? 'Token guardado' : 'Sin token')}</span>
    </div>
    <p className="text-body-secondary">
      {t(configured ? 'Puedes reemplazar el token o eliminarlo para desconectar tu cuenta.' : 'Añade un token de acceso personal para consultar tus repositorios.')}
      {' '}<Link to="/help">{t('See the setup guide')}</Link>
    </p>
    <form ref={form} className="d-grid gap-3" onSubmit={e => { e.preventDefault(); save(e.currentTarget.elements.token.value); }}>
      <Field name="token" label={configured ? 'Nuevo token' : 'Token de GitHub'} type="password" autoComplete="off" disabled={busy} hint="Se guarda cifrado y no vuelve a mostrarse." />
      <Notice notice={notice} />
      <div className="d-grid d-sm-flex gap-2">
        <button className="btn btn-primary fw-semibold" disabled={busy}>{t('Guardar token')}</button>
        {configured && <button type="button" className="btn btn-outline-danger" disabled={busy} onClick={() => save('')}>{t('Eliminar token')}</button>}
      </div>
    </form>
  </AccountCard>;
}

function PasswordSettings() {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  async function change(event) {
    event.preventDefault();
    if (busy) { return; }
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setNotice(null);
    try {
      if (!(await post('password', data)).ok) { throw Error(); }
      location.replace('/login');
    } catch { setNotice({ error: true, text: 'No se pudo cambiar la contraseña. Revisa los datos e inténtalo de nuevo.' }); }
    finally { setBusy(false); }
  }
  return <AccountCard>
    <h2 className="h4 fw-bold">{t('Cambiar contraseña')}</h2>
    <p className="text-body-secondary">{t('Al guardar tendrás que volver a iniciar sesión. Tu token de GitHub no cambiará.')}</p>
    <form onSubmit={change} className="d-grid gap-3">
      <Field name="current" label="Contraseña actual" type="password" autoComplete="current-password" />
      <Field name="password" label="Nueva contraseña" type="password" autoComplete="new-password" minLength={15} maxLength={512} hint={passwordHint} />
      <Notice notice={notice} />
      <button className="btn btn-primary fw-semibold me-sm-auto" disabled={busy}>{t(busy ? 'Guardando…' : 'Cambiar contraseña')}</button>
    </form>
  </AccountCard>;
}

export function Component() {
  const { t } = useLanguage();
  const { configured } = useLoaderData();
  return <div className="mx-auto d-grid gap-4 py-3" style={{ maxWidth: '40rem' }}>
    <header><p className="small text-primary fw-semibold mb-2">{t('Tu cuenta')}</p><h1 className="h2 fw-bold mb-0">{t('Settings')}</h1></header>
    <TokenSettings initial={configured} />
    <PasswordSettings />
  </div>;
}

export async function loader() {
  const response = await fetch('/api/v1/config');
  if (!response.ok) { throw response; }
  return response.json();
}
