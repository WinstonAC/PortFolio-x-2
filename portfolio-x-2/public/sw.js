// Shows alerts while the game is closed, and opens the right table when one is tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Shut the box', {
    body: d.body || 'Something happened at your table.', icon: '/icon-192.png', tag: d.code || 'table', renotify: true, data: { code: d.code },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const code = e.notification.data?.code || '';
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) { open.postMessage({ go: code }); return open.focus(); }
    return self.clients.openWindow(code ? `/?t=${code}&go=1` : '/');
  })());
});
