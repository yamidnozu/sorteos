import type { Request, Response } from "express";
import { eventBus, type RealtimeEvent } from "./event-bus.js";

function writeSse(res: Response, event: RealtimeEvent | { type: string; at: string }) {
  res.write(`event: ${event.type}\n`);
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

export function openSse(
  _req: Request,
  res: Response,
  channel: "all" | "admin" | `event:${string}`,
) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // nginx
  res.flushHeaders?.();

  writeSse(res, { type: "connected", at: new Date().toISOString() });

  const onEvent = (event: RealtimeEvent) => {
    writeSse(res, event);
  };

  eventBus.on(channel, onEvent);

  // Keepalive cada 25s (proxies)
  const ping = setInterval(() => {
    writeSse(res, { type: "ping", at: new Date().toISOString() });
  }, 25_000);

  const cleanup = () => {
    clearInterval(ping);
    eventBus.off(channel, onEvent);
  };

  res.on("close", cleanup);
  res.on("error", cleanup);
}
