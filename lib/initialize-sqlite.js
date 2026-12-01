// Initial schema only. Future column changes require explicit migrations.
module.exports = function initializeSqlite(db) {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "config" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "createdAt" BIGINT,
        "updatedAt" BIGINT,
        "name" TEXT NOT NULL,
        "value" TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS "repo" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "createdAt" BIGINT,
        "updatedAt" BIGINT,
        "owner" TEXT,
        "repo" TEXT,
        "nodes" TEXT
      );
      CREATE TABLE IF NOT EXISTS "owner" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "createdAt" BIGINT,
        "updatedAt" BIGINT,
        "login" TEXT NOT NULL UNIQUE
      );
      CREATE TABLE IF NOT EXISTS accounts (login TEXT PRIMARY KEY, name TEXT NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL, terms TEXT NOT NULL, accepted INTEGER NOT NULL, token BLOB, namespace TEXT UNIQUE);
      CREATE TABLE IF NOT EXISTS bookmarks (id INTEGER PRIMARY KEY, account TEXT NOT NULL, login TEXT NOT NULL, UNIQUE(account,login));
      CREATE TABLE IF NOT EXISTS used_invites (digest TEXT PRIMARY KEY);
      DELETE FROM config WHERE name='github_token';
      DELETE FROM repo WHERE owner NOT IN (SELECT namespace FROM accounts WHERE namespace IS NOT NULL);
    `);
  })();
};
