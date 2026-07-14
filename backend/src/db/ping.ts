import { pool } from "./pool.js";

async function main() {
  const r = await pool.query<{ now: Date; version: string }>(
    "SELECT NOW() AS now, version() AS version",
  );
  console.log(JSON.stringify(r.rows[0], null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
