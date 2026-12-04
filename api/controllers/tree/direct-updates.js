const { buildOctokit } = require('./index');
const { preview, updateChild } = require('../../../lib/direct-updates');

module.exports = {
  inputs: {
    owner: { type: 'string', required: true }, repo: { type: 'string', required: true },
    base: { type: 'string', required: true }, number: { type: 'number' }, head: { type: 'string' },
    compare: { type: 'boolean' }, baseSha: { type: 'string' }, headSha: { type: 'string' }
  },
  fn: async function (inputs) {
    const { owner, repo, base, head, number, headSha, baseSha } = inputs;
    const reading = this.req.method === 'GET';
    try {
      const { octokit, namespace } = await buildOctokit(this.req.session.login);
      if (!octokit) return { error: 'Check your GitHub token' };
      if (reading) return await preview(octokit, { owner, repo, base, number, compare: inputs.compare });
      if (!Number.isSafeInteger(number) || number < 1 || !head ||
          ![headSha, baseSha].every(sha => /^[a-f0-9]{40}$/.test(sha))) return { status: 'Changed' };
      let verifiedHeadSha;
      const status = await updateChild(octokit, inputs, sha => { verifiedHeadSha = sha; });
      if (['Updated', 'Already current', 'Requested; refresh to verify', 'Changed'].includes(status)) {
        await Repo.destroy({ owner: namespace, repo: JSON.stringify([owner, repo]) });
      }
      return { status, verifiedHeadSha };
    } catch (err) {
      const message = [401,403,404].includes(err.status) ? 'Access unavailable or limited'
        : err.status === 422 ? 'GitHub rejected the update' : 'Could not verify with GitHub';
      return reading ? { error: message } : { status: message };
    }
  }
};
