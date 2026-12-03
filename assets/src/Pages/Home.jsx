import { Link } from 'react-router-dom';
import { useLanguage } from '../Language';

export default function Home() {
  const { t } = useLanguage();
  return (
    <section className="rounded-4 border bg-body-tertiary p-4 p-sm-5 my-2">
      <h1 className="display-5 fw-bold">GH Pull Request Tree</h1>
      <p className="lead text-body-secondary mb-4">
        {t('See how your open GitHub pull requests depend on one another.')}
      </p>
      <div className="d-flex flex-wrap gap-2">
        <Link className="btn btn-primary" to="/tree">{t('Browse repositories')}</Link>
        <Link className="btn btn-outline-secondary" to="/config">{t('Configure token')}</Link>
        <Link className="btn btn-link" to="/help">{t('Help')}</Link>
      </div>
    </section>
  );
}
