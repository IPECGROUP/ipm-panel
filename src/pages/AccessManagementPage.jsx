import React, { useEffect, useMemo, useState } from "react";
import Card from "../components/ui/Card.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import { api } from "../utils/api.js";
import { baseCurrenciesTablePreset as tableUi } from "../components/ui/tablePresets.js";

const groups = [
  { label: "مدیریت اسناد", pages: ["مدیریت اسناد", "رسیدهای تحویل"] },
  { label: "مدیریت قراردادها", pages: ["قراردادها"] },
  { label: "مدیریت پروژه‌ها", pages: ["روزنگار پروژه", "ساختار شکست هزینه‌ها", "تعهدات و مصارف مالی", "کاربرگ مالی", "پارامترهای مالی پروژه‌ها"] },
  { label: "مدیریت مالی", pages: ["درخواست پرداخت", "تنخواه گردان", "تخصیص نقدینگی", "پیش‌بینی جریان نقدی"] },
  { label: "مدیریت تأمین", pages: ["درخواست تأمین", "ارزیابی تأمین‌کنندگان"] },
  { label: "مدیریت تجهیزات", pages: ["شناسنامه تجهیزات", "سرویس و نگهداری", "داشبورد مدیریت تجهیزات"] },
  { label: "مدیریت عملیات", pages: ["گزارش کارکرد روزانه", "سوابق عملیات‌ها", "کالیبراسیون تجهیزات"] },
  { label: "مدیریت دانش", pages: ["درس‌آموخته‌ها", "کتابخانه‌ها", "منابع آموزشی", "داشبورد مدیریت دانش"] },
  { label: "مدیریت سیستم‌ها", pages: ["مدیریت سیستم‌ها", "الزامات و انطباق‌ها", "ممیزی و اقدام اصلاحی", "داشبورد مدیریت سیستم‌ها"] },
  { label: "تنظیمات", pages: ["ساختار سازمانی", "دسترسی‌ها", "پروژه‌ها", "برچسب‌ها", "اطلاعات پایه"] },
];

const pageColumns = {
  "مدیریت اسناد": ["همه", "نمایش منو", "افزودن", "بارگذاری سند پیوست", "نمایش سند پیوست", "ارسال", "ویرایش", "اسناد محرمانه", "داشبورد مدیریت اسناد"],
  "قراردادها": ["همه", "نمایش منو", "افزودن", "پیش‌نمایش", "ویرایش", "حذف", "خروجی اکسل", "لیست قراردادهای اصلی با مبلغ", "عمومی", "تقویم قرارداد", "دامنه کار", "مالی و تضامین", "تأمین اجتماعی", "الحاقیه", "داشبورد مدیریت قراردادها"],
  "روزنگار پروژه": ["همه", "نمایش منو", "افزودن"],
  "ساختار شکست هزینه‌ها": ["همه", "نمایش منو", "افزودن", "حذف"],
  "تعهدات و مصارف مالی": ["همه", "نمایش منو", "افزودن"],
  "کاربرگ مالی": ["همه", "نمایش منو", "افزودن", "صورت وضعیت‌ها", "دریافتی‌ها", "داشبورد مدیریت پروژه"],
  "درخواست پرداخت": ["همه", "نمایش منو", "افزودن", "همه درخواست‌ها"],
  "تنخواه گردان": ["همه", "نمایش منو", "افزودن"],
  "تخصیص نقدینگی": ["همه", "نمایش منو", "افزودن"],
  "پیش‌بینی جریان نقدی": ["همه", "نمایش منو", "پیش‌بینی هزینه‌ها", "پیش‌بینی درآمدها", "نمودار جریان نقدی", "داشبورد مدیریت مالی"],
  "درخواست تأمین": ["همه", "نمایش منو", "افزودن", "همه درخواست‌ها", "داشبورد مدیریت تأمین"],
  "درس‌آموخته‌ها": ["همه", "نمایش منو", "افزودن"],
  "کتابخانه‌ها": ["همه", "نمایش منو", "افزودن"],
  "منابع آموزشی": ["همه", "نمایش منو", "افزودن"],
  "داشبورد مدیریت دانش": ["نمایش منو"],
  "شناسنامه تجهیزات": ["نمایش منو", "افزودن"],
  "سرویس و نگهداری": ["نمایش منو", "افزودن"],
  "داشبورد مدیریت تجهیزات": ["نمایش منو"],
  "گزارش کارکرد روزانه": ["نمایش منو"],
  "سوابق عملیات‌ها": ["نمایش منو"],
  "کالیبراسیون تجهیزات": ["نمایش منو"],
  "مدیریت سیستم‌ها": ["نمایش منو"],
  "الزامات و انطباق‌ها": ["نمایش منو"],
  "ممیزی و اقدام اصلاحی": ["نمایش منو"],
  "داشبورد مدیریت سیستم‌ها": ["نمایش منو"],
  "ساختار سازمانی": ["نمایش منو"],
  "دسترسی‌ها": ["نمایش منو"],
  "پروژه‌ها": ["نمایش منو"],
  "برچسب‌ها": ["نمایش منو"],
  "اطلاعات پایه": ["نمایش منو"],
  "رسیدهای تحویل": ["نمایش منو", "افزودن"],
  "پارامترهای مالی پروژه‌ها": ["نمایش منو", "افزودن"],
  "ارزیابی تأمین‌کنندگان": ["نمایش منو", "افزودن"],
};

Object.keys(pageColumns).forEach ( (page) => {
  pageColumns[page] = pageColumns[page].filter((column) => column !== "همه");
});

const pageOrder = Object.keys(pageColumns);
const pageIndex = { "مدیریت اسناد": 1, "قراردادها": 2, "روزنگار پروژه": 4, "ساختار شکست هزینه‌ها": 5, "تعهدات و مصارف مالی": 6, "کاربرگ مالی": 7, "تنخواه گردان": 8, "درخواست پرداخت": 9, "تخصیص نقدینگی": 10, "پیش‌بینی جریان نقدی": 11, "درخواست تأمین": 13, "درس‌آموخته‌ها": 14, "کتابخانه‌ها": 15, "منابع آموزشی": 16, "داشبورد مدیریت دانش": 17, "شناسنامه تجهیزات": 18, "سرویس و نگهداری": 19, "داشبورد مدیریت تجهیزات": 20, "گزارش کارکرد روزانه": 21, "سوابق عملیات‌ها": 22, "کالیبراسیون تجهیزات": 23, "مدیریت سیستم‌ها": 24, "الزامات و انطباق‌ها": 25, "ممیزی و اقدام اصلاحی": 26, "داشبورد مدیریت سیستم‌ها": 27, "ساختار سازمانی": 28, "دسترسی‌ها": 29, "پروژه‌ها": 30, "برچسب‌ها": 31, "اطلاعات پایه": 32 };
Object.assign(pageIndex, { "رسیدهای تحویل": 33, "پارامترهای مالی پروژه‌ها": 34, "ارزیابی تأمین‌کنندگان": 35 });
const independentAccessMarker = "page-access-independent:v1";
const legacyPageIndexes = { "رسیدهای تحویل": 1, "پارامترهای مالی پروژه‌ها": 7, "ارزیابی تأمین‌کنندگان": 13 };
const keyOf = (page, userId, column) => `${page}:${userId}:${column}`;
const tokenOf = (page, column) => `page-access:${pageIndex[page]}:${column}`;
const pageLabels = { "مدیریت اسناد": "دبیرخانه", "کاربرگ مالی": "کاربرگ پروژه‌ها", "تعهدات و مصارف مالی": "کنترل هزینه‌ها", "پارامترهای مالی پروژه‌ها": "پارامترهای مالی" };

export default function AccessManagementPage() {
  const { user } = useAuth();
  const [activeGroup, setActiveGroup] = useState(groups[0].label);
  const [users, setUsers] = useState([]);
  const [userSortDir, setUserSortDir] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const group = groups.find((item) => item.label === activeGroup) || groups[0];
  const pages = group.pages.filter((page) => pageColumns[page]);
  const columnCount = pages.reduce((sum, page) => sum + pageColumns[page].length, 0);
  const sortedUsers = useMemo(() => {
    if (!userSortDir) return users;
    return [...users].sort((a, b) => {
      const first = String(a.name || "").trim();
      const second = String(b.name || "").trim();
      if (!first || !second) return first ? -1 : second ? 1 : 0;
      const comparison = first.localeCompare(second, "fa", { sensitivity: "base", numeric: true });
      return userSortDir === "asc" ? comparison : -comparison;
    });
  }, [users, userSortDir]);

  useEffect(() => {
    api("/admin/users").then((data) => {
      const list = (data.users || []).filter((item) => item?.isActive !== false);
      const restored = new Set();
      list.forEach((item) => {
        const access = item.access || [];
        if (!access.includes(independentAccessMarker)) Object.entries(legacyPageIndexes).forEach(([page, index]) => {
          if (access.includes(`page-access:${index}:نمایش منو`) || access.includes(`page-access:${index}:همه`)) restored.add(keyOf(page, item.id, "نمایش منو"));
        });
        access.forEach((token) => {
        const match = String(token).match(/^page-access:(\d+):(.*)$/);
        const page = Object.keys(pageIndex).find((name) => pageIndex[name] === Number(match?.[1]));
        if (page && match[2] === "همه") pageColumns[page].forEach((column) => restored.add(keyOf(page, item.id, column)));
        else if (page && pageColumns[page]?.includes(match[2])) restored.add(keyOf(page, item.id, match[2]));
        });
      });
      setUsers(list); setSelected(restored);
    }).finally(() => setLoading(false));
  }, []);

  const toggle = async (item, page, column) => {
    const next = new Set(selected);
    const enabled = !next.has(keyOf(page, item.id, column));
    const columns = pageColumns[page];
    const set = (name, value) => value ? next.add(keyOf(page, item.id, name)) : next.delete(keyOf(page, item.id, name));
    set(column, enabled);
    if (enabled && column !== "نمایش منو") set("نمایش منو", true);
    if (!enabled && column === "نمایش منو") columns.forEach((name) => set(name, false));
    if (page === "مدیریت اسناد" && column === "بارگذاری سند پیوست" && enabled) set("نمایش سند پیوست", true);
    if (page === "مدیریت اسناد" && column === "نمایش سند پیوست" && !enabled) set("بارگذاری سند پیوست", false);
    setSelected(next);
    const managedIndexes = new Set(Object.values(pageIndex).map(String));
    const preserved = (item.access || []).filter((token) => {
      const match = String(token).match(/^page-access:(\d+):(.*)$/);
      if (!match || !managedIndexes.has(match[1])) return true;
      const page = pageOrder.find((name) => String(pageIndex[name]) === match[1]);
      return match[2] !== "همه" && !pageColumns[page].includes(match[2]);
    });
    if ((item.access || []).includes("page-access:1:همه") && !preserved.includes("page-access:1:حذف")) preserved.push("page-access:1:حذف");
    const tokens = pageOrder.flatMap((p) => pageColumns[p].filter((name) => next.has(keyOf(p, item.id, name))).map((name) => tokenOf(p, name)));
    const access = [...preserved.filter((token) => token !== independentAccessMarker), independentAccessMarker, ...tokens];
    await api("/admin/users", { method: "PATCH", body: JSON.stringify({ id: item.id, access }) });
    setUsers((current) => current.map((row) => row.id === item.id ? { ...row, access } : row));
  };

  if (user?.role !== "admin") return <Card className="text-center py-8">دسترسی به این بخش فقط برای مدیر سیستم مجاز است.</Card>;
  return <Card className="min-w-0 rounded-2xl border bg-white p-7 text-black border-black/10 text-[11px] md:p-8 md:text-sm dark:bg-neutral-900 dark:text-neutral-100 dark:border-neutral-800" dir="rtl">
    <div className="mb-5 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-black/[0.03]"><img src="/images/icons/dastresiha.svg" className="h-6 w-6" /></span><div><h1 className="text-lg font-bold">دسترسی‌ها</h1><p className="text-xs text-neutral-500">تنظیمات</p></div></div>
    <div className="flex w-full overflow-x-auto rounded-t-2xl border border-black/10 bg-white dark:border-neutral-800 dark:bg-neutral-900" dir="rtl">
      {groups.map((item, index) => <button key={item.label} type="button" onClick={() => setActiveGroup(item.label)} className={`relative z-10 h-11 min-w-[132px] flex-1 whitespace-nowrap px-4 text-sm font-semibold transition ${index ? "border-r border-black/10 dark:border-neutral-800" : ""} ${activeGroup === item.label ? "bg-[#184a6b] text-white dark:bg-[#184a6b] dark:text-white" : "hover:bg-neutral-50 dark:hover:bg-neutral-800"}`}>{item.label}</button>)}
    </div>
    <div className={`${tableUi.frame} rounded-t-none`}><div className="overflow-x-auto"><table className={`${tableUi.table} table-fixed`} style={{ minWidth: Math.max(420, 230 + columnCount * 68) }}><thead>
      <tr className={tableUi.headRow}><th rowSpan={2} aria-sort={userSortDir === "asc" ? "ascending" : userSortDir === "desc" ? "descending" : "none"} className={`${tableUi.th} w-[230px] border-l border-neutral-300 dark:border-neutral-700`}><button type="button" onClick={() => setUserSortDir((previous) => previous === "asc" ? "desc" : "asc")} className="mx-auto inline-flex items-center gap-1 hover:opacity-75" aria-label={userSortDir === "asc" ? "مرتب‌سازی کاربران به ترتیب الفبای معکوس" : "مرتب‌سازی کاربران به ترتیب حروف الفبا"} title={userSortDir === "asc" ? "مرتب‌سازی کاربران به ترتیب الفبای معکوس" : "مرتب‌سازی کاربران به ترتیب حروف الفبا"}><span>کاربران</span><img src={userSortDir === "desc" ? "/images/icons/bozorgbekochik.svg" : "/images/icons/kochikbebozorg.svg"} alt="" className="h-4 w-4 dark:invert" /></button></th>{pages.map((page) => <th key={page} colSpan={pageColumns[page].length} className="border-l border-neutral-300 py-2 text-center text-sm font-bold dark:border-neutral-700">{pageLabels[page] || page}</th>)}</tr>
      <tr className={tableUi.headRow}>{pages.flatMap((page) => pageColumns[page].map((column) => <th key={`${page}-${column}`} className="w-[68px] border-l border-neutral-300 px-1 py-2 text-center text-xs dark:border-neutral-700">{column}</th>))}</tr>
    </thead><tbody className={tableUi.body}>{loading ? <tr><td colSpan={columnCount + 1} className={tableUi.emptyRow}>در حال دریافت کاربران…</td></tr> : pages.length === 0 ? <tr><td colSpan={1} className={tableUi.emptyRow}>برای این بخش مجوزی تعریف نشده است.</td></tr> : sortedUsers.map((item) => <tr key={item.id}><td className="border-l border-neutral-300 px-3 py-3 text-center dark:border-neutral-700">{item.name || "—"}</td>{pages.flatMap((page) => pageColumns[page].map((column) => { const checked = selected.has(keyOf(page, item.id, column)); return <td key={`${page}-${column}`} className="border-l border-neutral-300 px-1 py-3 dark:border-neutral-700"><button type="button" onClick={() => toggle(item, page, column)} className={`mx-auto grid h-5 w-5 place-items-center rounded-[6px] border text-xs ${checked ? "border-black bg-black text-white" : "border-black/25"}`}>{checked ? "✓" : ""}</button></td>; }))}</tr>)}</tbody></table></div></div>
  </Card>;
}
