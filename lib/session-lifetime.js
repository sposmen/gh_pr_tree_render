const FIXED_MS = 8 * 3600000;
const RENEW_MS = 24 * 3600000;

function start(session, autoRenew, now = Date.now()) {
  session.autoRenew = autoRenew === true;
  const duration = session.autoRenew ? RENEW_MS : FIXED_MS;
  session.until = now + duration;
  session.cookie.maxAge = duration;
}

function expire(session, now = Date.now()) {
  if (session?.login && !(session.until > now)) { delete session.login; }
}

function renew(session, now = Date.now()) {
  expire(session, now);
  if (session?.login && session.autoRenew === true) {
    session.until = now + RENEW_MS;
    session.cookie.maxAge = RENEW_MS;
  }
}

module.exports = { FIXED_MS, RENEW_MS, start, expire, renew };
