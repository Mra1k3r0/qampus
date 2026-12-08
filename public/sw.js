'use strict';

// The service worker only carries call notifications. It has no fetch handler
// so it never caches or rewrites a request.

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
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
