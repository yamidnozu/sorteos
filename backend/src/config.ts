import "dotenv/config";

function parseOrigins(raw: string | undefined): string[] {
  if (!raw?.trim()) {
    return [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "https://edevcore-base-sort.web.app",
      "https://edevcore-base-sort.firebaseapp.com",
    ];
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || "0.0.0.0",
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  isProd: (process.env.NODE_ENV || "development") === "production",
} as const;
