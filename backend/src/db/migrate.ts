import { pool } from "./pool.js";

const statements = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firebase_uid TEXT UNIQUE,
    email TEXT UNIQUE,
    name TEXT,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'superadmin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT,
    prize_text TEXT,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','scheduled','live','postponed','closed','drawn','archived')),
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    draw_at TIMESTAMPTZ,
    sales_open_at TIMESTAMPTZ,
    sales_close_at TIMESTAMPTZ,
    grid_size INT NOT NULL DEFAULT 100,
    portions_per_number INT NOT NULL DEFAULT 4,
    price_per_portion_cents INT NOT NULL DEFAULT 1500,
    max_numbers_per_order INT NOT NULL DEFAULT 8,
    hold_minutes INT NOT NULL DEFAULT 5,
    cover_image_url TEXT,
    payment_instructions JSONB NOT NULL DEFAULT '{}'::jsonb,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'held'
      CHECK (status IN ('held','awaiting_payment','under_review','confirmed','expired','rejected','cancelled')),
    hold_expires_at TIMESTAMPTZ,
    subtotal_cents INT NOT NULL DEFAULT 0,
    portions_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    number INT NOT NULL,
    portion_index INT NOT NULL,
    unit_price_cents INT NOT NULL,
    UNIQUE (event_id, number, portion_index)
  )`,
  `CREATE TABLE IF NOT EXISTS payment_evidences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    mime TEXT,
    method TEXT,
    note TEXT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS user_purchase_stats (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    total_orders INT NOT NULL DEFAULT 0,
    total_portions INT NOT NULL DEFAULT 0,
    total_spent_cents BIGINT NOT NULL DEFAULT 0,
    events_participated INT NOT NULL DEFAULT 0,
    last_purchase_at TIMESTAMPTZ,
    meta JSONB NOT NULL DEFAULT '{}'::jsonb
  )`,
  `CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

async function ensureExtensions() {
  await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
}

async function migrate() {
  console.log("[migrate] connecting…");
  await ensureExtensions();

  for (const sql of statements) {
    const id = sql.slice(0, 60).replace(/\s+/g, " ");
    await pool.query(sql);
    await pool.query(
      `INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING`,
      [id],
    );
  }

  await pool.query(
    `INSERT INTO app_meta (key, value) VALUES ('bootstrap', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify({ ok: true, at: new Date().toISOString() })],
  );

  console.log("[migrate] OK");
  await pool.end();
}

migrate().catch(async (err) => {
  console.error("[migrate] FAILED", err);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
