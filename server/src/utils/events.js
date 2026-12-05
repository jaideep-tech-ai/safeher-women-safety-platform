/**
 * In-memory real-time SSE event hub for sub-second emergency alert delivery,
 * live coordinate streaming, and responder status synchronization.
 */
class EventBus {
  constructor() {
    this.clients = new Set();
  }

  addClient(res, user) {
    const client = { res, user };
    this.clients.add(client);
    res.write(`event: connected\ndata: ${JSON.stringify({ userId: user.id, role: user.role, ts: new Date().toISOString() })}\n\n`);
    return () => {
      this.clients.delete(client);
    };
  }

  /**
   * Broadcast an event to eligible connected clients.
   * @param {string} eventName
   * @param {object} payload
   * @param {(user: object) => boolean} [predicate]
   */
  broadcast(eventName, payload, predicate = null) {
    const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients) {
      if (predicate && !predicate(client.user)) continue;
      try {
        client.res.write(serialized);
      } catch {
        this.clients.delete(client);
      }
    }
  }
}

export const eventBus = new EventBus();
