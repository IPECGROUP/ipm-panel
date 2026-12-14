export async function notificationCommand(userId, command) {
  const response = await fetch("/api/notifications", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...command, userId: Number(userId) }),
  });
  if (!response.ok) throw new Error("notification_command_failed_" + response.status);
}

const ownerKey = "ips-push-owner";
const optOutKey = userId => "ips-push-disabled:" + userId;

export async function disablePush(userId, explicit = false) {
  if (explicit) localStorage.setItem(optOutKey(userId), "1");
  if (!("serviceWorker" in navigator) || !localStorage.getItem(ownerKey)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  localStorage.removeItem(ownerKey);
  if (!subscription) return;
  await subscription.unsubscribe();
  await notificationCommand(userId, { action: "unsubscribe", endpoint: subscription.endpoint });
}

export async function hasPushSubscription(userId) {
  if (Notification.permission !== "granted" || localStorage.getItem(ownerKey) !== String(userId)) return false;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return !!subscription && (!subscription.expirationTime || subscription.expirationTime > Date.now());
}

export async function syncPush(userId, publicKey, interactive) {
  // All tabs on this origin share one PushManager subscription.
  const sync = () => syncSubscription(userId, publicKey, interactive);
  return navigator.locks ? navigator.locks.request("ips-push-registration", sync) : sync();
}

async function syncSubscription(userId, publicKey, interactive) {
  const owner = localStorage.getItem(ownerKey);
  if (owner && owner !== String(userId)) await disablePush(userId);
  // Permission and a server registration are separate. A missing owner
  // (first visit, logout or cleared storage) is not an explicit opt-out.
  if (!interactive && localStorage.getItem(optOutKey(userId))) return false;
  const permission = Notification.permission;
  if (permission !== "granted") {
    if (owner && permission === "denied") await disablePush(userId);
    if (interactive) throw new Error("permission_denied");
    return false;
  }
  await navigator.serviceWorker.register("/notification-sw.js", { updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  let subscription = await registration.pushManager.getSubscription();
  const previous = subscription?.options.applicationServerKey;
  if (subscription && (owner !== String(userId) || (subscription.expirationTime && subscription.expirationTime <= Date.now()) ||
    (previous && String(new Uint8Array(previous)) !== String(key)))) {
    if (owner === String(userId)) await disablePush(userId);
    else await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await notificationCommand(userId, { action: "subscribe", subscription });
  localStorage.removeItem(optOutKey(userId));
  localStorage.setItem(ownerKey, String(userId));
  return true;
}
