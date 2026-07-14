# API en VPS (Hostinger)

| Dato | Valor |
|------|--------|
| IP | `31.220.104.130` |
| Host | `srv974201.hstgr.cloud` |
| Puerto API | `3001` en local dev (prod: 3000 interno + nginx 443) |
| PostgreSQL | en la VPS (Docker o apt); local dev: Docker `localhost:5433` |
| Uploads | `/var/sorteos/uploads` |

## Arquitectura

```
[ Navegador ]
     │
     ├─ HTML/JS/CSS ──► Firebase Hosting (front)
     │
     └─ fetch(API)  ──► VPS 31.220.104.130 (Express)
```

## 1. Requisitos en la VPS

- Ubuntu/Debian
- Node.js 20+
- (Opcional) nginx + certbot para HTTPS
- Firewall: abrir 80/443; el 3000 solo localhost si usas nginx

```bash
# Node 20 (ejemplo con nodesource o nvm)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

## 2. Desplegar el backend

```bash
# En la VPS
sudo mkdir -p /opt/sorteos
sudo chown $USER:$USER /opt/sorteos
cd /opt/sorteos

# Clonar o rsync desde tu máquina
git clone https://github.com/yamidnozu/sorteos.git .
# o: rsync -avz --exclude node_modules ./backend/ user@31.220.104.130:/opt/sorteos/backend/

cd backend
cp .env.example .env
# Edita CORS_ORIGINS con tus dominios de Firebase Hosting
nano .env

npm ci
npm run build
```

`.env` de producción (ejemplo):

```env
PORT=3000
HOST=127.0.0.1
NODE_ENV=production
CORS_ORIGINS=https://edevcore-base-sort.web.app,https://edevcore-base-sort.firebaseapp.com
```

Si expones el puerto 3000 directo (sin nginx), usa `HOST=0.0.0.0` y abre el puerto en el firewall. **Mejor con nginx + HTTPS.**

## 3. Systemd (proceso siempre arriba)

```bash
sudo cp deploy/sorteos-api.service /etc/systemd/system/
# Ajusta User y paths si hace falta
sudo systemctl daemon-reload
sudo systemctl enable --now sorteos-api
sudo systemctl status sorteos-api
curl -s http://127.0.0.1:3000/health
```

## 4. Nginx + HTTPS (recomendado)

```bash
sudo cp deploy/nginx.example.conf /etc/nginx/sites-available/sorteos-api
sudo ln -s /etc/nginx/sites-available/sorteos-api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d api.tudominio.com
```

Luego en el front (`frontend/.env.production`):

```env
VITE_API_URL=https://api.tudominio.com
```

Redeploy del hosting:

```bash
npm run deploy:hosting
```

## 5. Docker (alternativa)

```bash
cd backend
docker build -t sorteos-api .
docker run -d --name sorteos-api \
  -p 3000:3000 \
  --env-file .env \
  --restart unless-stopped \
  sorteos-api
```

## 6. Front en Hosting + API todavía en tu PC

Firebase Hosting es **HTTPS**. El navegador bloquea llamadas a `http://localhost` desde un site HTTPS (mixed content).

Opciones mientras no uses la VPS:

1. **Túnel HTTPS** (rápido):
   ```bash
   # Con cloudflared (ejemplo)
   cloudflared tunnel --url http://127.0.0.1:3000
   ```
   Copia la URL `https://….trycloudflare.com` a `VITE_API_URL`, build y deploy.

2. **Desarrollo 100 % local**: `npm run dev` (no hace falta publicar el front).

## 7. Checklist firewall (VPS)

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
# Solo si no usas nginx:
# sudo ufw allow 3000/tcp
sudo ufw enable
```
