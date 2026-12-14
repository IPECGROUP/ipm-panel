const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

worker.addEventListener("install", event => event.waitUntil(worker.skipWaiting()));

worker.addEventListener("push", event => {
  const id = event.data?.json()?.id;
  if (!/^\d+$/.test(id)) return;
  event.waitUntil((async () => {
    const windows = await worker.clients.matchAll({ type: "window", includeUncontrolled: true }).catch(() => []);
    if (windows.some(client => client.visibilityState === "visible" && client.focused)) return;
    await worker.registration.showNotification("IPS", {
      body: "اعلان جدیدی در کارتابل دارید",
      dir: "rtl", lang: "fa", tag: "ips-" + id, data: { id },
    });
  })());
});

worker.addEventListener("notificationclick", event => {
  event.notification.close();
  const id = event.notification.data?.id;
  if (/^\d+$/.test(id)) event.waitUntil(worker.clients.openWindow("/api/notifications?open=" + id));
});

// A browser may rotate keys in the background. Renewal is accepted only
// for the signed-in owner. The next authenticated visit also reconciles it.
worker.addEventListener("pushsubscriptionchange", event => {
  const change = /** @type {ExtendableEvent & {oldSubscription?: PushSubscription, newSubscription?: PushSubscription}} */ (event);
  const old = change.oldSubscription;
  if (!old || Notification.permission !== "granted") return;
  change.waitUntil((async () => {
    // Some browsers invalidate the old subscription without providing a replacement.
    const subscription = change.newSubscription || await worker.registration.pushManager.subscribe(old.options);
    await fetch("/api/notifications", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "renew", endpoint: old.endpoint, subscription }),
    });
  })());
});
