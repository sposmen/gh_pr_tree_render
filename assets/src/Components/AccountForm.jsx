import { useLanguage } from '../Language';

export function AccountCard({ children }) {
  return <section className="bg-body border rounded-4 shadow-sm p-4 p-sm-5">{children}</section>;
}

export function Field({ label, hint, name, ...props }) {
  const { t } = useLanguage();
  return <div>
    <label className="form-label fw-semibold" htmlFor={name}>{t(label)}</label>
    <input className="form-control" id={name} name={name} required aria-describedby={hint ? `${name}-hint` : undefined} {...props} />
    {hint && <div className="form-text" id={`${name}-hint`}>{t(hint)}</div>}
  </div>;
}

export const passwordHint = 'Al menos 15 caracteres. Prueba con varias palabras distintas.';
