'use strict';

// The service worker only carries call notifications. It has no fetch handler
// so it never caches or rewrites a request.

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Your turn';
  const url = typeof payload.url === 'string' && payload.url.charAt(0) === '/' ? payload.url : '/queue';
  const options = {
    body: typeof payload.body === 'string' ? payload.body : 'A ticket is called.',
    tag: typeof payload.tag === 'string' ? payload.tag : 'qampus-call',
    renotify: true,
    requireInteraction: true,
    icon: typeof payload.icon === 'string' ? payload.icon : '/images/cspc/seal-192.png',
    badge: typeof payload.badge === 'string' ? payload.badge : '/images/cspc/seal-48.png',
    data: { url: url },
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
      const hasVisibleClient = clients.some(function (client) {
        return client.visibilityState === 'visible';
      });
      if (hasVisibleClient) {
        return undefined;
      }
      return self.registration.showNotification(title, options);
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const data = event.notification.data || {};
  const target = typeof data.url === 'string' && data.url.charAt(0) === '/'
    ? data.url
    : '/queue';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
      for (let index = 0; index < clients.length; index += 1) {
        const client = clients[index];
        if (new URL(client.url).origin !== self.location.origin) {
          continue;
        }
        return client.focus().then(function () {
          if (typeof client.navigate === 'function') {
            return client.navigate(target);
          }
          return undefined;
        });
      }
      return self.clients.openWindow(target);
    })
  );
});
