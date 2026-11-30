import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Card from "../components/ui/Card.jsx";
import { useAuth } from "../components/AuthProvider.jsx";

const fa = (value) => Number(value || 0).toLocaleString("fa-IR");
const importanceLabels = { low: "کم", medium: "متوسط", high: "زیاد" };

function Panel({ title, subtitle, children, className = "" }) {
  return <Card className={`min-h-[210px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800 ${className}`}><div className="mb-4"><h2 className="text-sm font-bold">{title}</h2>{subtitle && <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{subtitle}</p>}</div>{children}</Card>;
}
function Rows({ rows, empty = "داده‌ای ثبت نشده است.", transform = (row) => row.label }) {
  return <div className="space-y-2">{rows?.length ? rows.map((row, index) => <div key={`${row.id || row.label}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-xs dark:bg-white/[0.045]"><span className="min-w-0 truncate">{transform(row)}</span><span className="shrink-0 font-bold tabular-nums">{fa(row.count)}</span></div>) : <div className="grid min-h-28 place-items-center text-xs text-neutral-400">{empty}</div>}</div>;
}
function TopUsers({ rows }) { return <Rows rows={rows} empty="مراجعه‌ای ثبت نشده است." transform={(row) => row.name} />; }

export function ShareChart({ rows, total, totalLabel, unit, empty, showValues = true, large = false, onRowAction, uniformRows = false, enhanced = false }) {
  const [activeId, setActiveId] = useState(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const moveTooltip = (x, y) => setTooltipPosition({ x: Math.max(8, Math.min(x + 14, window.innerWidth - 200)), y: Math.max(8, Math.min(y + 14, window.innerHeight - 76)) });
  const showTooltip = (slice, event) => {
    setActiveId(slice.id);
    if (!enhanced) { moveTooltip(event.clientX, event.clientY); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(248, window.innerWidth - 24);
    const height = 146;
    setTooltipPosition({
      x: Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)),
      y: Math.max(12, rect.top > height + 24 ? rect.top - height - 12 : Math.min(rect.bottom + 12, window.innerHeight - height - 12)),
    });
  };
  useEffect(() => {
    if (!enhanced) return undefined;
    const hide = () => setActiveId(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [enhanced]);
  const colors = ["#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#ec4899", "#6366f1", "#84cc16", "#f97316", "#06b6d4", "#a855f7", "#e11d48", "#0d9488", "#eab308", "#475569"];
  const displayTotal = large ? rows.reduce((sum, row) => sum + Math.sqrt(Number(row.count)), 0) : 0;
  let cursor = 0;
  const slices = rows.map((row, index) => {
    const share = total ? Number(row.count) / total : 0;
    const displayShare = large && displayTotal ? Math.sqrt(Number(row.count)) / displayTotal : share;
    const start = cursor * 2 * Math.PI - Math.PI / 2;
    cursor += displayShare;
    const end = cursor * 2 * Math.PI - Math.PI / 2;
    const angle = (start + end) / 2;
    return { ...row, share, displayShare, start, end, angle, color: colors[index] || `hsl(${(index * 137.5) % 360} 65% ${42 + (index % 3) * 8}%)`, side: Math.cos(angle) >= 0 ? 1 : -1 };
  });
  const sides = [-1, 1].map((side) => slices.filter((slice) => slice.side === side).sort((a, b) => Math.sin(a.angle) - Math.sin(b.angle)));
  const height = Math.max(large ? 350 : 280, Math.max(...sides.map((side) => side.length)) * 30 + 30);
  const cx = 290, cy = height / 2, radius = large ? 145 : 110;
  const labels = sides.flatMap((sideRows) => {
    const positions = sideRows.map((slice, index) => large && sideRows.length > 1
      ? cy - radius + index * (radius * 2) / (sideRows.length - 1)
      : Math.max(15, Math.min(height - 15, cy + Math.sin(slice.angle) * (radius + 20))));
    for (let i = 1; i < positions.length; i++) positions[i] = Math.max(positions[i], positions[i - 1] + 24);
    if (positions.length && positions[positions.length - 1] > height - 15) {
      positions[positions.length - 1] = height - 15;
      for (let i = positions.length - 2; i >= 0; i--) positions[i] = Math.min(positions[i], positions[i + 1] - 24);
    }
    return sideRows.map((slice, index) => ({ ...slice, labelY: positions[index] }));
  });
  const point = (angle, distance) => [cx + distance * Math.cos(angle), cy + distance * Math.sin(angle)];
  const active = slices.find((slice) => slice.id === activeId);
  return <>
    <p className={`${enhanced ? "tenkhah-chart-total " : ""}text-center text-xs font-bold`}>{totalLabel}: {fa(total)} {unit === "ریال" ? unit : ""}</p>
    {rows.length && total ? <div className={`relative w-full min-w-0 max-h-[400px] overflow-y-auto ${large ? "mt-5" : ""}`}><div className="overflow-x-auto"><svg viewBox={`0 0 580 ${height}`} className={`${enhanced ? "tenkhah-share-svg min-w-0 " : "min-w-[400px] "}mx-auto block w-full`} role={enhanced ? "group" : "img"} aria-label={`${totalLabel}: ${fa(total)} ${unit}`}>
      {slices.map((slice) => {
        const [x1, y1] = point(slice.start, radius);
        const [x2, y2] = point(slice.end, radius);
        const [countX, countY] = point(slice.angle, radius * 0.62);
        const selected = activeId === slice.id;
        return <g key={slice.id} tabIndex={0} role="button" aria-label={`${slice.name}، ${fa(slice.count)} ${unit}`} className={enhanced ? "tenkhah-share-slice" : undefined} data-active={selected} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setActiveId(null); } }} onPointerDown={(event) => showTooltip(slice, event)} onMouseEnter={(event) => showTooltip(slice, event)} onMouseMove={enhanced ? undefined : (event) => moveTooltip(event.clientX, event.clientY)} onMouseLeave={() => setActiveId(null)} onFocus={(event) => { if (enhanced) { showTooltip(slice, event); return; } const rect = event.currentTarget.getBoundingClientRect(); setActiveId(slice.id); moveTooltip(rect.left + rect.width / 2, rect.top + rect.height / 2); }} onBlur={() => setActiveId(null)} style={{ cursor: "pointer", transform: selected && slice.displayShare < 1 ? `translate(${Math.cos(slice.angle) * 6}px, ${Math.sin(slice.angle) * 6}px)` : "translate(0px, 0px)", transition: "transform 240ms ease-out, filter 240ms ease-out", opacity: enhanced && active && !selected ? 0.42 : 1, filter: selected ? "brightness(1.06) drop-shadow(0px 3px 4px rgba(0,0,0,0.18))" : "brightness(1) drop-shadow(0px 0px 0px rgba(0,0,0,0))" }}>
          {slice.displayShare >= 1 ? <circle cx={cx} cy={cy} r={radius} fill={slice.color} /> : <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${slice.displayShare > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={slice.color} />}
          {(showValues || slice.displayShare >= 0.055) && <text x={countX} y={countY} textAnchor="middle" dominantBaseline="central" fill="white" fontSize="14" fontWeight="bold" pointerEvents="none">{showValues ? fa(slice.count) : `${fa(Math.round(slice.share * 100))}٪`}</text>}
        </g>;
      })}
      {labels.map((slice) => {
        const [x1, y1] = point(slice.angle, radius);
        const [x2, y2] = point(slice.angle, radius + 12);
        const lineEnd = cx + slice.side * (radius + 33);
        const elbow = cx + slice.side * (radius + 20);
        const labelWidth = cx - radius - 37;
        return <g key={slice.id} pointerEvents="none" style={enhanced ? { opacity: active && active.id !== slice.id ? 0.4 : 1, transition: "opacity 240ms ease" } : undefined}><path d={`M ${x1} ${y1} L ${x2} ${y2} L ${elbow} ${slice.labelY} L ${lineEnd} ${slice.labelY}`} fill="none" stroke={slice.color} strokeWidth="1.2" /><foreignObject x={slice.side > 0 ? lineEnd + 4 : 0} y={slice.labelY - 12} width={labelWidth} height="24"><div xmlns="http://www.w3.org/1999/xhtml" dir="rtl" className="truncate text-[15px] text-neutral-700 dark:text-neutral-200" style={{ textAlign: slice.side > 0 ? "left" : "right" }}>{slice.name}</div></foreignObject></g>;
      })}
    </svg></div>{large && <div className="space-y-1.5 px-1 pb-2">{slices.map((slice, index) => <div key={slice.id} tabIndex={enhanced ? 0 : undefined} onMouseEnter={enhanced ? (event) => showTooltip(slice, event) : undefined} onMouseLeave={enhanced ? () => setActiveId(null) : undefined} onFocus={enhanced ? (event) => showTooltip(slice, event) : undefined} onBlur={enhanced ? () => setActiveId(null) : undefined} onKeyDown={enhanced ? (event) => { if (event.key === "Escape") { event.stopPropagation(); setActiveId(null); } } : undefined} data-active={activeId === slice.id} style={enhanced ? { "--person-color": slice.color, "--row-delay": `${Math.min(index, 8) * 35}ms` } : undefined} className={`${enhanced ? "tenkhah-person-row " : ""}flex items-center justify-between gap-2 rounded-lg bg-neutral-50 px-2 py-1.5 text-[11px] dark:bg-white/[0.045] ${uniformRows ? "flex-nowrap" : "flex-wrap"}`}><span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} /><span className={uniformRows ? "truncate" : "break-words"} title={uniformRows ? slice.name : undefined}>{slice.name}</span></span><span className={`inline-flex items-center gap-1 tabular-nums ${uniformRows ? "shrink-0 whitespace-nowrap" : "break-all"}`}>{fa(slice.count)} {unit} <span className="text-neutral-500">({new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(slice.share * 100)}٪)</span>{onRowAction && Array.isArray(slice.detailItems) && slice.detailItems.length > 0 && <button type="button" onClick={() => onRowAction(slice)} className={`grid shrink-0 place-items-center rounded-lg transition hover:bg-black/[0.06] dark:hover:bg-white/10 ${uniformRows ? "h-4 w-4" : "h-7 w-7"}`} title="مشاهده درخواست‌ها" aria-label={`مشاهده درخواست‌های ${slice.name}`}><img src="/images/icons/namayesh.svg" alt="" className="h-4 w-4 dark:invert" /></button>}</span></div>)}</div>}{enhanced && active && createPortal(<div role="tooltip" dir="rtl" className="tenkhah-person-tooltip pointer-events-none fixed z-50 w-[248px] max-w-[calc(100vw-24px)] rounded-2xl border border-neutral-200 bg-white/95 p-4 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-100" style={{ left: tooltipPosition.x, top: tooltipPosition.y, "--person-color": active.color }}>
      <div className="mb-3 flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: active.color }} /><strong className="min-w-0 truncate">{active.name}</strong></div>
      <div className="flex items-center justify-between gap-2"><span className="text-neutral-500 dark:text-neutral-400">مبلغ</span><strong className="tabular-nums">{fa(active.count)} {unit}</strong></div>
      <div className="mt-3 flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400"><span>سهم از مجموع</span><strong style={{ color: active.color }}>{new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(active.share * 100)}٪</strong></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div className="tenkhah-person-progress h-full rounded-full" style={{ width: `${Math.min(100, active.share * 100)}%`, backgroundColor: active.color }} /></div>
    </div>, document.body)}{!enhanced && active && <div role="tooltip" style={{ left: tooltipPosition.x, top: tooltipPosition.y }} className="pointer-events-none fixed z-50 max-w-[190px] rounded-xl border border-neutral-200 bg-white px-4 py-2 text-center text-xs shadow-lg dark:border-neutral-700 dark:bg-neutral-800"><span className="block font-bold">{active.name}</span><span className="mt-1 block whitespace-nowrap text-neutral-500 dark:text-neutral-300">{fa(active.count)} {unit} ({new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(active.share * 100)}٪)</span></div>}</div> : <p className="py-16 text-center text-xs text-neutral-400">{empty}</p>}
  </>;
}

export function KnowledgeDashboardWidgets({ data, singleColumn = false }) {
  const lessons = data?.lessons || {};
  return <div className={`grid grid-cols-1 gap-3 ${singleColumn ? "h-full" : "xl:grid-cols-3"}`}>
    <Panel className={singleColumn ? "h-full min-w-0" : ""} title="خلاصه درس‌آموخته‌ها" subtitle="سهم هر کاربر از درس‌آموخته‌های تأییدشده"><div className={singleColumn ? "mx-auto w-full max-w-[480px]" : ""}><ShareChart rows={lessons.byAuthor || []} total={Number(lessons.total || 0)} totalLabel="کل درس‌آموخته‌ها" unit="درس‌آموخته" large={singleColumn} empty="درس‌آموخته‌ای ثبت نشده است." /></div></Panel>
  </div>;
}

export default function KnowledgeManagementDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    fetch("/api/knowledge-dashboard", { credentials: "include", headers: { "x-user-id": String(user.id) } })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => { if (!cancelled) setData(result); })
      .catch(() => { if (!cancelled) setData(null); });
    return () => { cancelled = true; };
  }, [user?.id]);

  const lessons = data?.lessons || {};
  const resources = data?.resources || {};
  const resourceVisits = data?.visits?.training || [];
  const lessonVisits = data?.visits?.lessons || [];
  const maxTrainingVisits = resourceVisits.reduce((sum, row) => sum + Number(row.count || 0), 0);

  return <div className="mx-auto w-full max-w-[1440px] text-neutral-900 dark:text-neutral-100" dir="rtl"><Card className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-none md:p-8 dark:border-neutral-800 dark:bg-neutral-900"><div className="mb-5 flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.06]"><img src="/images/icons/dashboard-12.svg" alt="" className="h-6 w-6 dark:invert" /></span><span><h1 className="text-base font-bold md:text-lg">داشبورد مدیریت دانش</h1><p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">نمای کلی درس‌آموخته‌ها، کتابخانه‌ها و منابع آموزشی</p></span></div>
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
      <Panel title="خلاصه درس‌آموخته‌ها" subtitle="دانش ثبت‌شده و دانش‌آفرینان" className="xl:col-span-1"><div className="grid grid-cols-2 gap-3"><div className="rounded-2xl bg-sky-50 p-4 text-center dark:bg-sky-500/10"><b className="block text-2xl">{fa(lessons.total)}</b><span className="mt-1 block text-xs text-neutral-500">کل درس‌آموخته‌ها</span></div><div className="rounded-2xl bg-emerald-50 p-4 text-center dark:bg-emerald-500/10"><b className="block text-2xl">{fa(lessons.authors)}</b><span className="mt-1 block text-xs text-neutral-500">کل دانش‌آفرینان</span></div></div><h3 className="mt-4 text-xs font-bold">۳ نفر برتر تولید دانش</h3><div className="mt-2"><TopUsers rows={lessons.topAuthors} /></div></Panel>
      <Panel title="درس‌آموخته‌ها به تفکیک پروژه"><Rows rows={lessons.byProject} /></Panel>
      <Panel title="درس‌آموخته‌ها بر اساس دسته‌بندی"><Rows rows={lessons.byCategory} /></Panel>
      <Panel title="درس‌آموخته‌ها بر اساس اهمیت"><Rows rows={lessons.byImportance} transform={(row) => importanceLabels[row.label] || row.label} /></Panel>
      <Panel title="۳ کاربر برتر مراجعه به درس‌آموخته‌ها"><TopUsers rows={lessonVisits} /></Panel>
      <Panel title="مستندات به تفکیک کتابخانه"><Rows rows={data?.libraries} /></Panel>
      <Panel title="منابع آموزشی بر اساس دسته‌بندی" subtitle={`مجموع مراجعه به منابع آموزشی: ${fa(maxTrainingVisits)}`}><Rows rows={resources.byCategory} /></Panel>
      <Panel title="۳ کاربر برتر مراجعه به منابع آموزشی"><TopUsers rows={resourceVisits} /></Panel>
    </div>
  </Card></div>;
}
