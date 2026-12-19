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
  await query('ALTER TABLE accounts_customers ALTER COLUMN email DROP NOT NULL');
  await query('ALTER TABLE accounts_customers ALTER COLUMN selfie_file DROP NOT NULL');
  await query(`ALTER TABLE accounts_customers
    ADD COLUMN IF NOT EXISTS password_otp_hash varchar(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS password_otp_expires timestamptz NULL`);
  const duplicatePhones = await query("SELECT phone FROM accounts_customers WHERE phone<>'' GROUP BY phone HAVING count(*)>1 LIMIT 1");
  if (!duplicatePhones.rowCount) await query("CREATE UNIQUE INDEX IF NOT EXISTS accounts_customers_phone_unique ON accounts_customers(phone) WHERE phone<>''");
  await query(`ALTER TABLE catalog_promotions
    ADD COLUMN IF NOT EXISTS voucher_code varchar(40) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS min_booking_amount bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_discount bigint NULL,
    ADD COLUMN IF NOT EXISTS usage_limit integer NULL,
    ADD COLUMN IF NOT EXISTS per_user_limit integer NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS eligible_series text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS first_booking_only boolean NOT NULL DEFAULT false`);
  await query(`ALTER TABLE booking_bookings
    ADD COLUMN IF NOT EXISTS bonus_duration_unit varchar(8) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS bonus_duration_value smallint NOT NULL DEFAULT 0`);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS catalog_promotions_voucher_code_uq
    ON catalog_promotions (upper(voucher_code)) WHERE voucher_code <> ''`);
  await query(`CREATE INDEX IF NOT EXISTS booking_bookings_promo_user_idx
    ON booking_bookings (promo_id,user_id,status) WHERE promo_id IS NOT NULL`);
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
