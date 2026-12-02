const { hkdfSync } = require('node:crypto');
const { master } = require('./accounts');

// Separate derivation domain from github_token:v1. Never expose the master key.
module.exports = (key = master()) => Buffer.from(
  hkdfSync('sha256', key, Buffer.alloc(0), 'gh-pr-tree/session-cookie:v1', 48)
).toString('hex');
