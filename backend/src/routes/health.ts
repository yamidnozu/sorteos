import { Router, type Request, type Response } from "express";
import { config } from "../config.js";
import { pool } from "../db/pool.js";

export const healthRouter = Router();

async function healthHandler(_req: Request, res: Response) {
  let db: { ok: boolean; error?: string; now?: string } = { ok: false };
  try {
    const r = await pool.query<{ now: Date }>("SELECT NOW() AS now");
    db = {
      ok: true,
      now: r.rows[0]?.now?.toISOString?.() ?? String(r.rows[0]?.now),
    };
  } catch (err) {
    db = {
      ok: false,
      error: err instanceof Error ? err.message : "db error",
    };
  }

  const ok = db.ok;
  res.status(ok ? 200 : 503).json({
    ok,
    service: "sorteos-api",
    env: config.nodeEnv,
    time: new Date().toISOString(),
    db,
    uploadRoot: config.uploadRoot,
    holdMinutes: config.holdMinutes,
  });
}

healthRouter.get("/health", healthHandler);
// Por si se llama sin pathRewrite
healthRouter.get("/api/health", healthHandler);
