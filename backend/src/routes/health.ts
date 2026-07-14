import { Router } from "express";
import { config } from "../config.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sorteos-api",
    env: config.nodeEnv,
    time: new Date().toISOString(),
  });
});

// Alias útil detrás de reverse proxy con prefijo /api
healthRouter.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sorteos-api",
    env: config.nodeEnv,
    time: new Date().toISOString(),
  });
});
