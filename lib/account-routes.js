const crypto = require('node:crypto');
const { db, account, digest, hash, seal, master } = require('./accounts');
const sessionLifetime = require('./session-lifetime');
const terms = '1';
const attempts = new Map();
const sweep = setInterval(() => { for (const [ip, entry] of attempts) { if (entry.until <= Date.now()) { attempts.delete(ip); } } }, 60000);
sweep.unref();
const route = (fn, auth = true) => async (req, res) => {
  res.set('Cache-Control','no-store');
  if (auth && !req.session?.login) { return res.sendStatus(401); }
  if (req.method !== 'GET' && req.get('X-App-Request') !== '1') { return res.sendStatus(403); }
  try { return await fn(req,res); } catch { return res.sendStatus(500); }
};
const sessionCall = (session, method) => new Promise((resolve,reject) => session[method](err => err ? reject(err) : resolve()));
function strong(password, login) {
  return typeof password === 'string' && password.length >= 15 && password.length <= 512 && new Set(password).size >= 5 && password.toLowerCase() !== login && !/^(password|qwerty|letmein|1234567890|contraseña)[\d!@#$_.-]*$/i.test(password);
}
function authenticate(register) {
  return route(async (req,res) => {
    const ip = req.ip;
    let entry = attempts.get(ip);
    if (!entry || entry.until <= Date.now()) { entry = { count: 0, until: Date.now()+600000 }; attempts.set(ip,entry); }
    if (++entry.count > 15) { return res.sendStatus(429); }
    const { name, password, invite, accepted } = req.body || {};
    const login = String(req.body?.login || '').toLowerCase().trim();
    if (!/^[a-z0-9_.-]{1,64}$/.test(login) || typeof password !== 'string' || password.length > 512) { return res.sendStatus(400); }
    let version;
    if (register) {
      if (typeof name !== 'string' || !name.trim() || name.length > 100 || accepted !== terms || !strong(password,login)) { return res.sendStatus(400); }
      if (typeof invite !== 'string' || !process.env.APP_INVITE_HASH || digest(invite) !== process.env.APP_INVITE_HASH) { return res.sendStatus(403); }
      const salt = crypto.randomBytes(16), verifier = await hash(password,salt);
      version = digest(salt);
      try { db().transaction(() => {
        db().prepare('INSERT INTO used_invites VALUES (?)').run(digest(invite));
        db().prepare('INSERT INTO accounts(login,name,salt,verifier,terms,accepted) VALUES (?,?,?,?,?,?)').run(login,name.trim(),salt,verifier,terms,Date.now());
      })(); } catch (err) { if (err.code?.startsWith('SQLITE_CONSTRAINT')) { return res.sendStatus(409); } throw err; }
    } else {
      const row = account(login), verifier = await hash(password,row?.salt || Buffer.alloc(16));
      if (!row || !crypto.timingSafeEqual(row.verifier,verifier)) { return res.sendStatus(401); }
      version = digest(row.salt);
    }
    await sessionCall(req.session,'regenerate'); req.session.login = login; req.session.version = version; sessionLifetime.start(req.session, req.body?.autoRenew === true);
    await sessionCall(req.session,'save'); return res.sendStatus(204);
  }, false);
}
module.exports = {
  'POST /api/v1/register': authenticate(true), 'POST /api/v1/login': authenticate(false),
  'POST /api/v1/password': route(async (req,res) => {
    const {current,password}=req.body || {}, row=account(req.session.login);
    if (typeof current !== 'string' || current.length>512 || !strong(password,row.login)) { return res.sendStatus(400); }
    if (!crypto.timingSafeEqual(await hash(current,row.salt),row.verifier)) { return res.sendStatus(403); }
    const salt=crypto.randomBytes(16), verifier=await hash(password,salt);
    if (!db().prepare('UPDATE accounts SET salt=?,verifier=? WHERE login=? AND salt=?').run(salt,verifier,row.login,row.salt).changes) { return res.sendStatus(409); }
    await sessionCall(req.session,'destroy'); return res.sendStatus(204);
  }),
  'GET /api/v1/session': route((req,res) => res.json({login:req.session.login})),
  'POST /api/v1/logout': route(async (req,res) => { await sessionCall(req.session,'destroy'); return res.sendStatus(204); }),
  'POST /api/v1/owner': route((req,res) => {
    const login=req.body?.login;
    if (typeof login !== 'string' || !/^[a-zA-Z0-9-]{1,39}$/.test(login)) { return res.sendStatus(400); }
    db().prepare('INSERT OR IGNORE INTO bookmarks(account,login) VALUES (?,?)').run(req.session.login,login); return res.sendStatus(204);
  }),
  'DELETE /api/v1/owner/:id': route((req,res) => {
    db().prepare('DELETE FROM bookmarks WHERE account=? AND id=?').run(req.session.login,req.params.id); return res.sendStatus(204);
  }),
  'GET /api/v1/config': route((req,res) => res.json({configured:Boolean(account(req.session.login)?.token)})),
  'POST /api/v1/config': route((req,res) => {
    const {login} = req.session, token = req.body?.token;
    if (typeof token !== 'string' || token.length > 2048) { return res.sendStatus(400); }
    db().transaction(() => {
      db().prepare('DELETE FROM repo WHERE owner=?').run(account(login).namespace);
      db().prepare('UPDATE accounts SET token=?, namespace=? WHERE login=?').run(token ? seal(master(),login,token) : null, crypto.randomUUID(),login);
    })(); return res.sendStatus(204);
  })
};
