const { getPRData, buildOctokit } = require('./index');

module.exports = {
  friendlyName: 'Tree data refresher',
  description: 'Force-refresh the PR cache for a repo.',

  inputs: {
    owner: {
      description: 'Github User',
      type: 'string',
      required: true
    },
    repo: {
      description: 'Github User Repository',
      type: 'string',
      required: true
    }
  },

  exits: {},

  fn: async function ({ owner, repo }) {
    const { octokit, namespace, error: tokenError } = await buildOctokit(this.req.session.login);
    if (tokenError) {
      return { nodes: null, error: tokenError };
    }
    try {
      return { ...await getPRData({ octokit, namespace, owner, repo, forceRefresh: true }), error: null };
    } catch (error) {
      return { nodes: null, error: error.message };
    }
  }
};
