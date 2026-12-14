export async function notificationCommand(userId, command) {
  const response = await fetch("/api/notifications", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...command, userId: Number(userId) }),
  });
  if (!response.ok) throw new Error("notification_command_failed_" + response.status);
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

export async function syncPush(userId, publicKey) {
  // All tabs on this origin share one PushManager subscription.
  const sync = () => syncSubscription(userId, publicKey);
  return navigator.locks ? navigator.locks.request("ips-push-registration", sync) : sync();
}

async function syncSubscription(userId, publicKey) {
  const owner = localStorage.getItem(ownerKey);
  if (owner && owner !== String(userId)) await disablePush(userId);
  const permission = Notification.permission;
  if (permission !== "granted") {
    if (owner && permission === "denied") await disablePush(userId);
    return false;
  }
  await navigator.serviceWorker.register("/notification-sw.js", { updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  let subscription = await registration.pushManager.getSubscription();
  const previous = subscription?.options.applicationServerKey;
  if (subscription && (!subscription.getKey("auth") || !subscription.getKey("p256dh") ||
    owner !== String(userId) || (subscription.expirationTime && subscription.expirationTime <= Date.now()) ||
    (previous && String(new Uint8Array(previous)) !== String(key)))) {
    if (owner === String(userId)) await disablePush(userId);
    else await subscription.unsubscribe();
    subscription = null;
  }
  const subscribe = () => registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const existing = subscription;
  subscription ||= await subscribe();
  try {
    await notificationCommand(userId, { action: "subscribe", subscription });
  } catch (error) {
    // Replace a rejected existing subscription once. Keep it on network
    // or authentication failures so a temporary outage cannot revoke it.
    if (!existing || error.message !== "notification_command_failed_400") throw error;
    await existing.unsubscribe();
    subscription = await subscribe();
    await notificationCommand(userId, { action: "subscribe", subscription });
  }
  localStorage.setItem(ownerKey, String(userId));
  return true;
}
