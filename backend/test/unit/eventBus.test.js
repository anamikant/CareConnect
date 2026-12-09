import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../../src/events/eventBus.js';

describe('eventBus', () => {
  it('delivers payloads to every handler of the event, asynchronously', async () => {
    const bus = createEventBus();
    const seen = [];
    bus.on('a.happened', (payload) => seen.push(['one', payload]));
    bus.on('a.happened', async (payload) => seen.push(['two', payload]));
    bus.on('b.happened', () => seen.push(['other']));

    const done = bus.emit('a.happened', { id: 1 });
    expect(seen).toEqual([]); // nothing runs inside the emitter
    await done;
    expect(seen).toEqual([
      ['one', { id: 1 }],
      ['two', { id: 1 }],
    ]);
  });

  it('isolates and logs a failing handler', async () => {
    const logger = { error: vi.fn() };
    const bus = createEventBus({ logger });
    const good = vi.fn();
    bus.on('x', function badHandler() {
      throw new Error('boom');
    });
    bus.on('x', async () => {
      throw new Error('async boom');
    });
    bus.on('x', good);

    await expect(bus.emit('x', 42)).resolves.toBeUndefined();
    expect(good).toHaveBeenCalledWith(42);
    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error.mock.calls[0][0]).toMatchObject({ event: 'x', handler: 'badHandler' });
  });

  it('onAny sees every event, and unsubscribe works', async () => {
    const bus = createEventBus();
    const all = [];
    const off = bus.onAny((event, payload) => all.push([event, payload]));
    const handler = vi.fn();
    const offHandler = bus.on('y', handler);

    await bus.emit('y', 1);
    await bus.emit('z', 2);
    off();
    offHandler();
    await bus.emit('y', 3);

    expect(all).toEqual([
      ['y', 1],
      ['z', 2],
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
