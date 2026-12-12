import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Card from "../components/ui/Card.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import { api } from "../utils/api.js";
import { getForecastMonths, toEnglishDigits } from "../utils/cashFlowForecast.js";
import { PaymentPreview, TenkhahPreviewV4 } from "./PaymentRequestPage.jsx";
import { ShareChart } from "./KnowledgeManagementDashboardPage.jsx";
import "./FinancialManagementDashboardPage.css";

const PAGE_ICON = "/images/icons/dashboard-12.svg";

/*
 * Legacy financial dashboard
 * --------------------------
 * This implementation is intentionally kept as a comment at the user's
 * request. Remove these comment markers to restore it later.
 *
const COLUMNS = [
  "ردیف",
  "پروژه",
  "کل بودجه",
  "کل تعهدات",
  "کل مصارف",
  "مصارف / تعداد",
  "مانده بودجه",
  "تعهدات / کل بودجه",
  "مصارف / کل بودجه",
];

function number(value) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value) {
  return number(value).toLocaleString("en-US");
}

function percent(value, total) {
  return total > 0 ? `${((value / total) * 100).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}٪` : "—";
}

export default function FinancialManagementDashboardPage() {
  const { user, isAdmin } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [resetting, setResetting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/liquidity-allocations?dashboard=1", {
        credentials: "include",
        headers: user?.id != null ? { "x-user-id": String(user.id) } : {},
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || data?.error || "dashboard_failed");
      setRows(Array.isArray(data?.projects) ? data.projects : []);
    } catch {
      setRows([]);
      setError("دریافت اطلاعات داشبورد انجام نشد.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const resetDashboard = async () => {
    if (!window.confirm("فقط داده‌های نمایشی داشبورد مدیریت مالی از نو شروع شوند؟ داده‌های تخصیص نقدینگی و درخواست پرداخت حذف نمی‌شوند.")) return;
    setResetting(true);
    try {
      const response = await fetch("/api/liquidity-allocations/dashboard", { method: "DELETE", credentials: "include", headers: user?.id != null ? { "x-user-id": String(user.id) } : {} });
      if (!response.ok) throw new Error("reset_failed");
      await loadDashboard();
    } catch {
      setError("پاک‌سازی داشبورد انجام نشد.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <Card className="rounded-2xl border border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
      <div className="mb-5 flex min-w-0 items-center justify-between gap-3" dir="rtl">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.06]">
            <img src={PAGE_ICON} alt="" className="h-6 w-6 dark:invert" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold md:text-lg">داشبورد مدیریت مالی</span>
            <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">نمای کلی شاخص‌های مالی</span>
          </span>
        </div>
        {isAdmin && <button type="button" onClick={resetDashboard} disabled={resetting} className="grid h-9 w-9 place-items-center rounded-xl border border-red-500/40 text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/30" title="شروع دوباره داشبورد" aria-label="شروع دوباره داشبورد"><img src="/images/icons/hazf.svg" alt="" className="h-4 w-4" /></button>}
      </div>

      <div className="overflow-x-auto" dir="rtl">
        <table className="w-full min-w-[1060px] border-collapse text-xs text-neutral-800 dark:text-neutral-100 sm:text-sm">
          <thead className="bg-black/[0.04] dark:bg-white/[0.06]">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column} className="h-14 border border-black/10 px-3 text-center font-semibold whitespace-nowrap dark:border-white/10">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row, index) => {
              const totalBudget = number(row.totalBudget);
              const totalCommitments = number(row.totalCommitments);
              const totalExpenses = number(row.totalExpenses);
              const budgetRemaining = totalBudget - totalCommitments;
              const cells = [
                (index + 1).toLocaleString("fa-IR"),
                `${row.code ? `${row.code} - ` : ""}${row.name || "پروژه بدون نام"}`,
                money(totalBudget),
                money(totalCommitments),
                money(totalExpenses),
                `${money(totalExpenses)} / ${number(row.expenseCount).toLocaleString("fa-IR")}`,
                money(budgetRemaining),
                percent(totalCommitments, totalBudget),
                percent(totalExpenses, totalBudget),
              ];
              return <tr key={row.id} className="bg-white dark:bg-neutral-900">
                {cells.map((cell, cellIndex) => <td key={cellIndex} className={`h-14 border border-black/10 px-3 text-center dark:border-white/10 ${cellIndex === 1 ? "min-w-[240px] font-medium" : "whitespace-nowrap"}`}>{cell}</td>)}
              </tr>;
            }) : <tr className="bg-white dark:bg-neutral-900">
              <td colSpan={COLUMNS.length} className="h-28 border border-black/10 px-3 text-center text-sm text-neutral-500 dark:border-white/10 dark:text-neutral-400">
                {loading ? "در حال دریافت اطلاعات..." : error || "هنوز پروژه‌ای از صفحه تخصیص نقدینگی اضافه نشده است."}
              </td>
            </tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
*/

const faNumber = (value) => Number(value || 0).toLocaleString("fa-IR");

function historyOf(item) {
  const history =
    item?.historyJson ?? item?.history ?? item?.workflowHistory ?? [];
  return Array.isArray(history) ? history : [];
}

function hasApproval(item) {
  return (
    String(item?.status || "").toLowerCase() === "approved" ||
    historyOf(item).some((event) =>
      ["approved", "approve"].includes(String(event?.type || "").toLowerCase()),
    )
  );
}

function requestMetrics(items, kind) {
  const rows = Array.isArray(items) ? items : [];
  const statusOf = (item) => String(item?.status || "").toLowerCase();
  const completedStatus = kind === "tenkhah" ? "charged" : "approved";
  const finalStatuses =
    kind === "tenkhah"
      ? ["charged", "rejected"]
      : ["approved", "rejected", "canceled", "cancelled"];
  return {
    total: rows.length,
    active: rows.filter((item) =>
      kind === "tenkhah"
        ? statusOf(item) === "pending"
        : !finalStatuses.includes(statusOf(item)),
    ).length,
    approved: rows.filter(hasApproval).length,
    rejected: rows.filter((item) => statusOf(item) === "rejected").length,
    completed: rows.filter((item) => statusOf(item) === completedStatus).length,
  };
}

function RequestStatsPanel({ title, subtitle, metrics, labels, embedded = false }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const tooltipId = React.useId();
  useEffect(() => {
    const hide = () => setActiveIndex(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, []);
  const colors = ["#64748b", "#3b82f6", "#f59e0b", "#22c55e", "#ef4444"];
  const values = [
    metrics.total,
    metrics.active,
    metrics.approved,
    metrics.rejected,
    metrics.completed,
  ];
  const chartValues = values.slice(1, 4);
  const chartTotal = chartValues.reduce(
    (sum, value) => sum + Number(value || 0),
    0,
  );
  const completedShare = values[0]
    ? Math.min(100, (Number(values[4] || 0) / Number(values[0])) * 100)
    : 0;
  const showDetails = (index, event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(248, window.innerWidth - 24);
    const height = 150;
    setTooltipPosition({
      x: Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)),
      y: Math.max(12, rect.top > height + 24 ? rect.top - height - 12 : Math.min(rect.bottom + 12, window.innerHeight - height - 12)),
    });
    setActiveIndex(index);
  };
  const ringEvents = (index) => ({
    onMouseEnter: (event) => showDetails(index, event),
    onMouseLeave: () => setActiveIndex(null),
    onFocus: (event) => showDetails(index, event),
    onBlur: () => setActiveIndex(null),
    onPointerDown: (event) => showDetails(index, event),
    onKeyDown: (event) => { if (event.key === "Escape") setActiveIndex(null); },
    tabIndex: 0,
    "aria-label": `${labels[index]}: ${faNumber(values[index])}`,
    "aria-describedby": activeIndex === index ? tooltipId : undefined,
  });
  const PanelContainer = embedded ? "section" : Card;
  return (
    <PanelContainer className={embedded
      ? "request-stats-panel min-w-0 border-b border-black/10 py-3 last:border-b-0 last:pb-0 dark:border-white/10"
      : "request-stats-panel min-h-[280px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800"}>
      <div className={embedded ? "mb-3" : "mb-4"}>
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
          {subtitle}
        </span>
      </div>
      <div className={`flex ${embedded ? "min-h-0 gap-3" : "min-h-[180px] gap-5"} flex-col-reverse items-center sm:flex-row sm:justify-between`}>
        <div className={`w-full ${embedded ? "space-y-1" : "space-y-1.5"} sm:min-w-0 sm:flex-1`}>
          {labels.map((label, index) => {
            const value = Number(values[index] || 0);
            const share = values[0] ? Math.round((value / values[0]) * 100) : 0;
            return (
              <div
                key={label}
                {...ringEvents(index)}
                data-active={activeIndex === index}
                style={{ "--status-color": colors[index], "--status-share": `${Math.min(100, share)}%`, "--row-delay": `${index * 45}ms` }}
                className={`request-status-row flex items-center justify-between gap-2 rounded-lg px-2 ${embedded ? "py-1" : "py-1.5"} text-xs`}
              >
                <span className="flex min-w-0 items-center gap-2 text-neutral-600 dark:text-neutral-300">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: colors[index] }}
                  />
                  <span className="truncate">{label}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap font-bold tabular-nums">
                  {faNumber(value)}{" "}
                  <span className="text-[10px] font-medium text-neutral-400">
                    ({faNumber(share)}٪)
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <div className={`request-status-chart relative grid ${embedded ? "h-28 w-28" : "h-36 w-36"} shrink-0 place-items-center rounded-full`}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" role="group" aria-label={`نمودار ${title}`}>
            <circle cx="50" cy="50" r="46" fill="none" strokeWidth="3.5" className="request-ring-track" />
            <circle cx="50" cy="50" r="37" fill="none" strokeWidth="10" className="request-ring-track" />
            {chartValues.map((value, index) => {
              const share = chartTotal ? Number(value || 0) / chartTotal * 100 : 0;
              const offset = chartTotal ? chartValues.slice(0, index).reduce((sum, item) => sum + Number(item || 0), 0) / chartTotal * 100 : 0;
              return share > 0 && <circle key={labels[index + 1]} {...ringEvents(index + 1)} cx="50" cy="50" r="37" pathLength="100" fill="none" stroke={colors[index + 1]} strokeWidth={activeIndex === index + 1 ? 12 : 10} strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-offset} transform="rotate(-90 50 50)" className="request-ring-segment" style={{ opacity: activeIndex != null && activeIndex !== 0 && activeIndex !== index + 1 ? 0.3 : 1, "--status-color": colors[index + 1] }} />;
            })}
            {completedShare > 0 && <circle {...ringEvents(4)} cx="50" cy="50" r="46" pathLength="100" fill="none" stroke={colors[4]} strokeWidth={activeIndex === 4 ? 5 : 3.5} strokeDasharray={`${completedShare} ${100 - completedShare}`} transform="rotate(-90 50 50)" className="request-ring-segment" style={{ opacity: activeIndex != null && activeIndex !== 0 && activeIndex !== 4 ? 0.3 : 1, "--status-color": colors[4] }} />}
          </svg>
          <div className={`pointer-events-none relative grid ${embedded ? "h-[66px] w-[66px]" : "h-[85px] w-[85px]"} place-items-center rounded-full bg-white text-center shadow-inner dark:bg-neutral-900`}>
            <span key={activeIndex ?? "total"} className="request-status-center">
              <span className="block text-2xl font-bold leading-none tabular-nums" style={{ color: activeIndex != null ? colors[activeIndex] : undefined }}>{faNumber(values[activeIndex ?? 0])}</span>
              <span className="mt-1 block max-w-[60px] truncate text-[9px] text-neutral-500 dark:text-neutral-400">{activeIndex != null ? labels[activeIndex] : "درخواست"}</span>
            </span>
          </div>
        </div>
      </div>
      {activeIndex != null && createPortal(
        <div id={tooltipId} role="tooltip" dir="rtl" className="tenkhah-person-tooltip pointer-events-none fixed z-50 w-[248px] max-w-[calc(100vw-24px)] rounded-2xl border border-neutral-200 bg-white/95 p-4 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-100" style={{ left: tooltipPosition.x, top: tooltipPosition.y, "--person-color": colors[activeIndex] }}>
          <span className="mb-1 block text-[10px] text-neutral-500 dark:text-neutral-400">{title}</span>
          <strong className="block">{labels[activeIndex]}</strong>
          <div className="mt-3 flex items-center justify-between"><span>{faNumber(values[activeIndex])} درخواست</span><strong style={{ color: colors[activeIndex] }}>{faNumber(values[0] ? Math.round(values[activeIndex] / values[0] * 100) : 0)}٪ از کل</strong></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div key={activeIndex} className="tenkhah-person-progress h-full rounded-full" style={{ width: `${values[0] ? Math.min(100, values[activeIndex] / values[0] * 100) : 0}%`, backgroundColor: colors[activeIndex] }} /></div>
        </div>, document.body,
      )}
    </PanelContainer>
  );
}

function timestampOf(entry) {
  const time = Date.parse(String(entry?.at || entry?.createdAt || ""));
  return Number.isFinite(time) ? time : null;
}

function firstApprovalAt(history, roleKey, predicate = () => true) {
  const event = (Array.isArray(history) ? history : []).find(
    (entry) =>
      entry?.type === "approved" &&
      entry?.roleKey === roleKey &&
      predicate(entry),
  );
  return timestampOf(event);
}

function durationOf(start, end) {
  return Number.isFinite(start) && Number.isFinite(end) && end >= start
    ? end - start
    : null;
}

function stageDurations(item) {
  const history = historyOf(item);
  const createdAt =
    timestampOf(history.find((entry) => entry?.type === "created")) ??
    timestampOf({ createdAt: item?.createdAt });
  const projectControlAt = firstApprovalAt(history, "project_control");
  const projectManagerAt = firstApprovalAt(history, "project_manager");
  const managementAt = firstApprovalAt(history, "management");
  const finalAccountingAt = firstApprovalAt(
    history,
    "accounting",
    (entry) => Number(entry?.index) >= 5,
  );
  return [
    durationOf(createdAt, projectControlAt),
    durationOf(projectControlAt, projectManagerAt),
    durationOf(projectManagerAt, managementAt),
    durationOf(managementAt, finalAccountingAt),
  ];
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds)) return "—";
  const totalHours = Math.round(milliseconds / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return days
    ? `${faNumber(days)} روز${hours ? ` و ${faNumber(hours)} ساعت` : ""}`
    : `${faNumber(hours)} ساعت`;
}

function TimingPanel({ timings }) {
  const [selectedStage, setSelectedStage] = useState(null);
  const [hoveredStage, setHoveredStage] = useState(null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const hide = () => setTooltipVisible(false);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, []);
  const stages = [
    "برنامه‌ریزی و کنترل پروژه",
    "مدیر پروژه",
    "مدیریت / دستور پرداخت",
    "مالی و تأیید نهایی",
  ];
  const values = stages.map((label, index) => ({
    label,
    average: timings[index]?.length
      ? timings[index].reduce((sum, value) => sum + value, 0) /
        timings[index].length
      : null,
    maximum: timings[index]?.length ? Math.max(...timings[index]) : null,
    count: timings[index]?.length ?? 0,
  }));
  const colors = ["#0ea5e9", "#f59e0b", "#8b5cf6", "#10b981"];
  const total = values.reduce((sum, stage) => sum + (stage.average ?? 0), 0);
  const chartValues = values.map((stage, index) => ({
    ...stage,
    color: colors[index],
    share: total > 0 ? ((stage.average ?? 0) / total) * 100 : 0,
  }));
  const slices = chartValues.filter((stage) => stage.average > 0);
  const selected = chartValues.find((stage) => stage.label === selectedStage);
  const activeStage = tooltipVisible ? hoveredStage : selected;
  const moveTimingTooltip = (stage, event) => {
    const anchor = (event.currentTarget.closest(".recharts-wrapper") || event.currentTarget).getBoundingClientRect();
    const width = Math.min(264, window.innerWidth - 24);
    const height = 222;
    const x = Math.max(12, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 12));
    const y = Math.max(12, anchor.top >= height + 24 ? anchor.top - height - 12 : Math.min(anchor.bottom + 12, window.innerHeight - height - 12));
    setHoveredStage(stage);
    setTooltipPosition({ x, y });
    setTooltipVisible(true);
  };
  return (
    <Card className="timing-panel min-h-[410px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800" onKeyDown={(event) => { if (event.key === "Escape") { setTooltipVisible(false); setSelectedStage(null); } }}>
      <div className="mb-4">
        <span className="block text-sm font-bold">
          مدت زمان بررسی درخواست‌ها
        </span>
        <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
          بر اساس زمان ثبت‌شده در گردش‌کار درخواست‌های عادی
        </span>
      </div>
      {total > 0 ? (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:gap-6">
          <div className="relative h-64 w-64 shrink-0" dir="ltr">
            <ResponsiveContainer width="100%" height={256}>
              <PieChart>
                <Pie data={slices} dataKey="average" nameKey="label" cx="50%" cy="50%" innerRadius="64%" outerRadius="85%" cornerRadius={6} paddingAngle={slices.length > 1 ? 3 : 0} stroke="none" isAnimationActive={!reducedMotion} animationDuration={1100} animationEasing="ease-out" onClick={(stage) => setSelectedStage((current) => current === stage.label ? null : stage.label)} onMouseEnter={(stage, _index, event) => moveTimingTooltip(stage, event)} onMouseLeave={() => setTooltipVisible(false)} style={{ cursor: "pointer" }}>
                  {slices.map((stage) => <Cell key={stage.label} fill={stage.color} className={`timing-slice ${activeStage?.label === stage.label ? "is-active" : ""}`} style={{ "--stage-color": stage.color, opacity: activeStage && activeStage.label !== stage.label ? 0.35 : 1 }} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div dir="rtl" className="pointer-events-none absolute left-0 top-0 flex h-64 w-64 flex-col items-center justify-center text-center">
              <div key={activeStage?.label || "total"} className="timing-center">
                <span className="mb-2 block text-[10px] text-neutral-400">{activeStage ? "میانگین زمان بررسی" : "زمان کل مراحل"}</span>
                <span className="text-lg font-bold tabular-nums" style={{ color: activeStage?.color }}>{formatDuration(activeStage ? activeStage.average : total)}</span>
                <span className="mt-2 block max-w-[140px] text-[10px] leading-5 text-neutral-500 dark:text-neutral-400">{activeStage ? activeStage.label : "مجموع میانگین زمان مراحل"}</span>
              </div>
            </div>
          </div>
          {hoveredStage && createPortal(
            <div dir="rtl" id="financial-timing-tooltip" role="tooltip" aria-hidden={!tooltipVisible} className="timing-tooltip pointer-events-none fixed left-0 top-0 z-50 w-[264px] max-w-[calc(100vw-24px)] text-xs text-neutral-900 dark:text-neutral-100" data-visible={tooltipVisible} style={{ left: tooltipPosition.x, top: tooltipPosition.y, "--stage-color": hoveredStage.color }}>
              <div className="timing-tooltip-surface rounded-2xl border border-neutral-200 bg-white/95 p-4 dark:border-neutral-700 dark:bg-neutral-900/95">
                <div className="mb-3 flex items-center gap-2 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                  <span className="timing-stage-dot h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: hoveredStage.color }} />
                  <span className="font-bold">{hoveredStage.label}</span>
                </div>
                <div className="flex items-center justify-between gap-2"><span className="text-neutral-500 dark:text-neutral-400">میانگین بررسی</span><strong style={{ color: hoveredStage.color }}>{formatDuration(hoveredStage.average)}</strong></div>
                <div className="mt-3 flex items-center justify-between gap-2"><span className="text-neutral-500 dark:text-neutral-400">بیشترین زمان</span><strong>{formatDuration(hoveredStage.maximum)}</strong></div>
                <div className="mt-3 flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400"><span>{faNumber(hoveredStage.count)} درخواست بررسی‌شده</span><strong style={{ color: hoveredStage.color }}>{faNumber(Math.round(hoveredStage.share))}٪ از زمان کل</strong></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div key={hoveredStage.label} className="timing-share-bar h-full rounded-full" style={{ width: `${hoveredStage.share}%`, backgroundColor: hoveredStage.color }} /></div>
              </div>
            </div>, document.body,
          )}
          <div className="w-full max-w-md space-y-1 sm:min-w-0 sm:pt-10">
            {chartValues.map((stage) => (
              <button type="button" key={stage.label} onClick={() => setSelectedStage((current) => current === stage.label ? null : stage.label)} onMouseEnter={(event) => moveTimingTooltip(stage, event)} onMouseLeave={() => setTooltipVisible(false)} onFocus={(event) => moveTimingTooltip(stage, event)} onBlur={() => setTooltipVisible(false)} aria-describedby={tooltipVisible && hoveredStage?.label === stage.label ? "financial-timing-tooltip" : undefined} aria-pressed={selectedStage === stage.label} data-active={activeStage?.label === stage.label} style={{ "--stage-color": stage.color }} className="timing-stage-row flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-right text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-neutral-400">
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} />
                  {stage.label}
                </span>
                <span className="shrink-0 font-bold tabular-nums" style={{ color: stage.color }}>{faNumber(Math.round(stage.share))}٪</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex min-h-[240px] items-center justify-center text-sm text-neutral-500 dark:text-neutral-400">
          اطلاعاتی برای نمایش وجود ندارد.
        </div>
      )}
    </Card>
  );
}

function amountOf(value) {
  const normalized = String(value ?? "").replace(/[٬,\s]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function tenkhahRankings(items, beneficiaryBalances = []) {
  const people = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const key = String(
      item?.beneficiaryUserId ??
        item?.createdById ??
        item?.beneficiaryName ??
        item?.requesterName ??
        "",
    );
    if (!key) return;
    const current = people.get(key) || {
      key,
      label: String(
        item?.beneficiaryName ??
          item?.requesterName ??
          item?.beneficiaryUsername ??
          `کاربر #${key}`,
      ).trim(),
      received: 0,
      unregistered: 0,
      unsettled: 0,
      unsettledItems: [],
    };
    current.received += amountOf(item?.chargedAmount);
    current.unregistered += amountOf(item?.unregisteredBalance);
    current.unsettled += amountOf(item?.unsettledBalance);
    if (amountOf(item?.unsettledBalance) > 0) current.unsettledItems.push(item);
    people.set(key, current);
  });
  const rows = [...people.values()];
  const balancesByPerson = new Map(
    (Array.isArray(beneficiaryBalances) ? beneficiaryBalances : []).map((balance) => [
      String(balance?.id ?? ""),
      balance,
    ]),
  );
  rows.forEach((person) => {
    const balance = balancesByPerson.get(person.key);
    if (!balance) return;
    person.received = amountOf(balance.receivedAmount);
    person.unregistered = amountOf(balance.unregisteredBalance);
    person.unsettled = amountOf(balance.unsettledBalance);
  });
  return {
    unregistered: rows
      .filter((person) => person.unregistered !== 0)
      .sort((a, b) => b.unregistered - a.unregistered),
    unsettled: rows
      .filter((person) => person.unsettled > 0)
      .sort((a, b) => b.unsettled - a.unsettled),
  };
}

function tenkhahProjects(items) {
  const projects = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const id = String(item?.projectId ?? item?.project_id ?? "");
    if (!id) return;
    const current = projects.get(id) || {
      id,
      label: `${item?.projectCode ? `${item.projectCode} - ` : ""}${item?.projectName || `پروژه #${id}`}`,
      received: 0,
      unregistered: 0,
      unsettled: 0,
    };
    current.received += amountOf(item?.chargedAmount);
    current.unregistered += amountOf(item?.unregisteredBalance);
    current.unsettled += amountOf(item?.unsettledBalance);
    projects.set(id, current);
  });
  return [...projects.values()].sort(
    (a, b) => b.received - a.received || a.label.localeCompare(b.label, "fa"),
  );
}

function buildTenkhahHolderRows(items, beneficiaryBalances = []) {
  const holders = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const received = amountOf(item?.chargedAmount);
    if (received <= 0) return;

    const beneficiaryId = String(
      item?.beneficiaryUserId ?? item?.createdById ?? item?.beneficiaryName ?? "",
    );
    if (!beneficiaryId) return;

    const key = beneficiaryId;
    const current = holders.get(key) || {
      key,
      beneficiary: String(
        item?.beneficiaryName ??
          item?.beneficiaryUsername ??
          item?.requesterName ??
          `کاربر #${beneficiaryId}`,
      ).trim(),
      received: 0,
      unregistered: 0,
      unsettled: 0,
      registered: 0,
      settled: 0,
      receivedItems: [],
    };
    const unregistered = amountOf(item?.unregisteredBalance);
    const unsettled = amountOf(item?.unsettledBalance);
    current.received += received;
    current.receivedItems.push(item);
    current.unregistered += unregistered;
    current.unsettled += unsettled;
    current.registered += amountOf(item?.registeredAmount);
    current.settled += amountOf(item?.approvedAmount);
    holders.set(key, current);
  });

  const rows = [...holders.values()];
  const balancesByPerson = new Map(
    (Array.isArray(beneficiaryBalances) ? beneficiaryBalances : []).map((balance) => [
      String(balance?.id ?? ""),
      balance,
    ]),
  );
  rows.forEach((holder) => {
    const balance = balancesByPerson.get(holder.key);
    if (!balance) return;
    holder.received = amountOf(balance.receivedAmount);
    holder.unregistered = amountOf(balance.unregisteredBalance);
    holder.unsettled = amountOf(balance.unsettledBalance);
    holder.registered = amountOf(balance.registeredAmount);
    holder.settled = amountOf(balance.approvedAmount);
  });
  return rows.sort(
    (a, b) =>
      b.received - a.received ||
      a.beneficiary.localeCompare(b.beneficiary, "fa"),
  );
}

function MoneyByProjectPanel({
  title,
  subtitle,
  rows,
  columns,
  emptyText = "داده‌ای برای نمایش وجود ندارد.",
}) {
  return (
    <Card className="min-h-[330px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800">
      <div className="mb-4">
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
          {subtitle}
        </span>
      </div>
      <div className="max-h-[250px] overflow-auto rounded-xl border border-black/[0.07] dark:border-white/[0.08]">
        <table className="w-full min-w-[560px] text-right text-xs">
          <thead className="sticky top-0 bg-neutral-50 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-300">
            <tr>
              <th className="px-3 py-2.5 font-medium">پروژه</th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="px-3 py-2.5 text-center font-medium"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-black/[0.06] dark:border-white/[0.08]"
                >
                  <td className="max-w-[190px] truncate px-3 py-3 font-medium">
                    {row.label}
                  </td>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className="whitespace-nowrap px-3 py-3 text-center tabular-nums"
                    >
                      {faNumber(row[column.key])}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-3 py-20 text-center text-neutral-400"
                >
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function TenkhahAggregateRequestsDialog({ details, userId, onClose }) {
  const [selected, setSelected] = useState(null);
  if (!details) return null;
  const items = Array.isArray(details.items) ? details.items : [];
  return createPortal(
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/55 p-3" dir="rtl">
      <div className="max-h-[88vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white">
        <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10">
          <span><b className="block">درخواست‌های تنخواه</b><span className="mt-1 block text-xs text-neutral-500 dark:text-neutral-400">{details.title}؛ فقط تسویه‌های قدیمی متصل به درخواست نمایش داده می‌شوند.</span></span>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-lg text-white dark:bg-white dark:text-black" aria-label="بستن">×</button>
        </div>
        <div className="max-h-[68vh] overflow-auto p-4">
          <table className="w-full min-w-[680px] text-sm"><thead className="sticky top-0 bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"><tr><th className="px-3 py-3 text-right font-medium">شماره درخواست</th><th className="px-3 py-3 text-right font-medium">پروژه</th><th className="px-3 py-3 text-center font-medium">مبلغ</th><th className="px-3 py-3 text-center font-medium">مانده تسویه‌نشده</th><th className="px-3 py-3 text-center font-medium">مشاهده</th></tr></thead><tbody>
            {items.map((item) => <tr key={item.id} className="border-t border-black/[0.07] dark:border-white/[0.08]"><td className="px-3 py-3 tabular-nums">{item.requestNumber || "—"}</td><td className="px-3 py-3">{item.projectCode ? `${item.projectCode} - ` : ""}{item.projectName || "—"}</td><td className="px-3 py-3 text-center tabular-nums">{faNumber(item.chargedAmount || item.requestedAmount)} ریال</td><td className="px-3 py-3 text-center tabular-nums">{faNumber(item.unsettledBalance)} ریال</td><td className="px-3 py-3 text-center"><button type="button" onClick={() => setSelected(item)} className="grid h-9 w-9 place-items-center rounded-lg transition hover:bg-black/[0.06] dark:hover:bg-white/10" title="مشاهده درخواست" aria-label="مشاهده درخواست"><img src="/images/icons/namayesh.svg" alt="" className="h-4 w-4 dark:invert" /></button></td></tr>)}
          </tbody></table>
        </div>
      </div>
      {selected && <TenkhahPreviewV4 item={{ ...selected, canAct: false }} userId={userId} api={null} onRefresh={() => {}} onClose={() => setSelected(null)} />}
    </div>, document.body,
  );
}

function TenkhahHoldersPanel({ rows, onShowRequests }) {
  return (
    <Card className="min-h-[420px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800">
      <div className="mb-4">
        <span className="block text-sm font-bold">گزارش دارندگان تنخواه</span>
        <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
          مبالغ تنخواه دریافت‌شده و مانده‌ها به تفکیک ذی‌نفع
        </span>
      </div>
      <div className="overflow-hidden rounded-2xl border border-black/[0.07] dark:border-white/[0.08]">
        <div className="max-h-[55vh] overflow-auto">
          <table className="w-full min-w-[1060px] text-right text-xs">
            <thead className="sticky top-0 z-10 bg-neutral-50 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
              <tr>
                <th className="px-3 py-3 font-medium">ذی‌نفع</th>
                <th className="px-3 py-3 text-center font-medium">دریافت‌شده</th>
                <th className="px-3 py-3 text-center font-medium">ثبت‌نشده</th>
                <th className="px-3 py-3 text-center font-medium">تسویه‌نشده</th>
                <th className="px-3 py-3 text-center font-medium">ثبت‌شده</th>
                <th className="px-3 py-3 text-center font-medium">تسویه‌شده</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row) => (
                  <tr
                    key={row.key}
                    className="border-t border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <td className="px-3 py-3 font-medium">{row.beneficiary}</td>
                    {["received", "unregistered", "unsettled", "registered", "settled"].map(
                      (key) => (
                        <td
                          key={key}
                          className="whitespace-nowrap px-3 py-3 text-center tabular-nums"
                        >
                          {key === "received" ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span>{faNumber(row[key])} ریال</span>
                              <button type="button" onClick={() => onShowRequests({ title: `درخواست‌های تنخواه ${row.beneficiary}`, items: row.receivedItems })} className="grid h-8 w-8 place-items-center rounded-lg transition hover:bg-black/[0.06] dark:hover:bg-white/10" title="مشاهده درخواست‌ها" aria-label="مشاهده درخواست‌ها"><img src="/images/icons/namayesh.svg" alt="" className="h-4 w-4 dark:invert" /></button>
                            </span>
                          ) : <>{faNumber(row[key])} ریال</>}
                        </td>
                      ),
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="h-28 px-3 text-center text-neutral-400"
                  >
                    تنخواه دریافت‌شده‌ای برای نمایش وجود ندارد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

function TenkhahRankingPanel({
  title,
  subtitle,
  rows,
  valueKey,
  valueLabel,
  detailItemsKey,
  onShowRequests,
}) {
  const chartRows = rows.map((person) => ({
    id: person.key,
    name: person.label,
    count: Number(person[valueKey] || 0),
    ...(detailItemsKey ? { detailItems: person[detailItemsKey] } : {}),
  }));
  const total = chartRows.reduce((sum, person) => sum + person.count, 0);
  return (
    <Card className="tenkhah-summary-card min-h-[330px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800" style={{ "--panel-accent": valueKey === "unregistered" ? "#f59e0b" : "#8b5cf6", "--panel-delay": valueKey === "unregistered" ? "80ms" : "160ms" }}>
      <div className="mb-4">
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
          {subtitle}
        </span>
      </div>
      <div className="mx-auto w-full max-w-[480px]">
        <ShareChart
          rows={chartRows}
          total={total}
          totalLabel={`مجموع ${valueLabel}`}
          unit="ریال"
          showValues={false}
          large
          uniformRows
          enhanced
          empty="موردی برای نمایش وجود ندارد."
          onRowAction={detailItemsKey && onShowRequests ? (person) => onShowRequests({
            title: `درخواست‌های تنخواه ${person.name}`,
            items: person.detailItems,
          }) : undefined}
        />
      </div>
    </Card>
  );
}

const reportStatusLabel = (value) => {
  const item = value && typeof value === "object" ? value : { status: value };
  const waiting = reportWaitingLabel(item);
  return (
    <span
      className={`inline-flex max-w-full truncate rounded-full px-2.5 py-1 text-xs ${reportBadgeClass(waiting.tone)}`}
      title={waiting.label}
    >
      {waiting.label}
    </span>
  );
};
const toFaDigits = (value) =>
  String(value ?? "").replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
function reportWaitingLabel(item) {
  const isFinalPaymentWaiting =
    item.kind === "payment" &&
    item.status === "pending" &&
    item.currentStepRoleKey === "accounting" &&
    Number(item.currentStepIndex) >= 5;
  if (isFinalPaymentWaiting)
    return { label: "در انتظار پرداخت", tone: "awaiting" };
  const units = {
    requester: "درخواست‌کننده",
    project_control: "برنامه ریزی",
    project_manager: "مدیریت پروژه",
    accounting: "مالی",
    management: "مدیریت",
    finance_manager: "مدیریت مالی",
    payment_order: "واحد دستور پرداخت",
    finance: "مالی",
  };
  const unit = units[item.currentStepRoleKey || item.stage];
  if (unit) return { label: unit, tone: "pending" };
  const status = String(item.status || "").toLowerCase();
  const labels = {
    approved: "پرداخت شد",
    charged: "پرداخت شد",
    rejected: "رد شد",
    returned: "برگشت خورد",
    canceled: "لغو شد",
    cancelled: "لغو شد",
  };
  return { label: labels[status] || reportStatusLabel(status), tone: status };
}
function reportBadgeClass(tone) {
  return tone === "approved" || tone === "charged"
    ? "border border-emerald-200/90 bg-emerald-100 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:bg-emerald-500/15 dark:text-emerald-300"
    : tone === "awaiting"
      ? "border border-teal-200/90 bg-[#F3E9DC] text-teal-800 shadow-sm dark:border-teal-400/20 dark:bg-teal-500/15 dark:text-teal-200"
      : tone === "pending"
        ? "border border-sky-200/90 bg-sky-100 text-sky-700 shadow-sm dark:border-sky-400/20 dark:bg-sky-500/15 dark:text-sky-300"
        : tone === "rejected"
          ? "border border-red-200/90 bg-red-100 text-red-700 shadow-sm dark:border-red-400/20 dark:bg-red-500/15 dark:text-red-300"
          : tone === "returned"
            ? "border border-amber-200/90 bg-amber-100 text-amber-700 shadow-sm dark:border-amber-400/20 dark:bg-amber-500/15 dark:text-amber-300"
            : "border border-neutral-200 bg-neutral-100 text-neutral-700 shadow-sm dark:border-white/10 dark:bg-white/10 dark:text-neutral-200";
}

function ReportRequestPreview({ item, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  const waiting = reportWaitingLabel(item.status);
  const rows = [
    ["شماره درخواست", item.serial], ["تاریخ درخواست", item.date], ["پروژه", item.project],
    ["درخواست‌کننده", item.requester || "—"], ["موضوع", item.title || "—"], ["مبلغ", `${faNumber(item.amount)} ${item.currency}`],
  ];
  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl"><div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} /><div className="absolute inset-0 flex items-center justify-center p-3 md:p-6"><div className="flex max-h-[88vh] w-[min(1040px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white" onClick={(event) => event.stopPropagation()}><div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><b>جزئیات {item.kind === "tenkhah" ? "درخواست تنخواه" : "درخواست پرداخت"}</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-lg text-white dark:bg-white dark:text-black" aria-label="بستن">×</button></div><div className="grid min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-[260px_minmax(0,1fr)] md:p-5"><section className="self-start overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-bold dark:border-white/10 dark:bg-white/5">وضعیت درخواست</div><div className="p-4"><span className={`inline-flex max-w-full truncate rounded-full px-2.5 py-1 text-xs ${reportBadgeClass(waiting.tone)}`}>{waiting.label}</span><p className="mt-3 text-xs leading-6 text-neutral-500 dark:text-neutral-400">این پنجره در حالت گزارش و فقط برای مشاهده اطلاعات است.</p></div></section><section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-bold dark:border-white/10 dark:bg-white/5">جزئیات درخواست</div><div className="grid grid-cols-1 divide-y divide-black/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-white/10">{rows.map(([label, value]) => <div key={label} className="min-w-0 px-4 py-3 text-xs"><span className="block text-neutral-500 dark:text-neutral-400">{label}</span><span className="mt-1 block break-words font-medium">{value || "—"}</span></div>)}</div></section></div></div></div></div>, document.body);
}

function managementApproverOf(item) {
  const approval = [...historyOf(item)].reverse().find((entry) =>
    ["approve", "approved"].includes(String(entry?.type || "").toLowerCase()) &&
    (entry?.roleKey === "management" || entry?.stage === "management"),
  );
  return item?.managementApprover || approval?.actorName || approval?.userName || "";
}

function FinancialReportPanel({ normalRequests, tenkhahRequests, projects, userId }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [visibleCount, setVisibleCount] = useState(50);
  const rows = useMemo(
    () =>
      [
        ...(Array.isArray(normalRequests) ? normalRequests : []).map((item) => {
          const project = projects.find(
            (row) => String(row.id) === String(item.projectId),
          );
          return {
            ...item,
            kind: "payment",
            key: `payment-${item.id}`,
            serial: toFaDigits(item.serial),
            date: toFaDigits(item.dateFa || item.date_jalali),
            project: toFaDigits(
              `${item.projectCode || project?.code ? `${item.projectCode || project?.code} - ` : ""}${item.projectName || project?.name || "—"}`,
            ),
            requester: item.createdByName,
            managementApprover: managementApproverOf(item),
            amount: item.amount,
            currency: item.currencyName || "ریال",
            status: { ...item, kind: "payment" },
          };
        }),
        ...(Array.isArray(tenkhahRequests) ? tenkhahRequests : []).map(
          (item) => ({
            ...item,
            kind: "tenkhah",
            key: `tenkhah-${item.id}`,
            serial: toFaDigits(item.requestNumber || item.serial),
            date: toFaDigits(item.requestDate),
            project: toFaDigits(
              `${item.projectCode ? `${item.projectCode} - ` : ""}${item.projectName || "—"}`,
            ),
            title: item.purpose,
            requester: item.requesterName || item.beneficiaryName,
            managementApprover: managementApproverOf(item),
            amount: item.requestedAmount,
            currency: item.currency || "ریال",
            status: { ...item, kind: "tenkhah" },
          }),
        ),
      ].sort((a, b) => Number(b.id || 0) - Number(a.id || 0)),
    [normalRequests, tenkhahRequests, projects],
  );
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("fa");
    return term
      ? rows.filter((item) =>
          [
            item.serial,
            item.date,
            item.project,
            item.title,
            item.requester,
            item.managementApprover,
            reportStatusLabel(item.status),
          ].some((value) =>
            String(value || "")
              .toLocaleLowerCase("fa")
              .includes(term),
          ),
        )
      : rows;
  }, [rows, query]);
  return (
    <Card className="min-h-[420px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="block text-sm font-bold">گزارش همه درخواست‌ها</span>
          <span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">
            درخواست‌های پرداخت و تنخواه، بدون محدودیت کارتابل یا دخالت کاربر
          </span>
        </span>
        <input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setVisibleCount(50); }}
          className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 dark:border-white/10 dark:bg-neutral-900 sm:w-80"
          placeholder="جست‌وجو در همه درخواست‌ها..."
        />
      </div>
      <div className="overflow-hidden rounded-2xl border border-black/10 bg-white text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="max-h-[55vh] overflow-auto">
          <table className="w-full min-w-[900px] table-fixed text-sm [&_th]:whitespace-nowrap [&_th]:text-center [&_td]:min-w-0 [&_td]:text-center">
            <colgroup>
              <col style={{ width: 100 }} />
              <col style={{ width: 205 }} />
              <col />
              <col style={{ width: 165 }} />
              <col style={{ width: 130 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr className="border-b border-neutral-300 bg-neutral-200 text-black dark:border-neutral-700 dark:bg-white/10 dark:text-neutral-100">
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  شماره
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  تاریخ
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-right text-[14px] font-semibold dark:bg-neutral-800">
                  پروژه
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-right text-[14px] font-semibold dark:bg-neutral-800">
                  موضوع
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  مبلغ
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  درخواست‌کننده
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  مدیریت ارشد
                </th>
                <th className="sticky top-0 z-30 bg-neutral-200 px-3 py-2 text-[14px] font-semibold dark:bg-neutral-800">
                  وضعیت
                </th>
              </tr>
            </thead>
            <tbody className="text-[13px] text-black [&>tr]:h-10 dark:text-neutral-100">
              {filtered.length ? (
                filtered.slice(0, visibleCount).map((item) => (
                  <tr
                    key={item.key}
                    onClick={() => setSelected(item)}
                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(item); } }}
                    tabIndex={0}
                    className={`cursor-pointer border-b border-neutral-300 transition-colors hover:bg-black/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${item.kind === "tenkhah" ? "bg-violet-50/90 dark:bg-violet-500/[0.12] dark:hover:bg-violet-500/[0.18]" : "bg-black/[0.02] dark:bg-white/5 dark:hover:bg-white/10"} dark:border-neutral-700`}
                  >
                    <td className="px-3 tabular-nums">{item.serial || "—"}</td>
                    <td className="px-3 tabular-nums">{item.date || "—"}</td>
                    <td className="truncate px-3 text-right">
                      {item.project || "—"}
                    </td>
                    <td className="truncate px-3 text-right">
                      {item.title || "—"}
                    </td>
                    <td className="px-3 whitespace-nowrap tabular-nums">
                      {faNumber(item.amount)} {item.currency}
                    </td>
                    <td className="truncate px-3">{item.requester || "—"}</td>
                    <td className="truncate px-3">{item.managementApprover || "—"}</td>
                    <td className="px-3">
                      <span className="whitespace-nowrap text-neutral-600 dark:text-neutral-300">
                        {reportStatusLabel(item.status)}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="8"
                    className="h-28 px-3 text-center text-sm text-neutral-500 dark:text-neutral-400"
                  >
                    موردی یافت نشد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {filtered.length > visibleCount && (
        <button type="button" onClick={() => setVisibleCount((count) => count + 50)} className="mt-3 rounded-lg border border-neutral-300 px-4 py-2 text-sm dark:border-neutral-700">
          نمایش بیشتر ({faNumber(filtered.length - visibleCount)})
        </button>
      )}
      {selected?.kind === "payment" ? <PaymentPreview item={{ ...selected, status: selected.status?.status || selected.status, canAct: false, canEdit: false, canDelete: false }} projects={projects} letters={[]} supplyRequests={[]} currencyTypes={[]} currencySources={[]} documentTypes={[]} userId={userId} api={null} actionNote="" setActionNote={() => {}} actionBusy={false} actionError="" onAction={() => {}} onResubmit={() => {}} onEdit={() => {}} onClose={() => setSelected(null)} /> : selected?.kind === "tenkhah" ? <TenkhahPreviewV4 item={{ ...selected, status: selected.status?.status || selected.status, canAct: false }} userId={userId} api={null} onRefresh={() => {}} onClose={() => setSelected(null)} /> : selected ? <ReportRequestPreview item={selected} onClose={() => setSelected(null)} /> : null}
    </Card>
  );
}

function ReceivedTenkhahPanel({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.received, 0);
  return <Card className="tenkhah-summary-card min-h-[350px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800" style={{ "--panel-accent": "#0ea5e9", "--panel-delay": "0ms" }}><div className="mb-4"><span className="block text-sm font-bold">کل تنخواه‌های دریافت‌شده</span><span className="mt-1 block text-[11px] text-neutral-500 dark:text-neutral-400">سهم هر فرد از کل تنخواه‌های دریافت‌شده</span></div><div className="mx-auto w-full max-w-[480px]"><ShareChart rows={rows.map((row) => ({ id: row.key, name: row.beneficiary, count: row.received }))} total={total} totalLabel="کل تنخواه‌های دریافت‌شده" unit="ریال" showValues={false} large enhanced empty={"تنخواه دریافت‌شده‌ای وجود ندارد."} /></div></Card>;
}

function EmptyPanel() {
  return (
    <Card className="min-h-[180px] rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800" />
  );
}

function forecastBudgetCode(value = "") {
  return toEnglishDigits(value)
    .trim()
    .replace(/[^\d.-]/g, "-")
    .replace(/[.-]+/g, "-")
    .replace(/^-/, "")
    .replace(/-$/, "");
}

function forecastProjectBudgetCode(projectCode, value = "") {
  const projectCodeClean = forecastBudgetCode(projectCode);
  const code = forecastBudgetCode(value);
  if (!code || !projectCodeClean) return code;
  if (code === projectCodeClean || code.startsWith(`${projectCodeClean}-`)) return code;
  return `${projectCodeClean}-${code}`;
}

function forecastAmount(value) {
  const normalized = toEnglishDigits(String(value ?? "")).replace(/[٬,\s]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function ForecastAggregateTooltip({ active, label, payload }) {
  if (!active || !payload?.length) return null;

  const entries = payload.filter((entry) => entry.value != null);
  if (!entries.length) return null;

  return (
    <div className="forecast-chart-tooltip min-w-[132px] rounded-xl border border-white/70 bg-white/95 px-3 py-2 shadow-lg shadow-slate-900/15 ring-1 ring-slate-900/5 backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/95">
      <div className="mb-1.5 border-b border-neutral-100 pb-1.5 text-[11px] font-bold text-neutral-700 dark:border-neutral-700 dark:text-neutral-200">
        {`ماه ${label}`}
      </div>
      <div className="space-y-1">
        {entries.map((entry) => {
          const title = entry.dataKey === "revenues" ? "درآمد" : entry.dataKey === "costs" ? "هزینه" : "خالص";
          const color = entry.dataKey === "revenues" ? "#2563eb" : entry.dataKey === "costs" ? "#dc2626" : "#374151";
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-3 text-[10px] leading-4">
              <span className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                {title}
              </span>
              <span className="font-semibold tabular-nums text-neutral-800 dark:text-neutral-100">
                {Number(entry.value || 0).toLocaleString("fa-IR")}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1 text-left text-[9px] text-neutral-400">ریال</div>
    </div>
  );
}

function ForecastAggregatePanel({ userId }) {
  const months = useMemo(() => getForecastMonths(), []);
  const [rows, setRows] = useState(() => months.map((month) => ({
    ...month,
    costs: 0,
    revenues: 0,
    netTrend: 0,
  })));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!userId) return undefined;
    const controller = new AbortController();
    const options = { signal: controller.signal };

    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const [costData, revenueData, projectData] = await Promise.all([
          api("/cost-forecast-costs?dashboard=1", options),
          api("/revenue-forecast-revenues?dashboard=1", options),
          api("/projects?isActive=true", options),
        ]);
        const sourceProjects = Array.isArray(projectData?.items)
          ? projectData.items
          : Array.isArray(projectData?.projects) ? projectData.projects : [];
        const projects = sourceProjects.filter((project) => {
          const activeValue = project?.isActive ?? project?.is_active ?? project?.active;
          const active = activeValue === true || activeValue === 1 || ["true", "1"].includes(String(activeValue).trim().toLowerCase());
          const code = toEnglishDigits(String(project?.code ?? "")).trim();
          return active && /^\d+$/.test(code);
        });

        const breakdownResults = await Promise.allSettled(projects.map((project) =>
          api(`/cost-breakdown?project_id=${encodeURIComponent(project.id)}`, options),
        ));
        const breakdownByProject = new Map();
        breakdownResults.forEach((result, index) => {
          if (result.status !== "fulfilled") return;
          const project = projects[index];
          const projectId = String(project.id);
          const items = Array.isArray(result.value?.items) ? result.value.items : [];
          breakdownByProject.set(projectId, items.map((item) => ({
            code: forecastProjectBudgetCode(
              project.code,
              item?.budgetCode ?? item?.budget_code ?? "",
            ),
          })).filter((item) => item.code));
        });

        const manualItemsByProject = new Map();
        (Array.isArray(revenueData?.items) ? revenueData.items : []).forEach((item) => {
          const projectId = String(item?.project_id ?? item?.projectId ?? "");
          const code = forecastBudgetCode(item?.code ?? "");
          if (!projectId || !code) return;
          const items = manualItemsByProject.get(projectId) || [];
          items.push({ code });
          manualItemsByProject.set(projectId, items);
        });

        const makeValueMap = (data) => {
          const values = new Map();
          (Array.isArray(data?.values) ? data.values : []).forEach((item) => {
            const projectId = String(item?.project_id ?? item?.projectId ?? "");
            const code = forecastBudgetCode(item?.budget_code ?? item?.budgetCode ?? "");
            const monthKey = String(item?.month_key ?? item?.monthKey ?? "");
            if (!projectId || !code || !monthKey) return;
            values.set(`${projectId}::${code}::${monthKey}`, forecastAmount(item?.amount));
          });
          return values;
        };
        const costValues = makeValueMap(costData);
        const revenueValues = makeValueMap(revenueData);

        const sumByMonth = (monthKey, values, includeManualItems) => projects.reduce((total, project) => {
          const projectId = String(project.id);
          const allItems = [
            ...(breakdownByProject.get(projectId) || []),
            ...(includeManualItems ? manualItemsByProject.get(projectId) || [] : []),
          ];
          return total + allItems.reduce((sum, item) => {
            const isLeaf = !allItems.some((other) =>
              other.code && other.code !== item.code && other.code.startsWith(`${item.code}-`),
            );
            return isLeaf
              ? sum + (values.get(`${projectId}::${item.code}::${monthKey}`) || 0)
              : sum;
          }, 0);
        }, 0);

        if (!controller.signal.aborted) {
          setRows(months.map((month) => {
            const costs = sumByMonth(month.key, costValues, false);
            const revenues = sumByMonth(month.key, revenueValues, true);
            return {
              ...month,
              costs,
              revenues,
              netTrend: revenues - costs,
            };
          }));
        }
      } catch (loadError) {
        if (loadError?.name !== "AbortError" && !controller.signal.aborted) {
          console.error("financial_dashboard_forecast_chart_failed", loadError);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [months, userId]);

  const compactValue = (value) => new Intl.NumberFormat("fa-IR", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value || 0));

  return (
    <Card className="min-h-[410px] min-w-0 rounded-2xl border-neutral-200 p-4 shadow-none dark:border-neutral-800">
      <div className="mb-3">
        <span className="block text-sm font-bold">پیش‌بینی تجمیعی جریان نقدی</span>
      </div>
      {loading ? (
        <div className="grid min-h-[340px] place-items-center text-xs text-neutral-400">در حال دریافت پیش‌بینی‌ها...</div>
      ) : error ? (
        <div className="grid min-h-[340px] place-items-center text-center text-xs text-neutral-400">دریافت داده‌های پیش‌بینی انجام نشد.</div>
      ) : (
        <div className="h-[340px] w-full min-w-0" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" opacity={0.12} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="amount" width={58} domain={[0, "auto"]} tickFormatter={compactValue} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="net" hide domain={["auto", "auto"]} />
              <Tooltip content={<ForecastAggregateTooltip />} cursor={{ fill: "rgba(100, 116, 139, 0.08)" }} wrapperStyle={{ outline: "none" }} />
              <Legend
                formatter={(value) => value === "revenues" ? "درآمد" : value === "costs" ? "هزینه" : "روند خالص"}
                wrapperStyle={{ fontSize: 11 }}
              />
              <Bar yAxisId="amount" dataKey="costs" name="costs" fill="#dc2626" radius={[5, 5, 0, 0]} animationDuration={650} animationEasing="ease-out" />
              <Bar yAxisId="amount" dataKey="revenues" name="revenues" fill="#2563eb" radius={[5, 5, 0, 0]} animationDuration={650} animationEasing="ease-out" />
              <Line yAxisId="net" dataKey="netTrend" name="netTrend" type="monotone" stroke="currentColor" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export default function FinancialManagementDashboardPage() {
  const { user } = useAuth();
  const [normalRequests, setNormalRequests] = useState([]);
  const [tenkhahRequests, setTenkhahRequests] = useState([]);
  const [tenkhahBeneficiaryBalances, setTenkhahBeneficiaryBalances] = useState([]);
  const [liquidityProjects, setLiquidityProjects] = useState([]);
  const [projects, setProjects] = useState([]);
  const [aggregateDetails, setAggregateDetails] = useState(null);

  useEffect(() => {
    if (!user?.id) return undefined;
    const controller = new AbortController();
    const options = {
      credentials: "include",
      headers: { "x-user-id": String(user.id) },
      signal: controller.signal,
    };
    const load = async (url, update) => {
      try {
        const response = await fetch(url, options);
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) update(data);
      } catch (error) {
        if (error?.name !== "AbortError") console.error("financial_dashboard_load_failed", url, error);
      }
    };
    load("/api/liquidity-allocations?dashboard=1", (data) =>
      setLiquidityProjects(Array.isArray(data?.projects) ? data.projects : []));
    load("/api/requests?dashboard=1", (data) =>
      setNormalRequests((Array.isArray(data?.items) ? data.items : []).filter((item) =>
        String(item?.requestType || item?.docId || "").toLowerCase() !== "tenkhah_request" &&
        String(item?.scope || "").toLowerCase() !== "tenkhah")));
    load("/api/tenkhah?dashboard=1&beneficiaryBalances=1", (data) => {
      setTenkhahRequests(Array.isArray(data?.items) ? data.items : []);
      setTenkhahBeneficiaryBalances(Array.isArray(data?.beneficiaryBalances) ? data.beneficiaryBalances : []);
    });
    load("/api/projects", (data) =>
      setProjects(Array.isArray(data?.items) ? data.items : []));
    return () => controller.abort();
  }, [user?.id]);

  const normalMetrics = useMemo(
    () => requestMetrics(normalRequests, "normal"),
    [normalRequests],
  );
  const tenkhahMetrics = useMemo(
    () => requestMetrics(tenkhahRequests, "tenkhah"),
    [tenkhahRequests],
  );
  const operationTimings = useMemo(() => {
    const timingGroups = [[], [], [], []];
    normalRequests.forEach((request) =>
      stageDurations(request).forEach((duration, index) => {
        if (duration != null) timingGroups[index].push(duration);
      }),
    );
    return timingGroups;
  }, [normalRequests]);
  const rankedTenkhah = useMemo(
    () => tenkhahRankings(tenkhahRequests, tenkhahBeneficiaryBalances),
    [tenkhahRequests, tenkhahBeneficiaryBalances],
  );
  const tenkhahHolderRows = useMemo(
    () => buildTenkhahHolderRows(tenkhahRequests, tenkhahBeneficiaryBalances),
    [tenkhahRequests, tenkhahBeneficiaryBalances],
  );
  const liquidityProjectRows = useMemo(
    () =>
      (Array.isArray(liquidityProjects) ? liquidityProjects : [])
        .map((project) => {
          const allocated = amountOf(project?.totalBudget);
          const commitments = amountOf(project?.totalCommitments);
          return {
            id: project.id,
            label: `${project?.code ? `${project.code} - ` : ""}${project?.name || `پروژه #${project?.id}`}`,
            allocated,
            remaining: allocated - commitments,
          };
        })
        .sort(
          (a, b) =>
            b.allocated - a.allocated || a.label.localeCompare(b.label, "fa"),
        ),
    [liquidityProjects],
  );

  return (
    <div
      className="mx-auto w-full max-w-[1440px] text-neutral-900 dark:text-neutral-100"
      dir="rtl"
    >
      <section
        aria-label="میانبرها"
        className="mb-3 rounded-2xl border border-black/10 bg-[#f8f7f2] p-4 text-neutral-900 shadow-sm dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100 sm:p-5"
      >
        <h2 className="mb-3 text-sm font-bold">مشاهده همه درخواست‌ها</h2>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
          <Link to="/supply/request?allRequests=1" className="flex min-h-[110px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-[hsl(10_75%_90%)] px-2 py-3 text-center transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 dark:border-white/10 dark:bg-[hsl(10_45%_25%)] sm:w-[104px]">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/40 dark:bg-white/5">
              <img src="/images/icons/darkhast-tamin.svg" alt="" className="h-7 w-7 opacity-75 dark:invert" />
            </span>
            <span className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4">درخواست تأمین</span>
          </Link>
          <Link to="/finance/payment-request?allRequests=1" className="flex min-h-[110px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-[hsl(233_75%_90%)] px-2 py-3 text-center transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 dark:border-white/10 dark:bg-[hsl(233_45%_25%)] sm:w-[104px]">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/40 dark:bg-white/5">
              <img src="/images/icons/darkhast-pardakht.svg" alt="" className="h-7 w-7 opacity-75 dark:invert" />
            </span>
            <span className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4">درخواست پرداخت</span>
          </Link>
        </div>
      </section>
      <Card className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-none md:p-8 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mb-5 flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.06]">
            <img src={PAGE_ICON} alt="" className="h-6 w-6 dark:invert" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold md:text-lg">
              داشبورد مدیریت مالی
            </span>
            <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">
              نمای کلی درخواست‌های مالی و تنخواه
            </span>
          </span>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] [&>*]:min-w-0">
          <Card className="min-w-0 rounded-2xl border-neutral-200 px-4 pb-4 shadow-none dark:border-neutral-800">
            <RequestStatsPanel
              embedded
              title="درخواست‌های عادی"
              subtitle="وضعیت درخواست‌های پرداخت عادی"
              metrics={normalMetrics}
              labels={[
                "کل درخواست‌ها",
                "اتمام‌نیافته",
                "تأییدشده",
                "ردشده",
                "اتمام‌یافته",
              ]}
            />
            <RequestStatsPanel
              embedded
              title="درخواست‌های تنخواه"
              subtitle="وضعیت درخواست‌های تنخواه"
              metrics={tenkhahMetrics}
              labels={[
                "کل درخواست‌ها",
                "در دست بررسی",
                "تأییدشده",
                "ردشده",
                "اتمام‌یافته",
              ]}
            />
          </Card>
          <ForecastAggregatePanel userId={user?.id} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
          <ReceivedTenkhahPanel rows={tenkhahHolderRows} />
          <TenkhahRankingPanel
            title="تنخواه‌های ثبت‌نشده"
            subtitle="افراد دارای مانده ثبت‌نشده، به ترتیب بیشترین مانده"
            rows={rankedTenkhah.unregistered}
            valueKey="unregistered"
            valueLabel="مانده ثبت‌نشده"
          />
          <TenkhahRankingPanel
            title="مانده‌های تسویه‌نشدهٔ تنخواه"
            subtitle="همه افراد دارای ماندهٔ تسویه‌نشده، به ترتیب بیشترین مانده"
            rows={rankedTenkhah.unsettled}
            valueKey="unsettled"
            valueLabel="مانده تسویه‌نشده"
            detailItemsKey="unsettledItems"
            onShowRequests={setAggregateDetails}
          />
        </div>
        <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] [&>*]:min-w-0">
          <MoneyByProjectPanel
            title="بودجه و نقدینگی پروژه‌ها"
            subtitle="بودجه تخصیص‌یافته و نقدینگی باقی‌مانده"
            rows={liquidityProjectRows}
            columns={[
              { key: "allocated", label: "تخصیص‌یافته" },
              { key: "remaining", label: "نقدینگی باقی‌مانده" },
            ]}
          />
          <TimingPanel timings={operationTimings} />
        </div>
      </Card>
      <TenkhahAggregateRequestsDialog details={aggregateDetails} userId={user?.id} onClose={() => setAggregateDetails(null)} />
    </div>
  );
}
