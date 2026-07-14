import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

app.listen(config.port, config.host, () => {
  console.log(
    `[sorteos-api] ${config.nodeEnv} → http://${config.host}:${config.port}`,
  );
  console.log(`[sorteos-api] CORS: ${config.corsOrigins.join(", ")}`);
  console.log(`[sorteos-api] health: GET /health`);
});
