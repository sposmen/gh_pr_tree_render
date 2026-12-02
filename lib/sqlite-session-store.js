const { db, digest } = require('./accounts');

// Sails supplies its own express-session version to this adapter factory.
module.exports = ({ Store }) => class SqliteSessionStore extends Store {
  constructor(options = {}) {
    super(options);
    this.database = options.sessionDatabase || db;
    this.nextSweep = 0;
  }

  run(callback, operation) {
    let result;
    try {
      const database = this.database();
      const now = Date.now();
      // Opportunistic cleanup, at most once per minute while requests are active.
      // No timer or independent database connection survives Sails shutdown.
      if (now >= this.nextSweep) {
        database.prepare('DELETE FROM app_sessions WHERE expires <= ?').run(now);
        this.nextSweep = now + 60000;
      }
      result = operation(database, now);
    } catch (error) {
      queueMicrotask(() => callback?.(error));
      return;
    }
    queueMicrotask(() => callback?.(null, result));
  }

  get(sid, callback) {
    this.run(callback, (database, now) => {
      const id = digest(sid);
      const row = database.prepare('SELECT payload, expires FROM app_sessions WHERE id = ?').get(id);
      if (!row) return null;
      const session = JSON.parse(row.payload);
      if (row.expires <= now || !session.login || !Number.isFinite(session.until) || session.until <= now) {
        database.prepare('DELETE FROM app_sessions WHERE id = ?').run(id);
        return null;
      }
      return session;
    });
  }

  set(sid, session, callback) {
    this.run(callback, (database, now) => {
      const id = digest(sid);
      // Only authenticated sessions are persisted. The application deadline is
      // authoritative, even if express-session touches/resets the cookie.
      if (!session.login || !Number.isFinite(session.until) || session.until <= now) {
        database.prepare('DELETE FROM app_sessions WHERE id = ?').run(id);
        return;
      }
      database.prepare(`INSERT INTO app_sessions(id, payload, expires) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, expires = excluded.expires`)
        .run(id, JSON.stringify(session), session.until);
    });
  }

  destroy(sid, callback) {
    this.run(callback, database => {
      database.prepare('DELETE FROM app_sessions WHERE id = ?').run(digest(sid));
    });
  }

  touch(_sid, _session, callback) {
    // Reading a fixed session must not extend its lifetime. Auto-renew changes
    // session.until in accountGuard, so express-session calls set instead.
    this.run(callback, () => {});
  }
};
