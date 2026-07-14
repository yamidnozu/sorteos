import "./style.css";
import { config } from "./config";
import { getHealth, ApiError } from "./api";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("#app no encontrado");

app.innerHTML = `
  <main class="card">
    <p class="badge">Sorteos</p>
    <h1>Front listo para Hosting</h1>
    <p class="lead">
      El frontend se publica en <strong>Firebase Hosting</strong>.
      La API corre en <strong>local</strong> ahora y luego en tu
      <strong>VPS</strong> (<code>31.220.104.130</code> /
      <code>srv974201.hstgr.cloud</code>).
    </p>

    <section class="panel">
      <h2>Estado de la API</h2>
      <dl class="meta">
        <div><dt>VITE_API_URL</dt><dd><code id="api-url"></code></dd></div>
        <div><dt>Modo</dt><dd><code>${import.meta.env.MODE}</code></dd></div>
      </dl>
      <pre id="health" class="status loading">Comprobando /health…</pre>
      <button type="button" id="retry" class="btn">Reintentar</button>
    </section>

    <section class="panel muted">
      <h2>Siguiente paso</h2>
      <ol>
        <li>Local: <code>npm run dev</code> (web + api juntos)</li>
        <li>Hosting: <code>npm run deploy:hosting</code></li>
        <li>API en VPS: ver <code>backend/deploy/VPS.md</code></li>
      </ol>
    </section>
  </main>
`;

const healthEl = document.querySelector<HTMLPreElement>("#health")!;
const apiUrlEl = document.querySelector<HTMLElement>("#api-url")!;
const retryBtn = document.querySelector<HTMLButtonElement>("#retry")!;

apiUrlEl.textContent = config.apiUrl || "(vacío)";

async function checkApi() {
  healthEl.className = "status loading";
  healthEl.textContent = "Comprobando /health…";
  try {
    const data = await getHealth();
    healthEl.className = "status ok";
    healthEl.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    healthEl.className = "status err";
    if (err instanceof ApiError) {
      healthEl.textContent = err.message;
    } else {
      healthEl.textContent = String(err);
    }
  }
}

retryBtn.addEventListener("click", () => void checkApi());
void checkApi();
