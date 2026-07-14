import { EventEmitter } from "node:events";

export type RealtimeEvent =
  | { type: "inventory.updated"; eventId: string; at: string }
  | { type: "order.held"; orderId: string; eventId: string; at: string }
  | { type: "order.under_review"; orderId: string; eventId: string; at: string }
  | { type: "order.confirmed"; orderId: string; eventId: string; at: string }
  | { type: "order.rejected"; orderId: string; eventId: string; at: string }
  | { type: "hold.expired"; orderId: string; eventId: string; at: string }
  | { type: "event.status_changed"; eventId: string; status: string; at: string }
  | { type: "ping"; at: string };

/**
 * Bus en memoria (1 instancia de API). Sin Redis en MVP.
 * Los handlers SSE se suscriben aquí.
 */
class RealtimeBus extends EventEmitter {
  publish(event: RealtimeEvent) {
    this.emit("all", event);
    if ("eventId" in event && event.eventId) {
      this.emit(`event:${event.eventId}`, event);
    }
    if (event.type.startsWith("order.") || event.type === "hold.expired") {
      this.emit("admin", event);
    }
  }
}

export const eventBus = new RealtimeBus();
eventBus.setMaxListeners(200);
