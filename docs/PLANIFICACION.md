# Planificación — App de Sorteos (tiempo real)

| Campo | Valor |
|--------|--------|
| Documento | Plan funcional y técnico |
| Estado | **Borrador para validación** · Angular + PostgreSQL + storage VPS |
| Fecha | 2026-07-13 |
| Actualización stack UI | 2026-07-13 — Angular (no React) |
| Actualización datos | 2026-07-13 — PostgreSQL + SSE sin Redis + uploads en carpeta VPS |
| Prototipo visual | `sorteo.html` (VECINOS PRO — neo-brutal / urban) |
| Stack base | **Angular** (Hosting) · **API + PostgreSQL + archivos** en local → VPS |
| Objetivo de este doc | Alinear alcance, reglas de negocio, módulos y fases **antes** de implementar |

---

## 1. Resumen ejecutivo

Construir una aplicación **real y en tiempo real** para sorteos donde:

1. Un **visitante** ve sorteos próximos (sin enlace), o entra directo a un sorteo por **QR / URL**.
2. Selecciona **boletas / números / porciones**, las **reserva 5 minutos**, sube **evidencia de pago** (Nequi u otros) y, tras **validación admin** (o reglas automáticas futuras), queda el registro **definitivo**.
3. Un **administrador** crea, aplaza, mueve, elimina y configura eventos, con **panel** e **reportes en vivo**.
4. Se **acumulan compras por cliente** en BD para recompensas futuras.
5. Toda la UI de textos vive en un **JSON central** (fácil de ajustar sin tocar código).
6. El estilo sigue el prototipo: **urbano, limpio, alto contraste, poca carga cognitiva**.

```
                    ┌─────────────────────────────┐
                    │   Firebase Hosting          │
                    │   Angular (estático)        │
                    │   Auth: Firebase Auth only  │
                    └─────────────┬───────────────┘
                                  │ HTTPS
                                  │ REST + SSE (tiempo real simple)
                    ┌─────────────▼───────────────┐
                    │   VPS / local               │
                    │   API Node                  │
                    │   PostgreSQL                │
                    │   /data/uploads (imágenes)  │
                    │   SSE en el mismo proceso    │
                    │   (sin Redis en MVP)        │
                    └─────────────────────────────┘
```

**Firebase se usa para:** Hosting del front + login (Auth).  
**No se usa Firestore como inventario de boletas.**  
**No Redis** en el MVP. **No WebSockets** si no hace falta: con **SSE** basta.

---

## 1.0 Datos, tiempo real y archivos (decisión simplificada)

### ¿Solo Firestore o PostgreSQL?

| Necesidad | ¿Firestore solo? | ¿PostgreSQL? |
|-----------|----------------|---------------|
| Ver cambios “en vivo” en el grid | Fácil (`onSnapshot`) | Fácil con SSE desde la API |
| **Hold 5 min** + liberar bien | Posible pero frágil (rules + transacciones limitadas) | Natural (timestamp + job) |
| **No vender de más** (2 personas a la vez) | Riesgo alto / lógica rebuscada | **Transacciones + UNIQUE** → seguro |
| Reportes admin, órdenes, ledger | Se puede, pero queries y consistencia duelen | SQL cómodo |
| Config / enredo | Poco al inicio, mucho al crecer reglas de stock | Un poco más de setup, **menos dolor en negocio** |

**Conclusión:** para sorteos con porciones, holds y pagos **no conviene basar el inventario solo en Firestore**.  
**Decisión: PostgreSQL** como única fuente de verdad de eventos, boletas, órdenes y stats.

Firebase Auth + Hosting se mantienen. Firestore del repo puede quedar apagado / deny-all (como ya está).

### Tiempo real sin enredarnos (sin Redis, sin WS si no queremos)

Queremos que el grid y el admin se actualicen solos, **con la menor infraestructura posible**.

| Opción | ¿La usamos? | Por qué |
|--------|-------------|---------|
| **Redis + pub/sub** | **No en MVP** | Un servicio más que instalar, monitorear y olvidar en la VPS |
| **WebSockets (Socket.IO)** | No en MVP | Más código (reconnect, rooms, sticky sessions). Útil con miles de usuarios concurrentes |
| **SSE (Server-Sent Events)** | **Sí — default** | Un endpoint `GET /events/:id/stream`, el browser escucha; la API emite cuando hay cambio. Simple, HTTP puro |
| **Polling cada 5–10 s** | Fallback | Si SSE falla o en redes raras; casi cero config |
| **Job de holds** | Sí | `setInterval` en el mismo Node cada 15–30 s (una sola instancia API en la VPS) |

Flujo mental:

```
Alguien reserva / expira hold / admin aprueba
        ↓
API escribe en PostgreSQL (transacción)
        ↓
API hace eventBus.emit('inventory.updated', …)   ← memoria del proceso Node
        ↓
Todas las conexiones SSE de ese sorteo reciben el evento
        ↓
Angular actualiza el grid (signals)
```

Con **una sola API en la VPS** no hace falta Redis: el bus en memoria alcanza.  
Si un día hay 2+ réplicas de API, ahí sí se evalúa Redis o Postgres `LISTEN/NOTIFY` — **no ahora**.

### Storage de evidencias: carpeta en la VPS

| Opción | Decisión |
|--------|----------|
| Firebase Storage / S3 | No en MVP (cuentas, SDK, reglas extra) |
| **Carpeta en la VPS** | **Sí** |

Propuesta concreta:

```
/var/sorteos/uploads/
  evidences/
    {orderId}/
      {uuid}.jpg
```

- La API guarda el archivo con **multer** (o similar) y en BD solo la ruta relativa.
- Nginx (o Express `static` protegido) sirve las imágenes **solo a admin autenticado** (o URL firmada temporal).
- Backup: copiar `/var/sorteos/uploads` en el backup de la VPS (rsync/snapshot).
- En local: `backend/uploads/` (gitignored).

No hace falta CDN al inicio: las evidencias las ve casi solo el admin.

### Resumen de stack de datos (cerrado)

| Pieza | Elección | Notas |
|-------|----------|--------|
| Inventario / órdenes / users app | **PostgreSQL** | En VPS (Docker o apt) |
| Tiempo real | **SSE** + bus en memoria | Sin Redis |
| Fallback live | Polling 8 s | Opcional |
| Evidencias | **Disco VPS** `/var/sorteos/uploads` | Carpeta simple |
| Auth | Firebase Auth | Claims/rol en PG |
| Front | Angular en Hosting | — |

---

## 1.1 Decisión de frontend: Angular vs React

### ¿Es posible con Angular?

**Sí, al 100%.** Nada del dominio (holds, pagos, admin, realtime, QR, roles) depende de React. El prototipo `sorteo.html` está empaquetado en React solo porque es un artefacto de diseño; la app real se reconstruye en Angular manteniendo **estilo y flujos**.

### Comparación aplicada a *este* proyecto

| Criterio | Angular moderno (19+) | React + Vite |
|----------|----------------------|--------------|
| Encaje con **panel admin** + muchas pantallas | Excelente: Router, guards, lazy routes, formularios reactivos | Excelente, pero hay que armar más convenciones a mano |
| **Roles / rutas protegidas** | `canActivate` funcionales nativos | Librería o guards caseros |
| **HTTP + interceptors** (Bearer Firebase) | `HttpClient` + interceptors de plataforma | Fetch/axios + contexto |
| **Formularios** (crear evento, checkout, login) | Reactive Forms / Signal Forms maduros | Controlado o lib (RHF, etc.) |
| **Tiempo real** (SSE/WS) | Services + signals/`async` pipe | hooks + state lib |
| **JSON de textos** | `assets/i18n/es.json` + `TextsService` / ngx-translate | Igual de fácil |
| **Firebase Auth** | `@angular/fire` o SDK web en service | SDK web / wrappers |
| Bundle / Hosting estático | `ng build` → carpeta `browser/` a Firebase Hosting | `vite build` → `dist/` |
| Curva y “baterías incluidas” | Más opiniónado = menos decisiones sueltas | Más flexible = más choices |
| Equipo que prefiere Angular | **Gana Angular** | — |

### Qué es “mejor” aquí

- **No hay un ganador absoluto de rendimiento** para un grid de ~100 celdas y un admin: ambos sobran.
- **React** suele ganar si el equipo ya vive en el ecosistema React o se copia 1:1 un artefacto React.
- **Angular** suele ganar si quieres **estructura de producto** (auth, admin, formularios, lazy modules/routes, DI) con menos “decidir arquitectura de front cada semana”.

### Decisión de este proyecto

| Campo | Valor |
|--------|--------|
| **Framework UI** | **Angular moderno (standalone + signals)** |
| **CLI / build** | Angular CLI (`application` builder, esbuild) |
| **Estilos** | SCSS global + tokens del prototipo; **Tailwind opcional** (plugin Angular) si acelera utilidades |
| **Estado UI** | Signals + services `providedIn: 'root'` (sin Redux obligatorio) |
| **i18n/copy** | JSON en `public/assets/i18n/es.json` (o `src/assets`) cargado por servicio — **no** strings en templates de producto |
| Motivo | Preferencia del equipo + buen fit admin/roles/forms + deploy estático a Hosting intacto |

> El backend, PostgreSQL, holds, reglas de negocio y Hosting/VPS **no cambian** por elegir Angular.

---

## 2. Alcance

### 2.1 Dentro de alcance (MVP + núcleo)

| # | Capacidad |
|---|-----------|
| A1 | Listado de sorteos próximos / activos / finalizados (público) |
| A2 | Entrada por enlace o QR a un sorteo concreto |
| A3 | Grid de boletas/números con fracciones (porciones) y estados en vivo |
| A4 | Selección múltiple, carrito, reserva temporal **5 min** |
| A5 | Prevención de oversell (concurrencia, máximo, fracciones) |
| A6 | Checkout + subida de evidencia de pago |
| A7 | Validación de pago (admin) → confirmación definitiva de boletas |
| A8 | Auth: registro / login + **roles** |
| A9 | Panel admin: CRUD/config eventos + operaciones (aplazar, mover, eliminar) |
| A10 | Reportes en tiempo real (ventas, holds, pendientes, ocupación) |
| A11 | Historial / contador de compras por usuario (base recompensas) |
| A12 | Catálogo de textos en JSON |
| A13 | Diseño alineado al prototipo (mejora limpia, sin ruido) |

### 2.2 Fuera de alcance inicial (fase posterior)

| # | Capacidad | Nota |
|---|-----------|------|
| F1 | Pasarela de pago automática (Wompi, Bold, etc.) | MVP = evidencia manual |
| F2 | Motor de recompensas / canjes | Solo **contadores y historial** en MVP |
| F3 | App nativa iOS/Android | PWA responsive basta |
| F4 | Multi-tenant (varios organizadores) | Un organizador / un admin set |
| F5 | Chat en vivo entre usuarios | No necesario |
| F6 | Integración contable formal | Export CSV/Excel sí en admin |

### 2.3 Supuestos (validar)

1. Moneda principal: **COP**.
2. Modelo de boleta del prototipo: cada **número** se divide en hasta **N porciones** (prototipo: 4 × $1.500).
3. El pago se confirma **manualmente** por admin al ver evidencia (Nequi, transferencia, etc.).
4. El front se publica en **Firebase Hosting**; la API y BD en **local → VPS**.
5. Un usuario puede comprar en varios sorteos; las recompensas se basan en **agregados históricos**.
6. “Mover” un evento = cambiar fecha/hora o reprogramar; “aplazar” = posponer manteniendo config.

---

## 3. Principios de producto y UX

Inspirado en `sorteo.html` (**VECINOS PRO**), sin copiar el “ruido de marketing” excesivo si genera carga cognitiva.

| Principio | Aplicación |
|-----------|------------|
| **Urbano / neo-brutal limpio** | Fondos crema `#FFFBF0`, negro, acento lima `#BEF264`, acento violeta `#7C3AED`, bordes negros gruesos, tipografía bold (Outfit / Anton o equivalentes) |
| **Poca carga cognitiva** | Una acción principal por pantalla; estados de boleta con color + etiqueta corta; menos banners de FOMO que el artefacto |
| **Tiempo real visible** | Indicador “EN VIVO”, ocupación del grid actualizada sin recargar |
| **Confianza en el pago** | Flujo claro: elegir → reservar (timer) → pagar → subir evidencia → “en revisión” → confirmado |
| **Textos externalizados** | Cero copy hardcodeado en componentes de producto; todo vía `texts.json` (o por locale) |
| **Mobile first** | QR y compra se usan desde el celular |

### 3.1 Referencia visual del prototipo (extraída)

| Token | Valor |
|-------|--------|
| Background | `#FFFBF0` |
| Superficie / header | Negro + borde `3px` |
| Acento primario | `#BEF264` (lima) |
| Acento secundario | `#7C3AED` (violeta) |
| Grid de números | Celdas con estados: libre / parcial / mío / vendido / hold de otro |
| Marca | “VECINOS **PRO**” (configurable en textos/branding) |
| Microinteracciones | Pulse “en vivo”, float “+$1.500”, badges “LIBRES”, “VEND” |

> En implementación: **mantener la identidad**, suavizar densidad de mensajes persuasivos y priorizar claridad del flujo de compra y del panel admin.

---

## 4. Roles y autenticación

### 4.1 Roles

| Rol | Código | Descripción |
|-----|--------|-------------|
| Visitante | `guest` | Ve listado y sorteo público; para reservar/pagar debe autenticarse (o se le pide al checkout) |
| Cliente | `user` | Compra, ve sus boletas, sube evidencias, historial |
| Administrador | `admin` | CRUD eventos, validar pagos, reportes, config |
| Superadmin (opcional) | `superadmin` | Misma capacidad admin + gestión de admins (fase 2 si hace falta) |

### 4.2 Ítems — Auth

| ID | Ítem | Detalle | Prioridad |
|----|------|---------|-----------|
| AUTH-01 | Registro | Email + contraseña (mínimo); opcional Google (Firebase Auth ya configurado) | P0 |
| AUTH-02 | Login / logout | Sesión segura; refresh token / cookie httpOnly según diseño API | P0 |
| AUTH-03 | Roles en token/claims | Claim `role` o tabla `user_roles`; middleware en API | P0 |
| AUTH-04 | Rutas protegidas front | Angular **functional guards**: `/admin/*` solo `admin`; `/cuenta/*` autenticado | P0 |
| AUTH-05 | Perfil básico | Nombre, teléfono (WhatsApp), ciudad opcional | P0 |
| AUTH-06 | Recuperar contraseña | Email reset | P1 |
| AUTH-07 | Invitado → cuenta | Permitir ver grid; forzar auth al **confirmar reserva** o al **subir pago** | P0 |
| AUTH-08 | Auditoría auth | Log de logins fallidos / bloqueo básico (fase 2) | P2 |

**Decisión a confirmar:** ¿Auth solo con **Firebase Auth** (ID token verificado en API) o auth propia en la API?  
**Recomendación:** Firebase Auth en el cliente + verificación de ID token en la API (aprovecha lo ya configurado). Roles en BD propia (fuente de verdad) o custom claims.

---

## 5. Modelo de dominio (negocio)

### 5.1 Conceptos

| Concepto | Definición |
|----------|------------|
| **Evento / Sorteo** | Unidad publicable: nombre, premio, fechas, reglas, imagen, estado |
| **Número / Boleta** | Posición del grid (ej. 00–99). Configurable por evento |
| **Porción / Fracción** | Subdivisión de un número (ej. 4 porciones × precio unitario). Evita “medias boletas” fuera de regla |
| **Hold / Reserva** | Bloqueo temporal (default **5 min**) de porciones para un usuario |
| **Orden / Pedido** | Conjunto de porciones de un usuario en un evento + estado de pago |
| **Evidencia de pago** | Imagen/archivo subido (Nequi, banco, etc.) asociada a la orden |
| **Confirmación** | Admin aprueba → porciones pasan a **vendidas definitivas**; o rechaza → liberan |
| **Ledger de compras** | Acumulado por usuario (conteos, montos, eventos) para recompensas futuras |

### 5.2 Estados del Evento

```
draft → scheduled → live → closed → drawn → archived
              ↘ postponed (aplazado; vuelve a scheduled/live)
```

| Estado | Quién ve | Compra |
|--------|----------|--------|
| `draft` | Solo admin | No |
| `scheduled` | Público (próximos) | Según config (`sales_open_at`) |
| `live` | Público | Sí (si hay stock) |
| `postponed` | Público con badge | Según config |
| `closed` | Público | No (solo consulta) |
| `drawn` | Público + ganador | No |
| `archived` | Admin / histórico | No |

### 5.3 Estados de Porción (en un número)

| Estado | Visible para otros | Expira |
|--------|--------------------|--------|
| `available` | Sí (libre) | — |
| `held` | Sí (ocupada temporal / “en hold”) | Sí (5 min) |
| `pending_payment` | Sí (bloqueada, pago en revisión) | No (hasta admin) |
| `sold` | Sí (vendida) | — |
| `blocked` | Admin (excluida del sorteo) | — |

### 5.4 Estados de Orden

```
draft → held → awaiting_payment → under_review → confirmed
                              ↘ expired (hold venció)
                              ↘ rejected (admin)
                              ↘ cancelled (usuario/admin)
```

### 5.5 Reglas de negocio críticas

| ID | Regla | Comportamiento esperado |
|----|-------|-------------------------|
| BN-01 | **Hold 5 minutos** | Al confirmar selección se crean holds atómicos; timer visible en UI |
| BN-02 | **No oversell** | Nunca vender más porciones que `max_portions` por número ni más que el stock del evento |
| BN-03 | **Concurrencia** | Transacciones / locks a nivel fila o unique constraints; el segundo comprador falla limpio (“ya no disponible”) |
| BN-04 | **Hold de otro** | No seleccionable; se libera al expirar o al cancelar |
| BN-05 | **Pago adelantado** | Si A tiene hold y B no puede tomarlo; si el hold de A expira sin evidencia, B puede tomarlo. Si A sube evidencia a tiempo → `under_review` y **no** se libera por el timer |
| BN-06 | **Fracciones** | Solo se venden enteros de porción (1..N); no fracciones no configuradas |
| BN-07 | **Máximo por carrito** | Configurable (prototipo: máx. 8 números); también máx. porciones por orden/usuario/evento |
| BN-08 | **Validación admin** | Solo `confirmed` genera boletas definitivas y suma al ledger de recompensas |
| BN-09 | **Rechazo** | Libera porciones; notifica al usuario; evidencia queda archivada |
| BN-10 | **Sorteo cerrado** | No nuevas holds; holds activos se cancelan o se dan X min de gracia (configurable) |
| BN-11 | **Idempotencia** | Reintentos de “reservar” o “subir evidencia” no duplican órdenes |
| BN-12 | **Ledger** | Solo montos/porciones de órdenes `confirmed` cuentan para recompensas futuras |

### 5.6 Modelo de datos (entidades principales)

```
users
  id, firebase_uid, email, name, phone, role, created_at, ...

events
  id, slug, title, description, prize_text, prize_value,
  cover_image_url, status, starts_at, ends_at, draw_at,
  sales_open_at, sales_close_at,
  grid_size, portions_per_number, price_per_portion,
  max_numbers_per_order, hold_minutes (default 5),
  payment_instructions (json), config (json), created_by, ...

event_numbers  (materializado o generado)
  event_id, number (0..N-1), is_blocked, clover/flag opcional

portions / inventory  (vista lógica o filas)
  event_id, number, portion_index (1..P), status,
  hold_order_id null, sold_order_id null, hold_expires_at null

orders
  id, event_id, user_id, status, hold_expires_at,
  subtotal, portions_count, created_at, confirmed_at, ...

order_items
  order_id, event_id, number, portion_index, unit_price

payment_evidences
  id, order_id, storage_path, mime, uploaded_at, note, method (nequi|other)

payment_reviews
  id, order_id, admin_id, decision (approve|reject), reason, at

user_purchase_stats  (o vista materializada)
  user_id, total_orders, total_portions, total_spent,
  events_participated, last_purchase_at, meta json

audit_logs
  actor_id, action, entity, entity_id, payload, at
```

> **Inventario:** preferir filas de porción o contadores con **constraints únicos** `(event_id, number, portion_index)` + estado, para que la BD impida doble venta aunque falle la app.

---

## 6. Módulos funcionales (checklist detallado)

### 6.1 Público — Descubrimiento y entrada

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| PUB-01 | Home / próximos | Lista de sorteos `scheduled`/`live` con card: imagen, premio, fecha, % vendido, CTA | P0 |
| PUB-02 | Entrada por slug/URL | `/s/:slug` o `/e/:id` abre el sorteo directo | P0 |
| PUB-03 | Entrada por QR | QR apunta a la URL del sorteo; mismo destino que PUB-02 | P0 |
| PUB-04 | Generación QR admin | Admin descarga/imprime QR del evento | P0 |
| PUB-05 | Detalle evento | Premio, reglas, instrucciones de pago, countdown, estado | P0 |
| PUB-06 | SEO básico / OG | Título y preview al compartir enlace | P1 |
| PUB-07 | Filtros listado | Activos / próximos / finalizados | P1 |
| PUB-08 | Página “cómo funciona” | Textos desde JSON | P1 |

### 6.2 Compra — Grid, selección y carrito

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| BUY-01 | Grid en vivo | Render de números con estado (libre, parcial, hold, vendido, mío) | P0 |
| BUY-02 | Tap para sumar porción | Igual espíritu del prototipo: +1 porción / ciclo / reset según reglas | P0 |
| BUY-03 | Indicador porciones libres | Badge “N LIBRES” en celdas parciales | P0 |
| BUY-04 | Selección actual | Panel inferior o drawer: números elegidos, total, timer | P0 |
| BUY-05 | Límites | Máx. números/porciones por orden (config evento) | P0 |
| BUY-06 | Buscar número | Input “BUSCAR” del prototipo | P1 |
| BUY-07 | Legenda de estados | Compacta, no invasiva | P0 |
| BUY-08 | Actualización realtime | Si otro usuario ocupa, la celda cambia sin F5 | P0 |
| BUY-09 | Mensajes toast | Textos JSON: “ya no disponible”, “máx alcanzado”, etc. | P0 |
| BUY-10 | Accesibilidad básica | Contraste, tamaños touch ≥ 44px en móvil | P1 |

### 6.3 Reserva (hold 5 min) y concurrencia

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| HLD-01 | Crear hold | Endpoint atómico: valida stock y crea orden `held` + expira en T+5min | P0 |
| HLD-02 | Timer UI | Countdown sincronizado (server time) | P0 |
| HLD-03 | Extender hold | **No** en MVP (evita abusos); o 1 extensión paga/admin — decidir | P2 |
| HLD-04 | Expiración job | Worker/cron cada 15–30s libera holds vencidos **sin** evidencia en revisión | P0 |
| HLD-05 | Liberar manual | Usuario cancela → libera porciones | P0 |
| HLD-06 | Race safe | Unique + transaction; respuesta 409 con detalle | P0 |
| HLD-07 | Pasar a under_review | Al subir evidencia válida, hold **deja de expirar** por timer | P0 |
| HLD-08 | Evento se cierra | Política: cancelar holds o gracia N min | P1 |

### 6.4 Pago y evidencias

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| PAY-01 | Instrucciones de pago | Por evento: Nequi (nº), banco, titular (JSON/config) | P0 |
| PAY-02 | Monto exacto | Mostrar total a transferir; referencia = código de orden | P0 |
| PAY-03 | Subida de imagen | JPG/PNG/WebP; límite tamaño (ej. 5 MB); antivirus opcional P2 | P0 |
| PAY-04 | Storage | **Carpeta en VPS** (`/var/sorteos/uploads/evidences/...`); ruta en BD; acceso admin | P0 |
| PAY-05 | Método declarado | Select: Nequi / Bancolombia / Otro + nota opcional | P0 |
| PAY-06 | Estado “en revisión” | UI clara; no se pueden editar ítems de la orden | P0 |
| PAY-07 | Múltiples evidencias | 1..N archivos por orden | P1 |
| PAY-08 | WhatsApp deep-link | Como prototipo: mensaje prearmado (opcional, complementario) | P1 |
| PAY-09 | Notificación admin | In-app + opcional email/WhatsApp al admin de nuevo pago | P1 |

### 6.5 Validación de pago (admin)

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| VAL-01 | Cola de revisión | Lista de órdenes `under_review` con preview evidencia | P0 |
| VAL-02 | Aprobar | Marca porciones `sold`, orden `confirmed`, actualiza stats usuario | P0 |
| VAL-03 | Rechazar | Motivo obligatorio; libera inventario; notifica usuario | P0 |
| VAL-04 | Ver detalle | Usuario, números, monto, timestamps, imágenes | P0 |
| VAL-05 | Impedir doble approve | Idempotente | P0 |
| VAL-06 | Atajos teclado / bulk | Fase 2 | P2 |

### 6.6 Cuenta de usuario

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| USR-01 | Mis órdenes | Filtro por estado | P0 |
| USR-02 | Mis boletas | Por evento: números y porciones confirmadas | P0 |
| USR-03 | Contador de compras | Total gastado, #boletas, #sorteos (base recompensas) | P0 |
| USR-04 | Editar perfil | Nombre, teléfono | P1 |
| USR-05 | Notificaciones in-app | Aprobado / rechazado / por expirar hold | P1 |

### 6.7 Admin — Eventos y configuración

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| ADM-01 | Login admin | Solo rol `admin` | P0 |
| ADM-02 | Dashboard | KPIs live: ventas hoy, % grid, pendientes de pago, holds activos | P0 |
| ADM-03 | Crear evento | Form completo + preview | P0 |
| ADM-04 | Editar evento | Textos, precio, porciones, fechas, instrucciones pago | P0 |
| ADM-05 | Aplazar | Cambia fechas + estado `postponed` + aviso público | P0 |
| ADM-06 | Mover | Reprogramar fecha/hora de sorteo o ventana de ventas | P0 |
| ADM-07 | Eliminar / archivar | Soft-delete si hay ventas; hard-delete solo sin ventas | P0 |
| ADM-08 | Publicar / quitar | draft ↔ scheduled/live | P0 |
| ADM-09 | Cerrar ventas | `closed` manual o automático por fecha | P0 |
| ADM-10 | Bloquear números | Excluir del grid | P1 |
| ADM-11 | Config hold minutes | Default 5; override por evento | P0 |
| ADM-12 | Config grid | Tamaño (ej. 100), porciones/número, precio | P0 |
| ADM-13 | Imagen de portada | Upload | P0 |
| ADM-14 | Duplicar evento | Plantilla rápida | P1 |
| ADM-15 | Registrar ganador | Tras `drawn` | P1 |
| ADM-16 | Export CSV | Órdenes / compradores | P1 |
| ADM-17 | Gestión textos | Editor simple del JSON de copy (o re-deploy) | P2 |

### 6.8 Reportes en tiempo real

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| RPT-01 | Ocupación grid | % vendido / held / pending / libre | P0 |
| RPT-02 | Ingresos | Confirmados vs en revisión vs holds | P0 |
| RPT-03 | Embudo | visitas → holds → evidencias → confirmados | P1 |
| RPT-04 | Top compradores | Por evento / global | P1 |
| RPT-05 | Stream live | Feed: “nueva reserva”, “pago subido”, “aprobado” | P0 |
| RPT-06 | Auto-refresh | **SSE** al cambiar inventario/orden (sin Redis); polling fallback | P0 |

### 6.9 Recompensas (base futura)

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| REW-01 | Contadores por user | `total_spent`, `total_portions`, `events_count` | P0 |
| REW-02 | Evento de dominio | Al confirmar orden → incrementar stats (transaccional) | P0 |
| REW-03 | Historial línea a línea | Cada compra confirmada como fila | P0 |
| REW-04 | Motor de niveles/puntos | **Fuera de MVP** — solo dejar datos listos | P2 |
| REW-05 | UI “tus logros” | Placeholder con contadores | P1 |

### 6.10 Textos centralizados (JSON)

| ID | Ítem | Descripción | Prioridad |
|----|------|-------------|-----------|
| TXT-01 | Archivo `assets/i18n/es.json` | Todos los strings de UI (cliente + admin); editable sin recompilar si se sirve como asset estático | P0 |
| TXT-02 | Estructura por namespaces | `common`, `home`, `event`, `grid`, `checkout`, `auth`, `admin`, `errors` | P0 |
| TXT-03 | `TextsService` + pipe `t` | `{{ 'grid.legend_free' \| t }}` / `texts.t('key', params)` — sin literales en templates de producto | P0 |
| TXT-04 | Branding keys | Nombre app, tagline, colores opcionales | P0 |
| TXT-05 | Mensajes de error API | Códigos → texto UI vía mismo JSON | P0 |
| TXT-06 | Admin puede ver keys | Fase 2: edición online | P2 |
| TXT-07 | Precarga | `APP_INITIALIZER` o `provideAppInitializer` carga el JSON antes del primer paint de rutas | P0 |

**Ejemplo de forma (no final):**

```json
{
  "brand": {
    "name": "VECINOS",
    "badge": "PRO",
    "live_label": "SISTEMA EN VIVO"
  },
  "grid": {
    "legend_free": "Libre",
    "legend_held": "Reservado",
    "legend_sold": "Vendido",
    "max_numbers": "Máximo de números alcanzado",
    "portion_added": "+1 porción · {price}"
  },
  "checkout": {
    "hold_timer": "Tienes {minutes} min para pagar",
    "upload_proof": "Sube tu comprobante",
    "methods": {
      "nequi": "Nequi",
      "other": "Otro"
    }
  }
}
```

### 6.11 Notificaciones (mínimo viable)

| ID | Ítem | Prioridad |
|----|------|-----------|
| NTF-01 | Toast / banner in-app | P0 |
| NTF-02 | Email al confirmar/rechazar pago | P1 |
| NTF-03 | Admin: badge de pendientes | P0 |

---

## 7. Tiempo real (simple)

**Principio:** una sola instancia de API · sin Redis · sin Socket.IO en MVP.

| Canal | Uso | Config extra |
|-------|-----|--------------|
| **SSE** `GET /events/:id/stream` | Grid + admin del sorteo | Ninguna (HTTP) |
| **SSE** `GET /admin/stream` | Feed de pagos / dashboard (auth admin) | Ninguna |
| **Polling 8 s** | Solo si se corta el SSE | Ya tenemos REST |
| **Job in-process** cada 20 s | Expira holds y emite `hold.expired` | Un `setInterval` |

### Eventos que emite la API (ejemplos)

| Evento | Payload mínimo | Quién escucha |
|--------|----------------|---------------|
| `inventory.updated` | `eventId`, resumen por número o diff | Público en grid + admin |
| `order.held` | `orderId`, `expiresAt` | Dueño + admin feed |
| `order.under_review` | `orderId` | Admin |
| `order.confirmed` / `rejected` | `orderId` | Dueño + admin + grid |
| `hold.expired` | `orderId`, números liberados | Grid + dueño |
| `event.status_changed` | `eventId`, `status` | Todos |

Angular: un `RealtimeService` con `EventSource` → actualiza signals. Si `onerror`, activa polling hasta reconectar.

---

## 8. Arquitectura técnica propuesta

### 8.1 Split desplegable (Hosting + VPS)

| Capa | Tecnología | Dónde |
|------|------------|--------|
| Frontend | **Angular** (standalone, signals, lazy routes) + SCSS/tokens PRO | Firebase Hosting |
| API | Node + Express (o Fastify) + TS | Local → **VPS** |
| BD | **PostgreSQL** | Local Docker / **VPS** |
| Auth | Firebase Auth (Angular) + `verifyIdToken` en API; roles en PG | Firebase + API |
| Archivos (evidencias) | **Carpeta disco** `/var/sorteos/uploads` (local: `backend/uploads`) | **VPS** |
| Tiempo real | **SSE** + EventEmitter en memoria (**sin Redis**) | Mismo proceso API |
| Textos UI | `assets/i18n/es.json` + `TextsService` | Hosting (estático) |

### 8.1.1 Frontend Angular — detalle

| Pieza | Enfoque |
|-------|---------|
| Versión | Angular **19+** (o la LTS/stable actual al iniciar), TypeScript estricto |
| Componentes | **Standalone** (sin NgModules de feature) |
| Estado | **Signals** para grid, carrito, timer de hold, sesión |
| Rutas | `provideRouter` + **lazy** `loadComponent` / `loadChildren` por área (`public`, `account`, `admin`) |
| Guards | `authGuard`, `roleGuard('admin')` funcionales |
| HTTP | `provideHttpClient(withInterceptors([authInterceptor]))` — adjunta ID token Firebase |
| Formularios | Reactive Forms (login, alta evento, rechazo con motivo) |
| Realtime | `RealtimeService` con **EventSource (SSE)** → signals; fallback polling |
| Estilos | `styles/tokens.scss` (colores prototipo) + UI kit; Tailwind **opcional** |
| Firebase | Solo Auth (+ Hosting). **Sin Firestore de negocio** |
| Build prod | `ng build --configuration=production` |
| Salida Hosting | `dist/<project>/browser` → `firebase.json` → `hosting.public` |
| SPA rewrite | `"source": "**" → "/index.html"` |
| Environments | `environment.ts` (proxy `/api`) · `environment.prod.ts` (`apiUrl` VPS HTTPS) |

**Proxy dev (Angular CLI):** `proxy.conf.json` → `/api` y opcionalmente `/events/*/stream` hacia `http://127.0.0.1:3000`.

**Estructura de rutas Angular (borrador):**

```ts
// app.routes.ts (idea)
export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/...') },
  { path: 's/:slug', loadComponent: () => import('./features/event/...') },
  { path: 'checkout/:orderId', canActivate: [authGuard], ... },
  {
    path: 'cuenta',
    canActivate: [authGuard],
    loadChildren: () => import('./features/account/routes'),
  },
  {
    path: 'admin',
    canActivate: [authGuard, roleGuard('admin')],
    loadChildren: () => import('./features/admin/routes'),
  },
  { path: 'auth', loadChildren: () => import('./features/auth/routes') },
  { path: '**', redirectTo: '' },
];
```

### 8.2 PostgreSQL vs Firestore (resumen operativo)

Ver también **§1.0**. En una frase: **Firestore no es suficiente como caja registradora de boletas**; el live lo resolvemos con SSE sobre PostgreSQL, no con listeners de Firestore.

| Usar PostgreSQL para | No usar Firestore para |
|----------------------|-------------------------|
| events, inventory, orders, evidences metadata, stats | stock de porciones / holds |
| transacciones de compra | contadores de venta concurrente |

### 8.2.1 Archivos en la VPS

| Variable / path | Valor |
|-----------------|--------|
| `UPLOAD_ROOT` | `/var/sorteos/uploads` (prod) · `./uploads` (dev) |
| Evidencias | `{UPLOAD_ROOT}/evidences/{orderId}/{fileId}.ext` |
| BD | `payment_evidences.storage_path` (relativo) |
| API | `POST /orders/:id/evidences` multipart; `GET /admin/evidences/:id` (stream con auth) |
| Nginx | No exponer la carpeta en público; solo vía API autenticada |
| `.gitignore` | `uploads/`, `backend/uploads/` |

Límites sugeridos: 5 MB, tipos `image/jpeg|png|webp`.

### 8.3 Rutas API (borrador)

```
POST   /auth/session              # valida token Firebase, devuelve perfil+rol
GET    /events                    # listado público
GET    /events/:slug              # detalle + resumen inventario
GET    /events/:id/inventory      # snapshot grid
GET    /events/:id/stream         # SSE tiempo real del sorteo
POST   /events/:id/holds          # crear reserva (auth)
DELETE /orders/:id                # cancelar hold
POST   /orders/:id/evidences      # multipart → disco VPS
GET    /me/orders
GET    /me/stats

# Admin
GET    /admin/dashboard
GET    /admin/stream              # SSE feed admin
CRUD   /admin/events
POST   /admin/events/:id/postpone
POST   /admin/events/:id/move
POST   /admin/orders/:id/approve
POST   /admin/orders/:id/reject
GET    /admin/orders?status=under_review
GET    /admin/evidences/:id       # sirve archivo del disco (auth admin)
GET    /admin/reports/live
```

### 8.4 Seguridad

| Ítem | Detalle |
|------|---------|
| SEC-01 | CORS solo dominios Hosting + localhost |
| SEC-02 | Rate limit en holds y uploads |
| SEC-03 | Validación MIME real de imágenes |
| SEC-04 | Roles en servidor (nunca confiar solo en el front) |
| SEC-05 | Evidencias **solo** por endpoint admin (no carpeta pública en nginx) |
| SEC-06 | Logs de auditoría en approve/reject/delete evento |
| SEC-07 | No exponer datos de otros compradores en el grid público (solo ocupación) |

---

## 9. Mapas de pantallas (IA)

### 9.1 Público / cliente

```
/                     Home — próximos sorteos
/s/:slug              Evento + grid + CTA comprar
/checkout/:orderId    Timer hold + instrucciones + upload
/cuenta               Perfil
/cuenta/ordenes       Historial
/cuenta/boletas       Boletas confirmadas
/auth/login           Login
/auth/registro        Registro
```

### 9.2 Admin

```
/admin                Dashboard live
/admin/eventos        Listado
/admin/eventos/nuevo  Crear
/admin/eventos/:id    Editar / aplazar / mover / cerrar
/admin/pagos          Cola de evidencias
/admin/reportes       Reportes
/admin/ordenes/:id    Detalle
```

---

## 10. Flujos principales

### 10.1 Compra feliz

```
1. Usuario entra (home o QR)
2. Explora grid (realtime)
3. Selecciona porciones
4. Login/registro si hace falta
5. POST hold → timer 5:00
6. Paga por Nequi/otro (fuera de la app)
7. Sube evidencia → under_review (hold ya no expira por timer)
8. Admin aprueba → sold + stats
9. Usuario ve boletas en “Mis boletas”
```

### 10.2 Conflicto de stock

```
Usuario A y B eligen la misma última porción casi a la vez
→ Transacción: solo uno obtiene hold
→ El otro recibe 409 + UI “ya no disponible” + grid refresca
```

### 10.3 Hold expira

```
Timer llega a 0 sin evidencia en revisión
→ Job marca orden expired, porciones available
→ Realtime actualiza grid
```

### 10.4 Admin aplaza evento

```
Admin elige nueva fecha → status postponed + mensaje público (texto JSON)
→ Holds activos: política documentada (mantener hasta sales_close o cancelar)
```

---

## 11. Criterios de aceptación transversales

| ID | Criterio |
|----|----------|
| CA-01 | Dos usuarios no pueden confirmar la misma porción |
| CA-02 | Tras 5:00 sin evidencia en revisión, la porción vuelve a libre (≤ 30 s de latencia del job) |
| CA-03 | Con evidencia en revisión, la porción **no** se libera por el timer |
| CA-04 | Aprobar pago deja inventario consistente y suma stats |
| CA-05 | Rechazar libera inventario y no suma stats |
| CA-06 | QR y enlace llegan al mismo sorteo |
| CA-07 | Home muestra próximos sin necesidad de URL de evento |
| CA-08 | Admin no accesible con rol `user` |
| CA-09 | Todos los textos de UI salen del JSON |
| CA-10 | UI usable en móvil (compra completa en un teléfono) |
| CA-11 | Reportes admin reflejan cambios sin recargar manualmente |
| CA-12 | Estilo reconocible respecto al prototipo (colores, bordes, header, grid) |

---

## 12. Fases de implementación

### Fase 0 — Cimientos (1–2 días)

- [ ] Confirmar decisiones abiertas (sección 13)
- [ ] **Scaffold Angular** en `frontend/` (reemplazar shell Vite actual): standalone, routes, environments, proxy
- [ ] Ajustar `firebase.json` → `hosting.public` = `frontend/dist/<app>/browser`
- [ ] Ajustar scripts root/`npm run build` → `ng build`
- [ ] PostgreSQL + migraciones (Docker Compose local opcional: `api` + `db`)
- [ ] Carpeta uploads + multer + gitignore
- [ ] Event bus en memoria + endpoint SSE de prueba
- [ ] Auth Firebase en Angular (`AuthService`) → interceptor → API + roles
- [ ] `assets/i18n/es.json` + `TextsService` + pipe `t`
- [ ] Tokens de diseño SCSS (colores, tipografía, layout shell tipo PRO)

### Fase 1 — Eventos y grid lectura (MVP visual)

- [ ] CRUD admin de eventos (mínimo crear/editar/listar)
- [ ] Home público + detalle por slug
- [ ] Grid read-only con estados
- [ ] Seed de un evento tipo prototipo (100 números × 4 porciones)

### Fase 2 — Holds y concurrencia

- [ ] Reservar / cancelar / expirar
- [ ] Realtime inventario
- [ ] Tests de carrera (dos holds simultáneos)

### Fase 3 — Pagos y validación

- [ ] Upload evidencia
- [ ] Cola admin approve/reject
- [ ] Mis órdenes / mis boletas
- [ ] Stats de compra

### Fase 4 — Admin completo y reportes

- [ ] Aplazar / mover / eliminar / archivar
- [ ] Dashboard + feed live
- [ ] QR download
- [ ] Export CSV

### Fase 5 — Pulido

- [ ] PWA básica
- [ ] Emails
- [ ] Hardening seguridad
- [ ] Deploy VPS + Hosting producción
- [ ] Monitoreo

---

## 13. Decisiones (abiertas y cerradas)

### Cerradas

| # | Pregunta | Decisión |
|---|----------|----------|
| D0 | ¿Angular o React? | **Angular moderno** (standalone + signals) |
| D7 | ¿Storage de evidencias? | **Carpeta en la VPS** (`/var/sorteos/uploads`) — no Firebase Storage en MVP |
| D8 | ¿Realtime? | **SSE** + bus en memoria; **sin Redis**; **sin WebSockets** en MVP; polling de respaldo |
| D14 | ¿Firestore o PostgreSQL para boletas? | **PostgreSQL**. Firebase = Hosting + Auth solamente |

### Abiertas (necesitan tu OK)

| # | Pregunta | Opciones | Recomendación |
|---|----------|----------|---------------|
| D1 | ¿Auth con Firebase o propia? | Firebase / propia | **Firebase Auth** + roles en PostgreSQL |
| D2 | ¿Tamaño de grid por defecto? | 50 / 100 / 200 | **100** (00–99) como prototipo |
| D3 | ¿Porciones por número y precio? | fijos o por evento | **Por evento** (default 4 × $1.500) |
| D4 | ¿Hold exactamente 5 min siempre? | fijo / configurable | **Configurable**, default 5 |
| D5 | ¿Compra sin cuenta? | sí hasta pagar / no | **Ver sin cuenta; auth al reservar** |
| D6 | ¿Marca final? | VECINOS PRO / otra | Configurable en JSON |
| D9 | Al aplazar, ¿qué pasa con holds? | mantener / cancelar | **Mantener** si el evento sigue vendiendo |
| D10 | ¿Un solo admin o varios? | 1 / N | **N admins** con mismo rol en MVP |
| D11 | ¿WhatsApp obligatorio en flujo? | sí / opcional | **Opcional** (evidencia en app es la fuente) |
| D12 | Nombre del producto en UI | | Definir en `texts.brand` |
| D13 | ¿Tailwind junto a Angular? | sí / solo SCSS | **SCSS + tokens** primero; Tailwind si el equipo lo prefiere |

---

## 14. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Oversell por race | Alto | Transacciones SQL + unique + tests de carga |
| Hold abusivo (reservar y no pagar) | Medio | 5 min estrictos, rate limit, máx. holds activos por user |
| Evidencias falsas | Medio | Revisión humana; más adelante OCR/pago automático |
| Mixed content Hosting HTTPS → API HTTP | Alto | HTTPS en VPS (nginx + certbot) |
| Textos hardcodeados que no se actualizan | Bajo | Lint/regla: no strings sueltos en templates Angular |
| Alcance inflado (recompensas, pasarela) | Medio | Fases; recompensas solo ledger en MVP |
| Shell Vite previo en `frontend/` | Bajo | Se reemplaza por proyecto Angular en Fase 0 (sin impacto en API) |
| Curva Angular si el equipo es 100 % React | Medio | **No aplica**: preferencia explícita por Angular |
| Disco VPS se llena de imágenes | Bajo | Límite 5 MB, purga de rechazadas antiguas (fase 2), backup |
| SSE se corta detrás de proxy | Medio | `proxy_buffering off` en nginx; fallback polling |

---

## 15. Estructura de carpetas objetivo (Angular)

```
sorteos/
├── docs/
│   └── PLANIFICACION.md
├── frontend/                          # Angular CLI workspace/app
│   ├── angular.json
│   ├── proxy.conf.json                # /api → :3000 en dev
│   ├── public/
│   │   └── assets/
│   │       └── i18n/
│   │           └── es.json            # ← todos los textos
│   ├── src/
│   │   ├── index.html
│   │   ├── main.ts
│   │   ├── styles.scss
│   │   ├── styles/
│   │   │   └── tokens.scss            # colores PRO, tipografía
│   │   ├── environments/
│   │   │   ├── environment.ts
│   │   │   └── environment.prod.ts    # apiUrl → VPS / dominio HTTPS
│   │   └── app/
│   │       ├── app.config.ts
│   │       ├── app.routes.ts
│   │       ├── app.ts                 # shell (header PRO, router-outlet)
│   │       ├── core/                  # singleton services, interceptors, guards
│   │       │   ├── auth/
│   │       │   ├── http/
│   │       │   ├── i18n/              # TextsService, t pipe
│   │       │   └── realtime/
│   │       ├── shared/                # UI kit: botón, badge, card, modal
│   │       └── features/
│   │           ├── home/
│   │           ├── event/             # grid + detalle sorteo
│   │           ├── checkout/
│   │           ├── account/
│   │           ├── auth/
│   │           └── admin/             # dashboard, eventos, pagos, reportes
│   └── dist/<app>/browser/            # salida → Firebase Hosting
├── backend/
│   ├── uploads/                       # dev only (gitignore) → prod: /var/sorteos/uploads
│   ├── src/modules/...
│   │   └── realtime/event-bus.ts      # EventEmitter en memoria (sin Redis)
│   ├── migrations/                    # PostgreSQL
│   └── deploy/
├── firebase.json                      # hosting.public = frontend/dist/.../browser
├── sorteo.html                        # prototipo visual de referencia
└── README.md
```

---

## 16. Matriz de trazabilidad (requisito → módulos)

| Requisito del usuario | IDs de módulo |
|-----------------------|---------------|
| Unirse por QR o enlace | PUB-02, PUB-03, PUB-04 |
| Sin URL ver próximos y comprar | PUB-01, BUY-*, HLD-*, PAY-* |
| Almacenar en BD | §5.6, migraciones Fase 0 |
| Distintas boletas / porciones | BUY-02, BN-06, ADM-12 |
| Separar 5 min (hold) | HLD-*, BN-01, BN-05 |
| No oversell / fracciones | BN-02, BN-03, HLD-06, CA-01 |
| Validación de pago | VAL-*, PAY-* |
| Admin CRUD + aplazar/mover/eliminar | ADM-* |
| Panel + reportes realtime | ADM-02, RPT-*, §7 |
| Evidencias Nequi/etc. | PAY-01..07 |
| Contar compras para recompensas | REW-01..03, BN-12 |
| Estilo del HTML / urban limpio | §3, Fase 0 tokens |
| JSON de textos | TXT-*, CA-09 |
| Registro / login / roles | AUTH-*, §4 |

---

## 17. Definition of Done (por historia)

Una funcionalidad se considera terminada cuando:

1. Cumple los ítems P0 de su módulo.
2. Tiene validación de rol en API.
3. Textos de UI vienen del JSON.
4. Casos de error tienen mensaje claro (JSON).
5. En lo aplicable: test de concurrencia o de expiración de hold.
6. Se ve bien en móvil y respeta tokens visuales.
7. No rompe deploy: front Hosting / API VPS.

---

## 18. Próximo paso tras tu validación

1. Frontend ya decidido: **Angular moderno**.
2. Responder **decisiones abiertas D1–D13** (aunque sea “ok a recomendaciones”).
3. Congelar alcance **Fase 0–3** como primer entregable usable.
4. Implementar en orden: **Scaffold Angular + Auth + textos + tokens → Eventos → Grid → Holds → Pagos → Admin reportes**.

---

## 19. Control de cambios del documento

| Versión | Fecha | Cambio |
|---------|-------|--------|
| 0.1 | 2026-07-13 | Borrador inicial a partir de requisitos + prototipo `sorteo.html` + arquitectura Hosting/VPS |
| 0.2 | 2026-07-13 | **Front replanteado a Angular moderno** (vs React); §1.1 comparación; stack, rutas, i18n, Fase 0, carpetas y D0 cerrada |
| 0.3 | 2026-07-13 | **§1.0 datos:** PostgreSQL (no Firestore inventario); **SSE sin Redis**; **uploads en carpeta VPS**; D7/D8/D14 cerradas |

---

**¿Lo tengo claro?** Sí: Angular + **PostgreSQL** + **SSE simple** + **imágenes en disco VPS**; Firebase solo Hosting/Auth.  
**Lo que falta:** OK a decisiones abiertas **D1–D6, D9–D13** (marca, grid, hold, etc.).
