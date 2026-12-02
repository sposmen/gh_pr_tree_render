import { useState } from 'react';
import { LanguageSelector, useLanguage } from '../Language';
import { AccountCard, Field, passwordHint } from '../Components/AccountForm';

import { post } from '../account-api';

export function Account() {
  const { t } = useLanguage();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const register = location.pathname === '/register';
  const terms = location.pathname === '/terms';

  async function submit(event) {
    event.preventDefault();
    if (busy) { return; }
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.autoRenew = data.autoRenew === '1';
    setBusy(true); setError('');
    try {
      const res = await post(register ? 'register' : 'login', data);
      if (res.ok) { location.replace('/'); return; }
      if (res.status === 429) { setError('Demasiados intentos. Espera diez minutos antes de volver a intentarlo.'); }
      else { setError(register ? 'No se pudo crear la cuenta. Revisa los datos y comprueba que la invitación siga disponible.' : 'No se pudo iniciar sesión. Revisa tu usuario y contraseña.'); }
    } catch { setError('No se pudo conectar con el servidor. Inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }

  return <main className="min-vh-100 bg-body-tertiary px-3 py-4 py-md-5">
    <div className="mx-auto" style={{ maxWidth: '32rem' }}>
      <header className="d-flex align-items-center gap-2 mb-3 fw-semibold">
        <svg aria-hidden="true" className="text-primary" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 7v14M7 18c0-6 14-2 14-11"/><circle cx="7" cy="5" r="3"/><circle cx="7" cy="23" r="3"/><circle cx="21" cy="5" r="3"/></svg>
        GitHub PR Tree
      </header>
      <div className="d-flex justify-content-end mb-3"><LanguageSelector /></div>
      <AccountCard>
        {terms ? <article><h1 className="h3 mb-3">{t('Términos de uso')}</h1><p>{t('Consulta únicamente repositorios para los que tengas autorización. GitHub es un servicio externo; no garantizamos la disponibilidad ni exactitud de los datos. Nuestra responsabilidad se limita en la medida permitida por la ley.')}</p><p>{t('La instalación conserva tu cuenta, aceptación y una caché local de PR. El token está cifrado por usuario, pero el servidor puede descifrarlo para consultar GitHub. Puedes quitarlo en Config o solicitar la eliminación de tu cuenta al administrador.')}</p><a href="/register">{t('Ir al registro')}</a> · <a href="/login">{t('Iniciar sesión')}</a></article> : <>
          <p className="text-primary fw-semibold small mb-2">{t(register ? 'Acceso por invitación' : 'Acceso a tu cuenta')}</p>
          <h1 className="h2 fw-bold">{t(register ? 'Crea tu cuenta' : 'Inicia sesión')}</h1>
          <p className="text-body-secondary mb-4">{t(register ? 'Usa la invitación de tu administrador para explorar tus pull requests.' : 'Vuelve a tus repositorios y árboles de dependencias.')}</p>
          <form onSubmit={submit} className="d-grid gap-3">
            {register && <Field name="name" label="Nombre visible" autoComplete="name" maxLength={100} />}
            <Field name="login" label="Usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} pattern={register ? '[a-zA-Z0-9._\\-]{1,64}' : undefined} hint={register ? 'Usa letras sin tilde, números, puntos, guiones o guiones bajos.' : undefined} />
            <Field name="password" type="password" label="Contraseña" minLength={register ? 15 : 1} maxLength={512} autoComplete={register ? 'new-password' : 'current-password'} hint={register ? passwordHint : undefined} />
            {register && <>
              <Field name="invite" type="password" label="Código de invitación" autoComplete="off" />
              <div className="form-check"><input className="form-check-input" id="accepted" required type="checkbox" name="accepted" value="1"/><label className="form-check-label" htmlFor="accepted">{t('Acepto los ')}<a href="/terms" target="_blank" rel="noreferrer">{t('términos de uso')}</a>.</label></div>
            </>}
            <div className="form-check">
              <input className="form-check-input" id="autoRenew" type="checkbox" name="autoRenew" value="1" aria-describedby="autoRenewHint" />
              <label className="form-check-label" htmlFor="autoRenew">{t('Auto-renovar sesión')}</label>
              <div id="autoRenewHint" className="form-text">{t('Sin marcar: 8 horas fijas. Al marcar: 24 horas desde la última conexión con la app. Úsalo solo en dispositivos de confianza.')}</div>
            </div>
            {error && <div className="alert alert-danger mb-0" role="alert">{t(error)}</div>}
            <button className="btn btn-primary py-2 fw-semibold" disabled={busy}>{t(busy ? 'Un momento…' : register ? 'Crear cuenta' : 'Iniciar sesión')}</button>
          </form>
          <p className="border-top pt-3 mt-4 mb-0 small text-center">{t(register ? '¿Ya tienes una cuenta? ' : '¿Tienes una invitación? ')}<a href={register ? '/login' : '/register'}>{t(register ? 'Inicia sesión' : 'Crea tu cuenta')}</a></p>
        </>}
      </AccountCard>
      {!terms && <footer className="text-center mt-3 small"><a className="link-secondary" href="/terms">{t('Términos de uso')}</a></footer>}
    </div>
  </main>;
}
