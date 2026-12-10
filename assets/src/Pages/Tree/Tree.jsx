import axios from "axios";
import { useLanguage } from '../../Language';
import TreeRenderer from "components/Pages/Tree/TreeRenderer";
import { useLoaderData } from "react-router-dom";
// Local filter changes do not need another GitHub/cache request.
// Identical URLs still use the default behavior for explicit refreshes.
export function shouldRevalidateTree({ currentUrl, nextUrl, defaultShouldRevalidate, formMethod }) {
  if (!formMethod && currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search) {
    const current = new URLSearchParams(currentUrl.search);
    const next = new URLSearchParams(nextUrl.search);
    current.delete('q');
    next.delete('q');
    if (current.toString() === next.toString()) return false;
  }
  return defaultShouldRevalidate;
}

export async function loader({ params }) {
  const { owner, repo } = params;
  const branch = params['*'] || null;

  const { data } = await axios.get(`/api/v1/tree/${owner}/${repo}`, {
    params: branch ? { branch } : {}
  });

  return { ...data, branch, owner, repo }
}

function Tree() {
  const { t } = useLanguage();
  const { nodes: rawNodes, viewerLogin, error, branch, owner, repo } = useLoaderData();

  return (
    <>
      {error && <p role="alert">{t('Could not load pull requests. Check your GitHub token and try again.')}</p>}
      {!rawNodes && t('Nothing to show')}
      {rawNodes && (
        <>
          <TreeRenderer key={JSON.stringify([owner, repo, branch])} rawNodes={rawNodes} viewerLogin={viewerLogin} />
        </>
      )}
    </>
  )
}

export default Tree;
