import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { detectLanguage, languages, translate } from './i18n/core.mjs';

const LanguageContext = createContext(null);
const storageKey = 'language';

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch { /* Storage may be disabled. */ }
    return detectLanguage(saved, navigator.languages?.length ? navigator.languages : [navigator.language]);
  });
  useLayoutEffect(() => { document.documentElement.lang = language; }, [language]);
  const changeLanguage = value => {
    if (!languages.includes(value)) return;
    setLanguage(value);
    try { localStorage.setItem(storageKey, value); } catch { /* Keep in-memory preference. */ }
  };
  const t = (key, values) => translate(language, key, values);
  return <LanguageContext.Provider value={{ language, setLanguage: changeLanguage, t }}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);

export function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage();
  return <select className="form-select form-select-sm w-auto" aria-label={t('Language')}
    value={language} onChange={event => setLanguage(event.target.value)}>
    <option value="en" lang="en">English</option>
    <option value="es" lang="es">Español</option>
  </select>;
}
