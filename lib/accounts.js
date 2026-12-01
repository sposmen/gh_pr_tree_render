const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const argon = require('node:util').promisify(crypto.argon2);
const hash = (password, nonce) => argon('argon2id', { message: password, nonce, parallelism: 1, tagLength: 32, memory: 65536, passes: 3 });
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
function master() {
  const file = process.env.APP_KEY_FILE || path.join(os.homedir(), '.gh-pr-tree', 'master.key');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try { fs.writeFileSync(file, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') { throw e; } }
  const key = fs.readFileSync(file);
  if (key.length !== 32) { throw Error('Invalid master key'); }
  return key;
}
const keyFor = (key, login) => crypto.hkdfSync('sha256', key, Buffer.from(login), 'github_token:v1', 32);
function seal(key, login, value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(key, login), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}
function open(key, login, data) {
  const cipher = crypto.createDecipheriv('aes-256-gcm', keyFor(key, login), data.subarray(0,12));
  cipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString();
}
const db = () => sails.getDatastore().manager;
const account = login => db().prepare('SELECT * FROM accounts WHERE login=?').get(login);
function credentials(login) {
  const row = account(login);
  return row?.token ? { value: open(master(), login, row.token), namespace: row.namespace } : null;
}
module.exports = { hash, digest, seal, open, master, account, credentials, db };
