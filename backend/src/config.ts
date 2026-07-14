import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseOrigins(raw: string | undefined): string[] {
  if (!raw?.trim()) {
    return [
      "http://localhost:4200",
      "http://127.0.0.1:4200",
      "https://edevcore-base-sort.web.app",
      "https://edevcore-base-sort.firebaseapp.com",
    ];
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const uploadRootEnv = process.env.UPLOAD_ROOT || "./uploads";
const uploadRoot = path.isAbsolute(uploadRootEnv)
  ? uploadRootEnv
  : path.resolve(path.join(__dirname, "..", uploadRootEnv));

export const config = {
  port: Number(process.env.PORT || 3001),
  host: process.env.HOST || "0.0.0.0",
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: (process.env.NODE_ENV || "development") === "production",
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgres://sorteos:sorteos@127.0.0.1:5433/sorteos",
  uploadRoot,
  holdMinutes: Number(process.env.HOLD_MINUTES || 5),
} as const;
