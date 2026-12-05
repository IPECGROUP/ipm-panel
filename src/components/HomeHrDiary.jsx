import React, { useEffect, useMemo, useState } from "react";
import {
  PERSIAN_MONTHS, WEEKDAY_HEADERS, dateFromJalaliParts, getJalaliPartsFromDate,
  jalaliMonthDays, jalaliYmd, pad2, shiftJalaliMonth,
} from "../utils/roznegarCalendar.js";

const fa = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const buttonClass = "grid h-9 w-9 place-items-center rounded-xl border border-neutral-300 text-xl hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800";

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
    <section aria-labelledby="home-hr-diary-heading" className="mt-3 rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-neutral-900 sm:p-5">
      <h2 id="home-hr-diary-heading" className="mb-4 text-sm font-bold text-[#184a6b] dark:text-sky-300">روزنگار منابع انسانی و اداری</h2>
      <div className="grid gap-4 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <button type="button" className={buttonClass} onClick={() => moveMonth(-1)} aria-label="ماه قبل">‹</button>
            <span className="text-sm font-bold">{monthLabel}</span>
            <button type="button" className={buttonClass} onClick={() => moveMonth(1)} aria-label="ماه بعد">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_HEADERS.map((day) => <span key={day} className="pb-1 text-xs text-neutral-500 dark:text-neutral-400">{day}</span>)}
            {cells.map((day) => {
              if (day < 1) return <span key={day} />;
              const date = jalaliYmd({ jy, jm, jd: day });
              const hasEntries = entriesByDate.has(date);
              const selected = date === selectedDate;
              const isToday = date === todayDate;
              const gregorianDay = firstDay && new Date(firstDay.getTime() + (day - 1) * 86400000).getUTCDate();
              const color = isToday
                ? "border-teal-700 bg-teal-700 text-white"
                : hasEntries
                  ? "border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-400/50 dark:bg-orange-500/15 dark:text-orange-200"
                  : "border-transparent bg-neutral-50 hover:border-neutral-300 dark:bg-neutral-800/70";
              return (
                <button key={date} type="button" onClick={() => setSelectedDay(day)}
                  aria-pressed={selected} aria-current={isToday ? "date" : undefined}
                  aria-label={`${fa.format(day)} ${monthLabel}${hasEntries ? "، دارای روزنگار" : ""}`}
                  className={`relative flex h-12 flex-col items-center justify-center rounded-xl border sm:h-14 ${color} ${selected ? "ring-2 ring-inset ring-orange-400" : ""}`}>
                  <span className="text-base font-bold leading-none">{fa.format(day)}</span>
                  <span className="mt-1 text-[10px] leading-none opacity-70">{gregorianDay}</span>
                  {hasEntries && <span aria-hidden="true" className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-orange-500" />}
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-black/10 p-4 dark:border-white/10" aria-live="polite">
          <h3 className="mb-3 text-sm font-bold">{fa.format(selectedDay)} {monthLabel}</h3>
          {!current ? <p className="text-sm text-neutral-500">در حال دریافت روزنگار…</p>
            : current.error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">دریافت روزنگار ناموفق بود.</p>
              : !entries.length ? <p className="text-sm text-neutral-500 dark:text-neutral-400">برای این روز مطلبی ثبت نشده است.</p>
                : <div className="space-y-3 md:max-h-[350px] md:overflow-y-auto">
                  {entries.map((entry) => (
                    <article key={entry.id} className="rounded-xl bg-neutral-50 px-3 py-2.5 dark:bg-neutral-800/70">
                      <h4 className="text-sm font-semibold">{entry.project.name} <bdi className="text-xs opacity-70">({entry.project.code})</bdi></h4>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{entry.author}</p>
                      {entry.activity && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7">{entry.activity}</p>}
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
