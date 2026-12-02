import test from 'node:test';
import assert from 'node:assert/strict';
import lifetime from '../lib/session-lifetime.js';

const session = () => ({ login: 'alice', cookie: {} });

test('default session lasts eight fixed hours despite activity', () => {
  const s = session();
  lifetime.start(s, false, 1000);
  lifetime.renew(s, 2000);
  assert.equal(s.until, 1000 + lifetime.FIXED_MS);
  assert.equal(s.cookie.maxAge, lifetime.FIXED_MS);
  lifetime.expire(s, s.until);
  assert.equal(s.login, undefined);
});

test('opt-in renews deadline and cookie for 24 hours on activity', () => {
  const s = session();
  lifetime.start(s, true, 1000);
  assert.equal(s.until, 1000 + lifetime.RENEW_MS);
  s.cookie.maxAge = 1;
  lifetime.renew(s, 2000);
  assert.equal(s.until, 2000 + lifetime.RENEW_MS);
  assert.equal(s.cookie.maxAge, lifetime.RENEW_MS);
});

test('expired, invalid and anonymous sessions cannot be renewed', () => {
  for (const deadline of [1000, 999, undefined]) {
    const s = session();
    lifetime.start(s, true, 0);
    s.until = deadline;
    lifetime.renew(s, 1000);
    assert.equal(s.login, undefined);
    assert.equal(s.until, deadline);
  }
  lifetime.renew(undefined);
});

test('renewal requires explicit boolean opt-in', () => {
  const s = session();
  lifetime.start(s, 'false', 0);
  assert.equal(s.autoRenew, false);
  assert.equal(s.until, lifetime.FIXED_MS);
});
