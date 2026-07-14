import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { config } from "./config.js";
import { healthRouter } from "./routes/health.js";
import { realtimeRouter } from "./routes/realtime.js";

export function createApp() {
  const app = express();

  app.use(
    helmet({
      // SSE / dev: no bloquear event-stream
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (
          !config.isProd &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origen CORS no permitido: ${origin}`));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(morgan(config.isProd ? "combined" : "dev"));

  app.use(healthRouter);
  app.use(realtimeRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const isCors = err.message.startsWith("Origen CORS");
      const status = isCors ? 403 : 500;
      if (!config.isProd) console.error(err);
      res.status(status).json({
        error: isCors ? err.message : "Internal server error",
      });
    },
  );

  return app;
}
