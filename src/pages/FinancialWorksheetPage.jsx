// کاربرگ مالی
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import Card from "../components/ui/Card.jsx";
import { THead, TH, TR, TD } from "../components/ui/Table.jsx";
import { baseCurrenciesTablePreset as tablePreset } from "../components/ui/tablePresets.js";
import { useFeatureAccess, useFeatureVisibility } from "../hooks/useFeatureAccess.js";
import DocumentUploadModal from "../components/DocumentUploadModal.jsx";
import RelatedLettersPickerModal from "../components/RelatedLettersPickerModal.jsx";
import FinancialWorksheetDetailModal from "../components/FinancialWorksheetDetailModal.jsx";
import { openFinancialWorksheetPrintPreview } from "../utils/financialWorksheetPrint.js";
import { useAuth } from "../components/AuthProvider";

const CONTRACT_VERIFIED_STORAGE_KEY = "ipm_contract_information_verified_rows_v1";
const PAGE_ICON = "/images/icons/karbarg-mali.svg";

function WorksheetReadingMenu({ selectedCount, canEdit, deleting, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 248)), top: rect.bottom + 8 });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!triggerRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const closeEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const run = (action) => () => { setOpen(false); action(); };
  return <div className="absolute left-2 top-1/2 z-30 -translate-y-1/2" dir="rtl">
    <button ref={triggerRef} type="button" onClick={() => { if (!open) updatePosition(); setOpen((value) => !value); }} className="grid h-8 w-8 place-items-center rounded-lg transition hover:bg-black/[0.08] dark:hover:bg-white/10" title="عملیات" aria-label="عملیات" aria-expanded={open}>
      <img src="/images/icons/menu-table.svg" alt="" className="h-4 w-3 invert" />
    </button>
    {open && position && createPortal(<div ref={popoverRef} className="fixed z-[100] w-60 overflow-hidden rounded-2xl border border-black/10 bg-white p-1.5 text-right text-neutral-900 shadow-[0_18px_45px_rgba(0,0,0,0.18)] dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100" style={position}>
      <div className="px-2.5 pb-2 pt-1.5 text-xs text-neutral-500 dark:text-neutral-400">{selectedCount ? `${toFaDigits(selectedCount)} مورد انتخاب شده` : "ابتدا موارد موردنظر را انتخاب کنید"}</div>
      <button type="button" disabled={!canEdit} onClick={run(onEdit)} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right transition hover:bg-amber-50 disabled:opacity-45 dark:hover:bg-amber-500/10"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-100 dark:bg-amber-500/15"><img src="/images/icons/pencil.svg" alt="" className="h-4 w-4 dark:invert" /></span><span className="text-sm font-semibold">ویرایش مورد انتخاب‌شده</span></button>
      <button type="button" disabled={!selectedCount || deleting} onClick={run(onDelete)} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right text-red-700 transition hover:bg-red-50 disabled:opacity-45 dark:text-red-300 dark:hover:bg-red-500/10"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-red-100 dark:bg-red-500/15"><img src="/images/icons/hazf.svg" alt="" className="h-4 w-4" /></span><span className="text-sm font-semibold">{deleting ? "در حال حذف..." : "حذف موارد انتخاب‌شده"}</span></button>
    </div>, document.body)}
  </div>;
}

function SortableWorksheetHeader({ label, field, sort, onSort }) {
  const active = sort.field === field;
  const direction = active ? sort.direction : "asc";
  const nextDirection = active && direction === "asc" ? "desc" : "asc";
  return <button type="button" onClick={() => onSort(field)} className="mx-auto inline-flex items-center gap-1 hover:opacity-90" title={`مرتب‌سازی ${label} از ${nextDirection === "asc" ? "کوچک به بزرگ" : "بزرگ به کوچک"}`} aria-label={`مرتب‌سازی ${label} از ${nextDirection === "asc" ? "کوچک به بزرگ" : "بزرگ به کوچک"}`} aria-pressed={active}>
    <span>{label}</span><img src={direction === "desc" ? "/images/icons/bozorgbekochik.svg" : "/images/icons/kochikbebozorg.svg"} alt="" className="w-4 h-4 invert" />
  </button>;
}
const DEFAULT_RECEIPT_TYPE_OPTIONS = [
  { value: "prepayment", label: "پیش پرداخت" },
  { value: "statement", label: "صورت وضعیت" },
  { value: "interim", label: "علی الحساب" },
  { value: "vat", label: "ارزش افزوده" },
  { value: "other", label: "سایر" },
];

function toFaDigits(s) {
  return String(s ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

function RelatedDocumentsPickerModal({ letters, loading, query, onQueryChange, selectedIds, selectedCount, onToggle, onClose, onConfirm }) {
  return createPortal(
    <div className="fixed inset-0 z-[9999]">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-3 md:p-6">
        <div className="flex max-h-[min(720px,calc(100vh-24px))] w-[min(760px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white">
          <div className="flex items-center justify-between border-b border-black/10 p-4 dark:border-white/10">
            <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black" aria-label="بستن" title="بستن">
              <img src="/images/icons/bastan.svg" alt="" className="h-5 w-5 invert dark:invert-0" />
            </button>
            <div className="flex items-center gap-2 text-sm font-semibold md:text-base"><img src="/images/icons/asnad-mortabet.svg" alt="" className="h-5 w-5 dark:invert" />اسناد مرتبط</div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <input value={query} onChange={(event) => onQueryChange(event.target.value)} className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-neutral-900 outline-none dark:border-white/15 dark:bg-white/5 dark:text-white" type="text" placeholder="جستجو با شماره / موضوع / سازمان / شماره ثبت دبیرخانه" autoFocus />
            <div className="mt-3 max-h-[46vh] overflow-auto rounded-xl border border-black/10 p-2 dark:border-white/10">
              {loading ? <div className="p-4 text-center text-sm text-neutral-500 dark:text-white/60">در حال بارگذاری نامه‌ها...</div> : letters.length ? letters.map((letter) => {
                const id = String(letterIdOf(letter));
                const checked = selectedIds.has(id);
                const no = secretariatNoOf(letter) || letterNoOf(letter) || id;
                return <button key={id} type="button" onClick={() => onToggle(id)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-right transition hover:bg-black/[0.04] dark:hover:bg-white/10"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{toFaDigits(no)}</span>{letterDateOf(letter) ? <span className="text-xs text-black/45 dark:text-white/45">{toFaDigits(letterDateOf(letter))}</span> : null}</div><div className="mt-1 truncate text-xs text-black/60 dark:text-white/60">{subjectOf(letter) || orgOf(letter) || "بدون شرح"}</div></div><div className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${checked ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black" : "border-black/15 dark:border-white/20"}`}>{checked ? <span className="text-xs">✓</span> : null}</div></button>;
              }) : <div className="p-4 text-center text-sm text-neutral-500 dark:text-white/60">موردی پیدا نشد.</div>}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-black/10 p-4 dark:border-white/10"><span className="text-xs text-neutral-500 dark:text-white/60">{toFaDigits(selectedCount)} سند انتخاب شده</span><button type="button" onClick={onConfirm} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black" title="تأیید" aria-label="تأیید"><img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" /></button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function toEnDigits(s) {
  return String(s ?? "")
    .replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
    .replace(/[٠-٩]/g, (d) => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}

function pad2(n) {
  const x = Number(n) || 0;
  return x < 10 ? `0${x}` : String(x);
}

function formatMoney(n) {
  if (n === "" || n == null) return "";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

function cleanAmountInput(value) {
  return toEnDigits(value)
    .replace(/[٬,،\s]/g, "")
    .replace(/٫/g, ".")
    .replace(/[−–—]/g, "-")
    .replace(/[^\d.-]/g, "");
}

function formatAmountInput(value) {
  const raw = cleanAmountInput(value);
  if (!raw || raw === "-" || raw === "." || raw === "-.") return raw;
  const sign = raw.startsWith("-") ? "-" : "";
  const unsigned = sign ? raw.slice(1) : raw;
  const [integer = "", decimal] = unsigned.split(".");
  const formattedInteger = integer ? new Intl.NumberFormat("en-US").format(Number(integer) || 0) : "0";
  return `${sign}${formattedInteger}${decimal !== undefined ? `.${decimal}` : ""}`;
}

function parseAmountInput(value) {
  const raw = cleanAmountInput(value);
  const number = Number.parseFloat(raw);
  return Number.isFinite(number) ? number : 0;
}

function percentOf(amount, percent) {
  return (Number(amount) || 0) * (Number(percent) || 0) / 100;
}

function pickFirst(...values) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function readVerifiedContractCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CONTRACT_VERIFIED_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((row) => row && typeof row === "object" && row.id) : [];
  } catch {
    return [];
  }
}

function mergeContractRowsById(...groups) {
  const map = new Map();
  groups.flat().forEach((row) => {
    if (row?.id) map.set(String(row.id), row);
  });
  return Array.from(map.values()).sort((a, b) => {
    const at = Date.parse(a?.updatedAt || a?.updated_at || a?.createdAt || a?.created_at || "") || 0;
    const bt = Date.parse(b?.updatedAt || b?.updated_at || b?.createdAt || b?.created_at || "") || 0;
    return bt - at;
  });
}

function isMainProjectCode(code) {
  const normalized = toEnDigits(code).trim();
  return /^\d{3}$/.test(normalized);
}

function letterIdOf(letter) {
  return pickFirst(letter?.id, letter?.letter_id, letter?.letterId);
}

function letterNoOf(letter) {
  return pickFirst(letter?.letter_no, letter?.letterNo, letter?.no, letter?.number);
}

function secretariatNoOf(letter) {
  return pickFirst(letter?.secretariat_no, letter?.secretariatNo);
}

function subjectOf(letter) {
  return pickFirst(letter?.subject, letter?.title);
}

function orgOf(letter) {
  return pickFirst(letter?.org_name, letter?.orgName, letter?.organization, letter?.company, letter?.from_name, letter?.to_name);
}

function letterDateOf(letter) {
  return pickFirst(letter?.letter_date, letter?.letterDate, letter?.date, letter?.secretariat_date, letter?.secretariatDate);
}

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (!b) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function getJalaliPartsFromDate(d) {
  try {
    const y = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric" }).format(d);
    const m = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "numeric" }).format(d);
    const day = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric" }).format(d);
    const en = (x) =>
      Number(
        String(x)
          .replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c))
          .replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)),
      ) || 0;
    return { jy: en(y), jm: en(m), jd: en(day) };
  } catch {
    return { jy: 1404, jm: 1, jd: 1 };
  }
}

function jalaliToGregorian(jy, jm, jd) {
  let jY = Number(jy);
  let jM = Number(jm);
  let jD = Number(jd);
  if (!jY || !jM || !jD) return null;

  jY += 1595;
  let days =
    -355668 +
    365 * jY +
    Math.floor(jY / 33) * 8 +
    Math.floor(((jY % 33) + 3) / 4) +
    jD +
    (jM < 7 ? (jM - 1) * 31 : (jM - 7) * 30 + 186);

  let gY = 400 * Math.floor(days / 146097);
  days %= 146097;

  if (days > 36524) {
    gY += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }

  gY += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    gY += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let gD = days + 1;
  const leap = (gY % 4 === 0 && gY % 100 !== 0) || gY % 400 === 0;
  const monthDays = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  let gM = 1;
  while (gM <= 12 && gD > monthDays[gM]) {
    gD -= monthDays[gM];
    gM++;
  }

  return { gy: gY, gm: gM, gd: gD };
}

function JalaliPopupDatePicker({ value, onChange }) {
  const wrapRef = useRef(null);
  const popupRef = useRef(null);
  const [position, setPosition] = useState(null);
  const now = useMemo(() => getJalaliPartsFromDate(new Date()), []);
  const init = useMemo(() => {
    const m = String(value || "").match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    if (m) return { jy: Number(m[1]), jm: Number(m[2]), jd: Number(m[3]) };
    return now;
  }, [value, now]);

  const [open, setOpen] = useState(false);
  const [jy, setJy] = useState(init.jy);
  const [jm, setJm] = useState(init.jm);
  const [jd, setJd] = useState(init.jd);

  useEffect(() => {
    const m = String(value || "").match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    if (!m) return;
    setJy(Number(m[1]));
    setJm(Number(m[2]));
    setJd(Number(m[3]));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target) && !popupRef.current?.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const years = useMemo(() => {
    const out = [];
    for (let y = (now.jy || 1404) - 10; y <= (now.jy || 1404) + 10; y++) out.push(y);
    return out;
  }, [now.jy]);

  const days = useMemo(() => {
    const max = jm <= 6 ? 31 : jm <= 11 ? 30 : 29;
    const out = [];
    for (let d = 1; d <= max; d++) out.push(d);
    return out;
  }, [jm]);

  useEffect(() => {
    const max = jm <= 6 ? 31 : jm <= 11 ? 30 : 29;
    if (jd > max) setJd(max);
  }, [jm, jd]);

  const preview = `${jy}/${pad2(jm)}/${pad2(jd)}`;
  const togglePopup = () => {
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const width = Math.min(400, window.innerWidth - 32);
      setPosition({ width, left: Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16)), top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 160)) });
    }
    setOpen((current) => !current);
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={togglePopup}
        className="w-full h-10 px-3 rounded-xl border text-right flex items-center justify-between gap-2 border-black/10 bg-white text-neutral-900 hover:bg-black/[0.02] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
      >
        <span className={value ? "" : "text-neutral-400 dark:text-white/50"}>{value ? toFaDigits(value) : "انتخاب تاریخ"}</span>
        <img src="/images/icons/tarikh.svg" alt="" className="h-[18px] w-[18px] dark:invert" />
      </button>

      {open && position && createPortal(
        <div ref={popupRef} dir="rtl" style={position} className="fixed z-[9999] rounded-2xl border p-3 shadow-lg border-black/10 bg-white text-neutral-900 dark:border-white/10 dark:bg-neutral-900 dark:text-white">
          <div className="grid grid-cols-3 gap-2">
            <select value={jy} onChange={(e) => setJy(Number(e.target.value))} className="h-10 rounded-xl border px-2 text-sm bg-white border-black/10 dark:bg-white/5 dark:border-white/15">
              {years.map((y) => (
                <option key={y} value={y}>{toFaDigits(y)}</option>
              ))}
            </select>
            <select value={jm} onChange={(e) => setJm(Number(e.target.value))} className="h-10 rounded-xl border px-2 text-sm bg-white border-black/10 dark:bg-white/5 dark:border-white/15">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>{toFaDigits(m)}</option>
              ))}
            </select>
            <select value={jd} onChange={(e) => setJd(Number(e.target.value))} className="h-10 rounded-xl border px-2 text-sm bg-white border-black/10 dark:bg-white/5 dark:border-white/15">
              {days.map((d) => (
                <option key={d} value={d}>{toFaDigits(d)}</option>
              ))}
            </select>
          </div>
          <div className="mt-2 text-xs text-neutral-500 dark:text-white/60">پیش نمایش: <span className="font-semibold">{toFaDigits(preview)}</span></div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-9 px-4 rounded-xl border text-sm border-black/15 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10">بستن</button>
            <button type="button" onClick={() => { onChange(preview); setOpen(false); }} className="h-9 px-4 rounded-xl text-sm bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90">تایید</button>
          </div>
        </div>
      , document.body)}
    </div>
  );
}

function AmountInputWithMeta({
  value,
  onChange,
  metaLabel,
  leadingControl = null,
  readOnly = false,
  placeholder = "0",
  className = "",
}) {
  return (
    <div
      dir="ltr"
      className={`mt-1 flex h-10 w-full items-center gap-2 rounded-xl border px-3 text-neutral-900 outline-none ${
        readOnly
          ? "border-black/10 bg-black/5 dark:border-white/15 dark:bg-white/10 dark:text-white"
          : "border-black/10 bg-white dark:border-white/15 dark:bg-white/5 dark:text-white"
      } ${className}`}
    >
      {leadingControl}
      <input
        value={value}
        onChange={onChange}
        readOnly={readOnly}
        className="min-w-0 flex-1 bg-transparent text-left outline-none"
        type="text"
        inputMode="decimal"
        placeholder={placeholder}
      />
      {metaLabel ? (
        <span
          dir="rtl"
          className="max-w-[52%] shrink-0 truncate rounded-lg bg-black/[0.06] px-2 py-1 text-[11px] font-semibold text-neutral-600 dark:bg-white/10 dark:text-white/70"
          title={metaLabel}
        >
          {metaLabel}
        </span>
      ) : null}
    </div>
  );
}

export default function FinancialWorksheetPage() {
  const { can } = useFeatureAccess("کاربرگ مالی");
  const canModify = can("افزودن");
  useFeatureVisibility("کاربرگ مالی", { "صورت وضعیت‌ها": "صورت وضعیت", "دریافتی‌ها": "دریافتی" });
  const { user } = useAuth();
  const API_BASE = (window.API_URL || "/api").replace(/\/+$/, "");

  const api = useCallback(
    async (path, opt = {}) => {
      const res = await fetch(API_BASE + path, {
        credentials: "include",
        cache: "no-store",
        ...opt,
        headers: { "Content-Type": "application/json", ...(opt.headers || {}) },
      });
      const txt = await res.text();
      let data = {};
      try {
        data = txt ? JSON.parse(txt) : {};
      } catch {
        if (res.ok) throw new Error("bad_json_response");
      }
      if (!res.ok) {
        const error = new Error(data?.error || data?.message || ([502, 503, 504].includes(res.status) ? `سرور هنگام ثبت پاسخ نداد (${res.status}). لطفاً دوباره تلاش کنید.` : `خطای سرور (${res.status})`));
        error.status = res.status;
        throw error;
      }
      return data;
    },
    [API_BASE],
  );

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [contractRows, setContractRows] = useState([]);
  const [contractId, setContractId] = useState("");
  const [contractKind, setContractKind] = useState("main");
  const [exportingReportExcel, setExportingReportExcel] = useState(false);

  const [tab, setTab] = useState("statement");
  const [formBasis, setFormBasis] = useState("");
  const [projectFilterId, setProjectFilterId] = useState("");
  const [projectFilterQuery, setProjectFilterQuery] = useState("");
  const [projectFilterOpen, setProjectFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterLevel, setFilterLevel] = useState("");
  const [filterBasis, setFilterBasis] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMode, setReportMode] = useState("project");
  const [reportProject, setReportProject] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [reportProjectListOpen, setReportProjectListOpen] = useState(false);
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportLevels, setReportLevels] = useState([]);
  const [reportTypes, setReportTypes] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingRowId, setEditingRowId] = useState("");

  const [statementNo, setStatementNo] = useState("");
  const [jalaliDate, setJalaliDate] = useState("");
  const [description, setDescription] = useState("");
  const [statementNotes, setStatementNotes] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [prepaymentDepreciation, setPrepaymentDepreciation] = useState("");
  const [insuranceDeposit, setInsuranceDeposit] = useState("");
  const [performanceDeposit, setPerformanceDeposit] = useState("");
  const [otherDebts, setOtherDebts] = useState([{ id: Date.now(), amount: "", description: "" }]);
  const [vatStatus, setVatStatus] = useState("none");
  const [vatPercent, setVatPercent] = useState("");

  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [filesUploading, setFilesUploading] = useState(false);
  const [relatedDocumentsOpen, setRelatedDocumentsOpen] = useState(false);
  const [uploadDraftFiles, setUploadDraftFiles] = useState([]);
  const [letters, setLetters] = useState([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const lettersLoadedRef = useRef(false);
  const [uploadLetterQuery, setUploadLetterQuery] = useState("");
  const [relatedLetterIds, setRelatedLetterIds] = useState([]);
  const [uploadDraftLetterIds, setUploadDraftLetterIds] = useState([]);
  const uploadInputRef = useRef(null);

  const [currencyItems, setCurrencyItems] = useState([]);
  const [currencySourceItems, setCurrencySourceItems] = useState([]);
  const [receiptBasisItems, setReceiptBasisItems] = useState([]);
  const [currencyId, setCurrencyId] = useState("");
  const [currencySourceId, setCurrencySourceId] = useState("");
  const [receiptTypeRows, setReceiptTypeRows] = useState([{ id: Date.now() + Math.random(), type: "", number: "", otherDescription: "" }]);
  const [receiptJalaliDate, setReceiptJalaliDate] = useState("");
  const [receiptReceivedAmount, setReceiptReceivedAmount] = useState("");
  const [receiptVatAmount, setReceiptVatAmount] = useState("");
  const [receiptVatCurrencyId, setReceiptVatCurrencyId] = useState("");
  const [receiptCurrencyId, setReceiptCurrencyId] = useState("");
  const [receiptCurrencySourceId, setReceiptCurrencySourceId] = useState("");
  const [receiptDescription, setReceiptDescription] = useState("");

  const [worksheetRows, setWorksheetRows] = useState([]);
  const [detailRow, setDetailRow] = useState(null);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [unavailableWorksheetKinds, setUnavailableWorksheetKinds] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [unreadIds, setUnreadIds] = useState(() => new Set());
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(0);
  const [rowSort, setRowSort] = useState({ field: "number", direction: "desc" });

  useEffect(() => {
    let stop = false;
    (async () => {
      setErr("");
      setProjectsLoading(true);
      try {
        const [pResp, tResp, sResp, cResp, subContractsResp, receiptBasisResp] = await Promise.all([
          api("/projects").catch(() => ({ items: [] })),
          api("/base/currencies/types").catch(() => ({ items: [] })),
          api("/base/currencies/sources").catch(() => ({ items: [] })),
          api("/contracts").catch(() => ({ items: [] })),
          // قراردادهای فرعی در برخی نسخه‌های API فقط با این فیلتر بازگردانده می‌شوند.
          api("/contracts?documentType=sub").catch(() => ({ items: [] })),
          api("/base/financial-options?category=worksheet-receipt").catch(() => ({ items: [] })),
        ]);

        if (stop) return;

        const pList = pResp?.projects || pResp?.items || pResp?.data || [];
        setProjects(Array.isArray(pList) ? pList : []);

        const tList = tResp?.items || tResp?.data || tResp?.types || [];
        const sList = sResp?.items || sResp?.data || sResp?.sources || [];
        const receiptBasisList = receiptBasisResp?.items || receiptBasisResp?.data || [];
        const cList = cResp?.items || cResp?.data || cResp?.contracts || [];
        const subContracts = subContractsResp?.items || subContractsResp?.data || subContractsResp?.contracts || [];
        const baseContracts = mergeContractRowsById(
          Array.isArray(cList) ? cList : [],
          Array.isArray(subContracts) ? subContracts : [],
        );
        const knownContractIds = new Set(baseContracts.map((row) => String(row?.id || "")).filter(Boolean));
        const cachedContracts = readVerifiedContractCache()
          .filter((row) => row?.id && !knownContractIds.has(String(row.id)))
          .slice(0, 40);
        const verifiedCachedContracts = (
          await Promise.all(
            cachedContracts.map((row) =>
              api(`/contracts?id=${encodeURIComponent(row.id)}`)
                .then((payload) => payload?.item || row)
                .catch(() => null),
            ),
          )
        ).filter((row) => row?.id);
        if (stop) return;

        setCurrencyItems(Array.isArray(tList) ? tList : []);
        setCurrencySourceItems(Array.isArray(sList) ? sList : []);
        setReceiptBasisItems(Array.isArray(receiptBasisList) ? receiptBasisList : []);
        setContractRows(mergeContractRowsById(baseContracts, verifiedCachedContracts));
      } catch (e) {
        if (!stop) setErr(e.message || "خطا در بارگذاری اطلاعات");
      } finally {
        if (!stop) setProjectsLoading(false);
      }
    })();
    return () => {
      stop = true;
    };
  }, [api]);

  const activeProjects = useMemo(() => {
    const list = Array.isArray(projects) ? projects : [];
    return list
      .filter((p) => p?.isActive !== false && p?.is_active !== false)
      .filter((p) => isMainProjectCode(p?.code ?? ""))
      .slice()
      .sort((a, b) =>
        String(a?.code || "").localeCompare(String(b?.code || ""), "fa", {
          numeric: true,
          sensitivity: "base",
        }),
      );
  }, [projects]);

  const worksheetProjects = useMemo(() => {
    const list = Array.isArray(projects) ? projects : [];
    return list.filter((project) => isMainProjectCode(project?.code ?? "")).slice().sort((a, b) =>
      String(a?.code || a?.name || "").localeCompare(String(b?.code || b?.name || ""), "fa", {
        numeric: true,
        sensitivity: "base",
      }),
    );
  }, [projects]);

  const visibleWorksheetProjects = useMemo(() => {
    const query = toEnDigits(projectFilterQuery).trim().toLowerCase();
    if (!query) return worksheetProjects;
    return worksheetProjects.filter((project) =>
      toEnDigits(`${project?.code || ""} ${project?.name || project?.title || ""}`).toLowerCase().includes(query),
    );
  }, [projectFilterQuery, worksheetProjects]);

  const selectedWorksheetProject = useMemo(
    () => worksheetProjects.find((project) => String(project?.id) === String(projectFilterId)) || null,
    [projectFilterId, worksheetProjects],
  );

  const selectedProject = useMemo(
    () => activeProjects.find((project) => String(project?.id) === String(projectId)) || null,
    [activeProjects, projectId],
  );
  const detailProject = detailRow ? projects.find((project) => String(project?.id) === String(detailRow.raw?.project_id ?? detailRow.raw?.projectId ?? projectId)) || null : null;

  const contractById = useMemo(() => {
    const map = new Map();
    (Array.isArray(contractRows) ? contractRows : []).forEach((row) => {
      if (row?.id) map.set(String(row.id), row);
    });
    return map;
  }, [contractRows]);

  const documentTypeForContract = useCallback((row) => {
    if (!row) return "main";
    const rawType = String(row.documentType ?? row.document_type ?? "main");
    const parentId = String(row.parentContractId ?? row.parent_contract_id ?? "").trim();
    const subNo = String(row.subContractNo ?? row.sub_contract_no ?? "").trim();
    if (parentId && subNo) return "sub";
    if (rawType === "main" && parentId) return subNo ? "sub" : "appendix";
    return rawType;
  }, []);

  const contractNoForRow = useCallback(
    (row) => {
      if (!row) return "";
      const documentType = documentTypeForContract(row);
      if (documentType === "main") return String(row.contractNo || row.contract_no || "").trim();
      const parent = contractById.get(String(row.parentContractId || row.parent_contract_id || ""));
      if (documentType === "sub") {
        return String(row.subContractNo || row.sub_contract_no || row.contractNo || row.contract_no || parent?.contractNo || parent?.contract_no || "").trim();
      }
      return String(parent?.contractNo || parent?.contract_no || row.contractNo || row.contract_no || "").trim();
    },
    [contractById, documentTypeForContract],
  );

  const documentTypeLabel = (type) => {
    if (type === "sub") return "فرعی";
    if (type === "appendix") return "الحاقیه";
    return "اصلی";
  };

  const projectContractOptions = useMemo(() => {
    const list = Array.isArray(contractRows) ? contractRows : [];
    return list
      .filter((row) => {
        const selectedProjectId = String(projectId || "");
        const ownProjectId = String(row?.projectId ?? row?.project_id ?? "");
        const parent = contractById.get(String(row?.parentContractId || row?.parent_contract_id || ""));
        const parentProjectId = String(parent?.projectId ?? parent?.project_id ?? "");
        return ownProjectId === selectedProjectId || parentProjectId === selectedProjectId;
      })
      .filter((row) => ["main", "sub"].includes(documentTypeForContract(row)))
      .map((row) => {
        const parent = contractById.get(String(row?.parentContractId || row?.parent_contract_id || ""));
        const documentType = documentTypeForContract(row);
        return {
          row,
          id: String(row?.id || ""),
          no: contractNoForRow(row),
          parentNo: contractNoForRow(parent),
          subject: String(row?.general?.contractSubject || parent?.general?.contractSubject || ""),
          typeLabel: documentTypeLabel(documentType),
          documentType,
        };
      })
      .filter((item) => item.id && item.no)
      .sort((a, b) => {
        const typeOrder = { main: 0, sub: 1 };
        const typeCompare = (typeOrder[a.documentType] ?? 9) - (typeOrder[b.documentType] ?? 9);
        if (typeCompare) return typeCompare;
        const noCompare = a.no.localeCompare(b.no, "fa", { numeric: true });
        if (noCompare) return noCompare;
        return a.typeLabel.localeCompare(b.typeLabel, "fa");
      });
  }, [contractById, contractNoForRow, contractRows, documentTypeForContract, projectId]);

  const visibleProjectContractOptions = useMemo(
    () => projectContractOptions.filter((item) => item.documentType === contractKind),
    [contractKind, projectContractOptions],
  );

  useEffect(() => {
    if (!contractId) return;
    if (!projectContractOptions.some((item) => item.id === String(contractId))) setContractId("");
  }, [contractId, projectContractOptions]);

  useEffect(() => {
    if (contractKind !== "main" || !selectedProject || toEnDigits(selectedProject?.code).trim() === "100") return;
    const mainContracts = projectContractOptions.filter((item) => item.documentType === "main");
    if (mainContracts.length === 1) setContractId(mainContracts[0].id);
  }, [contractKind, projectContractOptions, selectedProject]);

  const normalizeRows = useCallback((items) => {
    const list = Array.isArray(items) ? items : [];
    return list.map((r, i) => ({
      id: String(r?.id ?? r?.worksheet_id ?? r?.record_id ?? `tmp_${i}`),
      contractId: String(r?.contract_id ?? r?.contractId ?? ""),
      number: String(r?.statement_no ?? r?.statementNo ?? r?.receipt_no ?? r?.receiptNo ?? r?.no ?? ""),
      date: String(r?.jalali_date ?? r?.date_jalali ?? r?.date ?? ""),
      grossAmount: Number(r?.gross_amount ?? r?.grossAmount ?? r?.gross ?? 0) || 0,
      vatAmount: Number(r?.vat_amount ?? r?.vatAmount ?? 0) || 0,
      receiptAmount: Number(r?.received_amount ?? r?.receivedAmount ?? r?.receipt_amount ?? r?.receiptAmount ?? r?.amount ?? r?.gross_amount ?? r?.grossAmount ?? 0) || 0,
      receiptForeignAmount: Number(
        r?.received_amount_foreign ??
          r?.receivedAmountForeign ??
          r?.receipt_amount_foreign ??
          r?.receiptAmountForeign ??
          r?.amount_foreign ??
          r?.amountForeign ??
          0,
      ) || 0,
      currencyId: String(r?.currency_id ?? r?.currencyId ?? r?.currency_type_id ?? r?.currencyTypeId ?? ""),
      currencySourceId: String(r?.currency_source_id ?? r?.currencySourceId ?? ""),
      description: String(r?.description ?? r?.desc ?? r?.notes ?? r?.note ?? ""),
      rialDescription: String(r?.rial_description ?? r?.rialDescription ?? r?.description_rial ?? ""),
      receiptType: String(r?.receipt_type ?? r?.receiptType ?? ""),
      receiptTypeOtherDescription: String(r?.receipt_type_other_description ?? r?.receiptTypeOtherDescription ?? r?.other_type_description ?? ""),
      currencySourceLabel: String(
        r?.currency_source_label ??
          r?.currencySourceLabel ??
          r?.currency_source_name ??
          r?.currencySourceName ??
          r?.currency_source ??
          r?.currencySource ??
          "",
      ),
      raw: r,
    }));
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      setRowsLoading(true);
      try {
        const results = await Promise.allSettled(["statement", "receipts"].map((kind) => api(`/financial-worksheet?all=1&kind=${kind}`)));
        if (dead) return;
        setUnavailableWorksheetKinds(["statement", "receipts"].filter((_, index) => results[index].status === "rejected"));
        const successful = results.filter((result) => result.status === "fulfilled");
        if (!successful.length) throw new Error("خطا در بارگذاری اطلاعات کاربرگ مالی");
        const rows = successful.flatMap(({ value }) => value?.items || value?.data || value?.rows || []);
        rows.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
        setWorksheetRows(normalizeRows(rows));
      } catch {
        if (!dead) { setWorksheetRows([]); setErr("خطا در بارگذاری اطلاعات کاربرگ مالی"); }
      } finally {
        if (!dead) setRowsLoading(false);
      }
    })();
    return () => {
      dead = true;
    };
  }, [api, formOpen, normalizeRows]);

  const filteredRows = worksheetRows.filter((row) => {
    const contract = contractById.get(String(row.contractId));
    const rowProjectId = String(row.raw?.project_id ?? row.raw?.projectId ?? contract?.projectId ?? contract?.project_id ?? "");
    if (projectFilterId && rowProjectId !== String(projectFilterId)) return false;
    const kind = documentTypeForContract(contract);
    if (filterLevel && kind !== filterLevel) return false;
    const basis = row.raw?.kind === "receipts" ? (kind === "sub" ? "payments" : "receipts") : "statement";
    if (filterBasis && basis !== filterBasis) return false;
    const date = toEnDigits(row.date || "").replace(/\D/g, "");
    const from = toEnDigits(filterFromDate).replace(/\D/g, "");
    const to = toEnDigits(filterToDate).replace(/\D/g, "");
    if ((from && (!date || date < from)) || (to && (!date || date > to))) return false;
    const query = toEnDigits(filterQuery).trim().toLowerCase();
    const rowProject = projects.find((project) => String(project.id) === String(row.raw?.project_id ?? row.raw?.projectId));
    return !query || toEnDigits(JSON.stringify([row.raw, contract, rowProject])).toLowerCase().includes(query);
  });
  const worksheetTotals = useMemo(() => {
    return filteredRows.reduce(
      (acc, row) => {
        acc.gross += Number(row.grossAmount || 0);
        acc.vat += Number(row.vatAmount || 0);
        acc.receipt += Number(row.receiptAmount || 0);
        acc.receiptForeign += Number(row.receiptForeignAmount || 0);
        return acc;
      },
      { gross: 0, vat: 0, receipt: 0, receiptForeign: 0 },
    );
  }, [filteredRows]);
  const sumGross = worksheetTotals.gross;
  const sumVat = worksheetTotals.vat;
  const sumReceiptAmount = worksheetTotals.receipt;
  const sumReceiptForeignAmount = worksheetTotals.receiptForeign;
  const totalRows = filteredRows.length;
  const rowNumberById = useMemo(() => new Map(worksheetRows.map((row, index) => [String(row.id), worksheetRows.length - index])), [worksheetRows]);
  const sortedRows = useMemo(() => [...filteredRows].sort((a, b) => {
    const ordinalDifference = (rowNumberById.get(String(a.id)) || 0) - (rowNumberById.get(String(b.id)) || 0);
    if (rowSort.field === "number") return rowSort.direction === "asc" ? ordinalDifference : -ordinalDifference;
    if (rowSort.field === "project") {
      const aProject = projects.find((project) => String(project.id) === String(a.raw?.project_id ?? a.raw?.projectId));
      const bProject = projects.find((project) => String(project.id) === String(b.raw?.project_id ?? b.raw?.projectId));
      if (!aProject || !bProject) return aProject ? -1 : bProject ? 1 : -ordinalDifference;
      const comparison = toEnDigits(aProject.code || aProject.name || "").localeCompare(toEnDigits(bProject.code || bProject.name || ""), "fa", { numeric: true, sensitivity: "base" });
      return (rowSort.direction === "asc" ? comparison : -comparison) || -ordinalDifference;
    }
    const aDate = toEnDigits(a.date || "").replace(/\D/g, "");
    const bDate = toEnDigits(b.date || "").replace(/\D/g, "");
    if (!aDate || !bDate) return aDate ? -1 : bDate ? 1 : -ordinalDifference;
    const dateDifference = aDate.localeCompare(bDate, "en", { numeric: true });
    return (rowSort.direction === "asc" ? dateDifference : -dateDifference) || -ordinalDifference;
  }), [filteredRows, projects, rowNumberById, rowSort]);
  const changeRowSort = (field) => {
    setRowSort((current) => ({ field, direction: current.field === field && current.direction === "asc" ? "desc" : "asc" }));
    setPage(0);
  };
  const pageCount = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const safePage = Math.min(page, pageCount - 1);
  const startIndex = safePage * rowsPerPage;
  const endIndex = Math.min(totalRows, startIndex + rowsPerPage);
  const pageRows = sortedRows.slice(startIndex, endIndex);
  const visibleIds = pageRows.map((row) => String(row.id));
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id)) && !allVisibleSelected;
  const selectAllRef = useRef(null);
  const readStatusKey = user?.id ? `financial_worksheet_unread:u${user.id}` : "";

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  useEffect(() => {
    if (!readStatusKey) { setUnreadIds(new Set()); return; }
    try { setUnreadIds(new Set(JSON.parse(localStorage.getItem(readStatusKey) || "[]").map(String))); }
    catch { setUnreadIds(new Set()); }
  }, [readStatusKey]);

  const updateUnreadIds = (update) => setUnreadIds((current) => {
    const next = update(new Set(current));
    if (readStatusKey) {
      try { localStorage.setItem(readStatusKey, JSON.stringify([...next])); } catch {}
    }
    return next;
  });

  const toggleSelected = (id) => setSelectedIds((current) => {
    const next = new Set(current);
    const key = String(id);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const openRowDetails = (row) => {
    setDetailRow(row);
    updateUnreadIds((next) => { next.delete(String(row.id)); return next; });
    if (Array.isArray(row?.raw?.related_letter_ids) && row.raw.related_letter_ids.length) void loadLettersForUpload().catch(() => {});
  };

  const toggleSelectAll = () => setSelectedIds((current) => {
    const next = new Set(current);
    visibleIds.forEach((id) => { if (allVisibleSelected) next.delete(id); else next.add(id); });
    return next;
  });


  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  useEffect(() => {
    setPage(0);
    setSelectedIds(new Set());
    setDetailRow(null);
  }, [contractId, projectId, tab]);

  const selectedContract = useMemo(() => contractById.get(String(contractId || "")) || null, [contractById, contractId]);
  const selectedContractFinancial = selectedContract?.financial && typeof selectedContract.financial === "object" ? selectedContract.financial : {};
  const selectedContractDocumentType = documentTypeForContract(selectedContract);
  const isSelectedSubContract = contractKind === "sub" || selectedContractDocumentType === "sub";
  const grossAmountNumber = useMemo(() => parseAmountInput(grossAmount), [grossAmount]);
  const prepaymentDepreciationNumber = useMemo(() => parseAmountInput(prepaymentDepreciation), [prepaymentDepreciation]);
  const otherDeductionsNumber = useMemo(
    () => (otherDebts || []).reduce((sum, row) => sum + parseAmountInput(row?.amount), 0),
    [otherDebts],
  );
  const insuranceDepositPercent = selectedContractFinancial?.capitalDeposit === "has" ? parseAmountInput(selectedContractFinancial?.capitalDepositAmount) : 0;
  const performanceDepositPercent = selectedContractFinancial?.performanceBond === "has" ? parseAmountInput(selectedContractFinancial?.performanceBondAmount) : 0;
  const insuranceDepositNumber = useMemo(
    () => percentOf(grossAmountNumber, insuranceDepositPercent),
    [grossAmountNumber, insuranceDepositPercent],
  );
  const performanceDepositNumber = useMemo(
    () => percentOf(grossAmountNumber, performanceDepositPercent),
    [grossAmountNumber, performanceDepositPercent],
  );
  const netWithoutVatNumber = useMemo(
    () => grossAmountNumber - prepaymentDepreciationNumber - insuranceDepositNumber - performanceDepositNumber - otherDeductionsNumber,
    [grossAmountNumber, insuranceDepositNumber, otherDeductionsNumber, performanceDepositNumber, prepaymentDepreciationNumber],
  );
  const vatPercentNumber = vatStatus === "has" ? parseAmountInput(vatPercent) : 0;
  const vatAmountNumber = useMemo(() => percentOf(grossAmountNumber, vatPercentNumber), [grossAmountNumber, vatPercentNumber]);
  const netWithVatNumber = useMemo(() => netWithoutVatNumber + vatAmountNumber, [netWithoutVatNumber, vatAmountNumber]);
  const formatComputedAmount = (value) => formatAmountInput(String(Math.round((Number(value) || 0) * 100) / 100));

  const gregorianDate = useMemo(() => {
    const m = String(jalaliDate || "").match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    if (!m) return "";
    const g = jalaliToGregorian(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!g) return "";
    return `${g.gy}/${pad2(g.gm)}/${pad2(g.gd)}`;
  }, [jalaliDate]);

  const projectLabel = (p) => {
    const code = String(p?.code || "").trim();
    const name = String(p?.name || p?.title || "").trim();
    return `${code ? `${toFaDigits(code)} - ` : ""}${name || "—"}`;
  };

  const readItemId = (it) => String(it?.id ?? it?.code ?? it?.value ?? it?.key ?? "");
  const readItemLabel = (it) => String(it?.label ?? it?.title ?? it?.name ?? it?.code ?? "").trim();
  const isRialCurrencyItem = (it) => {
    const value = `${readItemId(it)} ${readItemLabel(it)}`.toLowerCase();
    return value.includes("ریال") || value.includes("irr") || value.includes("rial");
  };
  const currencyById = useMemo(() => {
    const map = new Map();
    (currencyItems || []).forEach((item) => {
      const id = readItemId(item);
      if (id) map.set(id, item);
    });
    return map;
  }, [currencyItems]);
  const currencySourceById = useMemo(() => {
    const map = new Map();
    (currencySourceItems || []).forEach((item) => {
      const id = readItemId(item);
      if (id) map.set(id, item);
    });
    return map;
  }, [currencySourceItems]);
  const selectedCurrencyLabel = useMemo(
    () => readItemLabel(currencyById.get(String(currencyId))),
    [currencyById, currencyId],
  );
  const selectedCurrencySourceLabel = useMemo(
    () => readItemLabel(currencySourceById.get(String(currencySourceId))),
    [currencySourceById, currencySourceId],
  );
  const selectedCurrencyMetaLabel = useMemo(() => {
    const parts = [selectedCurrencyLabel, selectedCurrencySourceLabel].filter(Boolean);
    return parts.length ? parts.join(" / ") : "";
  }, [selectedCurrencyLabel, selectedCurrencySourceLabel]);
  const receiptTypeOptions = useMemo(() => {
    const configured = (receiptBasisItems || [])
      .map((item) => String(item?.title || "").trim())
      .filter(Boolean)
      .map((title) => ({ value: title, label: title }));
    return configured.length ? configured : DEFAULT_RECEIPT_TYPE_OPTIONS;
  }, [receiptBasisItems]);
  const receiptTypeLabel = (value) => receiptTypeOptions.find((item) => item.value === value)?.label || DEFAULT_RECEIPT_TYPE_OPTIONS.find((item) => item.value === value)?.label || "—";
  const isStatementReceiptType = (value) => String(value) === "statement" || receiptTypeLabel(value) === "صورت وضعیت";
  const isOtherReceiptType = (value) => String(value) === "other" || receiptTypeLabel(value) === "سایر";
  const receiptBasisLabel = (row) => {
    const types = Array.isArray(row.raw?.receipt_types) && row.raw.receipt_types.length
      ? row.raw.receipt_types
      : [{ type: row.receiptType, otherDescription: row.receiptTypeOtherDescription }];
    return types.map((item) => {
      const type = String(item?.type || "").trim();
      if (!type) return "";
      if (isOtherReceiptType(type)) return String(item?.otherDescription ?? item?.other_description ?? row.receiptTypeOtherDescription ?? "").trim() || "سایر";
      const label = receiptTypeLabel(type);
      return label === "—" ? type : label;
    }).filter(Boolean).join("، ") || "—";
  };

  const addReceiptTypeRow = () =>
    setReceiptTypeRows((prev) => [...(Array.isArray(prev) ? prev : []), { id: Date.now() + Math.random(), type: "", number: "", otherDescription: "" }]);
  const removeReceiptTypeRow = (id) => setReceiptTypeRows((prev) => prev.filter((r) => r.id !== id));
  const updateReceiptTypeRow = (id, patch) =>
    setReceiptTypeRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const receiptGregorianDate = useMemo(() => {
    const m = String(receiptJalaliDate || "").match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    if (!m) return "";
    const g = jalaliToGregorian(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!g) return "";
    return `${g.gy}/${pad2(g.gm)}/${pad2(g.gd)}`;
  }, [receiptJalaliDate]);

  const selectedReceiptCurrency = useMemo(
    () => currencyById.get(String(receiptCurrencyId)),
    [currencyById, receiptCurrencyId],
  );
  const selectedReceiptCurrencyLabel = useMemo(
    () => readItemLabel(selectedReceiptCurrency),
    [selectedReceiptCurrency],
  );
  const selectedReceiptCurrencySourceLabel = useMemo(
    () => readItemLabel(currencySourceById.get(String(receiptCurrencySourceId))),
    [currencySourceById, receiptCurrencySourceId],
  );
  const isRialCurrency = useMemo(() => {
    if (!receiptCurrencyId) return true;
    const id = readItemId(selectedReceiptCurrency).toLowerCase();
    const label = readItemLabel(selectedReceiptCurrency).toLowerCase();
    return label.includes("ریال") || label.includes("irr") || label.includes("rial") || id.includes("irr") || id.includes("rial");
  }, [selectedReceiptCurrency, receiptCurrencyId]);
  const receiptReceivedAmountNumber = useMemo(() => parseAmountInput(receiptReceivedAmount), [receiptReceivedAmount]);
  const addOtherDebtRow = () =>
    setOtherDebts((prev) => [...prev, { id: Date.now() + Math.random(), amount: "", description: "" }]);
  const removeOtherDebtRow = (id) => setOtherDebts((prev) => prev.filter((r) => r.id !== id));
  const updateOtherDebtRow = (id, patch) =>
    setOtherDebts((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const loadLettersForUpload = useCallback(async () => {
    if (lettersLoadedRef.current || lettersLoading) return;
    setLettersLoading(true);
    try {
      const lResp = await api("/letters");
      const lList = lResp?.items || lResp?.data || lResp?.letters || [];
      setLetters(
        (Array.isArray(lList) ? lList : [])
          .filter((letter) => letter && typeof letter === "object" && letterIdOf(letter))
          .sort((a, b) => String(letterIdOf(b)).localeCompare(String(letterIdOf(a)), "fa", { numeric: true })),
      );
      lettersLoadedRef.current = true;
    } finally {
      setLettersLoading(false);
    }
  }, [api, lettersLoading]);

  const openUploadModal = () => {
    setUploadOpen(true);
  };
  const uploadWorksheetFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    setFilesUploading(true);
    setErr("");
    try {
      const uploaded = [];
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch(`${API_BASE}/financial-worksheet/upload`, {
          method: "POST",
          credentials: "include",
          body,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error || "upload_failed");
        uploaded.push(...(Array.isArray(data?.items) ? data.items : data?.file ? [data.file] : []));
      }
      if (uploaded.length) setUploadedFiles((previous) => [...(Array.isArray(previous) ? previous : []), ...uploaded]);
    } catch (error) {
      setErr(error?.message || "خطا در بارگذاری فایل");
    } finally {
      setFilesUploading(false);
    }
  };
  const openRelatedDocumentsModal = () => {
    setUploadDraftLetterIds(Array.isArray(relatedLetterIds) ? relatedLetterIds : []);
    setUploadLetterQuery("");
    setRelatedDocumentsOpen(true);
    void loadLettersForUpload();
  };
  const addFilesToDraft = (fileList) => {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (!incoming.length) return;
    setUploadDraftFiles((prev) => [...(Array.isArray(prev) ? prev : []), ...incoming]);
  };
  const filteredUploadLetters = useMemo(() => {
    const q = toEnDigits(uploadLetterQuery).trim().toLowerCase();
    const list = Array.isArray(letters) ? letters : [];
    if (!q) return list.slice(0, 80);
    return list.filter((letter) => {
      const haystack = [letterNoOf(letter), secretariatNoOf(letter), subjectOf(letter), orgOf(letter), letterDateOf(letter)]
        .map((item) => toEnDigits(item).toLowerCase())
        .join(" ");
      return haystack.includes(q);
    });
  }, [letters, uploadLetterQuery]);
  const letterById = useMemo(() => {
    const map = new Map();
    (letters || []).forEach((letter) => {
      const id = String(letterIdOf(letter) || "");
      if (id) map.set(id, letter);
    });
    return map;
  }, [letters]);
  const selectedRelatedLetters = useMemo(() => {
    return (relatedLetterIds || [])
      .map((id) => letterById.get(String(id)))
      .filter(Boolean);
  }, [letterById, relatedLetterIds]);
  const uploadDraftLetterIdSet = useMemo(() => new Set((uploadDraftLetterIds || []).map(String)), [uploadDraftLetterIds]);
  const toggleUploadDraftLetter = (id) => {
    setUploadDraftLetterIds((prev) => {
      const list = Array.isArray(prev) ? prev.map(String) : [];
      return list.includes(String(id)) ? list.filter((item) => item !== String(id)) : [...list, String(id)];
    });
  };

  const worksheetTabs = useMemo(
    () => [
      { id: "statement", label: isSelectedSubContract ? "صورت وضعیت‌ها / صورت حساب‌ها" : "صورت وضعیت‌ها" },
      { id: "receipts", label: isSelectedSubContract ? "پرداختی‌ها" : "دریافتی‌ها" },
    ],
    [isSelectedSubContract],
  );
  const receiptUi = useMemo(
    () =>
      isSelectedSubContract
        ? {
            noun: "پرداختی",
            basis: "بابت پرداختی",
            basisSelect: "انتخاب بابت پرداختی",
            basisOther: "بابت پرداختی را وارد کنید...",
            date: "تاریخ پرداخت",
            amount: "مبلغ خالص پرداخت شده",
            foreignAmount: "مبلغ خالص پرداخت شده ارزی",
          }
        : {
            noun: "دریافتی",
            basis: "بابت دریافتی",
            basisSelect: "انتخاب بابت دریافتی",
            basisOther: "بابت دریافتی را وارد کنید...",
            date: "تاریخ دریافت",
            amount: "مبلغ خالص دریافت شده",
            foreignAmount: "مبلغ خالص دریافت شده ارزی",
          },
    [isSelectedSubContract],
  );
  const worksheetExportData = (exportRows = sortedRows) => {
    const headers = ["ردیف", "پروژه", "سطح / بابت", "موضوع قرارداد", "شماره / تاریخ", "مبلغ", "VAT"];
    const rows = exportRows.map((row) => {
      const contract = contractById.get(String(row.contractId));
      const parent = contractById.get(String(contract?.parentContractId || contract?.parent_contract_id || ""));
      const project = projects.find((item) => String(item.id) === String(row.raw?.project_id ?? row.raw?.projectId));
      const level = documentTypeForContract(contract);
      const receipt = row.raw?.kind === "receipts";
      const currency = row.raw?.currency_label || readItemLabel(currencyById.get(String(row.currencyId))) || "ریال";
      const source = row.currencySourceLabel || readItemLabel(currencySourceById.get(String(row.currencySourceId)));
      const vatCurrency = receipt ? (row.raw?.vat_currency_label || readItemLabel(currencyById.get(String(row.raw?.vat_currency_id))) || "ریال") : currency;
      const vatSource = receipt ? (row.raw?.vat_currency_source_label || readItemLabel(currencySourceById.get(String(row.raw?.vat_currency_source_id)))) : source;
      const lines = (...values) => values.filter((value) => value !== "" && value != null).join("\n");
      return [rowNumberById.get(String(row.id)), project ? projectLabel(project) : "—", lines(contract ? documentTypeLabel(level) : "—", receipt ? (level === "sub" ? "پرداختی" : "دریافتی") : "صورت وضعیت"), lines(contract?.general?.contractSubject || parent?.general?.contractSubject || row.raw?.contract_subject || "—", row.raw?.contract_no || contractNoForRow(contract)), lines(row.number || "—", row.date || "—"), lines(formatMoney(receipt ? row.receiptAmount : row.grossAmount), [currency, source].filter(Boolean).join(" - ")), row.raw?.vat_amount == null ? "—" : lines(formatMoney(row.vatAmount), [vatCurrency, vatSource].filter(Boolean).join(" - "))];
    });
    return { headers, rows };
  };
  const buildWorksheetReport = () => {
    if (rowsLoading) { window.alert("لطفاً تا پایان بارگذاری اطلاعات کاربرگ صبر کنید."); return; }
    if (reportMode === "project" && !reportProject) { window.alert("پروژه را انتخاب کنید."); return; }
    if (reportMode === "date" && (!reportFrom || !reportTo)) { window.alert("تاریخ شروع و پایان را انتخاب کنید."); return; }
    const from = toEnDigits(reportFrom).replace(/\D/g, "");
    const to = toEnDigits(reportTo).replace(/\D/g, "");
    if (reportMode === "date" && from > to) { window.alert("تاریخ شروع باید پیش از تاریخ پایان باشد."); return; }
    if (!reportLevels.length || !reportTypes.length) { window.alert("حداقل یک نوع قرارداد و یک نوع اطلاعات گزارش را انتخاب کنید."); return; }
    if ((reportTypes.includes("statement") && unavailableWorksheetKinds.includes("statement")) || (reportTypes.some((type) => type !== "statement") && unavailableWorksheetKinds.includes("receipts"))) { window.alert("دریافت بخشی از اطلاعات گزارش انجام نشده است. صفحه را تازه‌سازی کنید یا دسترسی خود را بررسی کنید."); return; }
    const selectedProject = projects.find((project) => String(project.id) === reportProject);
    const reportRows = worksheetRows.filter((row) => {
      const contract = contractById.get(String(row.contractId));
      const level = documentTypeForContract(contract);
      const type = row.raw?.kind === "receipts" ? (level === "sub" ? "payments" : "receipts") : "statement";
      if (!reportLevels.includes(level) || !reportTypes.includes(type)) return false;
      if (reportMode === "project") return String(row.raw?.project_id ?? row.raw?.projectId ?? "") === reportProject;
      const date = toEnDigits(row.date || "").replace(/\D/g, "");
      return date && date >= from && date <= to;
    });
    const reportContracts = reportMode === "project"
      ? contractRows.filter((contract) => {
          const level = documentTypeForContract(contract);
          const parent = contractById.get(String(contract?.parentContractId || contract?.parent_contract_id || ""));
          const ownProjectId = String(contract?.projectId ?? contract?.project_id ?? "");
          const parentProjectId = String(parent?.projectId ?? parent?.project_id ?? "");
          return reportLevels.includes(level) && (ownProjectId === reportProject || parentProjectId === reportProject);
        })
      : [...new Set(reportRows.map((row) => String(row.contractId)))].map((id) => contractById.get(id)).filter(Boolean);
    const contractMetadata = reportContracts.map((contract) => {
      const level = documentTypeForContract(contract);
      const general = contract?.general || {};
      const calendar = contract?.calendar || {};
      const financial = contract?.financial || {};
      const parent = contractById.get(String(contract?.parentContractId || contract?.parent_contract_id || ""));
      const no = contractNoForRow(contract);
      const subject = general.contractSubject || parent?.general?.contractSubject || "";
      const company = level === "sub" ? general.executor : (general.employerAssignor || general.mainEmployer || general.executor);
      const amountTotals = new Map();
      [...(Array.isArray(financial.contractAmounts) ? financial.contractAmounts : []), ...(Array.isArray(financial.appendices) ? financial.appendices : [])].forEach((item) => {
        if (item?.amount === "" || item?.amount == null) return;
        const currency = item.currencyLabel || item.currency_label || readItemLabel(currencyById.get(String(item.currencyId ?? item.currency_id ?? ""))) || "\u0631\u06cc\u0627\u0644";
        amountTotals.set(currency, (amountTotals.get(currency) || 0) + parseAmountInput(item.amount));
      });
      const amount = [...amountTotals].map(([currency, value]) => `${toFaDigits(formatMoney(value))} ${currency}`).join("\u060c ");
      const vatValues = reportRows.filter((row) => String(row.contractId) === String(contract.id)).map((row) => {
        const source = row.raw || {};
        const vatStatus = source.vat_status === "has" ? "\u062f\u0627\u0631\u062f" : source.vat_status === "none" ? "\u0646\u062f\u0627\u0631\u062f" : Number(source.vat_amount) > 0 ? "\u062f\u0627\u0631\u062f" : "";
        if (!vatStatus) return "";
        const percent = Number(source.vat_percent) > 0 ? ` - ${toFaDigits(source.vat_percent)}\u066a` : "";
        return `${vatStatus}${percent}`;
      }).filter(Boolean);
      const storedVat = financial.vatStatus ?? financial.vat_status ?? "";
      if (!vatValues.length && storedVat) vatValues.push(storedVat === "has" ? "\u062f\u0627\u0631\u062f" : storedVat === "none" ? "\u0646\u062f\u0627\u0631\u062f" : String(storedVat));
      const storedPercent = financial.vatPercent ?? financial.vat_percent;
      if (!vatValues.length && storedPercent != null && Number(storedPercent) > 0) vatValues.push(`\u062f\u0627\u0631\u062f - ${toFaDigits(storedPercent)}\u066a`);
      return { no, subject, company, start: calendar.startDate || "", end: calendar.endDate || "", amount, vat: [...new Set(vatValues)].join("\u060c ") || "\u062b\u0628\u062a \u0646\u0634\u062f\u0647" };
    });
    const metaLines = (key) => contractMetadata.map((item) => item[key] ? [item.no ? toFaDigits(item.no) : "", item[key]].filter(Boolean).join(" - ") : "").filter(Boolean).join("\n") || "\u062b\u0628\u062a \u0646\u0634\u062f\u0647";
    const subjects = [...new Set(contractMetadata.map((item) => [item.no ? toFaDigits(item.no) : "", item.subject].filter(Boolean).join(" - ")).filter(Boolean))];
    const exportData = worksheetExportData(reportRows);
    const headers = reportMode === "project" ? exportData.headers.filter((_, index) => index !== 3) : exportData.headers;
    const rows = exportData.rows.map((row, index) => {
      const numbered = [index + 1, ...row.slice(1)];
      if (reportMode !== "project") return numbered;
      const contract = contractById.get(String(reportRows[index].contractId));
      const number = reportRows[index].raw?.contract_no || contractNoForRow(contract);
      if (number) numbered[2] += `
${number}`;
      return numbered.filter((_, column) => column !== 3);
    });
    const detailRowCounters = new Map();
    const reportDetails = reportRows.map((row) => {
      const source = row.raw || {};
      const contract = contractById.get(String(row.contractId));
      const parent = contractById.get(String(contract?.parentContractId || contract?.parent_contract_id || ""));
      const project = projects.find((item) => String(item.id) === String(source.project_id ?? source.projectId));
      const level = documentTypeForContract(contract);
      const receipt = source.kind === "receipts";
      const general = contract?.general || {};
      const calendar = contract?.calendar || {};
      const unit = source.currency_label || readItemLabel(currencyById.get(String(row.currencyId))) || "ریال";
      const amount = (value) => value === undefined || value === null || value === "" ? "" : `${formatMoney(value)} ${unit}`;
      const receiptTypes = Array.isArray(source.receipt_types) && source.receipt_types.length ? source.receipt_types : [{ type: source.receipt_type || row.receiptType, number: source.receipt_no, otherDescription: source.receipt_type_other_description }];
      const bases = receiptTypes.map((item) => [item.type ? receiptTypeLabel(item.type) : "", item.number, item.otherDescription || item.other_description].filter(Boolean).join(" - ")).filter(Boolean).join("\n");
      const deductions = (Array.isArray(source.other_deductions) ? source.other_deductions : []).map((item) => [amount(item.amount), item.description].filter(Boolean).join(" - ")).filter(Boolean).join("\n");
      const detailType = receipt ? (level === "sub" ? "payments" : "receipts") : "statement";
      const detailTypeLabel = { statement: "صورت وضعیت‌ها", receipts: "دریافتی‌ها", payments: "پرداختی‌ها" }[detailType];
      const rowNumber = (detailRowCounters.get(detailType) || 0) + 1;
      detailRowCounters.set(detailType, rowNumber);
      return { rowNumber, type: detailType, typeLabel: detailTypeLabel, fields: [
        ["پروژه", project ? projectLabel(project) : ""], ["سطح قرارداد", contract ? documentTypeLabel(level) : "نامشخص"], ["قرارداد اصلی", contractNoForRow(parent || (level === "main" ? contract : null))], ["قرارداد فرعی", level === "sub" ? contractNoForRow(contract) : ""], ["موضوع قرارداد", reportMode === "project" ? "" : (general.contractSubject || parent?.general?.contractSubject || source.contract_subject)], ["کارفرمای اصلی", general.mainEmployer || parent?.general?.mainEmployer], ["واگذارنده / کارفرما", general.employerAssignor], ["مجری / شرکت", general.executor], ["اعضای مشارکت", general.companyMembers], ["شروع قرارداد", calendar.startDate], ["پایان قرارداد", calendar.endDate],
        ["شماره", row.number], ["تاریخ", row.date], ["تاریخ میلادی", source.gregorian_date], ["عنوان صورت وضعیت", source.title || source.statement_title], ["ارز", unit], ["منشأ ارز", source.currency_source_label || row.currencySourceLabel || readItemLabel(currencySourceById.get(String(row.currencySourceId)))],
        ...(receipt ? [["بابت", bases], ["مبلغ خالص دریافت / پرداخت", amount(source.received_amount ?? row.receiptAmount)], ["مبلغ ارزی", amount(source.received_amount_foreign)], ["مبلغ VAT", source.vat_amount == null ? "" : `${formatMoney(source.vat_amount)} ${source.vat_currency_label || readItemLabel(currencyById.get(String(source.vat_currency_id))) || "ریال"}`], ["منشأ ارز VAT", source.vat_currency_source_label || readItemLabel(currencySourceById.get(String(source.vat_currency_source_id)))], ["توضیحات", source.description || row.description], ["شرح ریالی", source.rial_description || row.rialDescription]] : [["مبلغ ناخالص", amount(source.gross_amount ?? row.grossAmount)], ["استهلاک پیش‌پرداخت", amount(source.prepayment_depreciation)], ["درصد سپرده بیمه", source.insurance_deposit_percent], ["سپرده بیمه", amount(source.insurance_deposit)], ["درصد سپرده حسن انجام کار", source.performance_deposit_percent], ["سپرده حسن انجام کار", amount(source.performance_deposit)], ["سایر کسورات", deductions], ["خالص بدون VAT", amount(source.net_without_vat)], ["وضعیت VAT", source.vat_status === "has" ? "دارد" : source.vat_status === "none" ? "ندارد" : source.vat_status], ["درصد VAT", source.vat_percent], ["مبلغ VAT", amount(source.vat_amount)], ["خالص با VAT", amount(source.net_with_vat)], ["شرح", source.description || row.description], ["توضیحات", source.statement_notes]]),
        ["اسناد مرتبط", Array.isArray(source.related_letter_ids) ? source.related_letter_ids.join("، ") : ""], ["فایل‌های پیوست", Array.isArray(source.uploaded_files) ? source.uploaded_files.map((file) => file.name).filter(Boolean).join("، ") : ""],
      ] };
    });
    const hiddenStatementFields = new Set(["پروژه", "سطح قرارداد", "کارفرمای اصلی", "واگذارنده / کارفرما", "اعضای مشارکت", "شروع قرارداد", "پایان قرارداد", "ارز", "منشأ ارز"]);
    const compactReportDetails = reportDetails.map((detail) => {
      if (detail.type === "receipts" || detail.type === "payments") {
        const visibleReceiptFields = new Set(["مبلغ خالص دریافت / پرداخت", "مبلغ ارزی", "مبلغ VAT", "توضیحات"]);
        return { ...detail, fields: detail.fields.filter(([label]) => visibleReceiptFields.has(label)) };
      }
      if (detail.type !== "statement") return detail;
      const gregorianDate = detail.fields.find(([label]) => label === "تاریخ میلادی")?.[1];
      return {
        ...detail,
        fields: detail.fields
          .filter(([label]) => !hiddenStatementFields.has(label) && label !== "تاریخ میلادی")
          .map(([label, value]) => label === "تاریخ"
            ? ["تاریخ (شمسی / میلادی)", [value, gregorianDate].filter(Boolean).join("\n")]
            : [label, value]),
      };
    });
    const projectsInReport = [...new Set(reportRows.map((row) => {
      const project = projects.find((item) => String(item.id) === String(row.raw?.project_id ?? row.raw?.projectId));
      return project ? projectLabel(project) : "";
    }).filter(Boolean))];
    const reportInfo = [
      [reportMode === "project" ? "\u067e\u0631\u0648\u0698\u0647" : "\u0628\u0627\u0632\u0647 \u062a\u0627\u0631\u06cc\u062e", reportMode === "project" ? projectLabel(selectedProject) : `\u0627\u0632 ${reportFrom} \u062a\u0627 ${reportTo}`],
      ...(reportMode === "date" ? [["\u067e\u0631\u0648\u0698\u0647\u200c\u0647\u0627", projectsInReport.join("\n") || "\u062b\u0628\u062a \u0646\u0634\u062f\u0647"]] : []),
      ["\u0645\u0648\u0636\u0648\u0639 \u0642\u0631\u0627\u0631\u062f\u0627\u062f", subjects.join("\n") || "\u062b\u0628\u062a \u0646\u0634\u062f\u0647"],
      ["\u0634\u0631\u06a9\u062a", metaLines("company")],
      ["\u062a\u0627\u0631\u06cc\u062e \u0634\u0631\u0648\u0639", metaLines("start")],
      ["\u062a\u0627\u0631\u06cc\u062e \u067e\u0627\u06cc\u0627\u0646", metaLines("end")],
      ["\u0645\u0628\u0644\u063a \u0642\u0631\u0627\u0631\u062f\u0627\u062f", metaLines("amount")],
      ["\u0627\u0631\u0632\u0634 \u0627\u0641\u0632\u0648\u062f\u0647 (VAT)", contractMetadata.map((item) => [item.no ? toFaDigits(item.no) : "", item.vat].filter(Boolean).join(" - ")).join("\n") || "\u062b\u0628\u062a \u0646\u0634\u062f\u0647"],
      ["\u0646\u0648\u0639 \u0642\u0631\u0627\u0631\u062f\u0627\u062f", reportLevels.map(documentTypeLabel).join("\u060c ")],
      ["\u0627\u0637\u0644\u0627\u0639\u0627\u062a", reportTypes.map((type) => ({ statement: "\u0635\u0648\u0631\u062a \u0648\u0636\u0639\u06cc\u062a", receipts: "\u062f\u0631\u06cc\u0627\u0641\u062a\u06cc\u200c\u0647\u0627", payments: "\u067e\u0631\u062f\u0627\u062e\u062a\u06cc\u200c\u0647\u0627" })[type]).join("\u060c ")],
      ["\u062a\u0639\u062f\u0627\u062f \u0645\u0648\u0627\u0631\u062f", reportRows.length],
    ];
    return { headers, rows, reportDetails: compactReportDetails, reportInfo };
  };
  const prepareWorksheetReport = () => {
    const report = buildWorksheetReport();
    if (report) openFinancialWorksheetPrintPreview({ title: "گزارش کاربرگ", ...report });
  };
  const exportWorksheetReportExcel = async () => {
    if (exportingReportExcel) return;
    const report = buildWorksheetReport();
    if (!report) return;
    setExportingReportExcel(true);
    try {
      const excelModule = await import("exceljs");
      const ExcelJS = excelModule.default || excelModule;
      const workbook = new ExcelJS.Workbook();
      const styleSheet = (sheet, headerRow = 1) => {
        sheet.views = [{ rightToLeft: true }];
        sheet.eachRow((row, rowNumber) => {
          row.height = rowNumber === headerRow ? 28 : 42;
          row.eachCell((cell, column) => {
            cell.alignment = { vertical: "middle", horizontal: column === 1 ? "center" : "right", wrapText: true, readingOrder: "rtl" };
            if (rowNumber === headerRow) { cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF184A6B" } }; }
            if (rowNumber === sheet.rowCount && row.getCell(1).value === "جمع کل") cell.font = { bold: true };
          });
        });
      };
      const summary = workbook.addWorksheet("خلاصه گزارش", { views: [{ rightToLeft: true }] });
      report.reportInfo.forEach(([label, value]) => summary.addRow([label, value]));
      summary.addRow([]);
      const summaryHeaderRow = summary.rowCount + 1;
      summary.addRow(report.headers);
      report.rows.forEach((row) => summary.addRow(row));
      summary.columns = report.headers.map((header, index) => ({ width: index === 0 ? 9 : /موضوع/.test(header) ? 48 : /پروژه/.test(header) ? 30 : 22 }));
      styleSheet(summary, summaryHeaderRow);

      const detailGroups = new Map();
      report.reportDetails.forEach((detail) => {
        if (!detailGroups.has(detail.type)) detailGroups.set(detail.type, { title: detail.typeLabel, rows: [] });
        detailGroups.get(detail.type).rows.push(detail);
      });
      [...detailGroups.entries()].forEach(([type, group], groupIndex) => {
        const sheetName = { statement: "صورت وضعیت‌ها", receipts: "دریافتی‌ها", payments: "پرداختی‌ها" }[type] || `جزئیات ${groupIndex + 1}`;
        const sheet = workbook.addWorksheet(sheetName, { views: [{ rightToLeft: true }] });
        const labels = [...new Set(group.rows.flatMap((detail) => detail.fields.filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "").map(([label]) => label)))];
        const moneyLabels = labels.filter((label) => !/درصد/.test(label) && /مبلغ|ناخالص|استهلاک|سپرده بیمه|سپرده حسن|خالص/.test(label));
        sheet.addRow(["ردیف", ...labels]);
        group.rows.forEach((detail, index) => {
          const values = new Map(detail.fields);
          sheet.addRow([detail.rowNumber || index + 1, ...labels.map((label) => values.get(label) ?? "")]);
        });
        if (moneyLabels.length) {
          const totalsRow = sheet.addRow(["جمع کل"]);
          moneyLabels.forEach((label) => {
            const column = labels.indexOf(label) + 2;
            const currencies = new Map();
            group.rows.forEach((detail) => {
              const value = String(new Map(detail.fields).get(label) ?? "").replace(/[۰-۹٠-٩]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹".includes(digit) ? String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)) : String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
              const number = value.match(/-?\d[\d,٬]*(?:\.\d+)?/);
              if (!number) return;
              const amount = Number(number[0].replace(/[,٬]/g, ""));
              const currency = value.replace(number[0], "").trim();
              currencies.set(currency, (currencies.get(currency) || 0) + amount);
            });
            totalsRow.getCell(column).value = [...currencies].map(([currency, amount]) => `${formatMoney(amount)}${currency ? ` ${currency}` : ""}`).join("\n");
          });
        }
        sheet.columns = [{ width: 9 }, ...labels.map((label) => ({ width: /توضیحات|شرح|موضوع|بابت|اعضای/.test(label) ? 35 : /پروژه/.test(label) ? 28 : 19 }))];
        styleSheet(sheet);
        const lastRow = sheet.getRow(sheet.rowCount);
        if (lastRow.getCell(1).value === "جمع کل") lastRow.eachCell((cell) => { cell.font = { bold: true }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0F5" } }; });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "گزارش-کاربرگ.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Financial worksheet report Excel export failed", error);
      window.alert("ساخت فایل اکسل گزارش انجام نشد. لطفاً دوباره تلاش کنید.");
    } finally {
      setExportingReportExcel(false);
    }
  };
  const renderVatOption = (value, label) => (
    <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold transition hover:bg-black/[0.03] dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700">
      <input
        type="checkbox"
        checked={vatStatus === value}
        onChange={() => {
          setVatStatus(value);
          if (value !== "has") setVatPercent("");
        }}
        className="h-4 w-4 accent-black"
      />
      {label}
    </label>
  );

  const handleEditRow = (row) => {
    const source = row?.raw && typeof row.raw === "object" ? row.raw : row || {};
    const rowKind = source.kind === "receipts" ? "receipts" : "statement";
    const rowProjectId = String(source?.project_id ?? source?.projectId ?? "");
    if (rowProjectId && rowProjectId !== String(projectId)) setProjectId(rowProjectId);
    if (row?.contractId && String(row.contractId) !== String(contractId)) {
      const rowContract = contractById.get(String(row.contractId));
      setContractKind(documentTypeForContract(rowContract) === "sub" ? "sub" : "main");
      setContractId(String(row.contractId));
    }
    setFormOpen(true);
    setTab(rowKind);
    setFormBasis(rowKind);
    setErr("");
    setEditingRowId(String(row?.id || source?.id || ""));
    if (rowKind === "receipts") {
      const storedTypes = Array.isArray(source?.receipt_types) && source.receipt_types.length
        ? source.receipt_types
        : [{ type: source?.receipt_type ?? row?.receiptType, number: source?.receipt_no ?? row?.number, otherDescription: source?.receipt_type_other_description ?? row?.receiptTypeOtherDescription }];
      setReceiptTypeRows(storedTypes.map((item) => ({
        id: Date.now() + Math.random(),
        type: String(item?.type || ""),
        number: String(item?.number || ""),
        otherDescription: String(item?.otherDescription ?? item?.other_description ?? ""),
      })));
      setReceiptJalaliDate(String(source?.jalali_date ?? row?.date ?? ""));
      setReceiptReceivedAmount(formatAmountInput(source?.received_amount ?? row?.receiptAmount ?? ""));
      setReceiptVatAmount(source?.vat_amount == null ? "" : formatAmountInput(source.vat_amount));
      setReceiptVatCurrencyId(String(source?.vat_currency_id ?? ""));
      setReceiptCurrencyId(String(source?.currency_id ?? row?.currencyId ?? ""));
      setReceiptCurrencySourceId(String(source?.currency_source_id ?? row?.currencySourceId ?? ""));
      const notes = [String(source?.description ?? row?.description ?? "").trim(), String(source?.rial_description ?? row?.rialDescription ?? "").trim()].filter(Boolean);
      setReceiptDescription([...new Set(notes)].join("\n"));
      return;
    }
    setStatementNo(String(source?.statement_no ?? row?.number ?? ""));
    setJalaliDate(String(source?.jalali_date ?? row?.date ?? ""));
    setDescription(String(source?.description ?? row?.description ?? ""));
    setStatementNotes(String(source?.statement_notes ?? ""));
    setGrossAmount(formatAmountInput(source?.gross_amount ?? row?.grossAmount ?? ""));
    setCurrencyId(String(source?.currency_id ?? row?.currencyId ?? ""));
    setCurrencySourceId(String(source?.currency_source_id ?? row?.currencySourceId ?? ""));
    setPrepaymentDepreciation(formatAmountInput(source?.prepayment_depreciation ?? ""));
    setInsuranceDeposit(formatAmountInput(source?.insurance_deposit ?? ""));
    setPerformanceDeposit(formatAmountInput(source?.performance_deposit ?? ""));
    setOtherDebts((Array.isArray(source?.other_deductions) && source.other_deductions.length ? source.other_deductions : [{ amount: "", description: "" }]).map((item) => ({
      id: Date.now() + Math.random(), amount: formatAmountInput(item?.amount ?? ""), description: String(item?.description || ""),
    })));
    setVatStatus(String(source?.vat_status || "none"));
    setVatPercent(formatAmountInput(source?.vat_percent ?? ""));
    setRelatedLetterIds(Array.isArray(source?.related_letter_ids) ? source.related_letter_ids.map(String) : []);
    setUploadedFiles(Array.isArray(source?.uploaded_files) ? source.uploaded_files : []);
  };

  const editSelectedRow = () => {
    const row = worksheetRows.find((item) => selectedIds.has(String(item.id)));
    if (!row || selectedIds.size !== 1) return;
    handleEditRow(row);
    setSelectedIds(new Set());
  };

  const deleteSelectedRows = async () => {
    const ids = worksheetRows.filter((row) => selectedIds.has(String(row.id))).map((row) => String(row.id));
    if (!ids.length || deletingSelected) return;
    if (!window.confirm(`آیا ${toFaDigits(ids.length)} مورد انتخاب‌شده حذف شود؟ این عملیات قابل بازگشت نیست.`)) return;
    setDeletingSelected(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => api(`/financial-worksheet?id=${encodeURIComponent(id)}`, { method: "DELETE" })));
      const deleted = new Set(ids.filter((_, index) => results[index].status === "fulfilled"));
      if (deleted.size) {
        setWorksheetRows((prev) => prev.filter((row) => !deleted.has(String(row.id))));
        setSelectedIds((prev) => new Set([...prev].filter((id) => !deleted.has(id))));
        updateUnreadIds((next) => { deleted.forEach((id) => next.delete(id)); return next; });
      }
      if (deleted.size !== ids.length) setErr(`حذف ${toFaDigits(ids.length - deleted.size)} مورد انجام نشد. دوباره تلاش کنید.`);
    } catch (e) {
      setErr(e.message || "خطا در حذف");
    } finally {
      setDeletingSelected(false);
    }
  };

  const resetStatementForm = () => {
    setEditingRowId("");
    setStatementNo("");
    setJalaliDate("");
    setDescription("");
    setStatementNotes("");
    setGrossAmount("");
    setPrepaymentDepreciation("");
    setInsuranceDeposit("");
    setPerformanceDeposit("");
    setOtherDebts([{ id: Date.now(), amount: "", description: "" }]);
    setVatStatus("none");
    setVatPercent("");
    setUploadedFiles([]);
    setRelatedLetterIds([]);
  };

  const resetReceiptForm = () => {
    setEditingRowId("");
    setReceiptTypeRows([{ id: Date.now() + Math.random(), type: "", number: "", otherDescription: "" }]);
    setReceiptJalaliDate("");
    setReceiptReceivedAmount("");
    setReceiptVatAmount("");
    setReceiptVatCurrencyId("");
    setReceiptCurrencyId("");
    setReceiptCurrencySourceId("");
    setReceiptDescription("");
  };

  const toggleAddForm = () => {
    resetStatementForm();
    resetReceiptForm();
    setFormBasis("");
    setErr("");
    setFormOpen((open) => !open);
  };

  const saveWorksheetPayload = async (payload) => {
    // Reuse one id if the gateway drops a successful response, so a retry cannot duplicate the row.
    const id = payload.id || (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    const body = JSON.stringify({ ...payload, id });
    try {
      return await api("/financial-worksheet", { method: "POST", body });
    } catch (error) {
      if (![502, 503, 504].includes(error?.status)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750));
      return api("/financial-worksheet", { method: "POST", body });
    }
  };

  const handleSaveStatement = async () => {
    if (saving) return;
    setErr("");
    if (!projectId) {
      setErr("ابتدا پروژه را انتخاب کنید.");
      return;
    }
    if (!contractId) {
      setErr("ابتدا شماره قرارداد را انتخاب کنید.");
      return;
    }
    if (!statementNo.trim()) {
      setErr("شماره صورت وضعیت را وارد کنید.");
      return;
    }
    if (!jalaliDate) {
      setErr("تاریخ را انتخاب کنید.");
      return;
    }

    const payload = {
      ...(editingRowId ? { id: editingRowId } : {}),
      kind: "statement",
      project_id: projectId,
      contract_id: contractId,
      contract_no: contractNoForRow(selectedContract),
      statement_no: statementNo.trim(),
      jalali_date: jalaliDate,
      gregorian_date: gregorianDate,
      description,
      statement_notes: statementNotes,
      gross_amount: grossAmountNumber,
      currency_id: currencyId,
      currency_label: selectedCurrencyLabel || "ریال",
      currency_source_id: currencySourceId,
      currency_source_label: selectedCurrencySourceLabel,
      prepayment_depreciation: prepaymentDepreciationNumber,
      insurance_deposit_percent: insuranceDepositPercent,
      insurance_deposit: insuranceDepositNumber,
      performance_deposit_percent: performanceDepositPercent,
      performance_deposit: performanceDepositNumber,
      other_deductions: (otherDebts || []).map((row) => ({
        amount: parseAmountInput(row?.amount),
        description: String(row?.description || "").trim(),
      })),
      net_without_vat: netWithoutVatNumber,
      vat_status: vatStatus,
      vat_percent: vatPercentNumber,
      vat_amount: vatAmountNumber,
      net_with_vat: netWithVatNumber,
      related_letter_ids: relatedLetterIds,
      uploaded_files: (uploadedFiles || []).map((file) => ({
        id: file?.id ?? file?.serverId ?? "",
        name: file?.name || "فایل",
        size: file?.size || 0,
        type: file?.type || "",
        url: file?.url || file?.href || "",
      })),
    };

    setSaving(true);
    try {
      const saved = await saveWorksheetPayload(payload);
      const item = saved?.item || saved?.data || payload;
      const normalized = normalizeRows([item])[0];
      setWorksheetRows((prev) => editingRowId
        ? (Array.isArray(prev) ? prev.map((row) => String(row.id) === String(editingRowId) ? normalized : row) : [normalized])
        : [normalized, ...(Array.isArray(prev) ? prev : [])]);
      resetStatementForm();
      setFormOpen(false);
    } catch (e) {
      setErr(e.message || "خطا در ثبت صورت وضعیت");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReceipt = async () => {
    if (saving) return;
    setErr("");
    if (!projectId) {
      setErr("ابتدا پروژه را انتخاب کنید.");
      return;
    }
    if (!contractId) {
      setErr("ابتدا شماره قرارداد را انتخاب کنید.");
      return;
    }
    const selectedTypeRows = (receiptTypeRows || [])
      .map((row) => ({
        type: String(row?.type || "").trim(),
        number: String(isStatementReceiptType(row?.type) ? row?.number || "" : "").trim(),
        otherDescription: String(isOtherReceiptType(row?.type) ? row?.otherDescription || "" : "").trim(),
      }))
      .filter((row) => row.type);
    const cleanedTypeRows = selectedTypeRows.length ? selectedTypeRows : [{ type: "other", number: "", otherDescription: receiptUi.noun }];
    if (cleanedTypeRows.some((row) => isStatementReceiptType(row.type) && !row.number)) {
      setErr("شماره صورت وضعیت را وارد کنید.");
      return;
    }
    if (cleanedTypeRows.some((row) => isOtherReceiptType(row.type) && !row.otherDescription)) {
      setErr(`${receiptUi.basis} سایر را وارد کنید.`);
      return;
    }
    if (!receiptJalaliDate) {
      setErr(`${receiptUi.date} را انتخاب کنید.`);
      return;
    }

    const firstType = cleanedTypeRows[0] || {};
    const payload = {
      ...(editingRowId ? { id: editingRowId } : {}),
      kind: "receipts",
      project_id: projectId,
      contract_id: contractId,
      contract_no: contractNoForRow(selectedContract),
      receipt_type: firstType.type,
      receipt_types: cleanedTypeRows,
      receipt_type_other_description: firstType.otherDescription || "",
      receipt_no: firstType.number || "",
      jalali_date: receiptJalaliDate,
      gregorian_date: receiptGregorianDate,
      received_amount: receiptReceivedAmountNumber,
      received_amount_foreign: isRialCurrency ? 0 : receiptReceivedAmountNumber,
      vat_amount: receiptVatAmount === "" ? null : parseAmountInput(receiptVatAmount),
      vat_currency_id: receiptVatCurrencyId,
      vat_currency_label: readItemLabel(currencyById.get(String(receiptVatCurrencyId))) || "ریال",
      currency_id: receiptCurrencyId,
      currency_label: selectedReceiptCurrencyLabel || "ریال",
      currency_source_id: receiptCurrencySourceId,
      currency_source_label: selectedReceiptCurrencySourceLabel,
      ...(editingRowId ? { rial_description: receiptDescription } : {}),
      description: receiptDescription,
    };

    setSaving(true);
    try {
      const saved = await saveWorksheetPayload(payload);
      const item = saved?.item || saved?.data || payload;
      const normalized = normalizeRows([item])[0];
      setWorksheetRows((prev) => editingRowId
        ? (Array.isArray(prev) ? prev.map((row) => String(row.id) === String(editingRowId) ? normalized : row) : [normalized])
        : [normalized, ...(Array.isArray(prev) ? prev : [])]);
      resetReceiptForm();
      setFormOpen(false);
    } catch (e) {
      setErr(e.message || `خطا در ثبت ${receiptUi.noun}`);
    } finally {
      setSaving(false);
    }
  };

  const confirmActionWrapCls = "flex items-center justify-end pt-2";
  const confirmActionBtnCls =
    "h-10 w-10 -translate-x-2 rounded-xl bg-black text-white ring-1 ring-black/15 transition flex items-center justify-center hover:bg-black/90 md:h-12 md:w-12 md:-translate-x-3 dark:bg-white dark:text-black dark:ring-white/10 dark:hover:bg-white/90";
  const confirmActionIconCls = "w-4 h-4 md:w-5 md:h-5 invert dark:invert-0";

  return (
    <>
      <Card className="overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="p-3 md:p-4">
          <div className="mb-5 flex min-w-0 items-center justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/10">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[.06]">
                <img src={PAGE_ICON} alt="" className="h-6 w-6 dark:invert" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-base font-bold md:text-lg">کاربرگ پروژه ها</span>
                <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">مدیریت پروژه</span>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => setReportOpen(true)} className="h-10 rounded-xl border border-black/10 px-3 text-sm font-medium transition hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10">گزارش کاربرگ</button>
            <button type="button" onClick={toggleAddForm} disabled={!canModify} className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${formOpen ? "ring-1 ring-black/15 hover:bg-black/5 dark:ring-neutral-800 dark:hover:bg-white/10" : "border border-[#f48120] bg-[#f48120] hover:bg-[#d97018]"}`} title={formOpen ? "بستن" : "افزودن"} aria-label={formOpen ? "بستن" : "افزودن"}>
              {formOpen ? <img src="/images/icons/listdarkhast.svg" alt="" className="h-5 w-5 dark:invert" /> : <Plus aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={2.5} />}
            </button>
            </div>
          </div>

          <div className="space-y-4">
          {!formOpen && <div className="space-y-2 rounded-2xl border border-neutral-200 bg-neutral-100/80 p-3 shadow-sm dark:border-white/10 dark:bg-white/[0.06]">
            <div className="flex flex-wrap items-end gap-2">
              <div className="relative w-full md:w-60 md:shrink-0">
                <label htmlFor="worksheet-project-filter" className="text-xs font-medium text-neutral-600 dark:text-neutral-300">فیلتر پروژه</label>
                <div className="relative mt-1">
                  <input
                    id="worksheet-project-filter"
                    role="combobox"
                    aria-expanded={projectFilterOpen}
                    aria-controls="worksheet-project-filter-options"
                    autoComplete="off"
                    value={projectFilterOpen ? projectFilterQuery : selectedWorksheetProject ? projectLabel(selectedWorksheetProject) : ""}
                    onFocus={() => { setProjectFilterQuery(""); setProjectFilterOpen(true); }}
                    onBlur={() => { setProjectFilterOpen(false); setProjectFilterQuery(""); }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setProjectFilterOpen(false);
                        setProjectFilterQuery("");
                      } else if (event.key === "Enter" && visibleWorksheetProjects.length) {
                        event.preventDefault();
                        setProjectFilterId(String(visibleWorksheetProjects[0].id));
                        setProjectFilterQuery("");
                        setProjectFilterOpen(false);
                        setPage(0);
                      }
                    }}
                    onChange={(event) => { setProjectFilterQuery(event.target.value); setProjectFilterOpen(true); }}
                    disabled={projectsLoading}
                    placeholder={projectsLoading ? "در حال بارگذاری پروژه‌ها..." : "همهٔ پروژه‌ها"}
                    className="h-11 w-full rounded-xl border border-black/10 bg-white px-3 pl-9 text-sm text-neutral-900 outline-none focus:ring-2 focus:ring-orange-400 disabled:opacity-60 dark:border-white/15 dark:bg-neutral-900 dark:text-white"
                  />
                  {projectFilterId && <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { setProjectFilterId(""); setProjectFilterQuery(""); setProjectFilterOpen(false); setPage(0); }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
                    aria-label="پاک کردن فیلتر پروژه"
                    title="پاک کردن فیلتر پروژه"
                  >×</button>}
                </div>
                {projectFilterOpen && <div id="worksheet-project-filter-options" role="listbox" className="absolute right-0 top-full z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-black/10 bg-white p-1 shadow-xl dark:border-white/15 dark:bg-neutral-900">
                  {visibleWorksheetProjects.map((project) => <button
                    key={String(project.id)}
                    type="button"
                    role="option"
                    aria-selected={String(project.id) === String(projectFilterId)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { setProjectFilterId(String(project.id)); setProjectFilterQuery(""); setProjectFilterOpen(false); setPage(0); }}
                    className="block w-full rounded-lg px-3 py-2 text-right text-sm text-neutral-800 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-white/10"
                  >{projectLabel(project)}</button>)}
                  {!visibleWorksheetProjects.length && <div className="px-3 py-2 text-sm text-neutral-500">پروژه‌ای یافت نشد</div>}
                </div>}
              </div>
              <label className="w-full text-xs font-medium text-neutral-600 dark:text-neutral-300 md:min-w-[280px] md:flex-1">جست و جو<input value={filterQuery} onChange={(e) => { setFilterQuery(e.target.value); setPage(0); }} placeholder="جستجو در پروژه، قرارداد، شماره و ..." className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm text-neutral-900 outline-none dark:border-white/15 dark:bg-neutral-900 dark:text-white" /></label>
              <div className="w-[calc(50%-0.25rem)] md:w-36"><div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">از</div><JalaliPopupDatePicker value={filterFromDate} onChange={(value) => { setFilterFromDate(value); setPage(0); }} /></div>
              <div className="w-[calc(50%-0.25rem)] md:w-36"><div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">تا</div><JalaliPopupDatePicker value={filterToDate} onChange={(value) => { setFilterToDate(value); setPage(0); }} /></div>
            </div>
            <div><div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">فیلتر</div><div className="flex flex-wrap gap-2">
              {[["main", "اصلی"], ["sub", "فرعی"]].map(([id, label]) => <button key={id} type="button" aria-pressed={filterLevel === id} onClick={() => { setFilterLevel((current) => current === id ? "" : id); setPage(0); }} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${filterLevel === id ? "bg-neutral-900 text-white ring-neutral-900 dark:bg-white dark:text-neutral-900" : "bg-white text-neutral-700 ring-neutral-300 dark:bg-white/5 dark:text-neutral-200 dark:ring-white/20"}`}>{label}</button>)}
              {[["statement", "صورت وضعیت"], ["receipts", "دریافتی"], ["payments", "پرداختی"]].map(([id, label]) => <button key={id} type="button" aria-pressed={filterBasis === id} onClick={() => { setFilterBasis((current) => current === id ? "" : id); setPage(0); }} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${filterBasis === id ? "bg-neutral-900 text-white ring-neutral-900 dark:bg-white dark:text-neutral-900" : "bg-white text-neutral-700 ring-neutral-300 dark:bg-white/5 dark:text-neutral-200 dark:ring-white/20"}`}>{label}</button>)}
            </div></div>
          </div>}
          {formOpen && <div className="space-y-3 rounded-2xl border border-black/10 p-3 md:p-4 dark:border-white/10">
          <div className="grid gap-3 lg:grid-cols-[minmax(180px,.8fr)_minmax(0,1.5fr)_minmax(160px,.7fr)] lg:items-end">
            <div className="min-w-0">
              <label className="text-xs text-neutral-600 dark:text-white/60">پروژه</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setContractId("");
                  setContractKind("main");
                  setFormBasis("");
                  resetStatementForm();
                  resetReceiptForm();
                }}
                disabled={projectsLoading}
                className="mt-1 w-full h-11 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15"
              >
                <option value="">{projectsLoading ? "در حال بارگذاری..." : "انتخاب پروژه"}</option>
                {activeProjects.map((p) => (
                  <option key={String(p?.id)} value={String(p?.id)}>
                    {projectLabel(p)}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
                <div>
                  <label className="block text-xs text-neutral-600 dark:text-white/60">سطح قرارداد</label>
                <div className="flex items-center gap-1">
                {[
                  { id: "main", label: "اصلی", activeClass: "border-emerald-400 bg-emerald-500 text-white shadow-sm", idleClass: "border-emerald-200 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25" },
                  { id: "sub", label: "فرعی", activeClass: "border-sky-400 bg-sky-500 text-white shadow-sm", idleClass: "border-sky-200 bg-sky-100 text-sky-800 hover:bg-sky-200 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25" },
                ].map((item) => {
                  const active = contractKind === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!projectId}
                      aria-pressed={active}
                      onClick={() => {
                        setContractKind(item.id);
                        setContractId("");
                        setFormBasis("");
                        resetStatementForm();
                        resetReceiptForm();
                      }}
                      className={`h-11 min-w-[68px] rounded-xl border px-4 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${active ? item.activeClass : item.idleClass}`}
                    >
                      {item.label}
                    </button>
                  );
                })}
                </div>
                </div>
                <div className="min-w-0">
              <label htmlFor="worksheet-contract" className="block text-xs text-neutral-600 dark:text-white/60">موضوع قرارداد</label>
              <select
                id="worksheet-contract"
                value={contractId}
                onChange={(e) => { setContractId(e.target.value); setFormBasis(""); resetStatementForm(); resetReceiptForm(); }}
                disabled={!projectId}
                aria-label="موضوع قرارداد"
                className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-neutral-900 outline-none dark:border-white/15 dark:bg-white/5 dark:text-white disabled:opacity-60"
              >
                <option value="">{projectId ? `انتخاب شماره قرارداد ${contractKind === "main" ? "اصلی" : "فرعی"}` : "ابتدا پروژه را انتخاب کنید"}</option>
                {visibleProjectContractOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {toFaDigits(item.no)}
                    {item.documentType === "sub" && item.parentNo ? ` - اصلی: ${toFaDigits(item.parentNo)}` : ""}
                    {item.subject ? ` - ${item.subject}` : ""}
                  </option>
                ))}
              </select>
                </div>
              </div>
            </div>
            <div className="min-w-0">
              <label htmlFor="worksheet-basis" className="text-xs text-neutral-600 dark:text-white/60">بابت</label>
              <select id="worksheet-basis" value={formBasis} disabled={!contractId} onChange={(e) => { const value = e.target.value; resetStatementForm(); resetReceiptForm(); setFormBasis(value); if (value) setTab(value); }} className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-neutral-900 outline-none disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-white">
                <option value="">انتخاب بابت</option>
                <option value="statement">صورت وضعیت</option>
                <option value="receipts">{contractKind === "sub" ? "پرداختی" : "دریافتی"}</option>
              </select>
            </div>
          </div>

          {formOpen && formBasis && (
            <div className="space-y-3">
              {(!projectId || !contractId) && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">{!projectId ? "برای ثبت، ابتدا پروژه را انتخاب کنید." : "برای ثبت در این پروژه، شماره قرارداد را انتخاب کنید."}</div>}
              {tab === "receipts" ? (
                <>
                  {false && <div className="flex flex-wrap items-end gap-1">
                  {(receiptTypeRows || []).map((row, idx) => {
                    const showReceiptNumber = isStatementReceiptType(row.type);
                    return (
                    <div key={row.id} className="flex max-w-full items-end gap-1">
                      <div className="w-[min(280px,calc(100vw-64px))]">
                        <label className="text-xs text-neutral-600 dark:text-white/60">{receiptUi.basis}</label>
                        {isOtherReceiptType(row.type) ? (
                          <div className="mt-1 flex h-11 w-full items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-neutral-900 dark:border-white/15 dark:bg-white/5 dark:text-white">
                            <input
                              value={row.otherDescription}
                              onChange={(e) => updateReceiptTypeRow(row.id, { otherDescription: e.target.value })}
                              className="min-w-0 flex-1 bg-transparent outline-none"
                              type="text"
                              placeholder={receiptUi.basisOther}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => updateReceiptTypeRow(row.id, { type: "", otherDescription: "" })}
                              className="h-7 shrink-0 rounded-lg border border-black/10 px-2 text-xs text-neutral-600 hover:bg-black/[0.04] dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
                              title="انتخاب مجدد"
                            >
                              انتخاب
                            </button>
                          </div>
                        ) : (
                          <select
                            value={row.type}
                            onChange={(e) => {
                              const nextType = e.target.value;
                              updateReceiptTypeRow(row.id, {
                                type: nextType,
                                ...(!isStatementReceiptType(nextType) ? { number: "" } : {}),
                                ...(!isOtherReceiptType(nextType) ? { otherDescription: "" } : {}),
                              });
                            }}
                            className="mt-1 w-full h-11 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15"
                          >
                            <option value="">{receiptUi.basisSelect}</option>
                            {receiptTypeOptions.map((op) => (
                              <option key={op.value} value={op.value}>
                                {op.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {showReceiptNumber ? (
                        <div className="w-[min(180px,calc(100vw-64px))]">
                          <label className="text-xs text-neutral-600 dark:text-white/60">شماره</label>
                          <input
                            value={row.number}
                            onChange={(e) => updateReceiptTypeRow(row.id, { number: e.target.value })}
                            className="mt-1 w-full h-11 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15"
                            type="text"
                            inputMode="numeric"
                            placeholder="شماره صورت وضعیت"
                          />
                        </div>
                      ) : null}

                      {idx > 0 ? (
                        <div className="flex">
                          <button type="button" onClick={() => removeReceiptTypeRow(row.id)} className="grid h-11 w-11 place-items-center rounded-xl border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-500/10" aria-label="حذف این ردیف" title="حذف">
                            <span className="text-xl leading-none">−</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                    );
                  })}
                  <button type="button" onClick={addReceiptTypeRow} className="grid h-11 w-11 place-items-center rounded-xl border border-black/15 transition hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10" aria-label={`افزودن ${receiptUi.basis}`} title="افزودن">
                    <img src="/images/icons/afzodan.svg" alt="" className="h-4 w-4 dark:invert" />
                  </button>
                  </div>}

                </>
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(145px,.9fr)_minmax(110px,.55fr)_minmax(270px,1.5fr)_minmax(195px,.85fr)_minmax(135px,.65fr)] lg:items-start">
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">شماره صورت وضعیت</label>
                    <input
                      value={statementNo}
                      onChange={(e) => setStatementNo(e.target.value)}
                      className="mt-1 w-full h-10 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15"
                      type="text"
                      placeholder="شماره صورت وضعیت"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">تاریخ</label>
                    <div className="mt-1">
                      <JalaliPopupDatePicker value={jalaliDate} onChange={setJalaliDate} />
                    </div>
                    <div className="mt-2 text-xs text-black/55 dark:text-neutral-400">
                      میلادی: <span className="font-semibold text-black dark:text-neutral-100">{gregorianDate || "انتخاب نشده"}</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">عنوان صورت وضعیت دوره عملکرد</label>
                    <input
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="mt-1 w-full h-10 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15"
                      type="text"
                      placeholder="عنوان صورت وضعیت..."
                    />
                  </div>

                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">مبلغ ناخالص تایید شده</label>
                    <div className="relative mt-1 min-w-0">
                      <input
                        dir="ltr"
                        inputMode="decimal"
                        value={grossAmount}
                        onChange={(e) => setGrossAmount(formatAmountInput(e.target.value))}
                        className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 pl-[72px] text-sm text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white"
                        placeholder="۰"
                      />
                      <select
                        aria-label="ارز مبلغ ناخالص تایید شده"
                        title="انتخاب ارز"
                        value={currencyId}
                        onChange={(e) => setCurrencyId(e.target.value)}
                        className="absolute left-1 top-1 h-8 !w-[64px] cursor-pointer appearance-auto rounded-lg border border-neutral-200 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 shadow-sm outline-none transition hover:bg-neutral-200 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-900/10 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/[.15] dark:focus:border-white/30 dark:focus:ring-white/10"
                      >
                        <option value="" className="bg-white text-neutral-900">ریال</option>
                        {(currencyItems || []).filter((it) => !isRialCurrencyItem(it)).map((it) => {
                          const id = readItemId(it);
                          if (!id) return null;
                          return <option key={id} value={id} className="bg-white text-neutral-900">{readItemLabel(it) || id}</option>;
                        })}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">منشا</label>
                    <select value={currencySourceId} onChange={(e) => setCurrencySourceId(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-neutral-900 outline-none dark:border-white/15 dark:bg-white/5 dark:text-white">
                      <option value="">انتخاب منشا</option>
                      {(currencySourceItems || []).map((it) => {
                        const id = readItemId(it);
                        if (!id) return null;
                        return <option key={id} value={id}>{readItemLabel(it) || id}</option>;
                      })}
                    </select>
                  </div>
                </div>
              )}

              {tab === "receipts" ? (
                <>
                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(100px,.385fr)_minmax(125px,.48fr)_minmax(90px,.315fr)_minmax(125px,.48fr)_minmax(180px,1fr)] xl:justify-start xl:items-start">
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">{receiptUi.date}</label>
                      <div className="mt-1">
                        <JalaliPopupDatePicker value={receiptJalaliDate} onChange={setReceiptJalaliDate} />
                      </div>
                      <div className="mt-2 text-xs text-black/55 dark:text-neutral-400">
                        میلادی: <span className="font-semibold text-black dark:text-neutral-100">{receiptGregorianDate || "انتخاب نشده"}</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">{receiptUi.amount}</label>
                      <div className="relative mt-1 min-w-0">
                        <input
                          value={receiptReceivedAmount}
                          onChange={(e) => setReceiptReceivedAmount(formatAmountInput(e.target.value))}
                          className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 pl-[72px] text-sm text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white"
                          type="text"
                          dir="ltr"
                          placeholder="۰"
                        />
                        <select
                          aria-label={`ارز ${receiptUi.amount}`}
                          title="انتخاب ارز"
                          value={receiptCurrencyId}
                          onChange={(e) => setReceiptCurrencyId(e.target.value)}
                          className="absolute left-1 top-1 h-8 !w-[64px] cursor-pointer appearance-auto rounded-lg border border-neutral-200 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 shadow-sm outline-none transition hover:bg-neutral-200 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-900/10 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/[.15] dark:focus:border-white/30 dark:focus:ring-white/10"
                        >
                          <option value="" className="bg-white text-neutral-900">ریال</option>
                          {(currencyItems || []).filter((it) => !isRialCurrencyItem(it)).map((it) => {
                            const id = readItemId(it);
                            if (!id) return null;
                            return <option key={id} value={id} className="bg-white text-neutral-900">{readItemLabel(it) || id}</option>;
                          })}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">منشا</label>
                      <select value={receiptCurrencySourceId} onChange={(e) => setReceiptCurrencySourceId(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-neutral-900 outline-none dark:border-white/15 dark:bg-white/5 dark:text-white">
                        <option value="">انتخاب منشا</option>
                        {(currencySourceItems || []).map((it) => {
                          const id = readItemId(it);
                          if (!id) return null;
                          return <option key={id} value={id}>{readItemLabel(it) || id}</option>;
                        })}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">مبلغ VAT</label>
                      <div className="relative mt-1 min-w-0">
                        <input value={receiptVatAmount} onChange={(e) => setReceiptVatAmount(formatAmountInput(e.target.value))} className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 pl-[72px] text-sm text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white" type="text" dir="ltr" placeholder="۰" />
                        <select aria-label="ارز مبلغ VAT" title="انتخاب ارز" value={receiptVatCurrencyId} onChange={(e) => setReceiptVatCurrencyId(e.target.value)} className="absolute left-1 top-1 h-8 !w-[64px] cursor-pointer appearance-auto rounded-lg border border-neutral-200 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 shadow-sm outline-none transition hover:bg-neutral-200 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-900/10 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/[.15] dark:focus:border-white/30 dark:focus:ring-white/10">
                          <option value="" className="bg-white text-neutral-900">ریال</option>
                          {(currencyItems || []).filter((it) => !isRialCurrencyItem(it)).map((it) => { const id = readItemId(it); return id ? <option key={id} value={id} className="bg-white text-neutral-900">{readItemLabel(it) || id}</option> : null; })}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">توضیحات</label>
                      <textarea
                        value={receiptDescription}
                        onChange={(e) => setReceiptDescription(e.target.value)}
                        className="mt-1 min-h-10 w-full resize-y rounded-xl border border-black/10 bg-white px-3 py-2 leading-5 text-neutral-900 outline-none dark:border-white/15 dark:bg-white/5 dark:text-white"
                        placeholder="توضیحات..."
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-black/10 pt-3 dark:border-white/10">
                    {err && <span role="alert" className="text-xs text-red-600 dark:text-red-400">{err}</span>}
                    <button
                      type="button"
                      onClick={handleSaveReceipt}
                      disabled={saving}
                      className="mr-auto grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black text-white transition hover:bg-black/90 disabled:cursor-wait disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-white/90"
                      aria-label="تایید و ثبت"
                      title="تایید و ثبت"
                    >
                      <img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" />
                    </button>
                  </div>
                </>
              ) : (
                <>
              <div className="rounded-2xl border border-black/10 bg-black/[0.025] p-3 space-y-3 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="text-sm font-semibold text-neutral-800 dark:text-white/85">کسور</div>
                <div className="grid grid-cols-1 gap-3 items-start md:grid-cols-3">
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">استهلاک پیش پرداخت</label>
                    <AmountInputWithMeta
                      value={prepaymentDepreciation}
                      onChange={(e) => setPrepaymentDepreciation(formatAmountInput(e.target.value))}
                      metaLabel={selectedCurrencyMetaLabel}
                    />
                    <div className="mt-1 h-4 text-[11px] text-transparent">.</div>
                  </div>
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">سپرده بیمه</label>
                    <AmountInputWithMeta
                      value={formatComputedAmount(insuranceDepositNumber)}
                      readOnly
                      metaLabel={selectedCurrencyMetaLabel}
                    />
                    <div className="mt-1 h-4 text-[11px] text-black/50 dark:text-neutral-400">
                      درصد قرارداد: {toFaDigits(insuranceDepositPercent || 0)}%
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-neutral-600 dark:text-white/60">سپرده حسن انجام کار</label>
                    <AmountInputWithMeta
                      value={formatComputedAmount(performanceDepositNumber)}
                      readOnly
                      metaLabel={selectedCurrencyMetaLabel}
                    />
                    <div className="mt-1 h-4 text-[11px] text-black/50 dark:text-neutral-400">
                      درصد قرارداد: {toFaDigits(performanceDepositPercent || 0)}%
                    </div>
                  </div>
                </div>

                {(otherDebts || []).map((row, idx) => (
                  <div key={row.id} className="grid grid-cols-1 xl:grid-cols-[minmax(280px,420px)_minmax(260px,1fr)_auto] gap-3 items-end">
                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">سایر کسور</label>
                      <AmountInputWithMeta
                        value={row.amount}
                        onChange={(e) => updateOtherDebtRow(row.id, { amount: formatAmountInput(e.target.value) })}
                        metaLabel={selectedCurrencyMetaLabel}
                      />
                    </div>

                    <div>
                      <label className="text-xs text-neutral-600 dark:text-white/60">شرح</label>
                      <input value={row.description} onChange={(e) => updateOtherDebtRow(row.id, { description: e.target.value })} className="mt-1 w-full h-10 rounded-xl px-3 border outline-none bg-white text-neutral-900 border-black/10 dark:bg-white/5 dark:text-white dark:border-white/15" type="text" placeholder="شرح..." />
                    </div>

                    <div className="flex xl:justify-end gap-2">
                      {idx === 0 ? (
                        <button type="button" onClick={addOtherDebtRow} className="h-10 w-10 rounded-xl border border-black/15 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10 grid place-items-center" aria-label="افزودن ردیف سایر کسور" title="افزودن">
                          <img src="/images/icons/afzodan.svg" alt="" className="w-4 h-4 dark:invert" />
                        </button>
                      ) : (
                        <button type="button" onClick={() => removeOtherDebtRow(row.id)} className="h-10 w-10 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-500/10 grid place-items-center" aria-label="حذف این ردیف" title="حذف">
                          <span className="text-xl leading-none">−</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 px-3 xl:grid-cols-[minmax(165px,.9fr)_auto_minmax(145px,.75fr)_minmax(130px,.7fr)_auto] xl:items-end">
                <div>
                  <label className="text-xs text-neutral-600 dark:text-white/60">جمع خالص تایید شده بدون VAT</label>
                  <AmountInputWithMeta value={formatComputedAmount(netWithoutVatNumber)} readOnly metaLabel={selectedCurrencyMetaLabel} />
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-white/60">VAT</label>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {renderVatOption("has", "دارد")}
                    {renderVatOption("none", "ندارد")}
                    {vatStatus === "has" ? (
                      <div className="flex h-10 items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 dark:border-white/15 dark:bg-white/5">
                        <input
                          value={vatPercent}
                          onChange={(e) => setVatPercent(formatAmountInput(e.target.value))}
                          className="w-14 bg-transparent text-center text-xs font-semibold outline-none text-neutral-900 dark:text-white"
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          placeholder="0"
                        />
                        <span className="text-xs font-semibold text-neutral-600 dark:text-white/70">%</span>
                      </div>
                    ) : null}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-white/60">مبلغ VAT</label>
                  <AmountInputWithMeta value={formatComputedAmount(vatAmountNumber)} readOnly metaLabel={selectedCurrencyMetaLabel} />
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-white/60">جمع خالص تایید شده با احتساب VAT</label>
                  <AmountInputWithMeta value={formatComputedAmount(netWithVatNumber)} readOnly metaLabel={selectedCurrencyMetaLabel} />
                </div>
                <div className="flex items-end">
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={openUploadModal} className="relative grid h-10 w-10 place-items-center rounded-xl border border-black/10 bg-white text-neutral-900 transition hover:bg-black/[0.02] dark:border-white/15 dark:bg-white/5 dark:text-white/90 dark:hover:bg-white/10" title="بارگذاری اسناد" aria-label="بارگذاری اسناد">
                      <img src="/images/icons/upload.svg" alt="" className="w-5 h-5 dark:invert" />
                      {uploadedFiles.length ? <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-black px-1 text-[10px] text-white dark:bg-white dark:text-black">{toFaDigits(uploadedFiles.length)}</span> : null}
                    </button>
                    <button type="button" onClick={openRelatedDocumentsModal} className="relative grid h-10 w-10 place-items-center rounded-xl border border-black/10 bg-white text-neutral-900 transition hover:bg-black/[0.02] dark:border-white/15 dark:bg-white/5 dark:text-white/90 dark:hover:bg-white/10" title="اسناد مرتبط" aria-label="اسناد مرتبط">
                      <img src="/images/icons/asnad-mortabet.svg" alt="" className="w-5 h-5 dark:invert" />
                      {relatedLetterIds.length ? <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-black px-1 text-[10px] text-white dark:bg-white dark:text-black">{toFaDigits(relatedLetterIds.length)}</span> : null}
                    </button>
                  </div>
                </div>
              </div>
              <div className="px-3">
                <label htmlFor="statement-notes" className="text-xs text-neutral-600 dark:text-white/60">توضیحات</label>
                <textarea id="statement-notes" value={statementNotes} onChange={(event) => setStatementNotes(event.target.value)} className="mt-1 min-h-20 w-full resize-y rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white" placeholder="توضیحات..." />
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-black/10 pt-3 dark:border-white/10">
                {err && <span role="alert" className="text-xs text-red-600 dark:text-red-400">{err}</span>}
                <button
                  type="button"
                  onClick={handleSaveStatement}
                  disabled={saving}
                  className="mr-auto grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black text-white transition hover:bg-black/90 disabled:cursor-wait disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-white/90"
                  aria-label="تایید و ثبت"
                  title="تایید و ثبت"
                >
                  <img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" />
                </button>
              </div>
              {selectedRelatedLetters.length || uploadedFiles.length ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-black/55 dark:text-white/60">
                  {selectedRelatedLetters.map((letter) => (
                    <span key={String(letterIdOf(letter))} className="max-w-[240px] truncate rounded-lg bg-black/[0.05] px-2 py-1 dark:bg-white/10">
                      {toFaDigits(secretariatNoOf(letter) || letterNoOf(letter) || letterIdOf(letter))}
                      {subjectOf(letter) ? ` - ${subjectOf(letter)}` : ""}
                    </span>
                  ))}
                  {uploadedFiles.map((file, index) => (
                    file?.url ? (
                      <a key={`${file?.id || file?.url}_${index}`} href={file.url} target="_blank" rel="noreferrer" className="max-w-[220px] truncate rounded-lg bg-black/[0.05] px-2 py-1 hover:bg-black/[0.1] dark:bg-white/10 dark:hover:bg-white/15">
                        {file?.name || `فایل ${toFaDigits(index + 1)}`}
                      </a>
                    ) : (
                      <span key={`${file?.name || "file"}_${index}`} className="max-w-[220px] truncate rounded-lg bg-black/[0.05] px-2 py-1 dark:bg-white/10">
                        {file?.name || `فایل ${toFaDigits(index + 1)}`}
                      </span>
                    )
                  ))}
                </div>
              ) : null}
                </>
              )}
            </div>
          )}
          </div>}

          {!formOpen && <div>
                <div className={tablePreset.frame + " shadow-sm"}>
                  <div className="max-h-[55vh] overflow-x-auto overflow-y-auto">
                    <table className="w-full min-w-[1000px] table-fixed text-xs sm:text-sm [&_th]:whitespace-nowrap [&_th]:py-2 [&_th]:text-center [&_td]:min-w-0 [&_td]:py-2 [&_td]:text-center" dir="rtl">
                      <colgroup><col style={{ width: 40 }} /><col style={{ width: 20 }} /><col style={{ width: 65 }} /><col style={{ width: 140 }} /><col style={{ width: 110 }} /><col /><col style={{ width: 120 }} /><col style={{ width: 150 }} /><col style={{ width: 160 }} /></colgroup>
                      <THead><tr className="sticky top-0 z-10 border-b border-[#184a6b] bg-[#184a6b] text-white [&_th]:!text-[14px] [&_th]:!font-semibold [&_th]:!text-white">
                        <TH><input ref={selectAllRef} type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} aria-label="انتخاب همه" /></TH>
                        <TH aria-label="خوانده‌نشده" />
                        <TH><SortableWorksheetHeader label="ردیف" field="number" sort={rowSort} onSort={changeRowSort} /></TH>
                        <TH><SortableWorksheetHeader label="پروژه" field="project" sort={rowSort} onSort={changeRowSort} /></TH><TH>سطح / بابت</TH><TH className="!text-right">موضوع قرارداد</TH>
                        <TH>شماره / تاریخ</TH>
                        <TH>مبلغ</TH><TH className="relative !pl-10">VAT<WorksheetReadingMenu selectedCount={selectedIds.size} canEdit={canModify && selectedIds.size === 1} deleting={deletingSelected} onEdit={editSelectedRow} onDelete={deleteSelectedRows} /></TH>
                      </tr></THead>
                      <tbody className={`${tablePreset.body} [&_tr]:h-12`}>
                        {rowsLoading ? <TR><td colSpan={9} className={`h-20 !text-center ${tablePreset.emptyRow}`}>در حال بارگذاری...</td></TR> : !pageRows.length ? <TR><td colSpan={9} className={`h-24 !text-center ${tablePreset.emptyRow}`}>موردی برای نمایش وجود ندارد.</td></TR> : pageRows.map((row) => {
                          const contract = contractById.get(String(row.contractId));
                          const parent = contractById.get(String(contract?.parentContractId || contract?.parent_contract_id || ""));
                          const rowProject = projects.find((project) => String(project.id) === String(row.raw?.project_id ?? row.raw?.projectId));
                          const level = documentTypeForContract(contract);
                          const isReceipt = row.raw?.kind === "receipts";
                          const basis = isReceipt ? (level === "sub" ? "پرداختی" : "دریافتی") : "صورت وضعیت";
                          const subject = contract?.general?.contractSubject || parent?.general?.contractSubject || row.raw?.contract_subject || "—";
                          const currency = row.raw?.currency_label || readItemLabel(currencyById.get(String(row.currencyId))) || "ریال";
                          const source = row.currencySourceLabel || readItemLabel(currencySourceById.get(String(row.currencySourceId)));
                          const vatCurrency = isReceipt ? (row.raw?.vat_currency_label || readItemLabel(currencyById.get(String(row.raw?.vat_currency_id))) || "ریال") : currency;
                          const vatSource = isReceipt ? (row.raw?.vat_currency_source_label || readItemLabel(currencySourceById.get(String(row.raw?.vat_currency_source_id)))) : source;
                          return <TR key={row.id} onClick={() => openRowDetails(row)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openRowDetails(row); } }} tabIndex={0} className={`cursor-pointer text-center transition-colors hover:bg-black/[0.06] dark:hover:bg-white/15 ${selectedIds.has(String(row.id)) ? "!bg-black/[0.08] dark:!bg-white/15" : ""}`}>
                            <TD><input type="checkbox" checked={selectedIds.has(String(row.id))} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} onChange={() => toggleSelected(row.id)} aria-label="انتخاب" /></TD>
                            <TD>{unreadIds.has(String(row.id)) && <span className="mx-auto block h-2 w-2 rounded-full bg-sky-500" />}</TD>
                            <TD>{toFaDigits(rowNumberById.get(String(row.id)))}</TD><TD>{rowProject ? projectLabel(rowProject) : "—"}</TD>
                            <TD>{contract ? documentTypeLabel(level) : "—"}<span className="block text-xs text-neutral-500 dark:text-neutral-400">{basis}</span></TD>
                            <TD className="!text-right"><div className="w-full break-words text-right font-semibold" dir="auto">{subject}</div><span className="mt-1 block text-right text-xs text-neutral-500 dark:text-neutral-400">{toFaDigits(row.raw?.contract_no || contractNoForRow(contract) || "—")}</span></TD>
                            <TD>{toFaDigits(row.number || "—")}<span className="block text-xs text-neutral-500 dark:text-neutral-400">{toFaDigits(row.date || "—")}</span></TD>
                            <TD><span className="font-semibold">{toFaDigits(formatMoney(isReceipt ? row.receiptAmount : row.grossAmount))}</span><span className="block text-xs text-neutral-500 dark:text-neutral-400">{[currency, source].filter(Boolean).join(" - ")}</span></TD>
                            <TD>{row.raw?.vat_amount != null ? <><span className="font-semibold">{toFaDigits(formatMoney(row.vatAmount))}</span><span className="block text-xs text-neutral-500 dark:text-neutral-400">{[vatCurrency, vatSource].filter(Boolean).join(" - ")}</span></> : "—"}</TD>
                          </TR>;
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-neutral-300 px-2.5 py-2.5 dark:border-neutral-800 sm:px-3">
                    <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <div className="flex items-center justify-between gap-2 text-sm md:justify-start">
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setPage((old) => Math.max(0, old - 1))} disabled={safePage <= 0} className="inline-grid h-9 w-9 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.04] disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" aria-label="صفحه قبل">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 18l6-6-6-6" /></svg>
                          </button>
                          <button type="button" onClick={() => setPage((old) => Math.min(pageCount - 1, old + 1))} disabled={safePage >= pageCount - 1} className="inline-grid h-9 w-9 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.04] disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" aria-label="صفحه بعد">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M15 18l-6-6 6-6" /></svg>
                          </button>
                        </div>
                        <div className="whitespace-nowrap text-black/70 dark:text-neutral-400">{totalRows === 0 ? "۰ از ۰" : `${toFaDigits(startIndex + 1)}–${toFaDigits(endIndex)} از ${toFaDigits(totalRows)}`}</div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm md:justify-start">
                        <span className="text-black/70 dark:text-neutral-400">تعداد در هر صفحه:</span>
                        <div className="inline-flex h-9 overflow-hidden rounded-lg border border-black/10 bg-white dark:border-white/15 dark:bg-white/5">
                          {[10, 25, 100].map((count) => (
                            <button key={count} type="button" onClick={() => { setRowsPerPage(count); setPage(0); }} aria-pressed={rowsPerPage === count} className={`min-w-10 px-2.5 text-sm font-semibold transition sm:px-3 ${rowsPerPage === count ? "bg-[#184a6b] text-white" : "bg-[#184a6b]/10 text-[#184a6b] hover:bg-[#184a6b]/20 dark:text-sky-200"}`}>{toFaDigits(count)}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
          </div>}

          {!formOpen && err ? <div role="alert" className="text-sm text-red-600 dark:text-red-400">{err}</div> : null}
        </div>
        </div>
      </Card>

      {reportOpen && <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={() => setReportOpen(false)}>
        <section role="dialog" aria-modal="true" aria-labelledby="worksheet-report-title" dir="rtl" onClick={(event) => event.stopPropagation()} className="flex max-h-[min(88dvh,800px)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-white/15 dark:bg-neutral-900 dark:text-white">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-black/10 px-6 py-4 dark:border-white/10">
            <h2 id="worksheet-report-title" className="text-lg font-bold">گزارش کاربرگ</h2>
            <button type="button" onClick={() => setReportOpen(false)} aria-label="بستن" className="grid h-9 w-9 place-items-center rounded-xl bg-black text-xl text-white dark:bg-white dark:text-black">×</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">مبنای گزارش</legend>
              <div className="flex gap-4 text-sm">
                <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="report-mode" checked={reportMode === "project"} onChange={() => { setReportMode("project"); setReportFrom(""); setReportTo(""); }} /> پروژه</label>
                <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="report-mode" checked={reportMode === "date"} onChange={() => { setReportMode("date"); setReportProject(""); setReportSearch(""); }} /> تاریخ</label>
              </div>
              {reportMode === "project" ? <div className="mt-3 space-y-2">
                <label className="block text-xs text-neutral-600 dark:text-neutral-300" htmlFor="report-project-search">جستجوی پروژه</label>
                <div className="relative">
                  <input id="report-project-search" role="combobox" aria-expanded={reportProjectListOpen} aria-controls="report-project-options" autoComplete="off" value={reportSearch} onFocus={() => setReportProjectListOpen(true)} onBlur={() => setReportProjectListOpen(false)} onKeyDown={(event) => { if (event.key === "Escape") setReportProjectListOpen(false); }} onChange={(event) => { setReportSearch(event.target.value); setReportProject(""); setReportProjectListOpen(true); }} disabled={projectsLoading} placeholder={projectsLoading ? "در حال بارگذاری..." : "جستجو و انتخاب پروژه"} className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-orange-400 dark:border-white/15 dark:bg-neutral-800" />
                  {reportProjectListOpen && <div id="report-project-options" role="listbox" className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-black/10 bg-white p-1 shadow-inner dark:border-white/15 dark:bg-neutral-800">
                    {(Array.isArray(projects) ? projects : []).filter((project) => /^\d{3}$/.test(toEnDigits(project?.code || "").trim()) && toEnDigits(projectLabel(project)).toLowerCase().includes(toEnDigits(reportProject ? "" : reportSearch).trim().toLowerCase())).map((project) => <button key={String(project.id)} type="button" role="option" aria-selected={String(project.id) === reportProject} onMouseDown={(event) => event.preventDefault()} onClick={() => { setReportProject(String(project.id)); setReportSearch(projectLabel(project)); setReportProjectListOpen(false); }} className="block w-full rounded-lg px-3 py-2 text-right text-sm hover:bg-neutral-100 dark:hover:bg-white/10">{projectLabel(project)}</button>)}
                    {!(Array.isArray(projects) ? projects : []).some((project) => /^\d{3}$/.test(toEnDigits(project?.code || "").trim()) && toEnDigits(projectLabel(project)).toLowerCase().includes(toEnDigits(reportProject ? "" : reportSearch).trim().toLowerCase())) && <div className="px-3 py-2 text-sm text-neutral-500">پروژه‌ای یافت نشد</div>}
                  </div>}
                </div>
              </div> : <div className="mt-3 grid grid-cols-2 gap-3">
                <div><div className="mb-1 text-xs text-neutral-600 dark:text-neutral-300">از تاریخ</div><JalaliPopupDatePicker value={reportFrom} onChange={setReportFrom} /></div>
                <div><div className="mb-1 text-xs text-neutral-600 dark:text-neutral-300">تا تاریخ</div><JalaliPopupDatePicker value={reportTo} onChange={setReportTo} /></div>
              </div>}
            </fieldset>
            <fieldset>
              <legend className="px-1 text-sm font-semibold">نوع قرارداد</legend>
              <div className="flex flex-wrap gap-5 text-sm">{[["main", "اصلی"], ["sub", "فرعی"]].map(([value, label]) => <label key={value} className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={reportLevels.includes(value)} onChange={() => { const nextLevels = reportLevels.includes(value) ? reportLevels.filter((item) => item !== value) : [...reportLevels, value]; const available = [...(nextLevels.includes("main") ? ["statement", "receipts"] : []), ...(nextLevels.includes("sub") ? ["payments"] : [])]; setReportLevels(nextLevels); setReportTypes((current) => current.filter((item) => available.includes(item))); }} />{label}</label>)}</div>
            </fieldset>
            {reportLevels.length > 0 && <fieldset>
              <legend className="px-1 text-sm font-semibold">اطلاعات گزارش</legend>
              <div className="flex flex-wrap gap-5 text-sm">{[["statement", "صورت وضعیت"], ["receipts", "دریافتی‌ها"], ["payments", "پرداختی‌ها"]].filter(([value]) => (value === "statement" || value === "receipts") ? reportLevels.includes("main") : reportLevels.includes("sub")).map(([value, label]) => <label key={value} className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={reportTypes.includes(value)} onChange={() => setReportTypes((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} />{label}</label>)}</div>
            </fieldset>}
          </div>
          </div>
          <div className="flex shrink-0 justify-end gap-2 px-6 py-4">
              <button type="button" onClick={exportWorksheetReportExcel} disabled={rowsLoading || exportingReportExcel} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title={exportingReportExcel ? "در حال ساخت اکسل..." : "خروجی اکسل"} aria-label="خروجی اکسل"><img src="/images/icons8-excel-50.png" alt="" className="h-5 w-5 object-contain" /></button>
              <button type="button" onClick={prepareWorksheetReport} disabled={rowsLoading} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title="خروجی PDF" aria-label="خروجی PDF"><img src="/images/icons/print.svg" alt="" className="h-5 w-5 dark:invert" /></button>
          </div>
        </section>
      </div>}
      {detailRow && <FinancialWorksheetDetailModal
        row={detailRow}
        kind={detailRow.raw?.kind === "receipts" ? "receipts" : "statement"}
        project={detailProject ? projectLabel(detailProject) : ""}
        contract={detailRow.raw?.contract_no || contractNoForRow(contractById.get(String(detailRow.contractId)))}
        currency={readItemLabel(currencyById.get(String(detailRow.currencyId)))}
        currencySource={readItemLabel(currencySourceById.get(String(detailRow.currencySourceId)))}
        receiptTypeLabel={receiptTypeLabel}
        isPayment={documentTypeForContract(contractById.get(String(detailRow.contractId))) === "sub"}
        letters={letters}
        projects={projects}
        api={api}
        onClose={() => setDetailRow(null)}
      />}

      {relatedDocumentsOpen && (
        <RelatedLettersPickerModal
          api={api}
          items={letters}
          loading={lettersLoading}
          query={uploadLetterQuery}
          onQueryChange={setUploadLetterQuery}
          selectedIds={uploadDraftLetterIds}
          onToggle={toggleUploadDraftLetter}
          onClose={() => setRelatedDocumentsOpen(false)}
          onConfirm={() => {
            setRelatedLetterIds(uploadDraftLetterIds);
            setRelatedDocumentsOpen(false);
          }}
        />
      )}

      {uploadOpen && (
        <DocumentUploadModal
          title="بارگذاری اسناد"
          files={(Array.isArray(uploadedFiles) ? uploadedFiles : []).map((file, index) => ({
            id: `worksheet-file-${index}`,
            name: file?.name,
            size: file?.size,
          }))}
          fileRef={uploadInputRef}
          uploading={filesUploading}
          onUpload={uploadWorksheetFiles}
          onRemove={(id) => {
            setUploadedFiles((previous) => {
              const items = Array.isArray(previous) ? previous : [];
              return items.filter((_, index) => `worksheet-file-${index}` !== id);
            });
          }}
          onClose={() => setUploadOpen(false)}
        />
      )}

      {false && uploadOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999]">
            <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setUploadOpen(false)} />
            <div className="absolute inset-0 p-3 md:p-6 flex items-center justify-center">
              <div className="w-[min(980px,calc(100vw-20px))] rounded-2xl border shadow-2xl overflow-hidden border-black/10 bg-white text-neutral-900 dark:border-white/10 dark:bg-neutral-900 dark:text-white">
                <div className="p-4 border-b border-black/10 dark:border-white/10 flex items-center justify-between">
                  <button type="button" onClick={() => setUploadOpen(false)} className="h-10 w-10 rounded-xl bg-black text-white dark:bg-white dark:text-black grid place-items-center" aria-label="بستن" title="بستن">
                    <img src="/images/icons/bastan.svg" alt="" className="w-5 h-5 invert dark:invert-0" />
                  </button>
                  <div className="font-semibold text-sm md:text-base">بارگذاری اسناد</div>
                </div>

                <div className="max-h-[78vh] overflow-y-auto p-4 space-y-4">
                  <div className="rounded-2xl border border-black/10 dark:border-white/10 p-3 space-y-3">
                    <div className="text-sm text-neutral-700 dark:text-white/80">فایل های انتخاب‌شده</div>
                    <div className="rounded-xl border border-black/10 dark:border-white/10 p-2 max-h-44 overflow-y-auto">
                      {!uploadDraftFiles.length ? (
                        <div className="text-sm text-neutral-500 dark:text-white/60 p-3 text-center">فایلی انتخاب نشده است.</div>
                      ) : (
                        <div className="space-y-2">
                          {uploadDraftFiles.map((f, idx) => (
                            <div key={`${f?.name || "file"}_${idx}`} className="flex items-center justify-between rounded-lg px-2 py-1 bg-black/[0.03] dark:bg-white/[0.06]">
                              <div className="text-sm truncate">{f?.name || `فایل ${toFaDigits(idx + 1)}`}</div>
                              <div className="text-xs text-neutral-500 dark:text-white/60 shrink-0">{toFaDigits(formatBytes(f?.size || 0))}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className="rounded-2xl border border-dashed border-black/15 dark:border-white/20 p-6 text-center bg-black/[0.02] dark:bg-white/[0.04]"
                      onDragOver={(e) => {
                        e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        addFilesToDraft(e.dataTransfer?.files);
                      }}
                    >
                      <div className="font-semibold">فایل را اینجا رها کنید</div>
                      <div className="text-sm text-neutral-500 dark:text-white/60 mt-1">یا با دکمه زیر انتخاب کنید (تصویر / PDF)</div>
                      <button type="button" onClick={() => uploadInputRef.current?.click()} className="mt-4 h-10 px-6 rounded-xl bg-black text-white dark:bg-white dark:text-black inline-flex items-center gap-2">
                        انتخاب فایل
                        <img src="/images/icons/upload.svg" alt="" className="w-4 h-4 invert dark:invert-0" />
                      </button>
                      <input
                        ref={uploadInputRef}
                        type="file"
                        multiple
                        accept=".pdf,image/*"
                        className="hidden"
                        onChange={(e) => addFilesToDraft(e.target.files)}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFiles(uploadDraftFiles);
                        setUploadOpen(false);
                      }}
                      className={confirmActionBtnCls}
                      aria-label="تایید"
                      title="تایید"
                    >
                      <img src="/images/icons/check.svg" alt="" className={confirmActionIconCls} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
