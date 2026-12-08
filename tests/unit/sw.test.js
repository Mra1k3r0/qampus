import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE_PATH = path.join(process.cwd(), 'public', 'sw.js');
const ORIGIN = 'https://qampus.test';

function createWorker({ visibleClients = 0 } = {}) {
  const listeners = new Map();
  const shown = [];
  const opened = [];

  const self = {
    location: { origin: ORIGIN },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    skipWaiting() {
      return Promise.resolve();
    },
    registration: {
      showNotification(title, options) {
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
    clients: {
      claim() {
        return Promise.resolve();
      },
      matchAll() {
        const clients = [];
        for (let index = 0; index < visibleClients; index += 1) {
          clients.push({ visibilityState: 'visible', url: `${ORIGIN}/queue` });
        }
        return Promise.resolve(clients);
      },
      openWindow(url) {
        opened.push(url);
        return Promise.resolve();
      },
    },
  };

  vm.runInNewContext(fs.readFileSync(SOURCE_PATH, 'utf8'), {
    self,
    URL,
    Promise,
    JSON,
  });

  function dispatch(type, event) {
    const handler = listeners.get(type);
    let pending;
    handler({
      ...event,
      waitUntil(promise) {
        pending = promise;
      },
    });
    return pending;
  }

  return { dispatch, shown, opened, listeners };
}

describe('service worker push handler', () => {
  it('shows the notification with the payload body, tag, and ticket URL', async () => {
    const worker = createWorker();

    await worker.dispatch('push', {
      data: {
        json: () => ({
          title: 'Your turn',
          body: 'Ticket REG-001 is called. Go to Registrar Window 1.',
          tag: 'qampus-call-1',
          url: '/queue/tickets/1',
          icon: '/images/cspc/seal-192.png',
          badge: '/images/cspc/seal-48.png',
        }),
      },
    });

    expect(worker.shown).toHaveLength(1);
    expect(worker.shown[0].title).toBe('Your turn');
    expect(worker.shown[0].options.body).toBe(
      'Ticket REG-001 is called. Go to Registrar Window 1.',
    );
    expect(worker.shown[0].options.tag).toBe('qampus-call-1');
    expect(worker.shown[0].options.data.url).toBe('/queue/tickets/1');
    expect(worker.shown[0].options.requireInteraction).toBe(true);
  });

  it('falls back to safe defaults for a malformed payload', async () => {
    const worker = createWorker();

    await worker.dispatch('push', {
      data: {
        json: () => {
          throw new Error('not json');
        },
        text: () => 'plain text',
      },
    });

    expect(worker.shown).toHaveLength(1);
    expect(worker.shown[0].title).toBe('Your turn');
    expect(worker.shown[0].options.body).toBe('plain text');
    expect(worker.shown[0].options.data.url).toBe('/queue');
  });

  it('stays quiet when a tab is already visible', async () => {
    const worker = createWorker({ visibleClients: 1 });

    await worker.dispatch('push', {
      data: {
        json: () => ({ title: 'Your turn', body: 'Called', tag: 'qampus-call-1', url: '/queue/tickets/1' }),
      },
    });

    expect(worker.shown).toHaveLength(0);
  });

  it('opens the ticket instead of an external URL on click', async () => {
    const worker = createWorker();
    const notification = {
      data: { url: 'https://evil.example/phish' },
      close() {},
    };

    await worker.dispatch('notificationclick', { notification });

    expect(worker.opened).toEqual(['/queue']);
  });
});
