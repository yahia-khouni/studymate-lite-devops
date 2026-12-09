const { Pool } = require('pg');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** PostgreSQL task store. Retries the first connection so pods can start before the DB is ready. */
async function createPostgresRepo(config = {}) {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'studymate',
    password: process.env.DB_PASSWORD || 'studymate',
    database: process.env.DB_NAME || 'studymate',
    ...config,
  });

  // An idle client losing its connection (e.g. the PostgreSQL pod restarts) emits 'error' on the pool.
  // Without a listener Node treats it as an uncaught exception and the whole API crashes.
  pool.on('error', (err) => {
    console.error('PostgreSQL idle client error (will reconnect on next query):', err.message);
  });

  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id SERIAL PRIMARY KEY,
          title VARCHAR(200) NOT NULL,
          course VARCHAR(100) NOT NULL DEFAULT 'General',
          done BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
      break;
    } catch (err) {
      if (attempt >= 30) throw err;
      console.log(`Waiting for PostgreSQL (attempt ${attempt}): ${err.message}`);
      await sleep(2000);
    }
  }

  return {
    async ping() {
      await pool.query('SELECT 1');
      return true;
    },
    async list() {
      const { rows } = await pool.query('SELECT * FROM tasks ORDER BY id DESC');
      return rows;
    },
    async create({ title, course }) {
      const { rows } = await pool.query(
        'INSERT INTO tasks (title, course) VALUES ($1, $2) RETURNING *',
        [title, course]
      );
      return rows[0];
    },
    async update(id, { done }) {
      const { rows } = await pool.query('UPDATE tasks SET done = $1 WHERE id = $2 RETURNING *', [done, id]);
      return rows[0] || null;
    },
    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
      return rowCount > 0;
    },
    async close() {
      await pool.end();
    },
  };
}

module.exports = { createPostgresRepo };
