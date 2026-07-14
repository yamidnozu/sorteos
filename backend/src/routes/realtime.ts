import { Router } from "express";
import { openSse } from "../realtime/sse.js";
import { eventBus } from "../realtime/event-bus.js";

export const realtimeRouter = Router();

/** SSE global de prueba / diagnóstico */
realtimeRouter.get("/stream", (req, res) => {
  openSse(req, res, "all");
});

realtimeRouter.get("/api/stream", (req, res) => {
  openSse(req, res, "all");
});

/** SSE por evento (grid) */
realtimeRouter.get("/events/:eventId/stream", (req, res) => {
  openSse(req, res, `event:${req.params.eventId}`);
});

realtimeRouter.get("/api/events/:eventId/stream", (req, res) => {
  openSse(req, res, `event:${req.params.eventId}`);
});

/** Emite un ping de prueba (dev / diagnóstico) */
realtimeRouter.post("/dev/broadcast-ping", (_req, res) => {
  const payload = {
    type: "ping" as const,
    at: new Date().toISOString(),
  };
  eventBus.publish(payload);
  res.json({ ok: true, published: payload });
});

realtimeRouter.post("/api/dev/broadcast-ping", (_req, res) => {
  const payload = {
    type: "ping" as const,
    at: new Date().toISOString(),
  };
  eventBus.publish(payload);
  res.json({ ok: true, published: payload });
});
