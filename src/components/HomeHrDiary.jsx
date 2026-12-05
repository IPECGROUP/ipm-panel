import React, { useEffect, useMemo, useState } from "react";
import {
  PERSIAN_MONTHS, WEEKDAY_HEADERS, dateFromJalaliParts, getJalaliPartsFromDate,
  jalaliMonthDays, jalaliYmd, pad2, shiftJalaliMonth,
} from "../utils/roznegarCalendar.js";

const fa = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const buttonClass = "grid h-9 w-9 place-items-center rounded-xl border border-sky-900/10 bg-white text-xl text-[#184a6b] shadow-sm transition hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-white/10 dark:bg-neutral-800 dark:text-sky-200 dark:hover:bg-neutral-700";

export default function HomeHrDiary() {
  const [today] = useState(() => getJalaliPartsFromDate(new Date()));
  const [cursor, setCursor] = useState(today);
  const [selectedDay, setSelectedDay] = useState(today.jd);
  const [result, setResult] = useState(null);
  const { jy, jm } = cursor;
  const month = `${jy}-${pad2(jm)}`;
  const selectedDate = jalaliYmd({ ...cursor, jd: selectedDay });
  const todayDate = jalaliYmd(today);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/home/hr-diary?month=${month}`, { credentials: "include", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("load_failed");
        return response.json();
      })
      .then(({ items }) => {
        if (!controller.signal.aborted) setResult({ month, items });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ month, error: true });
      });
    return () => controller.abort();
  }, [month]);

  const current = result?.month === month ? result : null;
  const entriesByDate = useMemo(() => {
    const grouped = new Map();
    for (const entry of current?.items ?? []) {
      if (!grouped.has(entry.dateYmd)) grouped.set(entry.dateYmd, []);
      grouped.get(entry.dateYmd).push(entry);
    }
    return grouped;
  }, [current]);
  const entries = entriesByDate.get(selectedDate) ?? [];
  const firstDay = dateFromJalaliParts(jy, jm, 1);
  const startPad = firstDay ? (firstDay.getUTCDay() + 1) % 7 : 0;
  const cells = Array.from({ length: startPad + jalaliMonthDays(jy, jm) }, (_, index) => index - startPad + 1);
  const monthLabel = `${PERSIAN_MONTHS[jm - 1]} ${fa.format(jy)}`;

  function moveMonth(delta) {
    const next = shiftJalaliMonth(cursor, delta);
    setResult(null);
    setCursor(next);
    setSelectedDay(next.jy === today.jy && next.jm === today.jm ? today.jd : 1);
  }

  return (
    <section aria-labelledby="home-hr-diary-heading" className="mt-3 overflow-hidden rounded-2xl border border-sky-900/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <header className="flex items-center gap-3 border-b border-sky-900/10 bg-gradient-to-l from-sky-50 to-white px-4 py-3 dark:border-white/10 dark:from-sky-950/40 dark:to-neutral-900 sm:px-5">
        <div className="grid h-9 w-9 place-items-center rounded-xl border border-sky-900/10 bg-white dark:border-white/10 dark:bg-white/10">
          <img src="/images/icons/roznegar.svg" alt="" className="h-5 w-5 dark:invert" />
        </div>
        <h2 id="home-hr-diary-heading" className="text-base font-bold text-[#184a6b] dark:text-sky-200">روزنگار</h2>
      </header>
      <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] sm:p-5">
        <div className="rounded-2xl border border-sky-900/10 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03] sm:p-4">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" className={buttonClass} onClick={() => moveMonth(-1)} aria-label="ماه قبل">‹</button>
            <span className="text-sm font-bold text-[#184a6b] dark:text-sky-100">{monthLabel}</span>
            <button type="button" className={buttonClass} onClick={() => moveMonth(1)} aria-label="ماه بعد">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS.map((day) => <span key={day} className="pb-1 text-xs text-neutral-500 dark:text-neutral-400">{day}</span>)}
            {cells.map((day) => {
              if (day < 1) return <span key={day} />;
              const date = jalaliYmd({ jy, jm, jd: day });
              const hasEntries = entriesByDate.has(date);
              const selected = date === selectedDate;
              const isToday = date === todayDate;
              const gregorianDay = firstDay && new Date(firstDay.getTime() + (day - 1) * 86400000).getUTCDate();
              const color = selected
                ? "border-[#184a6b] bg-[#184a6b] text-white shadow-sm dark:border-sky-400 dark:bg-sky-800"
                : hasEntries
                  ? "border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-400 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100"
                  : "border-sky-900/[0.07] bg-white hover:border-sky-300 dark:border-white/5 dark:bg-neutral-800/80 dark:hover:border-sky-500/50";
              return (
                <button key={date} type="button" onClick={() => setSelectedDay(day)}
                  aria-pressed={selected} aria-current={isToday ? "date" : undefined}
                  aria-label={`${fa.format(day)} ${monthLabel}${hasEntries ? "، دارای روزنگار" : ""}`}
                  className={`relative flex h-11 flex-col items-center justify-center rounded-xl border transition focus-visible:outline-2 focus-visible:outline-sky-500 sm:h-12 ${color} ${isToday && !selected ? "ring-1 ring-inset ring-sky-500" : ""}`}>
                  <span className="text-base font-bold leading-none">{fa.format(day)}</span>
                  <span className="mt-1 text-[10px] leading-none opacity-70">{gregorianDay}</span>
                  {hasEntries && <span aria-hidden="true" className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-orange-500" />}
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-sky-900/10 dark:border-white/10" aria-live="polite">
          <h3 className="border-b border-sky-900/10 px-4 py-3 text-sm font-bold text-[#184a6b] dark:border-white/10 dark:text-sky-200">{fa.format(selectedDay)} {monthLabel}</h3>
          {!current ? <p className="p-4 text-sm text-neutral-500">در حال دریافت روزنگار…</p>
            : current.error ? <p role="alert" className="p-4 text-sm text-red-600 dark:text-red-400">دریافت روزنگار ناموفق بود.</p>
              : !entries.length ? <p className="m-4 rounded-xl border border-dashed border-sky-900/10 bg-slate-50 py-8 text-center text-sm text-neutral-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-neutral-400">برای این روز مطلبی ثبت نشده است.</p>
                : <div className="space-y-3 p-4 md:max-h-[350px] md:overflow-y-auto">
                  {entries.map((entry) => (
                    <article key={entry.id} className="space-y-2 rounded-xl border border-sky-900/[0.07] border-s-2 border-s-sky-300 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:border-s-sky-700 dark:bg-neutral-800/70">
                      {entry.activity && <p className="whitespace-pre-wrap break-words text-sm leading-7">{entry.activity}</p>}
                      {entry.tags.length > 0 && <p className="mt-2 break-words text-xs">{entry.tags.join("، ")}</p>}
                      {entry.documentCount > 0 && <p className="mt-2 text-xs">اسناد مرتبط ({fa.format(entry.documentCount)})</p>}
                      {entry.fileNames.length > 0 && <p className="mt-2 break-words text-xs">پیوست‌ها — {entry.fileNames.join("، ")}</p>}
                    </article>
                  ))}
                </div>}
        </div>
      </div>
    </section>
  );
}
