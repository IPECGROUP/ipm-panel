import { useContext, useEffect, useState } from "react";
import NotificationContext from "../components/layout/NotificationContext.jsx";
import { notificationCommand, syncPush, disablePush } from "../utils/notificationPush.js";

export function useNotifications(userId) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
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
    if (!supported) { setBusy(false); return; }
    setBusy(true);
    syncPush(userId, publicKey, false)
      .then(value => { if (active) setEnabled(value); })
      .catch(() => { if (active) setError("به‌روزرسانی اعلان مرورگر انجام نشد"); })
      .finally(() => { if (active) setBusy(false); });
    function pushChanged(event) {
      if (event.key === "ips-push-owner") setEnabled(event.newValue === String(userId));
    }
    window.addEventListener("storage", pushChanged);
    return () => { active = false; window.removeEventListener("storage", pushChanged); };
  }, [supported, userId, publicKey]);

  async function togglePush() {
    setBusy(true);
    setError("");
    try {
      if (enabled) {
        await disablePush(userId);
        setEnabled(false);
      } else {
        setEnabled(await syncPush(userId, publicKey, true));
      }
    } catch { setError("مجوز یا اتصال اعلان مرورگر را بررسی کنید"); }
    finally { setBusy(false); }
  }

  async function markRead(items) {
    try {
      await notificationCommand(userId, { action: "read", ids: items.map(i => i.notificationId) });
    } catch { setError("ثبت وضعیت خواندن انجام نشد"); }
  }

  return { notifications: current?.items || [], notificationsLoading: !current && !error,
    error, markRead, push: { supported, enabled, busy, togglePush } };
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
