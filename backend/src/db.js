import pg from 'pg';

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL belum diatur.');

export const pool = new Pool({
  connectionString,
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 15_000,
  ssl: /(?:db\.prisma\.io|pooled\.db\.prisma\.io)/.test(connectionString) ? { rejectUnauthorized: false } : undefined,
});

pool.on('error', (error) => console.error('PostgreSQL idle client error:', error.message));

export async function query(text, values = []) {
  return pool.query(text, values);
}

export async function withTransaction(task) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await task(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function initializeStorage() {
  await query(`CREATE TABLE IF NOT EXISTS app_media (
    media_key text PRIMARY KEY,
    owner_id bigint NULL REFERENCES accounts_customers(id) ON DELETE CASCADE,
    kind varchar(32) NOT NULL,
    filename varchar(255) NOT NULL,
    mime_type varchar(100) NOT NULL,
    content bytea NOT NULL,
    is_private boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await query('CREATE INDEX IF NOT EXISTS app_media_owner_kind_idx ON app_media(owner_id, kind)');
}
