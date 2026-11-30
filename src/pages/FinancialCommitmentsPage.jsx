import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import Card from "../components/ui/Card.jsx";
import { api } from "../utils/api.js";

const months = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const digits = (value = "") => String(value).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
const fa = (value) => String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const normalizeCode = (value = "") => digits(value).trim().replace(/[^\d.-]/g, "-").replace(/[.-]+/g, "-").replace(/^-|-$/g, "");
const parseStart = (value) => {
  const match = digits(value).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > (month <= 6 ? 31 : 30)) return null;
  return { year, month, day };
};
const amountToMinorUnits = (value) => {
  const match = String(value ?? "").match(/^(\d+)(?:\.(\d{1,2}))?$/);
  return match ? BigInt(match[1]) * 100n + BigInt(String(match[2] || "").padEnd(2, "0")) : null;
};
const formatMinorUnits = (amount) => {
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / 100n;
  const fraction = String(absolute % 100n).padStart(2, "0");
  return fa(`${negative ? "-" : ""}${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction === "00" ? "" : `.${fraction}`}`);
};
const inputClass = "h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-[#184a6b] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100";

export default function FinancialCommitmentsPage() {
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [rows, setRows] = useState([]);
  const [start, setStart] = useState(null);
  const [currencyLabels, setCurrencyLabels] = useState([]);
  const [contractCurrencies, setContractCurrencies] = useState([]);
  const [monthlyUsage, setMonthlyUsage] = useState({});
  const [adjustments, setAdjustments] = useState([]);
  const [editing, setEditing] = useState(null);
  const [editingMonths, setEditingMonths] = useState(new Set());
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);
  const [exchangeRates, setExchangeRates] = useState([]);
  const [year, setYear] = useState(null);
  const [showMonths, setShowMonths] = useState(false);
  const [expanded, setExpanded] = useState(new Set());
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [usageError, setUsageError] = useState("");
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    api("/projects").then((result) => {
      const source = Array.isArray(result) ? result : result?.items || [];
      if (active) setProjects(source.filter((p) => p && (p.isActive ?? true) && /^\d{3}$/.test(digits(p.code || "").trim())).map((p) => ({ id: String(p.id), code: digits(p.code).trim(), name: String(p.name || "").trim() })).sort((a, b) => a.code.localeCompare(b.code, "fa", { numeric: true })));
    }).catch(() => { if (active) setError("دریافت فهرست پروژه‌ها انجام نشد."); })
      .finally(() => { if (active) setLoadingProjects(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setRows([]); setStart(null); setCurrencyLabels([]); setContractCurrencies([]); setMonthlyUsage({}); setExchangeRates([]); setYear(null); setError(""); setUsageError("");
    if (!projectId) { setLoading(false); return () => { active = false; }; }
    setLoading(true);
    Promise.all([api(`/cost-breakdown?project_id=${encodeURIComponent(projectId)}`), api(`/contracts?projectId=${encodeURIComponent(projectId)}&documentType=main`), api("/base/currencies/types")])
      .then(([breakdown, contracts, currencies]) => {
        if (!active) return;
        setRows(Array.isArray(breakdown?.items) ? breakdown.items : []);
        const mainContracts = (Array.isArray(contracts?.items) ? contracts.items : [])
          .filter((item) => String(item.projectId ?? item.project_id) === projectId && (item.documentType ?? item.document_type) === "main" && !(item.parentContractId ?? item.parent_contract_id))
          .map((item) => ({ item, start: parseStart(item.calendar?.startDate) })).filter(({ start: date }) => date)
          .sort((a, b) => a.start.year - b.start.year || a.start.month - b.start.month || a.start.day - b.start.day);
        if (mainContracts.length) {
          const { item, start: contractStart } = mainContracts[0];
          setStart(contractStart); setYear(contractStart.year);
          const currencyById = new Map((Array.isArray(currencies?.items) ? currencies.items : []).map((currency) => [String(currency.id), String(currency.title ?? currency.label ?? "").trim()]));
          const contractAmounts = Array.isArray(item.financial?.contractAmounts) ? item.financial.contractAmounts : [];
          const contractCurrencyRows = contractAmounts.map((amount) => ({
            currencyId: String(amount.currencyId ?? amount.currency_id ?? ""),
            sourceId: String(amount.sourceId ?? amount.currencySourceId ?? amount.source_id ?? ""),
            label: String(amount.currencyLabel ?? amount.currency_label ?? "").trim() || currencyById.get(String(amount.currencyId ?? amount.currency_id ?? "")) || "",
            isRial: (amount.currencyIsRial ?? amount.currency_is_rial) === true,
          })).filter((currency) => currency.currencyId || currency.label);
          setContractCurrencies(contractCurrencyRows);
          const labels = contractCurrencyRows.map((currency) => currency.label).filter(Boolean);
          setCurrencyLabels([...new Set(labels)]);
        }
      }).catch(() => { if (active) setError("دریافت ساختار هزینه، قرارداد اصلی یا فهرست ارزها انجام نشد."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    let active = true;
    setMonthlyUsage({});
    setAdjustments([]);
    setEditing(null);
    setEditingMonths(new Set());
    setEditError("");
    setExchangeRates([]);
    setUsageError("");
    if (!projectId) { setLoadingUsage(false); return () => { active = false; }; }
    setLoadingUsage(true);
    Promise.all([api(`/cost-breakdown?project_id=${encodeURIComponent(projectId)}&consumption_all=1`), api(`/financial-commitment-monthly-adjustments?projectId=${encodeURIComponent(projectId)}`)])
      .then(([result, adjustmentResult]) => {
        if (!active) return;
        setMonthlyUsage(result?.datedRealizedUsageByCode || {});
        setAdjustments(Array.isArray(adjustmentResult?.items) ? adjustmentResult.items : []);
        setExchangeRates(Array.isArray(result?.exchangeRates) ? result.exchangeRates : []);
      })
      .catch(() => { if (active) setUsageError("دریافت مصرف ماهانه یا نرخ‌های ارز انجام نشد."); })
      .finally(() => { if (active) setLoadingUsage(false); });
    return () => { active = false; };
  }, [projectId]);

  const project = projects.find((item) => item.id === projectId);
  const projectCode = normalizeCode(project?.code);
  const displayRows = useMemo(() => rows.map((row) => {
    const code = normalizeCode(row.budgetCode ?? row.budget_code ?? "");
    return { id: row.id, code: projectCode && code !== projectCode && !code.startsWith(`${projectCode}-`) ? `${projectCode}-${code}` : code, name: String(row.budgetName ?? row.budget_name ?? ""), budget: amountToMinorUnits(row.baseBudget ?? row.base_budget ?? "0") ?? 0n };
  }).filter((row) => row.code).sort((a, b) => a.code.localeCompare(b.code, "fa", { numeric: true })), [rows, projectCode]);
  const parents = useMemo(() => {
    const codes = new Set(displayRows.map((row) => row.code));
    const result = new Set();
    displayRows.forEach(({ code }) => { const parts = code.split("-"); for (let i = 1; i < parts.length; i += 1) { const parent = parts.slice(0, i).join("-"); if (codes.has(parent)) result.add(parent); } });
    return result;
  }, [displayRows]);
  useEffect(() => setExpanded(new Set(parents)), [parents]);
  const allRowsExpanded = parents.size > 0 && [...parents].every((code) => expanded.has(code));
  const visibleRows = displayRows.filter(({ code }) => {
    const parts = code.split("-");
    for (let i = 1; i < parts.length; i += 1) { const parent = parts.slice(0, i).join("-"); if (parents.has(parent) && !expanded.has(parent)) return false; }
    return true;
  });
  const budgets = useMemo(() => {
    const children = new Map(); const codes = new Set(displayRows.map((row) => row.code));
    displayRows.forEach((row) => { const parts = row.code.split("-"); for (let i = parts.length - 1; i > 0; i -= 1) { const parent = parts.slice(0, i).join("-"); if (codes.has(parent)) { children.set(parent, [...(children.get(parent) || []), row]); break; } } });
    const totals = new Map(); const calculate = (row) => { if (totals.has(row.code)) return totals.get(row.code); const list = children.get(row.code) || []; const value = list.length ? list.reduce((sum, child) => sum + calculate(child), 0n) : row.budget; totals.set(row.code, value); return value; }; displayRows.forEach(calculate); return totals;
  }, [displayRows]);
  const currencyLabel = currencyLabels.length === 1 ? currencyLabels[0] : "";
  const distinctCurrencies = [...new Map(contractCurrencies.map((currency) => [`${currency.currencyId}:${currency.sourceId}`, currency])).values()];
  const contractCurrency = distinctCurrencies.length === 1 ? distinctCurrencies[0] : null;
  const isRial = contractCurrency && (contractCurrency.isRial || /ریال|rial/i.test(contractCurrency.label));
  const monthlyUsageByCode = useMemo(() => {
    const result = new Map();
    Object.entries(monthlyUsage).forEach(([rawCode, values]) => {
      const code = normalizeCode(rawCode);
      const fullCode = projectCode && code !== projectCode && !code.startsWith(`${projectCode}-`) ? `${projectCode}-${code}` : code;
      if (fullCode) result.set(fullCode, values);
    });
    return result;
  }, [monthlyUsage, projectCode]);
  const periods = useMemo(() => {
    const today = Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-persian", { timeZone: "Asia/Tehran", year: "numeric", month: "numeric" }).formatToParts(new Date()).map(({ type, value }) => [type, Number(value)]));
    const values = []; Object.values(monthlyUsage).forEach((years) => Object.entries(years || {}).forEach(([y, months]) => Object.keys(months || {}).forEach((m) => values.push(Number(y) * 12 + Number(m) - 1))));
    if (start) values.push(start.year * 12 + start.month - 1);
    if (!values.length) return [];
    const first = Math.min(...values), last = today.year * 12 + today.month - 1;
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => ({ year: Math.floor((first + i) / 12), month: (first + i) % 12 + 1 }));
  }, [monthlyUsage, start]);
  const consumptionFor = (code, year, month) => {
    if (loadingUsage || usageError) return null;
    let rialAmount = 0n;
    for (const [usageCode, values] of monthlyUsageByCode) {
      if (usageCode !== code && !usageCode.startsWith(`${code}-`)) continue;
      const raw = values?.[year]?.[month];
      if (raw == null) continue;
      const amount = amountToMinorUnits(raw);
      if (amount == null) return null;
      rialAmount += amount;
    }
    let converted = rialAmount;
    if (rialAmount !== 0n) {
      if (!contractCurrency) return null;
      if (!isRial) {
        const rate = exchangeRates.find((item) => String(item.currencyId) === contractCurrency.currencyId && String(item.sourceId) === contractCurrency.sourceId && Number(item.year) === year && Number(item.month) === month)?.rate;
        if (!rate || !/^\d+$/.test(String(rate)) || BigInt(rate) === 0n) return null;
        const divisor = BigInt(rate);
        converted = (rialAmount + divisor / 2n) / divisor;
      }
    }
    for (const item of adjustments) {
      const adjustmentCode = normalizeCode(item.budgetCode);
      if ((adjustmentCode === code || adjustmentCode.startsWith(`${code}-`)) && Number(item.year) === year && Number(item.month) === month) converted += BigInt(item.amountMinor);
    }
    return converted;
  };
  const totalFor = (code) => { if (loadingUsage || usageError) return null; let total = 0n; for (const { year, month } of periods) { const amount = consumptionFor(code, year, month); if (amount == null) return null; total += amount; } return total; };
  const beginEdit = (code, year, month, amount) => {
    setEditing({ code, year, month });
    setEditValue(`${amount / 100n}${amount % 100n ? `.${String(amount % 100n).padStart(2, "0")}` : ""}`);
    setEditError("");
  };
  const saveEdit = async () => {
    if (!editing || saving) return;
    const current = consumptionFor(editing.code, editing.year, editing.month);
    const next = amountToMinorUnits(digits(editValue).replace(/[,،\s]/g, ""));
    if (current == null || next == null) { setEditError("مبلغ معتبر با حداکثر دو رقم اعشار وارد کنید."); return; }
    if (next < current) { setEditError("مبلغ جدید نمی‌تواند کمتر از مبلغ فعلی باشد."); return; }
    if (next === current) { setEditing(null); return; }
    setSaving(true); setEditError("");
    try {
      const expectedAdjustmentMinor = adjustments.filter((item) => Number(item.year) === editing.year && Number(item.month) === editing.month).reduce((sum, item) => sum + BigInt(item.amountMinor), 0n);
      await api("/financial-commitment-monthly-adjustments", { method: "POST", body: JSON.stringify({ projectId, budgetCode: editing.code, year: editing.year, month: editing.month, incrementMinor: String(next - current), expectedAdjustmentMinor: String(expectedAdjustmentMinor) }) });
      setEditing(null);
      const result = await api(`/financial-commitment-monthly-adjustments?projectId=${encodeURIComponent(projectId)}`);
      setAdjustments(result.items || []);
    } catch { setUsageError("ذخیره یا دریافت مبلغ انجام نشد؛ لطفاً صفحه را تازه‌سازی و دوباره بررسی کنید."); setEditing(null); }
    finally { setSaving(false); }
  };
  const money = (amount) => amount == null ? "?" : `${formatMinorUnits(amount)}${currencyLabel ? ` ${currencyLabel}` : ""}`;
  // Only sum top-level rows; their amounts already include their descendants.
  const topRows = displayRows.filter(({ code }) => !displayRows.some((other) => other.code !== code && code.startsWith(`${other.code}-`)));
  const totalBudget = topRows.reduce((sum, row) => sum + (budgets.get(row.code) ?? 0n), 0n);
  const totalCost = topRows.reduce((sum, row) => {
    const value = totalFor(row.code);
    return sum == null || value == null ? null : sum + value;
  }, 0n);

  const reportHeaders = ["کد و نام بودجه", ...(showMonths ? periods.map(({ year: y, month: m }) => `${months[m - 1]} ${fa(y)}`) : []), "جمع هزینه‌ها", "بودجه مبنا", "اختلافات"];
  const reportRows = () => displayRows.map((row) => {
    const cost = totalFor(row.code);
    const budget = budgets.get(row.code) ?? 0n;
    return [`${fa(row.code)} - ${row.name}`, ...(showMonths ? periods.map(({ year: y, month: m }) => money(consumptionFor(row.code, y, m))) : []), money(cost), money(budget), money(cost == null ? null : budget - cost)];
  });
  const exportExcel = async () => {
    if (exporting) return;
    setExporting(true); setExportError("");
    try {
      const module = await import("exceljs");
      const workbook = new (module.default || module).Workbook();
      const sheet = workbook.addWorksheet("کنترل هزینه‌ها", { views: [{ rightToLeft: true }] });
      sheet.addRow(["گزارش کنترل هزینه‌ها"]);
      sheet.addRow([`پروژه: ${project?.code || ""} - ${project?.name || ""}`]);
      sheet.addRow([`جمع کل هزینه: ${money(totalCost)}`, `جمع کل بودجه مبنا: ${money(totalBudget)}`, `تاریخ شروع قرارداد اصلی: ${fa(`${start.year}/${String(start.month).padStart(2, "0")}/${String(start.day).padStart(2, "0")}`)}`]);
      sheet.addRow(reportHeaders);
      reportRows().forEach((row) => sheet.addRow(row));
      sheet.columns.forEach((column, index) => { column.width = index === 0 ? 55 : 24; });
      sheet.eachRow((row, number) => {
        row.alignment = { vertical: "middle", horizontal: number <= 2 ? "right" : "center", wrapText: true, readingOrder: "rtl" };
        if (number === 4) row.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF184A6B" } }; cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a"); link.href = url; link.download = `cost-control-${project?.code || "report"}.xlsx`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { console.error("Cost control Excel export failed", err); setExportError("ساخت فایل اکسل انجام نشد. لطفاً دوباره تلاش کنید."); }
    finally { setExporting(false); }
  };
  const exportPdf = () => {
    setExportError("");
    const preview = window.open("", "_blank", "width=1150,height=850");
    if (!preview) { setExportError("باز کردن پیش‌نمایش ممکن نشد؛ اجازه باز شدن پنجره جدید را بررسی کنید."); return; }
    const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
    const date = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const startDate = fa(`${start.year}/${String(start.month).padStart(2, "0")}/${String(start.day).padStart(2, "0")}`);
    const rowsForReport = reportRows();
    const periodGroups = showMonths && periods.length ? Array.from({ length: Math.ceil(periods.length / 6) }, (_, index) => index * 6) : [0];
    const tables = periodGroups.map((offset) => {
      const indexes = [0, ...(showMonths ? periods.slice(offset, offset + 6).map((_, index) => offset + index + 1) : []), ...[3, 2, 1].map((fromEnd) => reportHeaders.length - fromEnd)];
      const head = indexes.map((index) => `<th>${escape(reportHeaders[index])}</th>`).join("");
      const body = rowsForReport.map((row) => `<tr>${indexes.map((index) => `<td>${escape(row[index])}</td>`).join("")}</tr>`).join("");
      return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    }).join('<div style="break-before:page;page-break-before:always"></div>');
    preview.document.write(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>گزارش کنترل هزینه‌ها</title><style>
      @font-face{font-family:Vazir;src:url("${window.location.origin}/fonts/Vazir.woff2")}@font-face{font-family:Vazir;src:url("${window.location.origin}/fonts/Vazir-Bold.woff2");font-weight:700}
      @page{size:A4 ${showMonths ? "landscape" : "portrait"};margin:8mm}*{box-sizing:border-box}body{margin:0;background:#eef1f4;color:#16202a;font:9.5px/1.55 Vazir,Tahoma,Arial,sans-serif}.toolbar{position:sticky;top:0;z-index:20;display:flex;justify-content:center;gap:8px;padding:12px;background:rgba(238,241,244,.96);border-bottom:1px solid #d7dde3}.toolbar button{min-height:38px;border:1px solid #17212b;border-radius:9px;padding:0 16px;background:#17212b;color:#fff;font-family:inherit;font-weight:700;cursor:pointer}.toolbar .secondary{background:#fff;color:#17212b}.sheet{width:${showMonths ? "297mm" : "210mm"};min-height:297mm;margin:14px auto;padding:8mm;background:#fff;box-shadow:0 10px 35px rgba(20,30,40,.12)}.header{display:grid;grid-template-columns:44mm 1fr 44mm;align-items:center;min-height:21mm;border:1.5px solid #182531;border-radius:11px;overflow:hidden}.logo{display:flex;height:100%;align-items:center;justify-content:center;padding:4px;border-left:1px solid #d5dbe0}.logo img{width:38mm;max-height:18mm;object-fit:contain}.title{text-align:center}.title h1{margin:0;color:#13212d;font-size:17px}.title p{margin:2px 0 0;color:#61707d;font-size:9px}.meta{height:100%;display:grid;align-content:center;padding:5px 8px;border-right:1px solid #d5dbe0}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin:6px 0}.summary div{padding:5px 8px;border-radius:8px;background:#f4f7f9;border:1px solid #dce3e8}.label{color:#6c7882;font-weight:700}.value{display:block;color:#17232d;font-weight:700}.section-title{display:flex;align-items:center;gap:6px;margin:6px 0 4px;color:#172734;font-size:10.5px}.section-title:before{content:"";width:3px;height:14px;border-radius:4px;background:#1b6c91}table{width:100%;border-collapse:collapse;border:1px solid #d7dfe5}th,td{padding:4px 6px;text-align:center;border:1px solid #e3e8ec;overflow-wrap:anywhere}th{background:#eef3f6;color:#293945;font-size:9px}td{font-size:9px}th:first-child,td:first-child{text-align:right}thead{display:table-header-group}tr{break-inside:avoid}.footer{display:flex;justify-content:space-between;margin-top:13px;padding-top:7px;border-top:1px solid #d9e0e5;color:#75818b;font-size:8.5px}@media print{body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{display:none}.sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}
      </style></head><body><div class="toolbar"><button onclick="window.print()">چاپ / ذخیره PDF</button><button class="secondary" onclick="window.close()">بستن پیش‌نمایش</button></div><article class="sheet"><header class="header"><div class="logo"><img src="${window.location.origin}/images/IPEC%20Persian%20Energy%20Process%20Logo.webp" alt="IPEC"></div><div class="title"><h1>گزارش کنترل هزینه‌ها</h1><p>گزارش ساختار هزینه پروژه</p></div><div class="meta"><span>تاریخ گزارش: ${escape(date)}</span></div></header><div class="summary"><div><span class="label">پروژه</span><span class="value">${escape(`${project?.code || ""} - ${project?.name || ""}`)}</span></div><div><span class="label">جمع کل هزینه</span><span class="value">${escape(money(totalCost))}</span></div><div><span class="label">جمع کل بودجه مبنا</span><span class="value">${escape(money(totalBudget))}</span></div><div><span class="label">تاریخ شروع قرارداد اصلی</span><span class="value">${escape(startDate)}</span></div></div><h2 class="section-title">جزئیات هزینه‌ها</h2>${tables}<footer class="footer"><span>سامانه فرآیندهای یکپارچه شرکت ایده پویان انرژی</span><span>${escape(date)}</span></footer></article></body></html>`);
    preview.document.close(); preview.focus();
  };

  return <Card dir="rtl" className="mx-auto max-w-[1400px] rounded-2xl border border-black/10 bg-white p-2.5 text-neutral-900 shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100 sm:rounded-3xl sm:p-3 md:p-4">
    <div className="mb-4 flex min-w-0 items-center gap-3 border-b border-black/[0.07] px-0.5 pb-3 dark:border-white/10 sm:mb-5 sm:pb-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-black/10 bg-gradient-to-br from-neutral-50 to-neutral-200/70 dark:border-white/10 dark:from-white/[0.12] dark:to-white/[0.04]"><span aria-hidden="true" className="h-6 w-6 bg-[#184a6b] dark:bg-[#8fc4e3]" style={{ WebkitMask: "url(/images/icons/control-hazine.svg) center / contain no-repeat", mask: "url(/images/icons/control-hazine.svg) center / contain no-repeat" }} /></span>
      <span><span className="block text-base font-bold text-[#184a6b] dark:text-[#8fc4e3] md:text-lg">کنترل هزینه ها</span><span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">مدیریت پروژه</span></span>
    </div>
    <div className="rounded-2xl border border-black/10 bg-white pt-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-col gap-3 px-4 pb-4 lg:grid lg:grid-cols-[40%_20%_20%_20%] lg:items-end lg:gap-0">
        <label className="flex w-full max-w-md flex-col gap-1 text-sm font-semibold">پروژه<select value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled={loadingProjects || saving} className={inputClass}><option value="">{loadingProjects ? "در حال دریافت..." : "انتخاب کنید"}</option>{projects.map((item) => <option key={item.id} value={item.id}>{fa(item.code)} - {item.name}</option>)}</select></label>
        {projectId && !loading && start && <div className="text-sm text-neutral-600 dark:text-neutral-400 lg:px-2 lg:pb-2 lg:text-center">جمع کل هزینه: <span dir="auto" className="font-semibold">{money(totalCost)}</span></div>}
        {projectId && !loading && start && <div className="text-sm text-neutral-600 dark:text-neutral-400 lg:px-2 lg:pb-2 lg:text-center">جمع کل بودجه مبنا: <span dir="auto" className="font-semibold">{money(totalBudget)}</span></div>}
        {start && <div className="text-sm text-neutral-600 dark:text-neutral-400 lg:px-2 lg:pb-2 lg:text-center">تاریخ شروع قرارداد اصلی: <span dir="ltr" className="font-semibold">{fa(`${start.year}/${String(start.month).padStart(2, "0")}/${String(start.day).padStart(2, "0")}`)}</span></div>}
      </div>
      {error && <p role="alert" className="px-4 pb-3 text-sm text-red-600">{error}</p>}
      {!error && projectId && loading && <p className="px-4 pb-5 text-sm text-neutral-500">در حال بارگذاری...</p>}
      {!error && projectId && !loading && !start && <p className="px-4 pb-5 text-sm text-neutral-500">تاریخ شروع قرارداد اصلی برای این پروژه ثبت نشده است.</p>}
      {!error && start && !loading && <>
        {distinctCurrencies.length > 1 && <p className="px-4 pb-3 text-xs text-neutral-600 dark:text-neutral-400">در مبلغ قرارداد اصلی چند ترکیب ارز و منشأ ثبت شده است؛ واحد مصرف باید مشخص شود.</p>}
        {editError && <p role="alert" className="px-4 pb-3 text-xs text-red-600">{editError}</p>}
        {usageError && <p role="alert" className="px-4 pb-3 text-xs text-red-600">{usageError}</p>}
        {!loadingUsage && !usageError && displayRows.some((row) => totalFor(row.code) == null) && <p role="status" className="px-4 pb-3 text-xs text-amber-700">نرخ ارز برخی ماه‌ها یا ارز قرارداد مشخص نیست؛ جمع و اختلاف ردیف‌های مربوط نمایش داده نمی‌شود.</p>}
        <div className="mx-4 mb-4 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-700"><div className="max-h-[60vh] overflow-auto"><table className={`w-full border-collapse text-sm ${showMonths ? "min-w-max" : "min-w-[700px] table-fixed"}`}><thead className="sticky top-0 z-10 bg-[#184a6b] text-white"><tr><th className={`${showMonths ? "min-w-[300px]" : "w-[40%]"} px-4 py-1.5 text-[14px] font-semibold md:text-[15px] !text-right`}><span className="flex items-center gap-1.5"><button type="button" onClick={() => setExpanded(allRowsExpanded ? new Set() : new Set(parents))} disabled={!parents.size} className="inline-grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-white/40 text-base font-semibold leading-none text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40" aria-label={allRowsExpanded ? "\u0628\u0633\u062a\u0646 \u0647\u0645\u0647 \u0632\u06cc\u0631\u0645\u062c\u0645\u0648\u0639\u0647\u200c\u0647\u0627" : "\u0628\u0627\u0632 \u06a9\u0631\u062f\u0646 \u0647\u0645\u0647 \u0632\u06cc\u0631\u0645\u062c\u0645\u0648\u0639\u0647\u200c\u0647\u0627"} title={allRowsExpanded ? "\u0628\u0633\u062a\u0646 \u0647\u0645\u0647 \u0632\u06cc\u0631\u0645\u062c\u0645\u0648\u0639\u0647\u200c\u0647\u0627" : "\u0628\u0627\u0632 \u06a9\u0631\u062f\u0646 \u0647\u0645\u0647 \u0632\u06cc\u0631\u0645\u062c\u0645\u0648\u0639\u0647\u200c\u0647\u0627"}>{allRowsExpanded ? "\u2212" : "+"}</button>کد و نام بودجه</span></th>{showMonths && periods.map(({ year, month }) => { const key = `${year}-${month}`; const active = editingMonths.has(key); return <th key={key} className="min-w-[160px] px-4 py-1.5 text-[14px] font-semibold md:text-[15px] !text-center"><span className="inline-flex items-center gap-1">{months[month - 1]} {fa(year)}<button type="button" disabled={saving || !!editing || !contractCurrency || loadingUsage || !!usageError} onClick={() => setEditingMonths((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; })} aria-pressed={active} aria-label={`ویرایش مبالغ ${months[month - 1]} ${fa(year)}`} title="ویرایش مبالغ ماه" className={`rounded-md border border-white/40 p-1 hover:bg-white/20 disabled:opacity-40 ${active ? "bg-white/25" : ""}`}><Pencil size={15} /></button></span></th>; })}<th className={`${showMonths ? "min-w-[180px]" : "w-[20%]"} px-4 py-1.5 text-[14px] font-semibold md:text-[15px] !text-center`}><span className="inline-flex items-center gap-2">جمع هزینه‌ها <button type="button" onClick={() => setShowMonths((value) => !value)} aria-expanded={showMonths} aria-label={showMonths ? "بستن جزئیات ماهانه" : "نمایش جزئیات ماهانه"} title={showMonths ? "بستن جزئیات ماهانه" : "نمایش جزئیات ماهانه"} className="rounded-md border border-white/40 p-1 hover:bg-white/20">{showMonths ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}</button></span></th><th className={`${showMonths ? "min-w-[170px]" : "w-[20%]"} px-4 py-1.5 text-[14px] font-semibold md:text-[15px] !text-center`}>بودجه مبنا</th><th className={`${showMonths ? "min-w-[170px]" : "w-[20%]"} px-4 py-1.5 text-[14px] font-semibold md:text-[15px] !text-center`}>اختلافات</th></tr></thead><tbody>{visibleRows.length === 0 ? <tr><td colSpan={4 + (showMonths ? periods.length : 0)} className="p-8 text-center text-neutral-500">ساختار هزینه‌ای برای این پروژه ثبت نشده است.</td></tr> : visibleRows.map((row) => { const total = totalFor(row.code); const budget = budgets.get(row.code) ?? 0n; const cell = "border-b border-neutral-200 px-3 py-1.5 !text-center align-middle tabular-nums dark:border-neutral-700"; return <tr key={row.id ?? row.code} className="odd:bg-neutral-50/70 hover:bg-sky-50/70 dark:odd:bg-white/[0.03] dark:hover:bg-white/[0.07]"><td className={`${cell} !text-right`}><div className="flex items-center justify-start gap-2" style={{ paddingRight: `${Math.min(4, Math.max(0, row.code.split("-").length - projectCode.split("-").length - 1)) * 36}px` }}>{parents.has(row.code) ? <button type="button" onClick={() => setExpanded((current) => { const next = new Set(current); if (next.has(row.code)) next.delete(row.code); else next.add(row.code); return next; })} aria-label={`${expanded.has(row.code) ? "بستن" : "باز کردن"} ${row.name}`} aria-expanded={expanded.has(row.code)} title={`${expanded.has(row.code) ? "\u0628\u0633\u062a\u0646" : "\u0628\u0627\u0632 \u06a9\u0631\u062f\u0646"} ${row.name}`} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-black/15 bg-white text-base font-semibold leading-none text-black transition hover:bg-black/5 dark:border-white/15 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-white/10">{expanded.has(row.code) ? "\u2212" : "+"}</button> : <span className="h-7 w-7 shrink-0" />}<span dir="ltr" className="shrink-0 font-semibold">{fa(row.code)}</span><span>{row.name}</span></div></td>{showMonths && periods.map(({ year, month }) => { const value = consumptionFor(row.code, year, month); const active = editing?.code === row.code && editing.year === year && editing.month === month; return <td key={`${year}-${month}`} className={cell} dir="ltr">{active ? <div className="flex min-w-[220px] items-center gap-1"><input aria-label={`مبلغ ${months[month - 1]} ${fa(year)} ${row.name}`} value={editValue} onChange={(event) => setEditValue(event.target.value)} disabled={saving} inputMode="decimal" className={`${inputClass} min-w-0`} /><button type="button" disabled={saving} onClick={saveEdit} className="rounded-lg bg-[#184a6b] px-2 py-2 text-xs text-white">ثبت</button><button type="button" disabled={saving} onClick={() => { setEditing(null); setEditError(""); }} className="rounded-lg px-2 py-2 text-xs">انصراف</button></div> : editingMonths.has(`${year}-${month}`) && value != null ? <button type="button" disabled={saving || !!editing} onClick={() => beginEdit(row.code, year, month, value)} aria-label={`ویرایش مبلغ ${months[month - 1]} ${fa(year)} ${row.name}`} className="min-w-[120px] rounded-lg border border-neutral-300 bg-white px-3 py-1 text-center hover:border-sky-500 disabled:opacity-50 dark:border-neutral-600 dark:bg-neutral-800">{money(value)}</button> : money(value)}</td>; })}<td className={`${cell} font-semibold`} dir="ltr">{money(total)}</td><td className={cell} dir="ltr">{money(budget)}</td><td className={`${cell} ${total != null && total > budget ? "text-red-600 dark:text-red-400" : ""}`} dir="ltr">{money(total == null ? null : budget - total)}</td></tr>; })}</tbody></table></div></div>
        <div dir="rtl" className="mx-4 mb-4 flex flex-wrap items-center justify-start gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-700">
          <button type="button" onClick={exportExcel} disabled={exporting || !displayRows.length || loadingUsage || !!usageError} title={exporting ? "در حال ساخت اکسل..." : "خروجی اکسل"} aria-label={exporting ? "در حال ساخت اکسل" : "خروجی اکسل"} className="grid h-10 w-10 place-items-center rounded-xl border border-neutral-200 bg-white transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"><img src="/images/icons8-excel-50.png" alt="" className={`h-5 w-5 object-contain ${exporting ? "animate-pulse" : ""}`} /></button>
          <button type="button" onClick={exportPdf} disabled={!displayRows.length || loadingUsage || !!usageError} title="خروجی PDF" aria-label="خروجی PDF" className="grid h-10 w-10 place-items-center rounded-xl border border-neutral-200 bg-white transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"><img src="/images/icons/pdf.svg" alt="" className="h-5 w-5" /></button>
          {exportError && <p role="alert" className="text-sm text-red-600">{exportError}</p>}
        </div>
      </>}
    </div>

  </Card>;
}
