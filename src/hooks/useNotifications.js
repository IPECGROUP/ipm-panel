import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import NotificationContext from "../components/layout/NotificationContext.jsx";
import { notificationCommand, syncPush, disablePush, hasPushSubscription } from "../utils/notificationPush.js";

function pushFailure(reason) {
  if (reason?.name === "SecurityError" || /SSL|certificate/i.test(reason?.message || "")) {
    return "ثبت اعلان مرورگر انجام نشد. گواهی HTTPS این دامنه را بررسی کنید.";
  }
  if (reason?.message?.startsWith("notification_command_failed_")) {
    return "ثبت اشتراک در سرور انجام نشد (کد " + reason.message.split("_").pop() + ").";
  }
  return "ارتباط با سرویس اعلان مرورگر برقرار نشد.";
}

export function useNotifications(userId, menuOpen) {
  const requestingPermission = useRef(false);
  const [permission, setPermission] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  const [pushError, setPushError] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = snapshot?.userId === userId ? snapshot : null;
  const publicKey = current?.publicKey;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const stream = new EventSource("/api/notifications?user=" + userId);
    stream.onmessage = event => {
      if (!active) return;
      const data = JSON.parse(event.data);
      const items = data.items.map(item => ({
        ...item, id: item.entityId, notificationTarget: item.entityType, userId,
      }));
      setSnapshot({ userId, items, publicKey: data.publicKey });
      setError("");
      // Import only exact, versioned read receipts from the previous UI.
      try {
        const keys = new Set(JSON.parse(localStorage.getItem("ipm-read-notifications:" + userId) || "[]"));
        const ids = items.filter(i => keys.has([i.entityType, i.entityId, i.version].join(":"))).map(i => i.notificationId);
        if (ids.length) notificationCommand(userId, { action: "read", ids }).catch(() => {});
      } catch { /* Storage may be disabled. */ }
    };
    stream.onerror = () => {
      if (!active) return;
      setSnapshot(null);
      setError(stream.readyState === EventSource.CLOSED ? "اتصال اعلان‌ها قطع شد" : "در حال اتصال مجدد…");
    };
    function accountChanged(event) {
      if (event.key !== "user") return;
      let id;
      try { id = JSON.parse(event.newValue || "null")?.id; } catch { /* signed out */ }
      if (id === userId) return;
      active = false;
      stream.close();
      setSnapshot(null);
    }
    window.addEventListener("storage", accountChanged);
    return () => {
      active = false;
      stream.close();
      window.removeEventListener("storage", accountChanged);
    };
  }, [userId]);

  const supported = !!publicKey && window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  useEffect(() => {
    let active = true;
    setEnabled(false);
    setPermission(supported ? Notification.permission : null);
    setPushError("");
    if (!supported) { setBusy(false); return; }
    function reconcile() {
      setBusy(true);
      setPushError("");
      syncPush(userId, publicKey, false)
        .then(value => { if (active) setEnabled(value); })
        .catch(reason => { if (active) setPushError(pushFailure(reason)); })
        .finally(() => { if (active) setBusy(false); });
    }
    reconcile();
    // A user can also grant permission from the browser's site settings.
    let permissionStatus;
    navigator.permissions?.query({ name: "notifications" }).then(status => {
      if (!active) return;
      permissionStatus = status;
      status.onchange = () => {
        setPermission(Notification.permission);
        if (Notification.permission !== "granted") setEnabled(false);
        else if (!requestingPermission.current) reconcile();
      };
    }).catch(() => { /* The menu also reads Notification.permission directly. */ });
    function pushChanged(event) {
      if (event.key === "ips-push-owner") setEnabled(event.newValue === String(userId));
    }
    window.addEventListener("storage", pushChanged);
    return () => {
      active = false;
      if (permissionStatus) permissionStatus.onchange = null;
      window.removeEventListener("storage", pushChanged);
    };
  }, [supported, userId, publicKey]);

  // Opening the menu only reads browser state. Never request permission or
  // recreate a subscription that the user deliberately disabled.
  useLayoutEffect(() => {
    if (!supported || !menuOpen) return;
    setPermission(Notification.permission);
    if (Notification.permission !== "granted") {
      setEnabled(false);
      return;
    }
    if (busy || pushError) return;
    let active = true;
    hasPushSubscription(userId)
      .then(value => { if (active) setEnabled(value); })
      .catch(() => { if (active) setEnabled(false); });
    return () => { active = false; };
  }, [menuOpen, supported, userId, busy, pushError]);

  async function togglePush() {
    requestingPermission.current = true;
    setBusy(true);
    setPushError("");
    try {
      const result = Notification.permission === "default"
        ? await Notification.requestPermission() : Notification.permission;
      setPermission(result);
      if (result !== "granted") {
        setEnabled(false);
        return;
      }
      if (permission === "granted" && enabled) {
        await disablePush(userId, true);
        setEnabled(false);
      } else {
        setEnabled(await syncPush(userId, publicKey, true));
      }
    } catch (reason) { setPushError(pushFailure(reason)); }
    finally { requestingPermission.current = false; setBusy(false); }
  }

  async function markRead(items) {
    try {
      await notificationCommand(userId, { action: "read", ids: items.map(i => i.notificationId) });
    } catch { setError("ثبت وضعیت خواندن انجام نشد"); }
  }

  return { notifications: current?.items || [], notificationsLoading: !current && !error,
    error: error || pushError, markRead, push: { supported, permission, enabled, busy, togglePush } };
}

// Called with the record actually rendered by the detail view. A stale
// preview must never acknowledge a later assignment of the same record.
export function useNotificationView(entityType, record) {
  const items = useContext(NotificationContext);
  const id = entityType === "tenkhah" ? record?.sourceId ?? record?.id : record?.id;
  const version = entityType === "petty_cash_report"
    ? record?.notificationVersion ?? record?.version : record?.updatedAt;
  const match = items.find(i => i.entityType === entityType && String(i.entityId) === String(id)
    && i.version === String(version));
  const notificationId = match?.notificationId;
  const userId = match?.userId;
  useEffect(() => {
    if (!notificationId) return;
    let sent = false;
    function acknowledge() {
      if (document.visibilityState !== "visible" || sent) return;
      sent = true;
      notificationCommand(userId, { action: "read", ids: [notificationId] })
        .catch(() => { sent = false; });
    }
    const frame = requestAnimationFrame(acknowledge);
    document.addEventListener("visibilitychange", acknowledge);
    window.addEventListener("online", acknowledge);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", acknowledge);
      window.removeEventListener("online", acknowledge);
    };
  }, [notificationId, userId]);
}
