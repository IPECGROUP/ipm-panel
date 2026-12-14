export async function notificationCommand(userId, command) {
  const response = await fetch("/api/notifications", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...command, userId: Number(userId) }),
  });
  if (!response.ok) throw new Error("notification_command_failed");
}

const ownerKey = "ips-push-owner";

export async function disablePush(userId) {
  if (!("serviceWorker" in navigator) || !localStorage.getItem(ownerKey)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  localStorage.removeItem(ownerKey);
  if (!subscription) return;
  await subscription.unsubscribe();
  await notificationCommand(userId, { action: "unsubscribe", endpoint: subscription.endpoint });
}

export async function syncPush(userId, publicKey, interactive) {
  const owner = localStorage.getItem(ownerKey);
  if (owner && owner !== String(userId)) await disablePush(userId);
  if (!interactive && owner !== String(userId)) return false;
  const permission = interactive ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") {
    if (owner && permission === "denied") await disablePush(userId);
    if (interactive) throw new Error("permission_denied");
    return false;
  }
  await navigator.serviceWorker.register("/notification-sw.js");
  const registration = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  let subscription = await registration.pushManager.getSubscription();
  const previous = subscription?.options.applicationServerKey;
  if (subscription && (!owner || (subscription.expirationTime && subscription.expirationTime <= Date.now()) ||
    (previous && String(new Uint8Array(previous)) !== String(key)))) {
    if (owner) await disablePush(userId);
    else await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await notificationCommand(userId, { action: "subscribe", subscription });
  localStorage.setItem(ownerKey, String(userId));
  return true;
}
