# Sorteos

**Angular 19** (Firebase Hosting) + **API Node** + **PostgreSQL** + **SSE** + evidencias en carpeta (local/VPS).

Plan: [`docs/PLANIFICACION.md`](docs/PLANIFICACION.md)

## Stack local

| Pieza | Valor |
|-------|--------|
| Front | http://localhost:4200 |
| API | http://127.0.0.1:3001 |
| PostgreSQL | `localhost:5433` (Docker `sorteos-pg`) user/pass/db: `sorteos` |
| Uploads | `backend/uploads/` (VPS: `/var/sorteos/uploads`) |
| SSE | `GET /stream` |

> El puerto **3000** y **5432** en tu máquina ya los usa otro proyecto Docker; por eso esta app usa **3001** y **5433**.

## Setup (primera vez)

```bash
# 1) Docker Desktop debe estar corriendo
npm run db:up

# 2) Dependencias
npm install

# 3) Migraciones
npm run db:migrate

# 4) Dev (Angular + API)
npm run dev
```

Comprueba:

- API: http://127.0.0.1:3001/health → `ok: true` y `db.ok: true`
- Web: http://localhost:4200 → panel de estado (API, DB, SSE)

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Angular + API en paralelo |
| `npm run db:up` / `db:down` | Postgres Docker |
| `npm run db:migrate` | Crea tablas |
| `npm run db:ping` | Prueba conexión PG |
| `npm run build` | Build Angular → `frontend/dist/frontend/browser` |
| `npm run deploy:hosting` | Build + Firebase Hosting |

## Estructura

```
frontend/     Angular 19 (standalone, signals-ready)
backend/      Express + pg + SSE + uploads
docker-compose.yml
docs/PLANIFICACION.md
```

## Firebase

- Proyecto: `edevcore-base-sort`
- Hosting public: `frontend/dist/frontend/browser`
- Auth listo en consola; roles/app data van en PostgreSQL
