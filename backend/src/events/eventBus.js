/**
 * In-process domain event bus (plan A15). Modules emit events for side effects instead of
 * importing each other.
 *
 * - Handlers run asynchronously, after the emitter's current work (never inside its transaction).
 * - A failing handler is logged and does not affect the emitter or the other handlers.
 * - `emit` returns a promise that settles when every handler has finished; it never rejects.
 *   Callers normally do not await it; tests do.
 */
export function createEventBus({ logger } = {}) {
  const handlers = new Map();
  const anyHandlers = new Set();

  function on(event, handler) {
    if (typeof event !== 'string' || !event) throw new TypeError('Event name must be a string');
    if (typeof handler !== 'function') throw new TypeError('Handler must be a function');
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(handler);
    return () => handlers.get(event)?.delete(handler);
  }

  /** Subscribes to every event; the handler receives `(event, payload)`. Mainly for tests. */
  function onAny(handler) {
    if (typeof handler !== 'function') throw new TypeError('Handler must be a function');
    anyHandlers.add(handler);
    return () => anyHandlers.delete(handler);
  }

  async function invoke(event, name, call) {
    try {
      await call();
    } catch (err) {
      logger?.error({ err, event, handler: name || 'anonymous' }, 'event handler failed');
    }
  }

  async function emit(event, payload) {
    // Yield first so handlers never run synchronously inside the emitter.
    await Promise.resolve();
    const calls = [
      ...[...(handlers.get(event) ?? [])].map((fn) => invoke(event, fn.name, () => fn(payload))),
      ...[...anyHandlers].map((fn) => invoke(event, fn.name, () => fn(event, payload))),
    ];
    await Promise.all(calls);
  }

  function clear() {
    handlers.clear();
    anyHandlers.clear();
  }

  return { on, onAny, emit, clear };
}
