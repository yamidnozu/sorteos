# Sorteos

Plataforma de sorteos con **frontend en Firebase Hosting** y **API en tu máquina / VPS**.

| Capa | Dónde corre (ahora) | Dónde corre (después) |
|------|---------------------|------------------------|
| Frontend | Firebase Hosting (`edevcore-base-sort`) | igual |
| Backend API | Tu PC (`localhost:3000`) | VPS `31.220.104.130` / `srv974201.hstgr.cloud` |
| Auth / Hosting | Firebase | Firebase |

```
Browser ──► Firebase Hosting (HTML/JS)
       └──► API (local o VPS)
```

## Estructura

```
sorteos/
├── frontend/          # Vite + TypeScript → se publica en Hosting
├── backend/           # Express + TypeScript → local / VPS
│   └── deploy/        # systemd, nginx, guía VPS
├── firebase.json      # hosting.public = frontend/dist
└── package.json       # workspaces npm
```

## Requisitos

- Node.js 20+
- Cuenta Firebase (proyecto `edevcore-base-sort`)
- Firebase CLI: `npm i -g firebase-tools` (solo para deploy local)

## Arranque local (front + API)

```bash
npm install
npm run dev
```

- Web: http://localhost:5173  
- API: http://127.0.0.1:3000/health  
- En dev el front usa el proxy de Vite (`VITE_API_URL=/api`) → sin líos de CORS.

Solo uno de los dos:

```bash
npm run dev:web
npm run dev:api
```

## Publicar el front (Hosting)

```bash
# 1) Ajusta la URL de la API en producción
#    frontend/.env.production  →  VITE_API_URL=...

# 2) Build + deploy
npm run deploy:hosting
# o: npm run build && firebase deploy --only hosting
```

CI en `.github/workflows/` hace lo mismo en cada push a `main` (necesita el secret `FIREBASE_SERVICE_ACCOUNT_EDEVCORE_BASE_SORT`).

### Variable clave: `VITE_API_URL`

Se “hornea” en el build del front. Al pasar la API a la VPS:

1. Cambia `frontend/.env.production` (o la variable de GitHub Actions).
2. Vuelve a buildear y desplegar el hosting.

| Escenario | Valor típico |
|-----------|----------------|
| Dev local | `/api` (proxy Vite) |
| Front Hosting + API local | Túnel HTTPS, p.ej. `https://xxx.trycloudflare.com` |
| Front Hosting + API VPS | `http://31.220.104.130:3000` o mejor `https://api.tudominio.com` |

> **Importante:** un site en HTTPS (Firebase) no puede llamar a `http://localhost` (mixed content). Para probar Hosting + API en tu PC usa un túnel HTTPS, o desarrolla todo en local con `npm run dev`.

## Backend en la VPS

Guía paso a paso: [`backend/deploy/VPS.md`](backend/deploy/VPS.md)

Resumen:

```bash
# En la VPS
cd /opt/sorteos/backend
cp .env.example .env   # CORS_ORIGINS = dominios del front
npm ci && npm run build
# systemd o docker — ver deploy/
```

CORS del backend (`CORS_ORIGINS`) debe incluir:

- `https://edevcore-base-sort.web.app`
- `https://edevcore-base-sort.firebaseapp.com`
- (y tu dominio custom del front si lo tienes)

## Firebase

- Proyecto: `edevcore-base-sort`
- Hosting sirve `frontend/dist`
- Firestore rules actuales: **todo denegado** (la lógica de negocio irá por la API)
- Auth ya tiene providers: anónimo, email/password, Google
- Credenciales web de ejemplo en `ignored/` (carpeta gitignored) — pásalas a `frontend/.env` o secrets de CI como `VITE_FIREBASE_*`

## Scripts útiles

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Web + API en paralelo |
| `npm run build` | Build del frontend |
| `npm run build:api` | Build del backend |
| `npm run start:api` | Arranca API compilada |
| `npm run deploy:hosting` | Build front + deploy Firebase |

## Próximos pasos de producto

1. Modelar sorteos / participantes en la API (+ DB en la VPS o Firestore vía Admin SDK).
2. Auth: Firebase ID token en el front → verificación en el backend.
3. HTTPS en la VPS (nginx + certbot) y apuntar `VITE_API_URL` a ese dominio.
4. Restringir API keys de Firebase por dominio en la consola.
