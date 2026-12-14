// src/components/layout/Shell.jsx
import React from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import RightNav from "../RightNav.jsx";
import "./ShellResponsive.css";
import { useAuth } from "../AuthProvider.jsx";
import { useNotifications } from "../../hooks/useNotifications.js";
import NotificationContext from "./NotificationContext.jsx";

const notificationTitle = (item) => String(
  item?.title || item?.purpose || item?.subject || item?.description || ""
).trim();

const notificationSerial = (item) => String(
  item?.serial || item?.requestNumber || item?.request_number || ""
).trim();

export default function Shell() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const notificationsRef = React.useRef(null);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const { notifications, notificationsLoading, error: notificationError, markRead, push } =
    useNotifications(authLoading ? null : user?.id, notificationsOpen);
  React.useEffect(() => {
    if (authLoading || !user?.id) return;
    let id = new URLSearchParams(window.location.search).get("ipsNotification");
    try {
      id ||= sessionStorage.getItem("ipsNotification");
      sessionStorage.removeItem("ipsNotification");
    } catch { /* storage disabled */ }
    if (id && /^[1-9]\d{0,17}$/.test(id)) window.location.replace("/api/notifications?open=" + id);
  }, [authLoading, user?.id]);
  const [headerHidden, setHeaderHidden] = React.useState(false);

  React.useEffect(() => {
    const landscape = window.matchMedia("(orientation: landscape) and (max-width: 1023px) and (max-height: 600px)");
    let previousY = window.scrollY;
    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      if (!landscape.matches || currentY < 32) setHeaderHidden(false);
      else if (Math.abs(currentY - previousY) >= 4) {
        setHeaderHidden(currentY > previousY);
        previousY = currentY;
        return;
      }
      if (currentY < 32 || !landscape.matches) previousY = currentY;
    };
    const onChange = () => { previousY = window.scrollY; setHeaderHidden(false); };
    window.addEventListener("scroll", onScroll, { passive: true });
    landscape.addEventListener("change", onChange);
    return () => { window.removeEventListener("scroll", onScroll); landscape.removeEventListener("change", onChange); };
  }, []);
  // ===== تم (dark|light) فقط برای همین سشن، بدون localStorage =====
  const [theme] = React.useState("light");

  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  React.useEffect(() => {
    if (!notificationsOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!notificationsRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [notificationsOpen]);

  const openNotification = (item) => {
    setNotificationsOpen(false);
    navigate(item.url);
  };

  // ===== Date (Jalali + Gregorian) =====
  const [now, setNow] = React.useState(() => new Date());

  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const jalaliDate = React.useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).formatToParts(now);
      const getPart = (type) => parts.find((part) => part.type === type)?.value || "";
      return [getPart("day"), getPart("month"), getPart("year")]
        .filter(Boolean)
        .join(" ");
    } catch {
      return "";
    }
  }, [now]);

  const gregorianDate = React.useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
    } catch {
      return "";
    }
  }, [now]);

  return (
    <div
      dir="rtl"
      className={
        "min-h-screen " +
        (theme === "dark"
          ? "bg-[#0b0b0f] text-white"
          : "bg-white text-neutral-900")
      }
    >
      <header
        className={
          "shell-header sticky top-0 z-[100] isolate border-b backdrop-blur " + (headerHidden ? "shell-header-hidden " : "") +
          (theme === "dark"
            ? "border-white/10 bg-gradient-to-l from-white/10 to-transparent"
            : "border-black/10 bg-gradient-to-l from-black/5 to-transparent")
        }
      >
        <div className="px-2 sm:px-3 md:px-6 py-2 lg:pr-[var(--right-nav-space)] lg:pl-8 transition-[padding] duration-300 ease-in-out">
          <div className="mx-auto max-w-[1400px] flex min-w-0 items-center justify-between gap-2">
          <Link
            to="/"
            className="shell-logo flex min-w-0 shrink-0 items-center justify-start hover:opacity-95 transition"
            aria-label="خانه"
            title="خانه"
          >
            <span className="shell-logo-image relative block h-10 w-52 shrink-0 sm:h-12 sm:w-96">
              <img
                src="/images/header%20logo.webp"
                alt="لوگوی شرکت ایده پویان انرژی"
                className="h-full w-full scale-125 object-contain object-right origin-right"
              />
            </span>
          </Link>

          <div className="shell-actions flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2 md:gap-3 text-xs md:text-sm">
            {/* تاریخ */}
            <div
              className={
                "hidden lg:flex h-9 items-center gap-2 px-3 rounded-xl border " +
                (theme === "dark"
                  ? "border-white/15 bg-white/5 text-white/85"
                  : "border-black/10 bg-white/70 text-neutral-700")
              }
              title="تاریخ امروز"
            >
              <span className="whitespace-nowrap">{jalaliDate || "—"}</span>
              <span className={theme === "dark" ? "text-white/30" : "text-black/20"}>
                •
              </span>
              <span className="whitespace-nowrap">{gregorianDate || "—"}</span>
            </div>

            {/* تاریخ داخل هدر موبایل */}
            <div
              className={
                "shell-mobile-date flex lg:hidden min-w-0 h-8 sm:h-9 items-center gap-1.5 px-2.5 rounded-xl border text-[11px] leading-none " +
                (theme === "dark"
                  ? "border-white/10 bg-white/5 text-white/80"
                  : "border-black/10 bg-white/70 text-neutral-700")
              }
              title="تاریخ امروز"
            >
              <span className="shell-jalali-date min-w-0 max-w-[5.75rem] truncate whitespace-nowrap">
                {jalaliDate || "—"}
              </span>
              <span className={theme === "dark" ? "text-white/30" : "text-black/20"}>
                •
              </span>
              <span className="shell-gregorian-date hidden min-[380px]:inline shrink-0 whitespace-nowrap">
                {gregorianDate || "—"}
              </span>
            </div>

            <div ref={notificationsRef} className="relative shrink-0">
              <button
                type="button"
                aria-label={`اعلان‌ها${notifications.length ? `، ${notifications.length} مورد` : ""}`}
                title="اعلان‌ها"
                className={
                  "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border p-0 transition sm:h-9 sm:w-9 " +
                  (theme === "dark"
                    ? "border-neutral-700 text-neutral-200 hover:bg-neutral-800/60"
                    : "border-neutral-300 text-neutral-800 hover:bg-neutral-50")
                }
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                }}
              >
                {notifications.length ? <span className="notification-ring absolute inset-0 rounded-xl border border-rose-400/70" aria-hidden="true" /> : null}
                <img src="/images/icons/notif.svg" alt="" className={`h-4 w-4 dark:invert sm:h-5 sm:w-5 ${notifications.length ? "notification-bell" : ""}`} />
                {notifications.length ? (
                  <span className="notification-count absolute -left-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white shadow-md ring-2 ring-white dark:ring-neutral-900">
                    {notifications.length > 99 ? "+۹۹" : new Intl.NumberFormat("fa-IR").format(notifications.length)}
                  </span>
                ) : null}
              </button>

              {notificationsOpen ? (
                <div className="notification-popover absolute left-0 top-[calc(100%+10px)] z-[110] w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100">
                  <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10">
                    {notifications.length ? (
                      <button
                        type="button"
                        onClick={() => markRead(notifications)}
                        className="rounded-lg px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                      >
                        خواندن همه
                      </button>
                    ) : null}
                    <div>
                      <div className="text-sm font-bold">اعلان‌ها</div>
                      <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">پیام‌ها و موارد نیازمند بررسی</div>
                    </div>
                    {notifications.length ? <span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">{new Intl.NumberFormat("fa-IR").format(notifications.length)} جدید</span> : null}
                  </div>
                  {push.supported && push.permission && (
                    <div className="border-b border-black/10 px-4 py-2 text-xs dark:border-white/10">
                      {push.permission === "granted" ? (
                        <label className="flex items-center justify-between gap-2">
                          <span>{push.enabled ? "اعلان مرورگر فعال است" : "اعلان مرورگر"}</span>
                          <input type="checkbox" role="switch" aria-label="اعلان مرورگر" checked={push.enabled}
                            disabled={push.busy} onChange={push.togglePush} className="h-4 w-4 accent-sky-600" />
                        </label>
                      ) : push.permission === "denied" ? (
                        <p>اعلان‌ها مسدود شده‌اند. مجوز اعلان را در تنظیمات مرورگر تغییر دهید.</p>
                      ) : (
                        <button type="button" disabled={push.busy} onClick={push.togglePush}
                          className="w-full text-right text-sky-700 disabled:opacity-50 dark:text-sky-300">
                          فعال کردن اعلان مرورگر
                        </button>
                      )}
                    </div>
                  )}
                  {notificationError && <p role="status" className="px-4 py-2 text-xs text-amber-700">{notificationError}</p>}
                  <div className="max-h-[min(420px,65vh)] overflow-y-auto p-2">
                    {notificationsLoading ? (
                      <div className="py-8 text-center text-xs text-neutral-500">در حال دریافت اعلان‌ها...</div>
                    ) : notifications.length ? (
                      notifications.map((item) => (
                        <div key={item.notificationId} className="flex items-center">
                          <button type="button" onClick={() => openNotification(item)} className="group flex min-w-0 flex-1 gap-3 rounded-xl p-3 text-right transition hover:bg-black/[0.04] dark:hover:bg-white/[0.07]">
                            <span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 dark:bg-amber-500/10">
                              <img src={item.notificationTarget === "payment_request" ? "/images/icons/darkhast-pardakht.svg" : ["tenkhah", "petty_cash_expense", "petty_cash_report"].includes(item.notificationTarget) ? "/images/icons/tenkhah.svg" : "/images/icons/darkhast-tamin.svg"} alt="" className="h-5 w-5 dark:invert" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-semibold">{item.notificationTarget === "supply_actions" ? "کار جدید در انتظار انجام" : item.notificationTarget === "payment_request" ? "درخواست پرداخت جدید در انتظار بررسی" : item.notificationTarget === "tenkhah" ? "درخواست تنخواه جدید در انتظار بررسی" : item.notificationTarget === "petty_cash_report" ? item.creatorDecision === "revision" ? "گزارش تنخواه برای اصلاح بازگشت خورد" : item.creatorDecision === "rejected" ? "گزارش تنخواه شما رد شد" : "گزارش تنخواه در انتظار بررسی" : item.notificationTarget === "petty_cash_expense" ? "هزینه تنخواه جدید در انتظار بررسی" : "درخواست تأمین جدید در انتظار بررسی"}</span>
                              <span className="mt-1 block truncate text-xs text-neutral-600 dark:text-neutral-300">{notificationTitle(item) || "بدون موضوع"}</span>
                              <span className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-neutral-400">
                                <span dir="ltr" className="font-sans tabular-nums">{notificationSerial(item) || "—"}</span>
                                <span className="transition group-hover:text-neutral-700 dark:group-hover:text-neutral-200">مشاهده جزئیات ←</span>
                              </span>
                            </span>
                          </button>
                          <button type="button" onClick={() => markRead([item])}
                            className="rounded-lg p-2 text-xs text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300">
                            خواندم
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="py-9 text-center">
                        <div className="text-sm font-medium">اعلان جدیدی ندارید</div>
                        <div className="mt-1 text-xs text-neutral-500">درخواست‌های ارجاع‌شده اینجا نمایش داده می‌شوند.</div>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

          </div>
          </div>
        </div>

        
      </header>

      <main className="relative min-h-[calc(100dvh-64px)] md:min-h-[calc(100dvh-80px)]">
        <div
          dir="ltr"
          className="px-2 sm:px-3 md:px-6 pt-3 md:pt-6 pb-[calc(var(--mobile-nav-space,7rem)+env(safe-area-inset-bottom,0px))] lg:pb-6 lg:pr-[var(--right-nav-space)] lg:pl-8 transition-[padding] duration-300 ease-in-out"
        >
          <div dir="rtl" className="mx-auto max-w-[1400px]">
            {/* اینجا روت‌های داخلی رندر می‌شن */}
            <NotificationContext.Provider value={notifications}>
              <Outlet />
            </NotificationContext.Provider>
          </div>
        </div>
        <RightNav />
      </main>
    </div>
  );
}
