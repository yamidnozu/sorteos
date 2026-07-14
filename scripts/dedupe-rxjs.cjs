/**
 * npm workspaces a veces deja una copia de rxjs dentro de frontend/node_modules
 * que choca en tipos con la de la raíz (Angular). Eliminamos la anidada.
 */
const fs = require("node:fs");
const path = require("node:path");

const nested = path.join(__dirname, "..", "frontend", "node_modules", "rxjs");
if (fs.existsSync(nested)) {
  fs.rmSync(nested, { recursive: true, force: true });
  console.log("[postinstall] removed frontend/node_modules/rxjs (use root hoisted copy)");
}
