import { LanguageSelector, useLanguage } from '../Language';

export default function ErrorPage() {
  const { t } = useLanguage();

  return (
    <div id="error-page">
      <LanguageSelector />
      <h1>{t('Oops!')}</h1>
      <p role="alert">{t('Sorry, an unexpected error has occurred.')}</p>
      <a href="/">{t('Home')}</a>
    </div>
  );
}
