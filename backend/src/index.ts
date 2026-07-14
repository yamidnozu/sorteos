import { createApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { ensureUploadDirs } from "./uploads/ensure-upload-dir.js";

async function main() {
  await ensureUploadDirs();

  // Fail-fast si no hay BD
  await pool.query("SELECT 1");

  const app = createApp();
  app.listen(config.port, config.host, () => {
    console.log(
      `[sorteos-api] ${config.nodeEnv} → http://${config.host}:${config.port}`,
    );
    console.log(`[sorteos-api] db: ${config.databaseUrl.replace(/:[^:@/]+@/, ":***@")}`);
    console.log(`[sorteos-api] uploads: ${config.uploadRoot}`);
    console.log(`[sorteos-api] CORS: ${config.corsOrigins.join(", ")}`);
    console.log(`[sorteos-api] health: GET /health`);
    console.log(`[sorteos-api] sse:    GET /stream`);
  });
}

main().catch((err) => {
  console.error("[sorteos-api] failed to start", err);
  process.exit(1);
});
