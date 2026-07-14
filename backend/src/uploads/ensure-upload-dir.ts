import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.js";

export async function ensureUploadDirs() {
  const evidences = path.join(config.uploadRoot, "evidences");
  await fs.mkdir(evidences, { recursive: true });
  return { root: config.uploadRoot, evidences };
}
