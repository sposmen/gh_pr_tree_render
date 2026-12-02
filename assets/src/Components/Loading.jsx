import { useLanguage } from '../Language';

export default function Loading() {
  const { t } = useLanguage();
  return <p className="p-3" role="status" aria-live="polite">{t('Loading...')}</p>;
}
