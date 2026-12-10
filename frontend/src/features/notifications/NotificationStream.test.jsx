import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPLETE_PROFILES, renderApp, SEEKER, stubFetch } from '../../test/render.jsx';

class FakeEventSource {
  static instances = [];
  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.listeners = {};
    FakeEventSource.instances.push(this);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  emit(type, data, lastEventId = '') {
    for (const fn of this.listeners[type] ?? []) fn({ data: JSON.stringify(data), lastEventId });
  }
  close() {
    this.closed = true;
  }
}

describe('notification stream', () => {
  afterEach(() => {
    FakeEventSource.instances = [];
  });

  it('opens one credentialed stream and refreshes the bell on a pushed notification', async () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    let unread = 0;
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /notifications/unread-count': () => ({ json: { data: { count: unread } } }),
      'GET /verification/me': { json: { data: { status: 'approved' } } },
    });
    renderApp('/seeker', { user: SEEKER });
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeTruthy();
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    const source = FakeEventSource.instances[0];
    expect(source.url).toMatch(/\/api\/v1\/notifications\/stream$/);
    expect(source.options).toEqual({ withCredentials: true });

    unread = 1;
    act(() => source.emit('notification', { id: 7, type: 'booking.confirmed' }, '7'));
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeTruthy();
    expect(
      calls.filter((call) => call.key === 'GET /notifications/unread-count').length,
    ).toBeGreaterThanOrEqual(2);
  });
});
