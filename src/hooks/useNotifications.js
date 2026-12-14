import { useContext, useEffect, useState } from "react";
import NotificationContext from "../components/layout/NotificationContext.jsx";
import { notificationCommand, syncPush } from "../utils/notificationPush.js";

function pushFailure(reason) {
  if (reason?.name === "SecurityError" || /SSL|certificate/i.test(reason?.message || "")) {
    return "ثبت اعلان مرورگر انجام نشد. گواهی HTTPS این دامنه را بررسی کنید.";
  }
  if (reason?.message?.startsWith("notification_command_failed_")) {
    return "ثبت اشتراک در سرور انجام نشد (کد " + reason.message.split("_").pop() + ").";
  }
  return "ارتباط با سرویس اعلان مرورگر برقرار نشد.";
}

export function useNotifications(userId) {
  const [permission, setPermission] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  const [pushError, setPushError] = useState("");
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

  // Listen as soon as authentication finishes, even if the SSE snapshot
  // containing the public key has not arrived yet.
  useEffect(() => {
    if (!userId || !window.isSecureContext || !("Notification" in window) ||
        !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let active = true;
    let status;
    let asked = false;
    const promptKey = "ips-push-prompt:" + userId;
    try { asked = sessionStorage.getItem(promptKey) === "1"; } catch { /* storage disabled */ }

    function detach() {
      window.removeEventListener("click", requestPermission, true);
      window.removeEventListener("keydown", requestPermission, true);
    }
    function checkPermission() {
      if (!active) return;
      const value = Notification.permission;
      setPermission(value);
      if (value !== "default" || asked) return detach();
      window.addEventListener("click", requestPermission, true);
      window.addEventListener("keydown", requestPermission, true);
    }
    function requestPermission(event) {
      if (!event.isTrusted || document.visibilityState !== "visible") return;
      if (event.type === "keydown" && (event.repeat || !["Enter", " "].includes(event.key))) return;
      if (asked || Notification.permission !== "default") return checkPermission();
      asked = true;
      detach();
      try { sessionStorage.setItem(promptKey, "1"); } catch { /* storage disabled */ }
      // The native prompt must run synchronously inside the trusted gesture.
      Notification.requestPermission().then(result => {
        if (active) setPermission(result);
      }).catch(reason => {
        if (active) setPushError(pushFailure(reason));
      });
    }
    checkPermission();
    window.addEventListener("focus", checkPermission);
    navigator.permissions?.query({ name: "notifications" }).then(result => {
      if (!active) return;
      status = result;
      status.onchange = checkPermission;
    }).catch(() => { /* focus also checks permissions */ });
    return () => {
      active = false;
      detach();
      window.removeEventListener("focus", checkPermission);
      if (status) status.onchange = null;
    };
  }, [userId]);

  useEffect(() => {
    setPushError("");
    if (!userId || !permission || !publicKey) return;
    let active = true;
    syncPush(userId, publicKey).catch(reason => {
      if (active) setPushError(pushFailure(reason));
    });
    return () => { active = false; };
  }, [userId, permission, publicKey]);

  async function markRead(items) {
    try {
      await notificationCommand(userId, { action: "read", ids: items.map(i => i.notificationId) });
    } catch { setError("ثبت وضعیت خواندن انجام نشد"); }
  }

  return { notifications: current?.items || [], notificationsLoading: !current && !error,
    error: error || pushError, markRead };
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
