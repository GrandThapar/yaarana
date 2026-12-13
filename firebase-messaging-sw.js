// Shows Yaarana notifications when the app is closed or in the background.
importScripts('config.js');
importScripts(
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js'
);
if (self.FIREBASE_CONFIG) {
  firebase.initializeApp(self.FIREBASE_CONFIG);
  firebase.messaging();
}
self.addEventListener('notificationclick', e => {
  const link = e.notification?.data?.FCM_MSG?.notification?.click_action
    || e.notification?.data?.FCM_MSG?.fcmOptions?.link;
  if (!link) return;
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.split('#')[0] === link.split('#')[0]) { c.navigate(link); return c.focus(); }
    return clients.openWindow(link);
  }));
});
