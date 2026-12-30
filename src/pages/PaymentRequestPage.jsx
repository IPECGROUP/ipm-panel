import { useNotificationView } from "../hooks/useNotifications.js";
﻿import { confirmationButtonClass, confirmationIconClass } from "../components/ui/confirmationButtonStyle.js";
 // درخواست پرداخت
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import UnifiedTagPicker from "../components/UnifiedTagPicker.jsx";
import { createPortal } from "react-dom";
import { CalendarDays, ExternalLink, FileText, Plus, UserRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Card } from "../components/ui/Card";
import { useAuth } from "../components/AuthProvider";
import { todayJalaliYmd } from "../utils/date";
import { toEnglishDigits } from "../utils/format";
import { useFeatureAccess, useFeatureVisibility } from "../hooks/useFeatureAccess.js";
import TenkhahPage from "./TenkhahPage.jsx";
import DocumentPreviewModal from "../components/DocumentPreviewModal.jsx";
import BudgetTreePickerModal from "../components/BudgetTreePickerModal.jsx";
import { budgetPickerItems } from "../utils/budgetPickerItems.js";
import RelatedLettersPickerModal from "../components/RelatedLettersPickerModal.jsx";
import AdvancedFileUploadModal from "../components/AdvancedFileUploadModal.jsx";
import { AttachmentImageEditor } from "./PettyCashPage.jsx";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const DOC_OPTIONS = [
  ["pre_invoice", "پیش فاکتور"], ["invoice", "فاکتور"],
  ["goods_services", "صورت حساب رسمی کالا و خدمات"],
  ["other_invoice", "صورت حساب غیر رسمی"], ["status_invoice", "صورت وضعیت"],
  ["internal_list", "لیست پرداخت داخلی"], ["gov_salary", "فیش بدهی دولتی"], ["other", "سایر"],
];
const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const STATUS_LABELS = { pending: "در انتظار تأیید", awaiting_payment: "در انتظار پرداخت", approved: "پرداخت شد", rejected: "رد شد", returned: "برگشت خورد", tenkhah_pending: "در انتظار تأیید", tenkhah_charged: "پرداخت شد" };
const STEP_LABELS = {
  requester: "درخواست‌کننده",
  project_control: "برنامه‌ریزی و کنترل پروژه",
  project_manager: "مدیر پروژه",
  accounting: "مالی",
  management: "مدیریت",
  finance_manager: "مدیریت مالی",
  payment_order: "دستور پرداخت",
};
const WAITING_UNIT_LABELS = {
  requester: "درخواست‌کننده",
  // These are unit names, not workflow-step descriptions. Keep the queue
  // label identical to the unit the request is actually waiting for.
  project_control: "برنامه ریزی",
  project_manager: "مدیریت پروژه",
  accounting: "مالی",
  management: "مدیریت",
  finance_manager: "مدیریت مالی",
  payment_order: "واحد دستور پرداخت",
  finance: "مالی",
};
const PAYMENT_WORKFLOW_STEPS = [
  { index: 0, label: "ثبت درخواست" },
  { index: 1, label: "بررسی اولیه (واحد برنامه‌ریزی)" },
  { index: 2, label: "تایید نهایی (مدیریت پروژه)" },
  { index: 3, label: "بررسی اسناد (واحد مالی)" },
  { index: 4, label: "دستور پرداخت (مدیریت ارشد)" },
  { index: 5, label: "ثبت پرداخت (واحد مالی)" },
];
const PAYMENT_METHOD_OPTIONS = ["واریز بانکی - فیش", "واریز بانکی - اینترنت بانک", "صدور چک", "بصورت نقدی"];
const PAGE_ICON = "/images/icons/darkhast-pardakht.svg";
const inputClass = "w-full h-11 rounded-xl border border-black/10 bg-white px-3 text-sm text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white";
const today = () => todayJalaliYmd().replaceAll("-", "/");
const emptyForm = () => ({
  dateJalali: today(), scope: "projects", projectId: "", budgetCode: "", title: "", description: "",
  amount: "", exchangeRate: "1", cashAmount: "", cashDateJalali: "", creditPay: "", beneficiaryName: "", bankInfo: "",
  docId: "", docOther: "", docNumber: "", docDateJalali: "",
  currencyTypeId: "", currencySourceId: "", attachments: [], relatedLetterIds: [], hasSupplyRequest: "no", supplyRequestId: "", targetAssigneeUserId: "",
});
function canChangeAmount(item, userId) {
  if (item.canEdit !== true) return false;
  if (Number(item.createdById) !== Number(userId)) return true;
  if (item.status !== "pending" || item.requesterCanEditAmount === false) return false;
  // Older API responses include workflow history without the amount permission.
  const history = item.historyJson ?? item.history_json;
  if (!Array.isArray(history)) return item.requesterCanEditAmount === true;
  return !history.some((entry) => ["approved", "rejected", "returned"].includes(entry?.type));
}

const formFromItem = (item = {}) => ({
  dateJalali: String(item.dateFa || item.dateJalali || item.date_jalali || today()).replaceAll("-", "/"),
  scope: "projects",
  projectId: item.projectId != null ? String(item.projectId) : "",
  budgetCode: item.budgetCode || "",
  title: item.title || "",
  description: item.description || "",
  amount: item.currencyTypeId ? decimalMoney(item.amount || "", true) : money(String(item.amount || "").split(".")[0]),
  exchangeRate: money(item.exchangeRate || ""),
  rialAmount: money(item.rialAmount || item.amount || ""),
  cashAmount: money(item.cashText || item.cashAmount || ""),
  cashDateJalali: item.cashDate || item.cashDateJalali || "",
  creditPay: item.creditPay || "",
  beneficiaryName: item.beneficiaryName || "",
  bankInfo: item.bankInfo || "",
  docId: item.docId || "",
  docOther: item.docOther || "",
  docNumber: item.docNumber || "",
  docDateJalali: item.docDateJalali || item.docDate || "",
  currencyTypeId: item.currencyTypeId != null ? String(item.currencyTypeId) : "",
  currencySourceId: item.currencySourceId != null ? String(item.currencySourceId) : "",
  attachments: Array.isArray(item.attachments) ? item.attachments : [],
  relatedLetterIds: Array.isArray(item.relatedLetterIds) ? item.relatedLetterIds.map(String) : [],
  hasSupplyRequest: item.hasSupplyRequest === "yes" || item.supplyRequestId ? "yes" : "no",
  supplyRequestId: item.supplyRequestId != null ? String(item.supplyRequestId) : "",
});

function toFa(value) { return String(value ?? "").replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]); }
function amountDigits(value) { return toEnglishDigits(String(value || "")).replace(/[^\d]/g, ""); }
function parseAmount(value) {
  const digits = amountDigits(value);
  return digits ? Number(digits) : 0;
}
function money(value) {
  const digits = amountDigits(value);
  // Never turn a monetary value into Number here: Numbers lose digits beyond
  // MAX_SAFE_INTEGER and were changing long sequences entered by the user.
  return digits && BigInt(digits) > 0n ? BigInt(digits).toLocaleString("en-US") : "";
}
function hasPositiveAmount(value) {
  const digits = amountDigits(value);
  return Boolean(digits) && BigInt(digits) > 0n;
}
function decimalMoney(value, fixed = false) {
  const normalized = toEnglishDigits(String(value ?? ""))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/[٬,\s]/g, "")
    .replace(/[^\d.]/g, "");
  if (!normalized) return "";
  const hasDecimalPoint = normalized.includes(".");
  const [wholePart = "", ...fractionParts] = normalized.split(".");
  const wholeDigits = wholePart.replace(/\D/g, "") || "0";
  const fraction = fractionParts.join("").replace(/\D/g, "").slice(0, 2); 
  const formattedWhole = BigInt(wholeDigits).toLocaleString("en-US");
  if (fixed) return `${formattedWhole}.${fraction.padEnd(2, "0")}`;
  return hasDecimalPoint ? `${formattedWhole}.${fraction}` : formattedWhole;
}
function decimalMinorUnits(value) {
  const normalized = decimalMoney(value).replace(/,/g, "");
  const match = normalized.match(/^(\d+)(?:\.(\d{0,2}))?$/);
  if (!match) return 0n;
  return BigInt(match[1]) * 100n + BigInt(String(match[2] || "").padEnd(2, "0"));
}
function decimalRequestValue(value) {
  const normalized = decimalMoney(value).replace(/,/g, "");
  const match = normalized.match(/^(\d+)(?:\.(\d{0,2}))?$/);
  if (!match) return "";
  return `${BigInt(match[1]).toString()}.${String(match[2] || "").padEnd(2, "0")}`;
}

function paymentActionAmount(value, currencyTypeId) {
  return currencyTypeId ? decimalRequestValue(value) : amountDigits(value);
}
function paymentRequestCreateErrorMessage(code) {
  const messages = {
    supply_request_awaiting_your_approval: "این درخواست تامین در انتظار تایید توسط شماست لطفا ابتدا از صفحه درخواست تامین این مورد را بررسی کنید.",
    project_required: "پروژه را انتخاب کنید.",
    budget_code_required: "کد بودجه را انتخاب کنید.",
    title_required: "موضوع درخواست را وارد کنید.",
    amount_must_be_positive: "مبلغ درخواست باید بیشتر از صفر باشد.",
    exchange_rate_required: "نرخ ارز را وارد کنید.",
    amount_exceeds_project_liquidity: "مبلغ درخواست نمی‌تواند بیشتر از مانده نقدینگی پروژه باشد.",
    workflow_unit_users_not_found: "برای واحد بعدیِ گردش کار، کاربر فعالی تعیین نشده است. ابتدا کاربر آن واحد را در مدیریت دسترسی‌ها تعیین کنید.",
    target_assignee_required: "گیرنده درخواست پرداخت را انتخاب کنید.",
    target_assignee_invalid: "کاربر انتخاب‌شده گیرنده معتبر این مرحله نیست. فهرست را به‌روزرسانی و دوباره انتخاب کنید.",
    serial_generation_failed: "شماره درخواست تولید نشد. از فعال‌بودن کد پروژه اطمینان بگیرید.",
    invalid_doc_type: "نوع سند انتخاب‌شده برای درخواست پرداخت معتبر نیست.",
  };
  return messages[code] || "ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید.";
}
function supplyApprovalPendingForUser(item, userId) {
  return item?.status === "pending" && item?.currentStepRoleKey === "project_manager" &&
    Number(item.currentAssigneeUserId) === Number(userId);
}
function minorUnitsToDecimal(minorUnits) {
  const value = BigInt(minorUnits || 0);
  const whole = value / 100n;
  const fraction = String(value % 100n).padStart(2, "0");
  return fraction === "00" ? whole.toString() : `${whole}.${fraction}`;
}
function exactRialMoney(value) {
  const formatted = decimalMoney(value, true) || "0.00";
  return formatted.endsWith(".00") ? formatted.slice(0, -3) : formatted;
}
function paymentRequestAmount(value, showCurrencyDecimals = false) {
  return showCurrencyDecimals ? (decimalMoney(value, true) || "0.00") : (money(String(value ?? "").split(".")[0]) || "0");
}
function normalizeCode(value) { return toEnglishDigits(String(value || "")).trim(); }
function normalizeBudgetCode(value = "") {
  return normalizeCode(value)
    .toUpperCase()
    .replace(/[^\d.-]/g, "-")
    .replace(/[.-]+/g, "-")
    .replace(/^-/, "")
    .replace(/-$/, "");
}
function budgetCodeForProject(value = "", projectCode = "") {
  const code = normalizeBudgetCode(value);
  const prefix = normalizeBudgetCode(projectCode);
  if (!code || !prefix) return code;
  if (code === prefix || code.startsWith(`${prefix}-`)) return code;
  return `${prefix}-${code}`;
}
function normalizeDigits(value = "") { return toEnglishDigits(String(value ?? "")).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)); }
// Older payment requests stored the letter's previous/internal number instead
// of its database id.  Keep both forms resolvable so historic records point to
// the same letter as the document-management search.
function letterLookupKeys(letter) {
  return [letter?.relationRef, letter?.relation_ref, letter?.id, letter?.letterNo, letter?.letter_no, letter?.secretariatNo, letter?.secretariat_no]
    .map((value) => normalizeDigits(value).trim())
    .filter(Boolean);
}
function jalaliYY(value = today()) {
  const year = normalizeDigits(value).match(/^(\d{4})/)?.[1] || "1400";
  return year.slice(-2);
}
function normalizeProjectCode(value = "") {
  return normalizeBudgetCode(value);
}
function displayPaymentSerial(item, projects = []) {
  const savedSerial = String(item?.serial || "").trim();
  const serial = normalizeDigits(savedSerial).replace(/\s+/g, "");
  const project = projects.find((row) => String(row?.id) === String(item?.projectId));
  const projectCode = normalizeProjectCode(project?.code || item?.projectCode || "");
  if (!projectCode || /^\d{2}\/\d{3}\/\d{4}$/.test(serial)) return savedSerial || "—";
  const legacyMatch = serial.match(/^(\d{2})\/(\d{4})$/);
  return legacyMatch ? `${legacyMatch[1]}/${projectCode}/${legacyMatch[2]}` : (savedSerial || "—");
}
function isActiveProject(project) {
  const value = project?.isActive ?? project?.is_active ?? project?.active;
  return value === true || value === 1 || String(value).toLowerCase() === "true" || String(value) === "1";
}
// Only genuine three-digit project codes are main projects. Do not normalize
// before this check: legacy codes such as `IMP-489dbv` would otherwise become
// `489` and incorrectly appear as a selectable project.
function isMainProject(project) {
  return /^\d{3}$/.test(toEnglishDigits(String(project?.code ?? "")).trim());
}
function normalizeWorkflowUnitName(value = "") {
  return String(value).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();
}
const WORKFLOW_UNIT_NAMES = {
  project_control: "برنامه ریزی",
  project_manager: "مدیریت پروژه ها",
  accounting: ["مالی", "مالی و حسابداری"],
  management: "مدیریت",
};
function roleIdsForWorkflowUnit(unitRoleItems, roleKey) {
  const configuredNames = Array.isArray(WORKFLOW_UNIT_NAMES[roleKey]) ? WORKFLOW_UNIT_NAMES[roleKey] : [WORKFLOW_UNIT_NAMES[roleKey]];
  const expectedNames = new Set(configuredNames.map(normalizeWorkflowUnitName));
  const unit = (Array.isArray(unitRoleItems) ? unitRoleItems : []).find((item) => expectedNames.has(normalizeWorkflowUnitName(item?.name || item?.label)));
  return new Set((unit?.roles || []).map((role) => String(role?.id)).filter(Boolean));
}
function usersForWorkflowUnit(unitRoleItems, assignments, roleKey) {
  const roleIds = roleIdsForWorkflowUnit(unitRoleItems, roleKey);
  if (!roleIds.size) return [];
  return (Array.isArray(assignments) ? assignments : [])
    .filter((candidate) => candidate?.isActive !== false && (candidate?.roles || []).some((role) => roleIds.has(String(role?.id))))
    .map((candidate) => ({ id: candidate.id, name: candidate.name, username: candidate.username, email: candidate.email }));
}
function itemLabel(item) { return item?.title || item?.name || item?.label || item?.code || `#${item?.id}`; }
function currencyOptionKey(item) {
  // Currency records created in older versions may keep the displayed title
  // in a field other than `title`. Check the whole record so those variants
  // cannot add a second Rial next to the built-in Rial option.
  const value = [itemLabel(item), ...Object.values(item || {})]
    .join(" ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return /ریال|rial|﷼|(^|\s)irr(\s|$)/i.test(value) ? "rial" : value;
}
function uniqueCurrencyTypes(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter((item) => {
    const key = currencyOptionKey(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function projectLabel(project) {
  const code = normalizeProjectCode(project?.code);
  return `${code}${project?.name || project?.title ? ` - ${project.name || project.title}` : ""}`;
}
function formatSheba(value) {
  const raw = normalizeDigits(value).toUpperCase().replace(/^IR/i, "").replace(/[^0-9]/g, "").slice(0, 24);
  const groups = [];
  if (raw.slice(0, 2)) groups.push(raw.slice(0, 2));
  for (let i = 2; i < 22; i += 4) {
    const part = raw.slice(i, i + 4);
    if (part) groups.push(part);
  }
  const tail = raw.slice(22, 24);
  if (tail) groups.push(tail);
  return `IR${groups.length ? `-${groups.join("-")}` : ""}`;
}

function tenkhahTableRow(item) {
  const status = item?.status === "charged"
    ? "tenkhah_charged"
    : ["approved", "rejected", "returned"].includes(item?.status)
      ? item.status
      : "tenkhah_pending";
  return {
    ...item,
    id: `tenkhah-${item.id}`,
    sourceId: item.id,
    requestType: "tenkhah",
    serial: item.requestNumber || `TNK-${item.id}`,
    dateFa: item.requestDate || "",
    amount: item.chargedAmount || item.requestedAmount || 0,
    title: item.purpose || "تنخواه",
    createdByName: item.requesterName || item.createdByName || "—",
    currencyName: item.currency || "ریال",
    displayStatus: status,
    projectName: item.projectName || "",
    projectCode: item.projectCode || "",
  };
}

function escapePdfHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function pdfAttachmentLabel(value) {
  return String(value ?? "");
}

function isHeicAttachment(file) {
  const type = String(file?.type || file?.mimeType || "").toLowerCase();
  const name = String(file?.name || file?.originalName || file?.filename || file?.url || file?.path || "");
  return /image\/hei[cf]/.test(type) || /\.hei[cf](?:[?#]|$)/i.test(name);
}

function attachmentViewUrl(file) {
  const rawUrl = String(file?.url || file?.path || "").trim();
  if (!isHeicAttachment(file) || !rawUrl) return rawUrl;
  const name = rawUrl.split(/[?#]/, 1)[0].split("/").pop();
  return name ? `/api/upload/payment-doc/preview?name=${encodeURIComponent(name)}` : rawUrl;
}

function isImageAttachment(file) {
  const type = String(file?.type || file?.mimeType || "").toLowerCase();
  const name = String(file?.name || file?.originalName || file?.filename || file?.url || file?.path || "");
  return type.startsWith("image/") || /\.(?:avif|bmp|gif|hei[cf]|jpe?g|jfif|jifi|png|svg|webp)(?:[?#]|$)/i.test(name);
}

function printImageAttachment(file) {
  const url = attachmentViewUrl(file);
  if (!url) return;
  const printWindow = window.open("", "_blank", "width=1000,height=800");
  if (!printWindow) return;
  const doc = printWindow.document;
  doc.title = file?.name || "پیوست تصویری";
  const style = doc.createElement("style");
  style.textContent = "@page{margin:10mm}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center}img{display:block;max-width:100%;max-height:100vh;object-fit:contain;break-inside:avoid}";
  doc.head.appendChild(style);
  const image = doc.createElement("img");
  image.alt = file?.name || "پیوست تصویری";
  image.onload = () => { printWindow.focus(); printWindow.print(); };
  image.onerror = () => { doc.body.textContent = "بارگذاری تصویر برای چاپ ممکن نشد."; };
  doc.body.appendChild(image);
  image.src = new URL(url, window.location.href).href;
}

function ImageAttachmentViewer({ file, onClose }) {
  const [zoom, setZoom] = useState(1);
  const previewUrl = attachmentViewUrl(file);
  const originalUrl = String(file?.url || file?.path || "").trim();
  const name = file?.name || file?.originalName || "پیوست تصویری";
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  return createPortal(<div className="fixed inset-0 z-[10001] flex flex-col bg-neutral-950 text-white" dir="rtl" role="dialog" aria-modal="true" aria-label={`نمایش ${name}`}>
    <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-white/15 px-3 py-2 sm:px-5">
      <strong className="min-w-0 flex-1 truncate text-sm" title={name}>{name}</strong>
      <button type="button" onClick={() => setZoom((value) => Math.max(0.25, Math.round((value - 0.25) * 100) / 100))} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm" aria-label="کوچک‌نمایی">−</button>
      <button type="button" onClick={() => setZoom(1)} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm" title="اندازه اصلی">{Math.round(zoom * 100)}٪</button>
      <button type="button" onClick={() => setZoom((value) => Math.min(4, Math.round((value + 0.25) * 100) / 100))} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm" aria-label="بزرگ‌نمایی">+</button>
      {originalUrl && <a href={originalUrl} download={name} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm hover:bg-white/10">دانلود</a>}
      <button type="button" onClick={() => printImageAttachment(file)} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm hover:bg-white/10">چاپ</button>
      <button type="button" onClick={onClose} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm hover:bg-white/10" aria-label="بستن نمایش تصویر">×</button>
    </div>
    <div className="min-h-0 flex-1 overflow-auto p-3 text-center sm:p-5">
      <img src={previewUrl} alt={name} className="mx-auto h-auto max-w-none" style={{ width: `${zoom * 100}%` }} />
    </div>
  </div>, document.body);
}

function registrationMessage(info) {
  if (!info) return "";
  const date = info.dateJalali || info.date || "";
  const time = info.time || "";
  const userName = info.userName || info.username || "کاربر";
  const unitName = info.unitName || "نامشخص";
  const roleName = info.roleName || "";
  return `درخواست شما در تاریخ ${toFa(String(date).replaceAll("-", "/"))} در ساعت ${toFa(time)} توسط ${userName}${roleName ? ` با نقش ${roleName}` : ""} واحد ${unitName} ثبت گردید`;
}

function clientRegistrationInfo() {
  const now = new Date();
  const dateJalali = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const time = new Intl.DateTimeFormat("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return {
    dateJalali: normalizeDigits(dateJalali).replaceAll("-", "/"),
    time: normalizeDigits(time),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
  };
}

function JalaliPopupDatePicker({ value, onChange, disablePast = false }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const popupRef = useRef(null);
  const [position, setPosition] = useState({ top: 0, right: 0 });
  const current = useMemo(() => {
    const [y, m, d] = today().split("/").map(Number);
    return { y, m, d };
  }, []);
  const parts = String(value || "").match(/^(\d{4})[/-](\d{2})[/-](\d{2})$/);
  const [year, setYear] = useState(parts ? Number(parts[1]) : current.y);
  const [month, setMonth] = useState(parts ? Number(parts[2]) : current.m);
  const [day, setDay] = useState(parts ? Number(parts[3]) : current.d);
  const daysInMonth = month <= 6 ? 31 : month <= 11 ? 30 : 29;

  useEffect(() => { if (day > daysInMonth) setDay(daysInMonth); }, [day, daysInMonth]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!popupRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (!open || !buttonRef.current) return undefined;
    const place = () => {
      const rect = buttonRef.current.getBoundingClientRect();
      setPosition({ top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 330)), right: Math.max(8, window.innerWidth - rect.right) });
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); document.removeEventListener("scroll", place, true); };
  }, [open]);

  const confirm = () => {
    const picked = `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
    if (disablePast && picked <= today()) return;
    onChange(picked);
    setOpen(false);
  };
  return <>
    <button ref={buttonRef} type="button" onClick={() => setOpen((old) => !old)} className={`${inputClass} flex items-center justify-between text-right`}>
      <span className={value ? "" : "text-neutral-400"}>{value ? toFa(value) : "انتخاب تاریخ..."}</span>
      <img src="/images/icons/tarikh.svg" alt="" className="h-5 w-5 dark:invert" />
    </button>
    {open && createPortal(
      <div ref={popupRef} dir="rtl" style={{ top: position.top, right: position.right }} className="fixed z-[9999] w-[min(420px,calc(100vw-24px))] rounded-2xl border border-black/10 bg-white p-4 text-neutral-900 shadow-xl dark:border-white/10 dark:bg-neutral-900 dark:text-white">
        <div className="mb-3 flex items-center justify-between"><b className="text-sm">انتخاب تاریخ</b><button type="button" onClick={() => setOpen(false)} className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10">×</button></div>
        <div className="grid grid-cols-3 gap-3">
          <DateSelect label="روز" value={day} onChange={setDay} items={Array.from({ length: daysInMonth }, (_, i) => [i + 1, toFa(i + 1)])} />
          <DateSelect label="ماه" value={month} onChange={setMonth} items={MONTHS.map((label, i) => [i + 1, label])} />
          <DateSelect label="سال" value={year} onChange={setYear} items={Array.from({ length: 31 }, (_, i) => [current.y - 10 + i, toFa(current.y - 10 + i)])} />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="rounded-xl border border-black/10 px-4 py-2 text-sm dark:border-white/10">پاک کردن</button>
          <button type="button" onClick={confirm} className="rounded-xl bg-neutral-900 px-5 py-2 text-sm text-white dark:bg-white dark:text-neutral-900">تأیید</button>
        </div>
      </div>, document.body
    )}
  </>;
}

function DateSelect({ label, value, onChange, items }) {
  return <label className="text-xs text-neutral-600 dark:text-neutral-300">{label}
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${inputClass} mt-1`}>
      {items.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>;
}

export default function PaymentRequestPage() {
  useFeatureVisibility("درخواست پرداخت", { "افزودن": "افزودن" });
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedRequestId = searchParams.get("request") || "";
  const requestedNotificationTarget = searchParams.get("notificationTarget") || "";
  const openedRequestRef = useRef("");
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [requestType, setRequestType] = useState("normal");
  const [items, setItems] = useState([]);
  const [tenkhahItems, setTenkhahItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [numberSortDir, setNumberSortDir] = useState("desc");
  const [dateSortDir, setDateSortDir] = useState("desc");
  const [sortColumn, setSortColumn] = useState("number");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(0);
  const [projects, setProjects] = useState([]);
  const [budgetItems, setBudgetItems] = useState([]);
  const [budgetNames, setBudgetNames] = useState(() => new Map());
  const [budgetPickerOpen, setBudgetPickerOpen] = useState(false);
  const [budgetPickerQuery, setBudgetPickerQuery] = useState("");
  const [projectLiquidityRemaining, setProjectLiquidityRemaining] = useState(null);
  const [projectLiquidityLoading, setProjectLiquidityLoading] = useState(false);
  const [supplyRequests, setSupplyRequests] = useState([]);
  const [supplyPickerOpen, setSupplyPickerOpen] = useState(false);
  const [supplyPickerQuery, setSupplyPickerQuery] = useState("");
  const [supplyPickerPage, setSupplyPickerPage] = useState(1);
  const [supplyPickerLoading, setSupplyPickerLoading] = useState(false);
  const [supplyPickerHasMore, setSupplyPickerHasMore] = useState(false);
  const [supplyApprovalWarning, setSupplyApprovalWarning] = useState(false);
  const [letterPickerOpen, setLetterPickerOpen] = useState(false);
  const [letterPickerQuery, setLetterPickerQuery] = useState("");
  const [letters, setLetters] = useState([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const [currencyTypes, setCurrencyTypes] = useState([]);
  const [currencySources, setCurrencySources] = useState([]);
  const [financialDocumentTypes, setFinancialDocumentTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [paymentAttachmentEditor, setPaymentAttachmentEditor] = useState(null);
  const [paymentAttachmentQueue, setPaymentAttachmentQueue] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitNotice, setSubmitNotice] = useState(null);
  const [selected, setSelected] = useState(null);
  const [selectedTenkhah, setSelectedTenkhah] = useState(null);
  useNotificationView("payment_request", selected);
  useNotificationView("tenkhah", selectedTenkhah);
  const [filterQuery, setFilterQuery] = useState("");
  const { can } = useFeatureAccess("درخواست پرداخت");
  const canViewAllRequests = can("همه درخواست‌ها");
  const showAllRequests = canViewAllRequests && searchParams.get("allRequests") === "1";
  const listVersion = useRef(0);
  const [filterQuick, setFilterQuick] = useState("");
  const [filterOwnership, setFilterOwnership] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterUnread, setFilterUnread] = useState(false);
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [exportingExcel, setExportingExcel] = useState(false);
  const [filterTagIds, setFilterTagIds] = useState([]);
  const [pinnedFilterTagIds, setPinnedFilterTagIds] = useState([]);
  const [tags, setTags] = useState([]);
  const [tagPickOpen, setTagPickOpen] = useState(false);
  const [tagPickSearch, setTagPickSearch] = useState("");
  const [actionNote, setActionNote] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const actionInFlightRef = useRef(false);
  const [seenIncomingIds, setSeenIncomingIds] = useState(() => new Set());
  const [manualUnreadIds, setManualUnreadIds] = useState(() => new Set());
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [createRecipients, setCreateRecipients] = useState({ targetRoleKey: null, users: [] });
  const [createRecipientsLoading, setCreateRecipientsLoading] = useState(false);
  const selectedProject = useMemo(
    () => projects.find((project) => String(project.id) === String(form.projectId)),
    [form.projectId, projects]
  );
  const serial = useMemo(() => {
    const yy = jalaliYY(form.dateJalali);
    const projectCode = normalizeProjectCode(selectedProject?.code);
    let maxSeq = 0;
    const re = new RegExp(`^${yy}/(?:\\d{3}/)?(\\d{4})$`);
    [...items, ...tenkhahItems.map(tenkhahTableRow)].forEach((item) => {
      const match = normalizeDigits(item?.serial || "").match(re);
      if (match) maxSeq = Math.max(maxSeq, Number(match[1]) || 0);
    });
    const sequence = String(maxSeq + 1).padStart(4, "0");
    return projectCode ? `${yy}/${projectCode}/${sequence}` : `${yy}/${sequence}`;
  }, [form.dateJalali, items, selectedProject?.code, tenkhahItems]);
  const isRialCurrency = !form.currencyTypeId;
  const amount = isRialCurrency ? amountDigits(form.amount) : decimalRequestValue(form.amount);
  const amountMinorBI = isRialCurrency ? BigInt(amount || "0") * 100n : decimalMinorUnits(form.amount);
  const exchangeRate = isRialCurrency ? "1" : amountDigits(form.exchangeRate);
  const exchangeRateBI = BigInt(exchangeRate || "0");
  const rialAmountMinorBI = isRialCurrency ? amountMinorBI : amountMinorBI * exchangeRateBI;
  const rialAmount = minorUnitsToDecimal(rialAmountMinorBI);

  const api = useCallback(async (path, options = {}) => {
    const response = await fetch(`/api${path}`, {
      credentials: "include", ...options,
      headers: { "Content-Type": "application/json", ...(user?.id != null ? { "x-user-id": String(user.id) } : {}), ...(options.headers || {}) },
    });
    const text = await response.text();
    let data = {}; try { data = text ? JSON.parse(text) : {}; } catch {}
    if (!response.ok) throw new Error(data.error || data.message || "request_failed");
    return data;
  }, [user?.id]);

  const loadItems = useCallback(async () => {
    const version = ++listVersion.current;
    setLoading(true);
    try {
      const [paymentData, tenkhahData] = await Promise.all([
        api(showAllRequests ? "/requests?allRequests=1" : "/requests?workflowView=1"),
        api("/tenkhah?workflowView=1").catch(() => ({ items: [] })),
      ]);
      if (version !== listVersion.current) return false;
      setItems(Array.isArray(paymentData.items) ? paymentData.items : []);
      setTenkhahItems(Array.isArray(tenkhahData.items) ? tenkhahData.items : []);
    } catch {
      if (version === listVersion.current) setError("دریافت درخواست‌ها انجام نشد.");
      return false;
    } finally {
      if (version === listVersion.current) setLoading(false);
    }
  }, [api, showAllRequests]);

  const focusKey = requestedNotificationTarget + ":" + requestedRequestId;
  const [loadedFocus, setLoadedFocus] = useState("");
  useEffect(() => {
    let active = true;
    setItems([]);
    loadItems().then(ok => { if (active && ok !== false) setLoadedFocus(focusKey); });
    return () => { active = false; };
  }, [loadItems, focusKey]);
  useEffect(() => {
    let active = true;
    api("/cost-breakdown").then((data) => {
      const names = new Map();
      (data.items || []).forEach((row) => {
        const projectId = String(row.projectId ?? row.project_id ?? "");
        const code = budgetCodeForProject(row.budgetCode ?? row.budget_code, row.project?.code);
        if (projectId && code) names.set(`${projectId}:${code}`, String(row.budgetName ?? row.budget_name ?? ""));
      });
      if (active) setBudgetNames(names);
    }).catch(() => { if (active) setBudgetNames(new Map()); });
    return () => { active = false; };
  }, [api]);
  useEffect(() => {
    const refreshTenkhahRows = () => loadItems();
    window.addEventListener("tenkhah-notifications-refresh", refreshTenkhahRows);
    return () => window.removeEventListener("tenkhah-notifications-refresh", refreshTenkhahRows);
  }, [loadItems]);
  useEffect(() => {
    if (!requestedRequestId || loadedFocus !== focusKey || loading || openedRequestRef.current === focusKey) return;
    const requested = items.find((item) => String(item.id) === String(requestedRequestId));
    const requestedTenkhah = requestedNotificationTarget === "tenkhah"
      ? tenkhahItems.find((item) => String(item.id) === String(requestedRequestId))
      : null;
    if (requestedNotificationTarget === "tenkhah" ? !requestedTenkhah : !requested) return;
    openedRequestRef.current = focusKey;
    if (requestedTenkhah) setSelectedTenkhah(tenkhahTableRow(requestedTenkhah));
    else openPreview(requested);
  }, [items, loading, requestedNotificationTarget, requestedRequestId, tenkhahItems, loadedFocus, focusKey]);
  useEffect(() => {
    let cancelled = false;
    setCreateRecipientsLoading(true);
    api(`/requests?nextRecipientsForCreate=1&projectId=${encodeURIComponent(form.projectId || "")}`)
      .then((workflowData) => {
        if (cancelled) return;
        const targetRoleKey = workflowData?.targetRoleKey || "project_control";
        const apiUsers = Array.isArray(workflowData?.users) ? workflowData.users : [];
        setCreateRecipients({ targetRoleKey, users: apiUsers });
      })
      .catch(() => { if (!cancelled) setCreateRecipients({ targetRoleKey: "project_control", users: [] }); })
      .finally(() => { if (!cancelled) setCreateRecipientsLoading(false); });
    return () => { cancelled = true; };
  }, [api, form.projectId, user?.id]);
  useEffect(() => {
    Promise.all(["letters", "projects", "execution"].map((scope) => api(`/tags?scope=${scope}`))).then((groups) => {
      setTags(groups.flatMap((data) => Array.isArray(data?.tags) ? data.tags : []));
    }).catch(() => setTags([]));
  }, [api]);
  useEffect(() => {
    if (!user?.id) return;
    try {
      const raw = localStorage.getItem(`request_filter_tags:payment:u${user.id}`);
      const ids = raw ? JSON.parse(raw) : [];
      setPinnedFilterTagIds(Array.isArray(ids) ? ids.map(String) : []);
    } catch {
      setPinnedFilterTagIds([]);
    }
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    try {
      localStorage.setItem(`request_filter_tags:payment:u${user.id}`, JSON.stringify((pinnedFilterTagIds || []).map(String)));
    } catch {}
  }, [pinnedFilterTagIds, user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    try {
      const stored = JSON.parse(localStorage.getItem(`payment_request_seen_incoming:u${user.id}`) || "[]");
      setSeenIncomingIds(new Set(Array.isArray(stored) ? stored.map(String) : []));
    } catch { setSeenIncomingIds(new Set()); }
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    try {
      const stored = JSON.parse(localStorage.getItem(`payment_request_manual_unread:u${user.id}`) || "[]");
      setManualUnreadIds(new Set(Array.isArray(stored) ? stored.map(String) : []));
    } catch { setManualUnreadIds(new Set()); }
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    try { localStorage.setItem(`payment_request_manual_unread:u${user.id}`, JSON.stringify([...manualUnreadIds])); } catch {}
  }, [manualUnreadIds, user?.id]);
  useEffect(() => {
    Promise.allSettled([
      api("/projects?isActive=true"),
      api("/base/currencies/types"),
      api("/base/currencies/sources"),
      api("/base/financial-options?category=document"),
    ]).then(([pr, t, s, documents]) => {
      if (pr.status === "fulfilled") {
        const mainProjects = (Array.isArray(pr.value.items) ? pr.value.items : pr.value.projects || [])
          .filter((project) => isActiveProject(project) && isMainProject(project))
          .sort((a, b) => normalizeProjectCode(a.code).localeCompare(normalizeProjectCode(b.code), "fa", { numeric: true }));
        setProjects(mainProjects);
      } else setProjects([]);
      if (t.status === "fulfilled") setCurrencyTypes(uniqueCurrencyTypes(t.value.items));
      if (s.status === "fulfilled") setCurrencySources(s.value.items || []);
      if (documents.status === "fulfilled") setFinancialDocumentTypes(Array.isArray(documents.value?.items) ? documents.value.items : []);
      else setFinancialDocumentTypes([]);
    });
  }, [api]);
  useEffect(() => {
    if (!supplyPickerOpen) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSupplyPickerLoading(true);
      try {
        const params = new URLSearchParams({ workflowView: "1", pageSize: "500" });
        if (supplyPickerQuery.trim()) params.set("search", supplyPickerQuery.trim());
        const rows = [];
        let page = 1;
        let hasMore = true;
        while (hasMore && !cancelled) {
          params.set("page", String(page++));
          const data = await api(`/supply-requests?${params}`);
          rows.push(...(Array.isArray(data?.items) ? data.items : []));
          hasMore = Boolean(data?.pagination?.hasMore);
        }
        if (!cancelled) {
          setSupplyRequests(rows);
          setSupplyPickerHasMore(false);
        }
      } catch {
        if (!cancelled) {
          setSupplyRequests([]);
          setSupplyPickerHasMore(false);
        }
      } finally { if (!cancelled) setSupplyPickerLoading(false); }
    }, supplyPickerQuery ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [api, supplyPickerOpen, supplyPickerPage, supplyPickerQuery]);
  useEffect(() => {
    if (!letterPickerOpen || letters.length || lettersLoading) return;
    setLettersLoading(true);
    api("/letters/mine")
      .then((data) => setLetters(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []))
      .catch(() => setLetters([]))
      .finally(() => setLettersLoading(false));
  }, [api, letterPickerOpen, letters.length, lettersLoading]);
  useEffect(() => {
    if (!form.projectId) { setBudgetItems([]); return; }
    let cancelled = false;
    (async () => {
      const selectedProject = projects.find((item) => String(item.id) === String(form.projectId));
      try {
        const costData = await api(`/cost-breakdown?project_id=${encodeURIComponent(form.projectId)}`).catch(() => ({ items: [] }));
        const costItems = Array.isArray(costData?.items) ? costData.items : [];
        const merged = budgetPickerItems(costItems, selectedProject);
        if (!cancelled) setBudgetItems(merged);
      } catch {
        if (!cancelled) setBudgetItems([]);
      }
    })();
    return () => { cancelled = true; };
  }, [api, form.projectId, projects]);
  useEffect(() => {
    if (!form.projectId) {
      setProjectLiquidityRemaining(null);
      setProjectLiquidityLoading(false);
      return;
    }
    let cancelled = false;
    setProjectLiquidityLoading(true);
    api(`/liquidity-allocations?projectId=${encodeURIComponent(form.projectId)}`)
      .then((data) => {
        if (cancelled) return;
        const key = String(form.projectId);
        const budgetMinorUnits = decimalMinorUnits(data?.allocations?.[key] || 0);
        const commitmentMinorUnits = decimalMinorUnits(data?.committed?.[key] || 0);
        setProjectLiquidityRemaining(minorUnitsToDecimal(budgetMinorUnits > commitmentMinorUnits ? budgetMinorUnits - commitmentMinorUnits : 0n));
      })
      .catch(() => { if (!cancelled) setProjectLiquidityRemaining(null); })
      .finally(() => { if (!cancelled) setProjectLiquidityLoading(false); });
    return () => { cancelled = true; };
  }, [api, form.projectId]);

  const setField = (name, value) => { setForm((old) => ({ ...old, [name]: value })); setError(""); setSuccess(""); };

  const uploadFiles = async (fileList, replaceIndex = null) => {
    const files = Array.from(fileList || []);
    if (!files.length) return false;
    setUploading(true); setError("");
    try {
      for (const file of files) {
        const body = new FormData(); body.append("file", file);
        const response = await fetch("/api/upload/payment-doc", { method: "POST", credentials: "include", headers: user?.id != null ? { "x-user-id": String(user.id) } : {}, body });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "upload_failed");
        const uploaded = data.file || data;
        setForm((old) => ({ ...old, attachments: replaceIndex == null
          ? [...old.attachments, uploaded]
          : old.attachments.map((item, index) => index === replaceIndex ? uploaded : item) }));
      }
      return true;
    } catch { setError("آپلود فایل انجام نشد."); return false; }
    finally { setUploading(false); }
  };

  const selectPaymentFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    const editable = files.filter((file) => /\.(jpe?g|jfif|jifi|png|webp|pdf)$/i.test(file.name));
    const other = files.filter((file) => !editable.includes(file));
    if (other.length) await uploadFiles(other);
    if (editable.length) {
      setPaymentAttachmentQueue(editable);
      setPaymentAttachmentEditor({ file: editable[0], sequence: 0 });
      setUploadOpen(false);
    }
  };

  const editPaymentImage = (file, index) => {
    setPaymentAttachmentQueue([]);
    setPaymentAttachmentEditor({ existing: file, index });
    setUploadOpen(false);
  };

  const confirmPaymentAttachment = async (file) => {
    const saved = await uploadFiles([file], paymentAttachmentEditor?.index ?? null);
    if (saved) {
      const remaining = paymentAttachmentEditor?.existing ? paymentAttachmentQueue : paymentAttachmentQueue.slice(1);
      setPaymentAttachmentQueue(remaining);
      if (remaining.length) setPaymentAttachmentEditor({ file: remaining[0], sequence: (paymentAttachmentEditor?.sequence || 0) + 1 });
      else {
        setPaymentAttachmentEditor(null);
        setUploadOpen(true);
      }
    }
  };

  const queueMorePaymentImages = (fileList) => {
    const files = Array.from(fileList || []).filter((file) => /\.(jpe?g|jfif|jifi|png|webp)$/i.test(file.name));
    if (files.length) setPaymentAttachmentQueue((queue) => [...queue, ...files]);
  };

  const removeAttachment = (index) => {
    setForm((old) => ({ ...old, attachments: old.attachments.filter((_, currentIndex) => currentIndex !== index) }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.projectId) return setError("پروژه را انتخاب کنید.");
    if (!form.budgetCode) return setError("کد بودجه را انتخاب کنید.");
    if (!form.title.trim()) return setError("موضوع درخواست را وارد کنید.");
    if (amountMinorBI <= 0n) return setError("مبلغ درخواست باید بیشتر از صفر باشد.");
    if (!isRialCurrency && exchangeRateBI <= 0n) return setError("نرخ ارز را وارد کنید.");
    if (projectLiquidityLoading) return setError("در حال دریافت مانده نقدینگی پروژه هستیم.");
    if (projectLiquidityRemaining == null) return setError("مانده نقدینگی پروژه در دسترس نیست.");
    if (rialAmountMinorBI > decimalMinorUnits(projectLiquidityRemaining || 0)) return setError("مبلغ ریالی درخواست نمی‌تواند بیشتر از مانده نقدینگی پروژه باشد.");
    if (form.hasSupplyRequest === "yes" && !form.supplyRequestId) return setError("درخواست تامین را انتخاب کنید.");
    // مراحل اولیهٔ برنامه‌ریزی، مدیریت و مالی صف واحد هستند؛ در فرم ثبت
    // اولیه هیچ شخصی انتخاب نمی‌شود. انتخاب شخص فقط در مرحله مدیریت پروژه
    // (پس از تأیید برنامه‌ریزی) نمایش داده می‌شود.
    const createTargetIsIndividual = !["project_control", "management", "accounting"].includes(createRecipients.targetRoleKey);
    if (createTargetIsIndividual && createRecipients.users.length && !form.targetAssigneeUserId) return setError("گیرنده درخواست پرداخت را انتخاب کنید.");
    setSubmitting(true); setError(""); setSuccess("");
    try {
      const data = await api("/requests", { method: "POST", body: JSON.stringify({
        ...form, serial, scope: "projects", amount, exchangeRate, rialAmount, cashAmount: null, creditAmount: null,
        currencyTypeId: form.currencyTypeId || null, currencySourceId: form.currencySourceId || null,
        projectId: form.projectId || null,
        targetAssigneeUserId: form.targetAssigneeUserId || null,
        clientRegistrationInfo: clientRegistrationInfo(),
      }) });
      setSubmitNotice(data?.item?.registrationInfo || null);
      setForm(emptyForm()); setSuccess("درخواست با موفقیت ثبت شد."); setShowForm(false); await loadItems();
    } catch (submitError) {
      // The API returns a stable validation code.  Showing its Persian
      // equivalent prevents a 400 response from looking like an unexplained
      // registration failure, especially when workflow assignments are not
      // configured yet.
      if (submitError?.message === "supply_request_awaiting_your_approval") setSupplyApprovalWarning(true);
      else setError(paymentRequestCreateErrorMessage(submitError?.message));
    }
    finally { setSubmitting(false); }
  };

  const openPreview = (item) => {
    if (item?.canAct && Number(item?.createdById) !== Number(user?.id)) {
      setSeenIncomingIds((previous) => {
        const next = new Set(previous);
        next.add(String(item.id));
        try { localStorage.setItem(`payment_request_seen_incoming:u${user.id}`, JSON.stringify([...next])); } catch {}
        return next;
      });
    }
    setManualUnreadIds((previous) => {
      const key = String(item.id);
      if (!previous.has(key)) return previous;
      const next = new Set(previous);
      next.delete(key);
      return next;
    });
    setSelected(item);
    setActionNote("");
    setActionError("");
  };

  const recordAction = async (status, noteOverride = "", extraPayload = {}) => {
    if (!selected || actionBusy || actionInFlightRef.current) return;
    const actionItem = selected;
    actionInFlightRef.current = true;
    // Lock the current preview synchronously.  The next workflow step must
    // never be actionable in this dialog while the current action is saving.
    setSelected((current) => current && Number(current.id) === Number(actionItem.id)
      ? { ...current, canAct: false, __actionLocked: true }
      : current);
    setActionBusy(true);
    setActionError("");
    try {
      const finalNote = String(noteOverride || actionNote || "").trim();
      const data = await api("/requests/status", {
        method: "POST",
        body: JSON.stringify({ id: actionItem.id, status, note: finalNote, ...extraPayload }),
      });
      setActionNote("");
      setSubmitNotice({
        dateJalali: normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())),
        time: normalizeDigits(new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date())),
        userName: user?.name || user?.username || "کاربر",
        unitName: STEP_LABELS[actionItem.currentStepRoleKey] || "واحد مربوطه",
        roleName: status === "approved" ? "تایید کننده" : status === "returned" ? "ارجاع دهنده" : "رد کننده",
      });
      window.dispatchEvent(new CustomEvent("request-notification-completed", {
        detail: { notificationTarget: actionItem.requestType === "tenkhah" ? "tenkhah" : "payment_request", id: actionItem.id },
      }));
      await loadItems();
      setSelected(null);
      return data;
    } catch (err) {
      setSelected((current) => current && Number(current.id) === Number(actionItem.id) ? { ...actionItem } : current);
      setActionError(["forbidden", "reject_not_allowed_for_step", "return_not_allowed_for_step"].includes(err?.message)
        ? "شما اجازه انجام این اقدام را ندارید."
         : err?.message === "active_project_not_found" ? "پروژه انتخاب‌شده فعال نیست."
         : err?.message === "budget_code_not_found" ? "کد بودجه برای پروژه انتخاب‌شده معتبر نیست."
         : err?.message === "serial_conflict" ? "شماره درخواست برای پروژه جدید تکراری است."
         : err?.message === "invalid_serial" ? "شماره درخواست قابل تغییر نیست."
        : err?.message === "amount_exceeds_project_liquidity"
          ? "تعهدات پروژه از نقدینگی قابل استفاده بیشتر است؛ ابتدا مانده پروژه را بررسی کنید."
          : err?.message === "request_changed"
            ? "این درخواست تغییر کرده است. صفحه را تازه‌سازی و دوباره تلاش کنید."
            : "ثبت اقدام انجام نشد.");
    } finally {
      actionInFlightRef.current = false;
      setActionBusy(false);
    }
  };

  const resubmitReturned = async (item, updates, note = "", extraPayload = {}) => {
    if (!item || actionBusy) return;

    setActionBusy(true);
    setActionError("");
    try {
      const finalNote = String(note || "").trim() || "ارسال مجدد درخواست";
      const submitted = await api("/requests/status", {
        method: "POST",
        body: JSON.stringify({ id: item.id, status: "approved", note: finalNote, ...extraPayload }),
      });
      setSelected(null);
      setActionNote("");
      setSubmitNotice({
        dateJalali: normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())),
        time: normalizeDigits(new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date())),
        userName: user?.name || user?.username || "کاربر",
        unitName: "درخواست کننده",
        roleName: "ارسال کننده مجدد",
      });
      window.dispatchEvent(new CustomEvent("request-notification-completed", {
        detail: { notificationTarget: item.requestType === "tenkhah" ? "tenkhah" : "payment_request", id: item.id },
      }));
      await loadItems();
    } catch (err) {
      setActionError(err?.message === "forbidden"
        ? "شما اجازه انجام این اقدام را ندارید."
        : ["amount_must_be_positive", "exchange_rate_required", "amount_exceeds_project_liquidity"].includes(err?.message)
          ? paymentRequestCreateErrorMessage(err.message)
          : "ارسال مجدد درخواست انجام نشد.");
    } finally {
      setActionBusy(false);
    }
  };

  const saveOwnRequestEdit = async (item, updates) => {
    if (!item || actionBusy) return;
    if (!updates.projectId) return setActionError("پروژه را انتخاب کنید.");
    if (!updates.budgetCode) return setActionError("کد بودجه را انتخاب کنید.");
    if (!String(updates.title || "").trim()) return setActionError("موضوع درخواست را وارد کنید.");
    if (updates.hasSupplyRequest === "yes" && !updates.supplyRequestId) return setActionError("درخواست تامین را انتخاب کنید.");
    const editAmount = canChangeAmount(item, user?.id);
    const amount = updates.currencyTypeId ? decimalRequestValue(updates.amount) : amountDigits(updates.amount);
    const amountMinorUnits = updates.currencyTypeId ? decimalMinorUnits(updates.amount) : BigInt(amount || "0") * 100n;
    const exchangeRate = updates.currencyTypeId ? amountDigits(updates.exchangeRate) : "1";
    if (editAmount && amountMinorUnits <= 0n) return setActionError("مبلغ درخواست باید بیشتر از صفر باشد.");
    if (editAmount && BigInt(exchangeRate || "0") <= 0n) return setActionError("نرخ ارز را وارد کنید.");

    setActionBusy(true);
    setActionError("");
    try {
      const data = await api(`/requests/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...updates,
          amount: editAmount ? amount : undefined,
          exchangeRate: editAmount ? exchangeRate : undefined,
          scope: "projects",
          cashAmount: null,
          creditAmount: null,
          currencyTypeId: editAmount ? updates.currencyTypeId || null : undefined,
          currencySourceId: updates.currencySourceId || null,
          projectId: updates.projectId || null,
        }),
      });
      setSelected((current) => current ? { ...current, ...(data.item || {}), __editing: false } : current);
      await loadItems();
    } catch (err) {
      if (["request_changed", "request_already_processed"].includes(err?.message)) {
        const latest = await api(`/requests/${item.id}`).catch(() => null);
        if (latest?.item) setSelected((current) => current ? { ...current, ...latest.item, __editing: false } : current);
        await loadItems();
      }
      if (err?.message === "supply_request_awaiting_your_approval") setSupplyApprovalWarning(true);
      setActionError(err?.message === "supply_request_awaiting_your_approval" ? paymentRequestCreateErrorMessage(err.message)
        : err?.message === "forbidden" ? "شما اجازه ویرایش این درخواست را ندارید."
        : err?.message === "amount_exceeds_project_liquidity" ? paymentRequestCreateErrorMessage(err.message)
        : ["request_changed", "request_already_processed"].includes(err?.message) ? "این درخواست پیش از ثبت ویرایش تغییر کرده یا روی آن اقدام شده است. ویرایش متوقف شد."
        : "ویرایش درخواست انجام نشد.");
    } finally {
      setActionBusy(false);
    }
  };

  const isIncomingForUser = (item) => item.requestType !== "tenkhah" && item.canAct && Number(item.createdById) !== Number(user?.id);
  const isUnreadForUser = (item) => item.requestType !== "tenkhah" && (manualUnreadIds.has(String(item.id)) || (isIncomingForUser(item) && !seenIncomingIds.has(String(item.id))));
  const tableItems = useMemo(() => [...items, ...tenkhahItems.map(tenkhahTableRow)], [items, tenkhahItems]);
  const filteredItems = useMemo(() => filterRequestRows(tableItems, {
    query: filterQuery,
    quick: filterQuick,
    tagIds: filterTagIds,
    ownership: filterOwnership,
    status: filterStatus,
    fromDate: filterFromDate,
    toDate: filterToDate,
    userId: user?.id,
    budgetNames,
  }).filter((item) => !filterUnread || isUnreadForUser(item)), [tableItems, budgetNames, filterFromDate, filterOwnership, filterQuery, filterQuick, filterStatus, filterTagIds, filterToDate, filterUnread, manualUnreadIds, seenIncomingIds, user?.id]);
  const sortedItems = useMemo(() => [...filteredItems].sort((a, b) => {
    if (sortColumn === "date") {
      const dateA = itemDateKey(a);
      const dateB = itemDateKey(b);
      if (!dateA || !dateB) return dateA ? -1 : dateB ? 1 : 0;
      const byDate = dateA.localeCompare(dateB, "en", { numeric: true });
      if (byDate) return dateSortDir === "asc" ? byDate : -byDate;
    }
    const timeOf = (item) => {
      const value = Date.parse(item?.createdAt || item?.created_at || item?.updatedAt || item?.updated_at || "");
      return Number.isFinite(value) ? value : 0;
    };
    const byTime = timeOf(a) - timeOf(b);
    if (byTime) return numberSortDir === "asc" ? byTime : -byTime;
    const byId = Number(a?.id || 0) - Number(b?.id || 0);
    if (byId) return numberSortDir === "asc" ? byId : -byId;
    const bySerial = String(a?.serial || "").localeCompare(String(b?.serial || ""), "fa", { numeric: true, sensitivity: "base" });
    return numberSortDir === "asc" ? bySerial : -bySerial;
  }), [filteredItems, numberSortDir, dateSortDir, sortColumn]);
  const exportFilteredExcel = async () => {
    
    if (!sortedItems.length || exportingExcel) return;
    setExportingExcel(true);
    try {
      const exceljsMod = await import("exceljs");
      const ExcelJS = exceljsMod.default || exceljsMod;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "IPM - مدیریت مالی";
      workbook.lastModifiedBy = "IPM - مدیریت مالی";
      workbook.created = new Date();
      workbook.modified = new Date();
      workbook.company = "IPM";
      workbook.subject = "گزارش درخواست‌های پرداخت";
      workbook.title = "درخواست‌های پرداخت";

      const reportDate = normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date())).replaceAll("-", "/");
      const reportTime = normalizeDigits(new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit", minute: "2-digit", hour12: false,
      }).format(new Date()));
      const excelNumber = (value) => {
        const digits = amountDigits(value);
        if (!digits) return null;
        const big = BigInt(digits);
        return big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(digits) : digits;
      };
      const excelDecimalNumber = (value) => {
        const exact = decimalRequestValue(value);
        if (!exact) return null;
        const [whole] = exact.split(".");
        return BigInt(whole) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(exact) : exact;
      };
      const projectOf = (item) => projects.find((row) => String(row.id) === String(item.projectId));
      const attachmentNames = (item) => (Array.isArray(item.attachments) ? item.attachments : [])
        .map((file, index) => file?.name || file?.originalName || file?.filename || `فایل ${index + 1}`)
        .join("، ");
      const statusOf = (item) => STATUS_LABELS[item.displayStatus || item.status] || item.displayStatus || item.status || "—";
      const currentUnitOf = (item) => WAITING_UNIT_LABELS[item.currentStepRoleKey || item.stage] || statusOf(item);
      const docNameOf = (item) => item.docId === "other"
        ? (item.docOther || "سایر")
        : (DOC_OPTIONS.find(([id]) => id === item.docId)?.[1] || String(item.docId || "").trim() || "—");
      const formatIsoDate = (value) => {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        const day = normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date));
        const time = normalizeDigits(new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date));
        return `${day} ${time}`;
      };

      const headers = [
        "ردیف", "نوع درخواست", "شماره درخواست", "تاریخ درخواست", "پروژه", "کد پروژه", "کد بودجه",
        "موضوع", "شرح درخواست", "مبلغ درخواست", "ارز", "نرخ تبدیل", "مبلغ ریالی", "درخواست‌کننده",
        "نام ذی‌نفع", "شماره شبا", "شرایط پرداخت", "نوع سند", "شماره سند", "تاریخ سند",
        "درخواست تأمین", "وضعیت", "مرحله جاری / در انتظار", "تعداد پیوست", "نام پیوست‌ها",
        "تعداد اسناد مرتبط", "تاریخ ثبت", "آخرین به‌روزرسانی",
      ];
      const sheet = workbook.addWorksheet("درخواست‌ها", {
        views: [{ rightToLeft: true, state: "frozen", ySplit: 4, activeCell: "A5" }],
        pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
        properties: { defaultRowHeight: 22 },
      });
      sheet.mergeCells(1, 1, 1, headers.length);
      const titleCell = sheet.getCell(1, 1);
      titleCell.value = "گزارش جامع درخواست‌های پرداخت";
      titleCell.font = { name: "Tahoma", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
      titleCell.alignment = { horizontal: "center", vertical: "middle" };
      titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };
      sheet.getRow(1).height = 38;
      sheet.mergeCells(2, 1, 2, headers.length);
      const metaCell = sheet.getCell(2, 1);
      metaCell.value = `تاریخ تهیه: ${reportDate} - ${reportTime} | تعداد نتایج: ${sortedItems.length} | بازه: ${filterFromDate || "ابتدا"} تا ${filterToDate || "امروز"}`;
      metaCell.font = { name: "Tahoma", size: 10, color: { argb: "FF374151" } };
      metaCell.alignment = { horizontal: "center", vertical: "middle" };
      metaCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
      sheet.getRow(2).height = 25;
      sheet.getRow(3).height = 8;
      sheet.getRow(4).values = headers;
      sheet.getRow(4).height = 31;
      sheet.getRow(4).eachCell((cell) => {
        cell.font = { name: "Tahoma", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
        cell.border = { bottom: { style: "medium", color: { argb: "FF115E59" } } };
      });

      sortedItems.forEach((item, index) => {
        const project = projectOf(item);
        const isTenkhah = item.requestType === "tenkhah";
        const relatedIds = Array.isArray(item.relatedLetterIds) ? item.relatedLetterIds : [];
        const row = sheet.addRow([
          index + 1,
          isTenkhah ? "تنخواه" : "درخواست پرداخت",
          isTenkhah ? (item.serial || item.requestNumber || "—") : displayPaymentSerial(item, projects),
          String(item.dateFa || item.date_jalali || item.requestDate || "—").replaceAll("-", "/"),
          project?.name || project?.title || item.projectName || "—",
          normalizeProjectCode(project?.code || item.projectCode || "") || "—",
          item.budgetCode || "—",
          item.title || item.purpose || "—",
          item.description || "—",
          !isTenkhah && item.currencyTypeId
            ? excelDecimalNumber(item.amount || item.requestedAmount)
            : excelNumber(item.amount || item.requestedAmount),
          isTenkhah ? (item.currencyName || item.currency || "ریال") : currencyNameOf(item.currencyTypeId, currencyTypes),
          isTenkhah ? null : excelNumber(item.exchangeRate),
          isTenkhah ? null : excelDecimalNumber(item.rialAmount || item.amount),
          item.createdByName || item.requesterName || (item.createdById ? `کاربر #${item.createdById}` : "—"),
          item.beneficiaryName || item.beneficiaryUsername || "—",
          item.bankInfo || "—",
          item.creditPay || "—",
          isTenkhah ? "—" : docNameOf(item),
          item.docNumber || "—",
          item.docDate || item.docDateJalali || "—",
          item.hasSupplyRequest === "yes" || item.supplyRequestId ? (item.supplyRequestId ? `شماره ${item.supplyRequestId}` : "دارد") : "ندارد",
          statusOf(item),
          currentUnitOf(item),
          Array.isArray(item.attachments) ? item.attachments.length : 0,
          attachmentNames(item) || "—",
          relatedIds.length,
          formatIsoDate(item.createdAt),
          formatIsoDate(item.updatedAt),
        ]);
        row.height = 27;
        row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
          cell.font = { name: "Tahoma", size: 9, color: { argb: "FF111827" } };
          cell.alignment = { horizontal: [1, 10, 12, 13, 24, 26].includes(columnNumber) ? "center" : "right", vertical: "middle", wrapText: true };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index % 2 ? "FFF8FAFC" : "FFFFFFFF" } };
          cell.border = {
            top: { style: "hair", color: { argb: "FFD1D5DB" } },
            bottom: { style: "hair", color: { argb: "FFD1D5DB" } },
            left: { style: "hair", color: { argb: "FFE5E7EB" } },
            right: { style: "hair", color: { argb: "FFE5E7EB" } },
          };
        });
        [10, 12, 13].forEach((column) => { row.getCell(column).numFmt = "#,##0"; });
        const statusCell = row.getCell(22);
        const status = item.displayStatus || item.status;
        const statusColors = status === "approved" || status === "tenkhah_charged"
          ? ["FFD1FAE5", "FF047857"] : status === "rejected" ? ["FFFEE2E2", "FFB91C1C"]
            : status === "returned" ? ["FFFEF3C7", "FFB45309"] : ["FFDBEAFE", "FF1D4ED8"];
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: statusColors[0] } };
        statusCell.font = { name: "Tahoma", size: 9, bold: true, color: { argb: statusColors[1] } };
        statusCell.alignment = { horizontal: "center", vertical: "middle" };
      });
      sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
      const widths = [8, 15, 18, 15, 27, 13, 19, 30, 42, 18, 13, 15, 19, 22, 22, 27, 22, 18, 16, 15, 17, 17, 25, 13, 34, 16, 21, 21];
      widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
      sheet.getColumn(3).numFmt = "@";
      sheet.getColumn(6).numFmt = "@";
      sheet.getColumn(7).numFmt = "@";
      sheet.getColumn(16).numFmt = "@";
      sheet.headerFooter.oddFooter = "&Rصفحه &P از &N&Cگزارش درخواست‌های پرداخت&LIPM";

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `payment-requests-${reportDate.replaceAll("/", "-")}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Payment requests Excel export failed", err);
      window.alert("ساخت فایل اکسل انجام نشد. لطفاً دوباره تلاش کنید.");
    } finally {
      setExportingExcel(false);
    }
  };
  const total = sortedItems.length;
  const pageCount = Math.max(1, Math.ceil(total / rowsPerPage));
  const safePage = Math.min(page, pageCount - 1);
  const startIndex = safePage * rowsPerPage;
  const endIndex = Math.min(total, startIndex + rowsPerPage);
  const pageItems = sortedItems.slice(startIndex, endIndex);
  const visibleIds = pageItems.map((item) => String(item.id));
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id)) && !allVisibleSelected;
  const selectedEditableRequest = selectedIds.size === 1
    ? tableItems.find((item) => selectedIds.has(String(item.id)))
    : null;
  const canEditSelectedRequest = Boolean(selectedEditableRequest)
    && (selectedEditableRequest.requestType === "tenkhah"
      ? selectedEditableRequest.canEdit === true
      : selectedEditableRequest.canEdit === true);
  const selectAllRef = useRef(null);
  useEffect(() => { if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected; }, [someVisibleSelected]);
  useEffect(() => { if (page !== safePage) setPage(safePage); }, [page, safePage]);
  const toggleSelectAll = () => setSelectedIds((current) => {
    const next = new Set(current);
    if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
    else visibleIds.forEach((id) => next.add(id));
    return next;
  });
  const toggleSelected = (id) => setSelectedIds((current) => {
    const next = new Set(current);
    const key = String(id);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const setSelectedReadStatus = (unread) => {
    const ids = [...selectedIds].map(String);
    if (!ids.length) return;

    if (unread) {
      setManualUnreadIds((previous) => {
        const next = new Set(previous);
        ids.forEach((id) => next.add(id));
        return next;
      });
    } else {
      setSeenIncomingIds((previous) => {
        const next = new Set(previous);
        ids.forEach((id) => next.add(id));
        try { localStorage.setItem(`payment_request_seen_incoming:u${user.id}`, JSON.stringify([...next])); } catch {}
        return next;
      });
      setManualUnreadIds((previous) => {
        const next = new Set(previous);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }

    setSelectedIds(new Set());
  };

  const editSelectedRequest = () => {
    if (!canEditSelectedRequest) return;
    if (selectedEditableRequest.requestType === "tenkhah") setSelectedTenkhah({ ...selectedEditableRequest, __editing: true });
    else openPreview({ ...selectedEditableRequest, __editing: true });
    setSelectedIds(new Set());
  };

  const deleteSelectedRequests = async () => {
    const selectedRows = tableItems.filter((item) => selectedIds.has(String(item.id)));
    if (!selectedRows.length || deletingSelected) return;
    if (!window.confirm(`آیا ${toFa(selectedRows.length)} درخواست انتخاب‌شده حذف شود؟ این عملیات قابل بازگشت نیست.`)) return;

    setDeletingSelected(true);
    setError("");
    try {
      const results = await Promise.allSettled(selectedRows.map((item) => item.requestType === "tenkhah"
        ? api(`/tenkhah?id=${encodeURIComponent(item.sourceId)}`, { method: "DELETE" })
        : api(`/requests/${encodeURIComponent(item.id)}`, { method: "DELETE" })));
      const deletedKeys = selectedRows.filter((_, index) => results[index].status === "fulfilled").map((item) => String(item.id));
      if (deletedKeys.length) {
        selectedRows.forEach((item, index) => {
          if (results[index].status !== "fulfilled") return;
          window.dispatchEvent(new CustomEvent("request-notification-completed", {
            detail: {
              notificationTarget: item.requestType === "tenkhah" ? "tenkhah" : "payment_request",
              id: item.requestType === "tenkhah" ? item.sourceId : item.id,
            },
          }));
        });
        const deleted = new Set(deletedKeys);
        setItems((previous) => previous.filter((item) => !deleted.has(String(item.id))));
        setTenkhahItems((previous) => previous.filter((item) => !deleted.has(`tenkhah-${item.id}`)));
        setSelectedIds((previous) => new Set([...previous].filter((id) => !deleted.has(String(id)))));
        setManualUnreadIds((previous) => new Set([...previous].filter((id) => !deleted.has(String(id)))));
        setSeenIncomingIds((previous) => new Set([...previous].filter((id) => !deleted.has(String(id)))));
        setSelected((previous) => deleted.has(String(previous?.id)) ? null : previous);
        setSelectedTenkhah((previous) => deleted.has(`tenkhah-${previous?.id}`) ? null : previous);
      }
      const failedReasons = results
        .filter((result) => result.status === "rejected")
        .map((result) => result.reason?.message);
      if (deletedKeys.length !== selectedRows.length) {
        const reason = failedReasons.includes("delete_has_settlements")
          ? "درخواست تنخواه دارای سند تسویه است و قابل حذف نیست."
          : failedReasons.includes("delete_not_allowed")
            ? "فقط تنخواه در انتظار که هنوز هیچ اقدامی روی آن انجام نشده قابل حذف است."
            : failedReasons.includes("forbidden")
              ? "فقط ثبت‌کننده درخواست اجازه حذف آن را دارد."
              : "برخی از موارد انتخاب‌شده حذف نشدند.";
        setError(reason);
      } else {
        setSuccess(`${toFa(deletedKeys.length)} درخواست انتخاب‌شده حذف شد.`);
      }
    } finally {
      setDeletingSelected(false);
    }
  };

  return <div dir="rtl" className="mx-auto min-w-0 max-w-[1400px]">
    <Card className="overflow-hidden rounded-2xl border border-black/10 bg-white p-0 shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-neutral-900 sm:rounded-3xl sm:shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="p-2.5 sm:p-3 md:p-4">
        <div className="mb-4 flex min-w-0 items-center justify-between gap-2 border-b border-black/[0.07] px-0.5 pb-3 dark:border-white/10 sm:mb-5 sm:gap-3 sm:pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-black/10 bg-gradient-to-br from-neutral-50 to-neutral-200/70 shadow-sm dark:border-white/10 dark:from-white/[0.12] dark:to-white/[0.04] sm:h-11 sm:w-11 sm:rounded-2xl">
              <span aria-hidden="true" className="h-5 w-5 bg-[#184a6b] dark:bg-[#8fc4e3] sm:h-6 sm:w-6" style={{ WebkitMask: `url(${PAGE_ICON}) center / contain no-repeat`, mask: `url(${PAGE_ICON}) center / contain no-repeat` }} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-bold tracking-tight text-[#184a6b] dark:text-[#8fc4e3] md:text-lg">درخواست پرداخت</span>
              <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">مدیریت مالی</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { if (!showForm) setForm(emptyForm()); setShowForm((old) => !old); setError(""); setSuccess(""); }} className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${showForm ? "ring-1 ring-black/15 hover:bg-black/5 dark:ring-neutral-800 dark:hover:bg-white/10" : "border border-[#f48120] bg-[#f48120] hover:bg-[#d97018]"}`} title={showForm ? "نمایش لیست" : "افزودن درخواست"}>
              {showForm ? <img src="/images/icons/listdarkhast.svg" alt="" className="h-5 w-5 dark:invert" /> : <Plus aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={2.5} />}
            </button>
          </div>
        </div>

        {showForm && <div className="mb-4 w-full rounded-2xl border border-black/10 bg-neutral-100/80 p-1.5 shadow-inner shadow-black/[0.03] dark:border-white/10 dark:bg-white/[.06] sm:mb-5 sm:w-fit">
          <div className="grid grid-cols-2 items-center gap-1 sm:flex" role="tablist" aria-label="نوع درخواست پرداخت">
            {[['normal', 'عادی'], ['tenkhah', 'تنخواه']].map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={requestType === value} onClick={() => setRequestType(value)} className={`h-10 rounded-xl px-4 text-sm font-semibold transition-all duration-200 sm:h-9 ${requestType === value ? "bg-white text-neutral-950 shadow-sm ring-1 ring-black/[0.06] dark:bg-white dark:text-neutral-900" : "text-neutral-500 hover:bg-white/70 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[.08] dark:hover:text-white"}`}>{label}</button>)}
          </div>
        </div>}

        {showForm && <div className={requestType === "tenkhah" ? "" : "hidden"}><TenkhahPage embedded active={requestType === "tenkhah"} onRequestCreated={async () => { setRequestType("normal"); setShowForm(false); await loadItems(); }} /></div>}

        {showForm && <form onSubmit={submit} className={`mb-5 space-y-4 rounded-2xl border border-black/10 bg-neutral-50/70 p-3 dark:border-white/10 dark:bg-white/[.03] sm:p-4 lg:p-5 ${requestType === "normal" ? "" : "hidden"}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_minmax(220px,1fr)_minmax(210px,0.8fr)]">
            <Field label="پروژه" required><select className={inputClass} value={form.projectId} onChange={(e) => setForm((old) => ({ ...old, projectId: e.target.value, budgetCode: "", targetAssigneeUserId: "" }))}><option value="">انتخاب پروژه</option>{projects.map((item) => <option key={item.id} value={item.id}>{projectLabel(item)}</option>)}</select></Field>
            <Field label="کد بودجه" required><button type="button" disabled={!form.projectId} onClick={() => { setBudgetPickerQuery(""); setBudgetPickerOpen(true); }} className={`${inputClass} flex items-center justify-between gap-3 text-right disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 dark:disabled:bg-white/5 dark:disabled:text-neutral-500`}><span className={form.budgetCode ? "min-w-0 truncate" : "text-neutral-400"}>{form.budgetCode ? (() => { const item = budgetItems.find((row) => normalizeBudgetCode(row.code || row.center_code) === form.budgetCode); const description = item?.center_desc || item?.last_desc || item?.name || item?.description || ""; return `${form.budgetCode}${description ? ` - ${description}` : ""}`; })() : (form.projectId ? "انتخاب کد بودجه" : "ابتدا پروژه را انتخاب کنید")}</span><span className="shrink-0 text-lg leading-none">⌄</span></button></Field>
            <div className="flex min-h-11 flex-wrap items-center rounded-xl bg-black/[0.035] px-3 py-2 text-xs leading-6 text-neutral-700 dark:bg-white/[0.05] dark:text-neutral-200 sm:col-span-2 sm:text-sm xl:col-span-1 xl:items-end xl:bg-transparent xl:px-0">باقی‌مانده نقدینگی پروژه: <span className="mr-1 font-medium tabular-nums">{projectLiquidityLoading ? "در حال دریافت..." : `${exactRialMoney(projectLiquidityRemaining)} ریال`}</span></div>
          </div>

          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.05fr)_minmax(210px,0.82fr)_minmax(96px,0.38fr)_minmax(260px,1.1fr)]">
            <Field label="موضوع درخواست" required><input className={`${inputClass} h-12 text-[15px]`} value={form.title} onChange={(e) => setField("title", e.target.value)} /></Field>
            <Field label="مبلغ درخواست" required>
              <div className="relative min-w-0">
                <MoneyInput decimals={isRialCurrency ? 0 : 2} className="!pl-[72px]" value={form.amount} onChange={(value) => setField("amount", value)} />
                <select aria-label="ارز مبلغ درخواست" title="انتخاب ارز" className="absolute left-1 top-1 h-9 !w-[64px] cursor-pointer appearance-auto rounded-lg border border-neutral-200 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 shadow-sm outline-none transition hover:bg-neutral-200 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-900/10 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/[.15] dark:focus:border-white/30 dark:focus:ring-white/10" value={form.currencyTypeId} onChange={(e) => setForm((old) => ({ ...old, currencyTypeId: e.target.value, amount: e.target.value ? decimalMoney(old.amount) : money(String(old.amount).split(".")[0]), exchangeRate: e.target.value ? old.exchangeRate : "" }))}>
                  <option value="" className="bg-white text-neutral-900">ریال</option>{currencyTypes.filter((item) => currencyOptionKey(item) !== "rial").map((item) => <option key={item.id} value={item.id} className="bg-white text-neutral-900">{itemLabel(item)}</option>)}
                </select>
              </div>
            </Field>
            <Field label="نرخ">
              <MoneyInput value={form.exchangeRate} onChange={(value) => setField("exchangeRate", value)} disabled={isRialCurrency} className={isRialCurrency ? "cursor-not-allowed bg-neutral-100 text-neutral-400 dark:bg-white/5 dark:text-neutral-500" : ""} />
            </Field>
            <div className="flex min-h-11 flex-wrap items-center rounded-xl bg-black/[0.035] px-3 py-2 text-xs text-neutral-700 dark:bg-white/[0.05] dark:text-neutral-200 sm:mt-5 sm:text-sm xl:items-end xl:bg-transparent xl:px-0 xl:pb-2">مبلغ درخواست: <span className="mr-1 inline-flex flex-row-reverse items-center gap-1 font-medium tabular-nums" dir="ltr"><span>{toFa(exactRialMoney(rialAmount))}</span><span dir="ltr">ریال</span></span></div>
          </div>

          <Field label="شرح درخواست"><textarea className={`${inputClass} min-h-24 py-2 leading-7`} value={form.description} onChange={(e) => setField("description", e.target.value)} /></Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(180px,1.1fr)_minmax(110px,0.55fr)_minmax(112px,0.55fr)_auto_auto_minmax(135px,0.65fr)_minmax(165px,1.2fr)]">
            <Field label="نوع سند">
              <select className={inputClass} value={financialDocumentTypes.some((option) => String(option.title) === String(form.docId)) ? form.docId : ""} onChange={(event) => setForm((old) => ({ ...old, docId: event.target.value, docOther: "" }))}>
                <option value="">انتخاب کنید</option>
                {financialDocumentTypes.map((option) => <option key={option.id} value={option.title}>{option.title}</option>)}
              </select>
            </Field>
            <Field label="شماره سند"><input className={inputClass} value={form.docNumber} onChange={(e) => setField("docNumber", e.target.value)} /></Field>
            <Field label="تاریخ سند"><JalaliPopupDatePicker value={form.docDateJalali} onChange={(value) => setField("docDateJalali", value)} /></Field>
            <Field label="بارگذاری">
              <div className="isolate flex items-center"><button type="button" onClick={() => setUploadOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white transition hover:bg-black/[0.03] dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title={uploading ? "در حال آپلود" : "بارگذاری"} aria-label={uploading ? "در حال آپلود" : "بارگذاری"}>
                <img src="/images/icons/upload.svg" alt="" className={`h-5 w-5 dark:invert ${uploading ? "animate-pulse opacity-60" : ""}`} />
              </button></div>
              {!!form.attachments.length && <div className="mt-1 text-[11px] text-neutral-500">{toFa(form.attachments.length)} فایل ضمیمه شده</div>}
            </Field>
            <Field label="اسناد مرتبط">
              <div className="isolate flex items-center"><button type="button" onClick={() => setLetterPickerOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white transition hover:bg-black/[0.03] dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title="انتخاب نامه" aria-label="انتخاب نامه"><img src="/images/icons/asnad-mortabet.svg" alt="" className="h-5 w-5 dark:invert" /></button></div>
              {!!form.relatedLetterIds.length && <div className="mt-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">{toFa(form.relatedLetterIds.length)} نامه مرتبط انتخاب شده</div>}
            </Field>
            <div className="flex min-w-0 flex-col items-stretch gap-2 sm:col-span-2 sm:flex-row sm:items-start lg:col-span-4 xl:col-span-2">
              <Field label="درخواست تامین" className="w-full shrink-0 sm:w-[135px]">
                <div className="flex h-11 items-center gap-3 whitespace-nowrap px-1">
                  {[["no", "ندارد"], ["yes", "دارد"]].map(([value, label]) => {
                    const checked = form.hasSupplyRequest === value;
                    return (
                      <button key={value} type="button" onClick={() => setForm((old) => ({ ...old, hasSupplyRequest: value, supplyRequestId: value === "yes" ? old.supplyRequestId : "" }))} className="inline-flex items-center gap-1.5 text-sm text-neutral-900 transition hover:opacity-75 dark:text-white">
                        <span>{label}</span>
                        <span className={`grid h-5 w-5 place-items-center rounded-full border ${checked ? "border-neutral-950 dark:border-white" : "border-neutral-400 dark:border-neutral-500"}`}>{checked && <span className="h-3 w-3 rounded-full bg-neutral-950 dark:bg-white" />}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>
              {form.hasSupplyRequest === "yes" && <Field label="انتخاب درخواست تامین" required className="min-w-[165px] flex-1"><button type="button" onClick={() => { setSupplyPickerQuery(""); setSupplyPickerPage(1); setSupplyPickerOpen(true); }} className={`${inputClass} flex items-center justify-between text-right`}><span className={form.supplyRequestId ? "truncate" : "text-neutral-400"}>{supplyRequests.find((item) => String(item.id) === String(form.supplyRequestId))?.serial || (form.supplyRequestId ? `#${form.supplyRequestId}` : "انتخاب کنید")}</span><span className="text-lg leading-none">•••</span></button></Field>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="شرایط پرداخت"><input className={inputClass} value={form.creditPay} onChange={(e) => setField("creditPay", e.target.value)} /></Field>
            <Field label="نام ذینفع"><input className={inputClass} value={form.beneficiaryName} onChange={(e) => setField("beneficiaryName", e.target.value)} /></Field>
            <Field label="شماره شبا"><input dir="ltr" inputMode="numeric" maxLength={33} className={`${inputClass} text-left font-sans tabular-nums`} value={toFa(form.bankInfo || "IR")} onChange={(e) => setField("bankInfo", formatSheba(e.target.value))} onFocus={() => { if (!form.bankInfo) setField("bankInfo", "IR"); }} placeholder="IR" /></Field>
          </div>
          <div className="flex flex-col gap-3 border-t border-black/[0.07] pt-4 sm:flex-row sm:items-end sm:justify-end dark:border-white/10">
            {! ["project_control", "management", "accounting"].includes(createRecipients.targetRoleKey) && createRecipients.users.length > 0 && <Field label="انتخاب کاربر" required className="w-full sm:w-[20rem]">
              <select className={inputClass} value={form.targetAssigneeUserId} onChange={(e) => setField("targetAssigneeUserId", e.target.value)} disabled={createRecipientsLoading}>
                <option value="">{createRecipientsLoading ? "در حال دریافت..." : "انتخاب کاربر"}</option>
                {createRecipients.users.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.name || recipient.username || recipient.email || `کاربر #${recipient.id}`}</option>)}
              </select>
            </Field>}
            <button type="submit" disabled={submitting || uploading} className={confirmationButtonClass} title="ثبت" aria-label="ثبت"><img src="/images/icons/check.svg" alt="" className={confirmationIconClass} /></button>
          </div>
          {(error || success) && <div className={`rounded-xl px-3 py-2 text-sm ${error ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"}`}>{error || success}</div>}
        </form>}
        {uploadOpen && <AdvancedFileUploadModal title="بارگذاری اسناد درخواست پرداخت" files={form.attachments} uploading={uploading} onSelectFiles={selectPaymentFiles} onRemove={removeAttachment} onEditFile={editPaymentImage} isEditableFile={(file) => /\.(jpe?g|jfif|jifi|png|webp)$/i.test(file.name || file.url || "")} accept="image/*,.jfif,.jifi,.pdf,.doc,.docx,.rtf,.xls,.xlsx,.xlsm,.csv" allowedTypes="تصویر، PDF، Word و Excel" multiple selectionHint="می‌توانید چند فایل را هم‌زمان انتخاب یا رها کنید." onClose={() => setUploadOpen(false)} />}
        {paymentAttachmentEditor && <AttachmentImageEditor allowJfif
          key={paymentAttachmentEditor.file ? `${paymentAttachmentEditor.file.name}-${paymentAttachmentEditor.file.lastModified}-${paymentAttachmentEditor.sequence}` : `${paymentAttachmentEditor.existing?.url}-${paymentAttachmentEditor.index}`}
          title="پیوست درخواست پرداخت"
          initialFile={paymentAttachmentEditor.file}
          initialUrl={paymentAttachmentEditor.existing?.url}
          initialName={paymentAttachmentEditor.existing?.name}
          onClose={() => { setPaymentAttachmentQueue([]); setPaymentAttachmentEditor(null); setUploadOpen(true); }}
          onConfirm={confirmPaymentAttachment}
          onAddImages={queueMorePaymentImages}
        />}
        {supplyPickerOpen && <RequestChoiceModal
          title="انتخاب درخواست تامین"
          query={supplyPickerQuery}
          onQueryChange={(value) => { setSupplyPickerQuery(value); setSupplyPickerPage(1); }}
          loading={supplyPickerLoading}
          items={supplyRequests}
          hasMore={supplyPickerHasMore}
          selectedId={form.supplyRequestId}
          onLoadMore={() => setSupplyPickerPage((value) => value + 1)}
          onSelect={(item) => {
            if (supplyApprovalPendingForUser(item, user?.id)) {
              setField("supplyRequestId", "");
              setSupplyPickerOpen(false);
              setSupplyApprovalWarning(true);
              return;
            }
            setField("supplyRequestId", String(item.id));
            setSupplyPickerOpen(false);
          }}
          onClose={() => setSupplyPickerOpen(false)}
        />}
        {supplyApprovalWarning && <SupplyApprovalWarningModal onClose={() => setSupplyApprovalWarning(false)} />}
        {letterPickerOpen && <RelatedLettersPickerModal
          api={api}
          query={letterPickerQuery}
          onQueryChange={setLetterPickerQuery}
          loading={lettersLoading}
          items={letters}
          selectedIds={form.relatedLetterIds}
          onToggle={(id) => setField("relatedLetterIds", form.relatedLetterIds.includes(String(id)) ? form.relatedLetterIds.filter((value) => value !== String(id)) : [...form.relatedLetterIds, String(id)])}
          onClose={() => setLetterPickerOpen(false)}
        />}
        {budgetPickerOpen && <BudgetTreePickerModal
          items={budgetItems}
          selectedCode={form.budgetCode}
          query={budgetPickerQuery}
          onQueryChange={setBudgetPickerQuery}
          onSelect={(code) => { setField("budgetCode", code); setBudgetPickerOpen(false); }}
          onClose={() => setBudgetPickerOpen(false)}
        />}

        {!showForm && <RequestFilterBar canViewAllRequests={canViewAllRequests} showAllRequests={showAllRequests} onShowAllRequests={() => {
          const params = new URLSearchParams(searchParams);
          if (showAllRequests) params.delete("allRequests");
          else params.set("allRequests", "1");
          setSearchParams(params, { replace: true });
          setFilterQuery(""); setFilterQuick(""); setFilterOwnership(""); setFilterStatus(""); setFilterUnread(false); setFilterFromDate(""); setFilterToDate(""); setFilterTagIds([]); setSelectedIds(new Set()); }} query={filterQuery} setQuery={setFilterQuery} quick={filterQuick} setQuick={setFilterQuick} ownership={filterOwnership} setOwnership={setFilterOwnership} status={filterStatus} setStatus={setFilterStatus} unread={filterUnread} setUnread={setFilterUnread} fromDate={filterFromDate} setFromDate={setFilterFromDate} toDate={filterToDate} setToDate={setFilterToDate} onExportExcel={exportFilteredExcel} exportingExcel={exportingExcel} exportDisabled={!sortedItems.length} tags={tags} pinnedTagIds={pinnedFilterTagIds} setPinnedTagIds={setPinnedFilterTagIds} activeTagIds={filterTagIds} setActiveTagIds={setFilterTagIds} tagPickOpen={tagPickOpen} setTagPickOpen={setTagPickOpen} tagPickSearch={tagPickSearch} setTagPickSearch={setTagPickSearch} />}

        <div className="overflow-hidden rounded-2xl border border-black/10 bg-white text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
          <div className="relative flex min-h-12 items-center justify-between gap-3 border-b border-black/10 bg-neutral-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.04] lg:hidden">
            <label className="inline-flex min-h-10 items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-300">
              <input ref={selectAllRef} type="checkbox" className="h-4 w-4 accent-black dark:accent-neutral-200" checked={allVisibleSelected} onChange={toggleSelectAll} />
              انتخاب همه
            </label>
            <div className="flex items-center gap-3 pl-10 text-xs text-neutral-500 dark:text-neutral-400">
              <span>{selectedIds.size ? `${toFa(selectedIds.size)} انتخاب` : `${toFa(total)} درخواست`}</span>
              <ReadingStatusMenu selectedIds={selectedIds} setSelectedReadStatus={setSelectedReadStatus} canEditSelectedRequest={canEditSelectedRequest} editSelectedRequest={editSelectedRequest} deletingSelected={deletingSelected} deleteSelectedRequests={deleteSelectedRequests} />
            </div>
          </div>
          <div className="relative hidden max-h-[55vh] overflow-y-auto overflow-x-hidden pb-0 lg:block" dir="ltr">
            <table dir="rtl" className="w-full min-w-full table-fixed text-sm [&_th]:whitespace-nowrap [&_th]:text-center [&_td]:min-w-0 [&_td]:text-center [&_th]:!py-2 [&_td]:!py-2">
            <colgroup><col style={{ width: 40 }} /><col style={{ width: 18 }} /><col style={{ width: 90 }} /><col style={{ width: 100 }} /><col style={{ width: 205 }} /><col /><col style={{ width: 165 }} /><col style={{ width: 130 }} /><col style={{ width: 140 }} /></colgroup>
            <thead><tr className="border-b border-[#184a6b] bg-[#184a6b] text-white">
              <th className="sticky top-0 z-40 bg-[#184a6b] !py-2 text-[14px] font-semibold md:text-[15px]"><input ref={selectAllRef} type="checkbox" className="h-4 w-4 accent-black dark:accent-neutral-200" checked={allVisibleSelected} onChange={toggleSelectAll} aria-label="انتخاب همه" /></th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2" aria-label="خوانده‌نشده" /><th className="sticky top-0 z-30 bg-[#184a6b] !py-2 text-[14px] font-semibold md:text-[15px]"><button type="button" onClick={() => { if (sortColumn === "number") setNumberSortDir((old) => old === "asc" ? "desc" : "asc"); setSortColumn("number"); setPage(0); }} className="mx-auto inline-flex items-center gap-1 transition hover:opacity-90" title={numberSortDir === "desc" ? "نمایش قدیمی‌ترین موارد" : "نمایش جدیدترین موارد"}><span>شماره</span><img src={numberSortDir === "desc" ? "/images/icons/bozorgbekochik.svg" : "/images/icons/kochikbebozorg.svg"} alt="" className="h-4 w-4 invert" /></button></th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2 text-[14px] font-semibold md:text-[15px]" aria-sort={sortColumn === "date" ? (dateSortDir === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => { if (sortColumn === "date") setDateSortDir((old) => old === "asc" ? "desc" : "asc"); setSortColumn("date"); setPage(0); }} className="mx-auto inline-flex items-center gap-1 transition hover:opacity-90" title={sortColumn === "date" && dateSortDir === "desc" ? "نمایش قدیمی‌ترین موارد" : "نمایش جدیدترین موارد"}><span>تاریخ</span><img src={dateSortDir === "desc" ? "/images/icons/bozorgbekochik.svg" : "/images/icons/kochikbebozorg.svg"} alt="" className="h-4 w-4 invert" /></button></th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2 !text-right text-[14px] font-semibold md:text-[15px]">پروژه</th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2 !text-right text-[14px] font-semibold md:text-[15px]">موضوع</th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2 text-[14px] font-semibold md:text-[15px]">مبلغ</th>
              <th className="sticky top-0 z-30 bg-[#184a6b] !py-2 text-[14px] font-semibold md:text-[15px]">درخواست‌کننده</th>
              <th className="sticky top-0 z-40 bg-[#184a6b] !py-2 !pl-4 text-[14px] font-semibold md:text-[15px]"><span>وضعیت</span><ReadingStatusMenu selectedIds={selectedIds} setSelectedReadStatus={setSelectedReadStatus} canEditSelectedRequest={canEditSelectedRequest} editSelectedRequest={editSelectedRequest} deletingSelected={deletingSelected} deleteSelectedRequests={deleteSelectedRequests} /></th>
            </tr></thead>
            <tbody className="text-[13px] text-black [&>tr]:h-9 [&>tr>td]:!py-0 dark:text-neutral-100">
              {loading ? <tr><td colSpan={9} className="py-8 text-black/60 dark:text-neutral-400">در حال دریافت...</td></tr> : pageItems.length === 0 ? <tr><td colSpan={9} className="py-8 text-black/60 dark:text-neutral-400">هنوز درخواستی ثبت نشده است.</td></tr> : pageItems.map((item) => <tr key={item.id} onClick={() => item.requestType === "tenkhah" ? setSelectedTenkhah(item) : openPreview(item)} className={`group cursor-pointer transition-colors ${item.requestType === "tenkhah" ? "bg-violet-50/90 hover:bg-violet-100/80 dark:bg-violet-500/[0.12] dark:hover:bg-violet-500/[0.18]" : "bg-black/[0.02] hover:bg-black/[0.04] dark:bg-white/5 dark:hover:bg-white/10"}`}>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700"><input type="checkbox" className="h-4 w-4 accent-black dark:accent-neutral-200" checked={selectedIds.has(String(item.id))} onClick={(event) => event.stopPropagation()} onChange={() => toggleSelected(item.id)} aria-label="انتخاب" /></td>
                <td className="border-b border-neutral-300 px-0 dark:border-neutral-700">{isUnreadForUser(item) && <span className="mx-auto block h-2 w-2 rounded-full bg-sky-500 ring-2 ring-sky-100 dark:ring-sky-500/25" title="درخواست خوانده‌نشده" aria-label="درخواست خوانده‌نشده" />}</td>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700">{item.requestType === "tenkhah" ? <button type="button" onClick={(event) => { event.stopPropagation(); setSelectedTenkhah(item); }} className="mx-auto inline-flex items-center text-[13px] font-normal text-neutral-900 underline-offset-4 transition hover:underline dark:text-neutral-100" title="نمایش درخواست">{toFa(item.serial)}</button> : <button type="button" onClick={(event) => { event.stopPropagation(); openPreview(item); }} className="mx-auto inline-flex items-center justify-center text-[13px] font-normal underline-offset-4 transition hover:underline" title="نمایش درخواست">{toFa(displayPaymentSerial(item, projects))}</button>}</td>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700">{toFa(String(item.dateFa || item.date_jalali || "—").replaceAll("-", "/"))}</td>
                <td className="border-b border-neutral-300 px-3 !text-right dark:border-neutral-700"><span className="block truncate text-right">{projectLabel(projects.find((row) => String(row.id) === String(item.projectId))) || item.projectName || item.projectCode || "—"}</span></td>
                <td className="border-b border-neutral-300 px-3 !text-right dark:border-neutral-700"><span className="block truncate text-right">{item.title || "—"}</span></td>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700"><span className="mx-auto block truncate tabular-nums">{toFa(item.requestType === "tenkhah" ? (money(item.amount) || "0") : paymentRequestAmount(item.amount, Boolean(item.currencyTypeId)))} {item.requestType === "tenkhah" ? item.currencyName : currencyNameOf(item.currencyTypeId, currencyTypes)}</span></td>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700"><span className="mx-auto block truncate">{item.createdByName || `کاربر #${toFa(item.createdById)}`}</span></td>
                <td className="border-b border-neutral-300 px-3 dark:border-neutral-700"><WaitingUnitCell item={item} /></td>
              </tr>)}
            </tbody>
          </table></div>
          <div className="grid gap-2.5 p-2.5 sm:grid-cols-2 sm:p-3 lg:hidden">
            {loading ? <div className="col-span-full py-10 text-center text-sm text-black/60 dark:text-neutral-400">در حال دریافت...</div> : pageItems.length === 0 ? <div className="col-span-full py-10 text-center text-sm text-black/60 dark:text-neutral-400">هنوز درخواستی ثبت نشده است.</div> : pageItems.map((item) => {
              const itemId = String(item.id);
              const itemCurrency = item.requestType === "tenkhah" ? item.currencyName : currencyNameOf(item.currencyTypeId, currencyTypes);
              return <article key={item.id} className={`relative overflow-hidden rounded-2xl border transition ${selectedIds.has(itemId) ? "ring-2 ring-neutral-900/15 dark:ring-white/20" : ""} ${item.requestType === "tenkhah" ? "border-violet-200 bg-violet-50/80 dark:border-violet-400/20 dark:bg-violet-500/10" : "border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.025]"}`}>
                <label className="absolute left-2.5 top-2.5 z-10 grid h-10 w-10 cursor-pointer place-items-center rounded-xl bg-white/90 shadow-sm ring-1 ring-black/10 dark:bg-neutral-800/90 dark:ring-white/10" title="انتخاب درخواست">
                  <input type="checkbox" className="h-4 w-4 accent-black dark:accent-neutral-200" checked={selectedIds.has(itemId)} onChange={() => toggleSelected(item.id)} aria-label={`انتخاب درخواست ${item.requestType === "tenkhah" ? item.serial : displayPaymentSerial(item, projects)}`} />
                </label>
                <button type="button" onClick={() => item.requestType === "tenkhah" ? setSelectedTenkhah(item) : openPreview(item)} className="block w-full p-3.5 pl-14 text-right">
                  <div className="flex min-w-0 items-center gap-2">
                    {isUnreadForUser(item) && <span className="h-2 w-2 shrink-0 rounded-full bg-sky-500 ring-2 ring-sky-100 dark:ring-sky-500/25" title="خوانده‌نشده" />}
                    <b className="min-w-0 truncate text-sm">{toFa(item.requestType === "tenkhah" ? item.serial : displayPaymentSerial(item, projects))}</b>
                  </div>
                  <div className="mt-3 line-clamp-2 min-h-10 text-sm font-medium leading-5">{item.title || "بدون موضوع"}</div>
                  <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-black/[0.07] pt-3 text-xs dark:border-white/10">
                    <span className="text-neutral-400">پروژه</span><span className="truncate text-left text-neutral-600 dark:text-neutral-300">{projectLabel(projects.find((row) => String(row.id) === String(item.projectId))) || item.projectName || item.projectCode || "—"}</span>
                    <span className="text-neutral-400">مبلغ</span><span dir="ltr" className="flex min-w-0 items-center justify-start gap-1 truncate text-left font-medium tabular-nums text-neutral-700 dark:text-neutral-200"><span>{itemCurrency}</span><span>{toFa(item.requestType === "tenkhah" ? (money(item.amount) || "0") : paymentRequestAmount(item.amount, Boolean(item.currencyTypeId)))}</span></span>
                    <span className="text-neutral-400">تاریخ</span><span className="text-left text-neutral-600 dark:text-neutral-300">{toFa(String(item.dateFa || item.date_jalali || "—").replaceAll("-", "/"))}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-end"><WaitingUnitCell item={item} /></div>
                </button>
              </article>;
            })}
          </div>
          <div className="border-t border-neutral-300 px-2.5 py-2.5 dark:border-neutral-800 sm:px-3"><div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2 text-sm md:justify-start"><div className="flex items-center gap-2"><button type="button" onClick={() => setPage((old) => Math.max(0, old - 1))} disabled={safePage <= 0} className="inline-grid h-9 w-9 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.04] disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" aria-label="صفحه قبل"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 18l6-6-6-6" /></svg></button><button type="button" onClick={() => setPage((old) => Math.min(pageCount - 1, old + 1))} disabled={safePage >= pageCount - 1} className="inline-grid h-9 w-9 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.04] disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" aria-label="صفحه بعد"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M15 18l-6-6 6-6" /></svg></button></div><div className="whitespace-nowrap text-black/70 dark:text-neutral-400">{total === 0 ? "۰ از ۰" : `${toFa(startIndex + 1)}–${toFa(endIndex)} از ${toFa(total)}`}</div></div>
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm md:justify-start"><span className="text-black/70 dark:text-neutral-400">تعداد در هر صفحه:</span><div className="inline-flex h-9 overflow-hidden rounded-lg border border-black/10 bg-white dark:border-white/15 dark:bg-white/5">{[10, 25, 100].map((count) => <button key={count} type="button" onClick={() => { setRowsPerPage(count); setPage(0); }} className={`min-w-10 px-2.5 text-sm font-semibold transition sm:px-3 ${rowsPerPage === count ? "bg-[#184a6b] text-white" : "bg-[#184a6b]/10 text-[#184a6b] hover:bg-[#184a6b]/20 dark:text-sky-200"}`}>{toFa(count)}</button>)}</div></div>
          </div></div>
        </div>
      </div>
    </Card>
    {selected && (selected.beneficiaryOnly ? <BeneficiaryPreview
      item={selected} projects={projects} currencyTypes={currencyTypes} onClose={() => setSelected(null)}
    /> : <PaymentPreview
      key={selected.id}
      item={selected}
      projects={projects}
      letters={letters}
      supplyRequests={supplyRequests}
      currencyTypes={currencyTypes}
      currencySources={currencySources}
      documentTypes={financialDocumentTypes}
      userId={user?.id}
      api={api}
      actionNote={actionNote}
      setActionNote={setActionNote}
      actionBusy={actionBusy}
      actionError={actionError}
      onAction={recordAction}
      onResubmit={resubmitReturned}
      onEdit={saveOwnRequestEdit}
      onClose={() => {
        setSelected(null);
        if (requestedRequestId) {
          openedRequestRef.current = "";
          setSearchParams(showAllRequests ? { allRequests: "1" } : {}, { replace: true });
        }
      }}
    />)}
    {selectedTenkhah && <TenkhahPreviewV4 item={selectedTenkhah} userId={user?.id} api={api} onRefresh={loadItems} onClose={() => {
      setSelectedTenkhah(null);
      if (requestedRequestId) {
        openedRequestRef.current = "";
        setSearchParams(showAllRequests ? { allRequests: "1" } : {}, { replace: true });
      }
    }} />}
    {submitNotice && <RegistrationNotice info={submitNotice} onClose={() => setSubmitNotice(null)} />}
  </div>;
}

function ReadingStatusMenu({ selectedIds, setSelectedReadStatus, canEditSelectedRequest, editSelectedRequest, deletingSelected, deleteSelectedRequests }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 248)), top: rect.bottom + 8 });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!triggerRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const toggleMenu = () => {
    if (open) setOpen(false);
    else { updatePosition(); setOpen(true); }
  };

  const closeAnd = (action) => () => { action(); setOpen(false); };

  return <div className="absolute left-2 top-1/2 z-50 -translate-y-1/2" dir="rtl">
    <button ref={triggerRef} type="button" onClick={toggleMenu} className="grid h-8 w-8 place-items-center rounded-lg transition hover:bg-black/[0.08] dark:hover:bg-white/10" title="مدیریت وضعیت خواندن" aria-label="مدیریت وضعیت خواندن" aria-expanded={open}>
      <img src="/images/icons/menu-table.svg" alt="" className={`h-4 w-3 transition-transform duration-200 ${open ? "scale-110" : ""} invert`} />
    </button>
    {open && position && createPortal(<div ref={popoverRef} className="table-menu-popover fixed z-[100] w-60 overflow-hidden rounded-2xl border border-black/10 bg-white p-1.5 text-right text-neutral-900 shadow-[0_18px_45px_rgba(0,0,0,0.18)] dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100" style={position}>
      <div className="px-2.5 pb-2 pt-1.5 text-xs text-neutral-500 dark:text-neutral-400">{selectedIds.size ? `${toFa(selectedIds.size)} مورد انتخاب شده` : "ابتدا موارد موردنظر را انتخاب کنید"}</div>
      <button type="button" disabled={!selectedIds.size} onClick={closeAnd(() => setSelectedReadStatus(false))} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-emerald-500/10"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700 transition group-hover:scale-105 dark:bg-emerald-500/15 dark:text-emerald-300">✓</span><span className="min-w-0 flex-1 text-sm font-semibold">خوانده شده</span></button>
      <button type="button" disabled={!selectedIds.size} onClick={closeAnd(() => setSelectedReadStatus(true))} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-sky-500/10"><span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-700 transition group-hover:scale-105 dark:bg-sky-500/15 dark:text-sky-300"><span className="h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-sky-200 dark:ring-sky-400/30" /></span><span className="min-w-0 flex-1 text-sm font-semibold">خوانده نشده</span></button>
      <button type="button" disabled={!canEditSelectedRequest} onClick={closeAnd(editSelectedRequest)} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-amber-500/10" title={canEditSelectedRequest ? "ویرایش درخواست انتخاب‌شده" : "برای ویرایش، یک درخواست متعلق به خودتان را انتخاب کنید"}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-100 transition group-hover:scale-105 dark:bg-amber-500/15"><img src="/images/icons/pencil.svg" alt="" className="h-4 w-4 dark:invert" /></span><span className="min-w-0 flex-1 text-sm font-semibold">ویرایش درخواست</span></button>
      <button type="button" disabled={!selectedIds.size || deletingSelected} onClick={closeAnd(deleteSelectedRequests)} className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:text-red-300 dark:hover:bg-red-500/10"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-red-100 transition group-hover:scale-105 dark:bg-red-500/15"><img src="/images/icons/hazf.svg" alt="" className="h-4 w-4" /></span><span className="min-w-0 flex-1 text-sm font-semibold">{deletingSelected ? "در حال حذف..." : "حذف موارد انتخاب‌شده"}</span></button>
    </div>, document.body)}
  </div>;
}

const QUICK_FILTERS = [["week", "هفته قبل"], ["2w", "2 هفته قبل"], ["1m", "ماه قبل"]];

function tagLabelOf(tag) {
  return String(tag?.label ?? tag?.name ?? tag?.title ?? tag?.text ?? tag?.id ?? "").trim();
}

function tagIdListOf(item) {
  const history = Array.isArray(item?.historyJson) ? item.historyJson : Array.isArray(item?.history_json) ? item.history_json : [];
  const created = history.find((entry) => entry?.type === "created") || {};
  const raw = item?.tagIds ?? item?.tag_ids ?? created?.tagIds ?? created?.tag_ids ?? [];
  return Array.isArray(raw) ? raw.map((id) => String(id)) : [];
}

function quickStartDate(key) {
  if (!key) return "";
  const date = new Date();
  if (key === "week") date.setDate(date.getDate() - 7);
  else if (key === "2w") date.setDate(date.getDate() - 14);
  else if (key === "1m") date.setMonth(date.getMonth() - 1);
  else return "";
  return normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date));
}

function itemDateKey(item) {
  return normalizeDigits(String(item?.dateFa || item?.dateJalali || item?.date_jalali || "")).replaceAll("-", "/");
}

function isAwaitingPayment(item) {
  if (item?.status !== "pending") return false;
  if (item?.requestType === "tenkhah") return item?.stage === "finance";
  return (item?.currentStepRoleKey || item?.stage) === "accounting"
    && Number(item?.currentStepIndex) >= 5;
}

function filterRequestRows(rows, { query, quick, tagIds, ownership, status, fromDate, toDate, userId, budgetNames }) {
  const normalizeSearch = (value) => normalizeDigits(value).replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();
  const q = normalizeSearch(query).trim();
  const start = quickStartDate(quick);
  const from = normalizeDigits(fromDate).replaceAll("-", "/");
  const to = normalizeDigits(toDate).replaceAll("-", "/");
  const selectedTags = Array.isArray(tagIds) ? tagIds.map(String).filter(Boolean) : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => {
    const isTenkhah = item?.requestType === "tenkhah";
    const isMine = Number(item?.createdById) === Number(userId);
    const isIncoming = !isTenkhah && item?.canAct === true && !isMine;
    const isBeneficiary = isTenkhah ? Number(item.beneficiaryUserId) === Number(userId) : item.isBeneficiary === true;
    if (ownership === "mine" && !isMine && !isBeneficiary) return false;
    if (ownership === "incoming" && !isIncoming) return false;
    if (start && itemDateKey(item) < start) return false;
    if (from && itemDateKey(item) < from) return false;
    if (to && itemDateKey(item) > to) return false;
    const itemStatus = item.displayStatus || item.status;
    if (status === "tenkhah" && !isTenkhah) return false;
    if (status === "awaiting_payment" && !isAwaitingPayment(item)) return false;
    if (status === "pending" ? (!["pending", "tenkhah_pending"].includes(itemStatus) || isAwaitingPayment(item)) : status && !["tenkhah", "awaiting_payment"].includes(status) && itemStatus !== status) return false;
    if (selectedTags.length) {
      const itemTags = tagIdListOf(item);
      if (!selectedTags.some((id) => itemTags.includes(id))) return false;
    }
    if (!q) return true;
    const budgetCode = budgetCodeForProject(item.budgetCode, item.projectCode);
    const budgetName = budgetNames.get(`${item.projectId}:${budgetCode}`) || "";
    const hay = [item.serial, item.dateFa, item.dateJalali, item.title, item.description, item.beneficiaryName, item.beneficiaryUsername, item.budgetCode, budgetName, item.projectName, item.projectCode, item.status, item.displayStatus, item.requestType]
      .map(normalizeSearch)
      .join(" ");
    const amountQuery = q.replace(/[\s,٬٫.]/g, "");
    const amountSearch = amountDigits(item.amount ?? item.requestedAmount);
    return hay.includes(q) || (amountQuery && amountSearch.includes(amountQuery));
  });
}

function RequestFilterBar({ canViewAllRequests, showAllRequests, onShowAllRequests, query, setQuery, quick, setQuick, ownership, setOwnership, status, setStatus, unread, setUnread, fromDate, setFromDate, toDate, setToDate, onExportExcel, exportingExcel, exportDisabled, tags, pinnedTagIds, setPinnedTagIds, activeTagIds, setActiveTagIds, tagPickOpen, setTagPickOpen, tagPickSearch, setTagPickSearch }) {
  const active = new Set((activeTagIds || []).map(String));
  const tagMap = new Map((Array.isArray(tags) ? tags : []).map((tag) => [String(tag?.id ?? ""), tag]));
  const visibleTags = (Array.isArray(pinnedTagIds) ? pinnedTagIds : []).map((id) => tagMap.get(String(id))).filter(Boolean);
  const toggleActiveTag = (id) => {
    const sid = String(id);
    setActiveTagIds((prev) => {
      const cur = (Array.isArray(prev) ? prev : []).map(String);
      return cur.includes(sid) ? cur.filter((x) => x !== sid) : [...cur, sid];
    });
  };
  const togglePinnedTag = (id) => {
    const sid = String(id);
    setPinnedTagIds((prev) => {
      const cur = (Array.isArray(prev) ? prev : []).map(String);
      if (cur.includes(sid)) {
        setActiveTagIds((activePrev) => (Array.isArray(activePrev) ? activePrev.map(String).filter((x) => x !== sid) : []));
        return cur.filter((x) => x !== sid);
      }
      return [...cur, sid];
    });
  };

  return <div className="mb-3 space-y-2 rounded-2xl border border-neutral-200 bg-neutral-100/80 p-2.5 shadow-sm dark:border-white/10 dark:bg-white/[0.06] sm:mb-4 sm:p-3">
    <div className="flex flex-wrap items-end gap-2">
      <div className="w-full md:min-w-[280px] md:flex-1">
        <div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">جست و جو</div>
        <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder="جستجو در شماره، موضوع، تاریخ، پروژه و ..." />
      </div>
      <div className="w-[calc(50%-0.25rem)] md:w-36"><div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">از</div><JalaliPopupDatePicker value={fromDate} onChange={(value) => { setFromDate(value); setQuick(""); }} /></div>
      <div className="w-[calc(50%-0.25rem)] md:w-36"><div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">تا</div><JalaliPopupDatePicker value={toDate} onChange={(value) => { setToDate(value); setQuick(""); }} /></div>
      <button type="button" onClick={onExportExcel} disabled={exportDisabled || exportingExcel} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-white text-neutral-900 shadow-sm transition hover:-translate-y-0.5 hover:bg-neutral-50 hover:shadow-md disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10" title={exportingExcel ? "در حال ساخت فایل اکسل..." : "خروجی اکسل نتایج"} aria-label={exportingExcel ? "در حال ساخت فایل اکسل" : "خروجی اکسل"}>
        <img src="/images/icons8-excel-50.png" alt="" className={`h-5 w-5 object-contain ${exportingExcel ? "animate-pulse" : ""}`} />
      </button>
    </div>
    <div>
      <div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">برچسب ها</div>
      <div className="-mx-1 flex flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {canViewAllRequests && <button type="button" onClick={onShowAllRequests} aria-pressed={showAllRequests} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 transition ${showAllRequests ? "bg-[#f48120] text-white ring-[#f48120]" : "bg-white text-[#c35e0c] ring-[#f48120]/50 hover:bg-orange-50 dark:bg-transparent dark:text-orange-300 dark:hover:bg-orange-500/10"}`}>همه درخواست‌ها</button>}
        <button type="button" onClick={() => setOwnership(ownership === "mine" ? "" : "mine")} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 transition ${paymentTagClass(ownership === "mine")}`}>درخواست‌های من</button>
        <button type="button" onClick={() => setOwnership(ownership === "incoming" ? "" : "incoming")} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 transition ${paymentTagClass(ownership === "incoming")}`}>موارد ارسال‌شده به من</button>
        {[['pending', 'در انتظار تأیید'], ['awaiting_payment', 'در انتظار پرداخت'], ['approved', 'پرداخت شد'], ['returned', 'برگشت خورد'], ['rejected', 'رد شد'], ['tenkhah', 'تنخواه']].map(([key, label]) => <button key={key} type="button" onClick={() => setStatus(status === key ? "" : key)} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition ${statusBadgeClass(key, status === key)}`}>{label}</button>)}
        {QUICK_FILTERS.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setQuick(quick === key ? "" : key)} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 transition ${paymentTagClass(quick === key)}`}>{label}</button>
        ))}
        {visibleTags.map((tag) => {
          const id = String(tag?.id ?? "");
          const isActive = active.has(id);
          return <button key={id} type="button" onClick={() => toggleActiveTag(id)} className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 transition ${paymentRequestTagClass(tag, isActive)}`}>{tagLabelOf(tag)}</button>;
        })}
        <button type="button" onClick={() => setTagPickOpen(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-black/10 bg-white text-lg dark:border-white/15 dark:bg-white/5" aria-label="انتخاب برچسب" title="انتخاب برچسب">•••</button>
      </div>
    </div>
    {tagPickOpen && <TagPicker tags={tags} selectedIds={pinnedTagIds} onToggle={togglePinnedTag} query={tagPickSearch} setQuery={setTagPickSearch} onClose={() => setTagPickOpen(false)} />}
  </div>;
}

function LegacyBudgetTreePickerModal({ items, selectedCode, query, onQueryChange, onSelect, onClose }) {
  const [expandedCodes, setExpandedCodes] = useState(() => new Set());
  const rows = useMemo(() => {
    const byCode = new Map();
    (Array.isArray(items) ? items : []).forEach((item) => {
      const code = normalizeBudgetCode(item?.code || item?.center_code);
      if (!code || byCode.has(code)) return;
      byCode.set(code, {
        code,
        name: String(item?.center_desc || item?.last_desc || item?.name || item?.description || "").trim(),
      });
    });
    const compareCodes = (left, right) => {
      const leftParts = normalizeBudgetCode(left).split("-").filter(Boolean);
      const rightParts = normalizeBudgetCode(right).split("-").filter(Boolean);
      for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
        const a = leftParts[index]; const b = rightParts[index];
        if (a === undefined) return -1;
        if (b === undefined) return 1;
        if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
          const diff = BigInt(a) === BigInt(b) ? 0 : BigInt(a) < BigInt(b) ? -1 : 1;
          if (diff) return diff;
        } else {
          const diff = a.localeCompare(b, "fa", { numeric: true, sensitivity: "base" });
          if (diff) return diff;
        }
      }
      return 0;
    };
    const childrenByParent = new Map();
    const roots = [];
    byCode.forEach((item, code) => {
      const parts = code.split("-");
      let parentCode = "";
      for (let length = parts.length - 1; length > 0; length -= 1) {
        const candidate = parts.slice(0, length).join("-");
        if (byCode.has(candidate)) { parentCode = candidate; break; }
      }
      if (!parentCode) roots.push(item);
      else childrenByParent.set(parentCode, [...(childrenByParent.get(parentCode) || []), item]);
    });
    const sort = (list) => list.sort((a, b) => compareCodes(a.code, b.code));
    sort(roots);
    childrenByParent.forEach(sort);
    return { roots, childrenByParent };
  }, [items]);
  const allExpandable = useMemo(() => Array.from(rows.childrenByParent.keys()), [rows]);
  const normalizedQuery = normalizeDigits(query).trim().toLowerCase();
  const matchingCodes = useMemo(() => {
    if (!normalizedQuery) return null;
    const matches = new Set();
    const visit = (nodes, ancestors = []) => nodes.forEach((node) => {
      const matchesNode = normalizeDigits(`${node.code} ${node.name}`).toLowerCase().includes(normalizedQuery);
      if (matchesNode) [...ancestors, node.code].forEach((code) => matches.add(code));
      visit(rows.childrenByParent.get(node.code) || [], [...ancestors, node.code]);
    });
    visit(rows.roots);
    return matches;
  }, [normalizedQuery, rows]);
  const toggle = (code) => setExpandedCodes((previous) => {
    const next = new Set(previous);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const displayRows = useMemo(() => {
    const result = [];
    const visit = (nodes, depth = 0) => nodes.forEach((node) => {
      if (matchingCodes && !matchingCodes.has(node.code)) return;
      const children = rows.childrenByParent.get(node.code) || [];
      const visibleBySearch = Boolean(matchingCodes);
      result.push({ ...node, depth, hasChildren: children.length > 0, expanded: visibleBySearch || expandedCodes.has(node.code) });
      if (visibleBySearch || expandedCodes.has(node.code)) visit(children, depth + 1);
    });
    visit(rows.roots);
    return result;
  }, [expandedCodes, matchingCodes, rows]);
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  const allExpanded = allExpandable.length > 0 && allExpandable.every((code) => expandedCodes.has(code));

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5" dir="rtl">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <section className="relative flex max-h-[min(86vh,760px)] w-[min(920px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white">
        <header className="flex items-center justify-between gap-3 border-b border-black/10 px-4 py-3 dark:border-white/10">
          <div className="text-base font-bold">انتخاب کد بودجه</div>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-900 text-xl text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-900" aria-label="بستن" title="بستن">×</button>
        </header>
        <div className="flex flex-col gap-3 border-b border-black/10 p-3 sm:flex-row dark:border-white/10">
          <input autoFocus value={query} onChange={(event) => onQueryChange(event.target.value)} className={inputClass} placeholder="جستجو در کد یا نام بودجه..." />
        </div>
        <div className="grid grid-cols-[42px_150px_minmax(0,1fr)] border-b border-black/10 bg-neutral-100 px-3 py-2 text-xs font-bold text-neutral-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200"><button type="button" onClick={() => setExpandedCodes(allExpanded ? new Set() : new Set(allExpandable))} disabled={!allExpandable.length || Boolean(normalizedQuery)} className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 text-lg font-semibold transition hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/10" title={allExpanded ? "بستن همه" : "باز کردن همه"} aria-label={allExpanded ? "بستن همه" : "باز کردن همه"}>{allExpanded ? "−" : "+"}</button><span className="self-center text-right">کد بودجه</span><span className="self-center text-right">نام بودجه</span></div>
        <div className="min-h-40 flex-1 overflow-y-auto">
          {displayRows.length ? displayRows.map((row) => <div key={row.code} className={`group grid grid-cols-[42px_150px_minmax(0,1fr)] items-center border-b border-black/[0.07] px-3 py-1.5 transition last:border-b-0 hover:bg-black/[0.035] dark:border-white/[0.08] dark:hover:bg-white/[0.05] ${selectedCode === row.code ? "bg-sky-50 dark:bg-sky-500/10" : ""}`}>
            {row.hasChildren ? <button type="button" onClick={() => toggle(row.code)} className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 text-lg transition hover:bg-black/[0.06] dark:border-white/10 dark:hover:bg-white/10" aria-label={row.expanded ? "بستن زیرمجموعه‌ها" : "نمایش زیرمجموعه‌ها"} title={row.expanded ? "بستن زیرمجموعه‌ها" : "نمایش زیرمجموعه‌ها"}>{row.expanded ? "−" : "+"}</button> : <span />}
            <button type="button" onClick={() => onSelect(row.code)} className={`min-w-0 py-2 text-right font-sans text-sm tabular-nums ${row.hasChildren ? "font-bold" : "font-medium"}`} style={{ paddingRight: `${row.depth * 26}px` }} dir="ltr" title={`انتخاب ${row.code}`}>{toFa(row.code)}</button>
            <button type="button" onClick={() => onSelect(row.code)} className={`min-w-0 py-2 text-right text-sm ${row.hasChildren ? "font-bold" : "font-medium"}`} style={{ paddingRight: `${row.depth * 26}px` }} title={`انتخاب ${row.code}`}><span className="block truncate">{row.name || "بدون عنوان"}</span></button>
          </div>) : <div className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">موردی پیدا نشد.</div>}
        </div>
      </section>
    </div>, document.body
  );
}

function BeneficiaryPreview({ item, projects, currencyTypes, onClose }) {
  useEffect(() => {
    const close = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return <ChoiceModal title="خلاصه درخواست پرداخت" onClose={onClose}>
    <div className="grid gap-3 p-3 sm:grid-cols-2">
      <PreviewRow label="شماره درخواست" value={toFa(displayPaymentSerial(item, projects))} />
      <PreviewRow label="تاریخ" value={toFa(item.dateFa || "—")} />
      <PreviewRow label="درخواست‌کننده" value={item.createdByName || "—"} />
      <PreviewRow label="ذی‌نفع" value={item.beneficiaryName} />
      <PreviewRow label="موضوع" value={item.title} />
      <PreviewRow label="پروژه" value={[item.projectCode, item.projectName].filter(Boolean).join(" - ") || "—"} />
      <PreviewRow label="مبلغ" value={`${toFa(paymentRequestAmount(item.amount, Boolean(item.currencyTypeId)))} ${currencyNameOf(item.currencyTypeId, currencyTypes)}`} />
      <PreviewRow label="وضعیت" value={<WaitingUnitCell item={item} />} />
    </div>
  </ChoiceModal>;
}

function ChoiceModal({ title, query, onQueryChange, loading, children, onClose }) {
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5" dir="rtl">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[min(88vh,700px)] w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white">
        <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><b className="text-sm">{title}</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl border border-black/10 text-xl dark:border-white/10" aria-label="بستن">×</button></div>
        {onQueryChange && <div className="border-b border-black/10 p-3 dark:border-white/10"><input autoFocus value={query} onChange={(event) => onQueryChange(event.target.value)} className={inputClass} placeholder="جستجو با شماره، موضوع یا شرح..." /></div>}
        <div className="min-h-40 flex-1 overflow-y-auto p-2">{loading ? <div className="p-5 text-center text-sm text-neutral-500">در حال دریافت...</div> : children}</div>
      </div>
    </div>, document.body
  );
}

function RequestChoiceModal({ title, query, onQueryChange, loading, items, selectedId, hasMore, onLoadMore, onSelect, onClose }) {
  return <ChoiceModal title={title} query={query} onQueryChange={onQueryChange} loading={loading} onClose={onClose}>
    {items.length ? <div className="space-y-1">{items.map((item) => {
      const selected = String(item.id) === String(selectedId);
      return <button key={item.id} type="button" onClick={() => onSelect(item)} className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-right transition ${selected ? "bg-black text-white dark:bg-white dark:text-black" : "hover:bg-black/[0.04] dark:hover:bg-white/10"}`}>
        <span className="min-w-0"><span className="block font-bold">{toFa(item.serial || `#${item.id}`)}</span><span className={`mt-1 block truncate text-xs ${selected ? "text-white/70 dark:text-black/60" : "text-neutral-500 dark:text-neutral-400"}`}>{item.title || item.description || "بدون موضوع"}</span></span><span className="text-sm">{selected ? "✓" : ""}</span>
      </button>;
    })}{hasMore && <button type="button" onClick={onLoadMore} className="mx-auto mt-2 block rounded-xl border border-black/10 px-4 py-2 text-sm font-semibold transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/10">نمایش موارد بیشتر</button>}</div> : <div className="p-5 text-center text-sm text-neutral-500">درخواستی پیدا نشد.</div>}
  </ChoiceModal>;
}

function SupplyApprovalWarningModal({ onClose }) {
  return createPortal(
    <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4" dir="rtl" role="alertdialog" aria-modal="true" aria-labelledby="supply-approval-warning">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-5 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-white">
        <p id="supply-approval-warning" className="text-sm leading-8">این درخواست تامین در انتظار تایید توسط شماست لطفا ابتدا از صفحه درخواست تامین این مورد را بررسی کنید.</p>
        <div className="mt-5 flex justify-end"><button type="button" autoFocus onClick={onClose} className="rounded-xl bg-black px-5 py-2 text-sm font-semibold text-white dark:bg-white dark:text-black">متوجه شدم</button></div>
      </div>
    </div>, document.body
  );
}

function PaymentUploadModal({ files, uploading, onUpload, onRemove, onClose }) {
  const inputRef = useRef(null);
  const list = Array.isArray(files) ? files : [];
  const handleFiles = (fileList) => {
    if (!fileList?.length || uploading) return;
    onUpload(fileList);
  };
  return createPortal(
    <div className="fixed inset-0 z-[10000]" dir="rtl">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5">
        <div className="flex max-h-[min(88vh,640px)] w-[min(720px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white" onClick={(event) => event.stopPropagation()}>
          <div className="relative shrink-0 border-b border-black/10 px-4 py-4 dark:border-white/10">
            <button type="button" onClick={onClose} className="absolute left-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 dark:bg-white dark:text-black" title="بستن" aria-label="بستن">
              <img src="/images/icons/bastan.svg" alt="" className="h-5 w-5 invert dark:invert-0" />
            </button>
            <div className="pl-12 text-sm font-bold leading-6">بارگذاری اسناد (درخواست پرداخت)</div>
          </div>
          <div className="space-y-4 overflow-y-auto p-4">
            <div>
              <div className="mb-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">فایل‌های انتخاب‌شده</div>
              <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
                <div className="border-b border-black/10 px-3 py-2 text-xs font-semibold text-neutral-700 dark:border-white/10 dark:text-white/80">وارده</div>
                <div className="min-h-16 p-3 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  {list.length ? <div className="space-y-2 text-right">{list.map((file, index) => <div key={file.id || file.serverId || file.url || index} className="flex items-center gap-2 rounded-lg bg-black/[0.03] px-2 py-1.5 text-xs text-neutral-700 dark:bg-white/5 dark:text-neutral-200"><span className="min-w-0 flex-1 truncate">{file.name || `فایل ${toFa(index + 1)}`}</span><button type="button" onClick={() => onRemove(index)} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-base transition hover:bg-black/10 dark:hover:bg-white/15" title="حذف فایل" aria-label={`حذف ${file.name || `فایل ${toFa(index + 1)}`}`}>×</button></div>)}</div> : "فایلی انتخاب نشده است."}
                </div>
                <div className="p-3">
                  <div
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => { event.preventDefault(); handleFiles(event.dataTransfer?.files); }}
                    className={`flex min-h-[132px] flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-neutral-50 px-4 py-5 text-center dark:border-white/15 dark:bg-white/[0.04] ${uploading ? "pointer-events-none opacity-65" : ""}`}
                  >
                    <div className="text-sm font-bold">فایل را اینجا رها کنید</div>
                    <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">هر نوع فایلی را می‌توانید انتخاب کنید</div>
                    <button type="button" onClick={() => inputRef.current?.click()} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-black px-4 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50 dark:bg-white dark:text-black" disabled={uploading}>
                      <img src="/images/icons/upload.svg" alt="" className="h-5 w-5 invert dark:invert-0" />
                      {uploading ? "در حال بارگذاری..." : "انتخاب فایل"}
                    </button>
                    <input ref={inputRef} type="file" multiple accept="image/*,.jfif,.jifi,.heic,.heif,.pdf" className="hidden" onChange={(event) => { handleFiles(event.target.files); event.target.value = ""; }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 justify-end border-t border-black/10 p-3 dark:border-white/10">
            <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 dark:bg-white dark:text-black" title="تایید" aria-label="تایید"><img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" /></button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function TagPicker({ selectedIds, onToggle, onClose }) {
  return <UnifiedTagPicker selectedIds={selectedIds} onClose={onClose} onConfirm={(ids) => {
    const before = new Set((selectedIds || []).map(String));
    const after = new Set(ids.map(String));
    for (const id of before) if (!after.has(id)) onToggle(id);
    for (const id of after) if (!before.has(id)) onToggle(id);
    onClose();
  }} />;
}

function Field({ label, required, children, className = "" }) { return <label className={`block text-xs text-neutral-600 dark:text-neutral-300 ${className}`}>{label}{required && <span className="mr-1 text-red-500">*</span>}<div className="mt-1">{children}</div></label>; }
function ReadField({ label, value, ltr }) { return <Field label={label}><div dir={ltr ? "ltr" : "rtl"} className={`${inputClass} flex items-center ${ltr ? "justify-end" : ""}`}>{value || "—"}</div></Field>; }
function MoneyInput({ value, onChange, className = "", disabled = false, decimals = 0 }) { return <input dir="ltr" inputMode={decimals ? "decimal" : "numeric"} disabled={disabled} className={`${inputClass} ${className}`} value={toFa(value)} onChange={(e) => onChange(decimals ? decimalMoney(e.target.value) : money(e.target.value))} placeholder="۰" />; }
function paymentRequestTagClass(tag, active) {
  const palettes = [
    ["border-[#D5E6F1] bg-[#D5E6F1] text-[#036499] hover:brightness-95", "border-[#036499] bg-[#036499] text-[#D5E6F1]"],
    ["border-[#DDF6E8] bg-[#DDF6E8] text-[#247A4D] hover:brightness-95", "border-[#247A4D] bg-[#247A4D] text-[#DDF6E8]"],
    ["border-[#EEE4FF] bg-[#EEE4FF] text-[#7042A6] hover:brightness-95", "border-[#7042A6] bg-[#7042A6] text-[#EEE4FF]"],
    ["border-[#FFF0D8] bg-[#FFF0D8] text-[#A65D00] hover:brightness-95", "border-[#A65D00] bg-[#A65D00] text-[#FFF0D8]"],
    ["border-[#FCE2E5] bg-[#FCE2E5] text-[#B4233C] hover:brightness-95", "border-[#B4233C] bg-[#B4233C] text-[#FCE2E5]"],
    ["border-[#DDF4F2] bg-[#DDF4F2] text-[#08756D] hover:brightness-95", "border-[#08756D] bg-[#08756D] text-[#DDF4F2]"],
  ];
  const id = String(tag?.id ?? tagLabelOf(tag));
  const hash = [...id].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
  return palettes[hash % palettes.length][active ? 1 : 0];
}
function paymentTagClass(active) {
  return active
    ? "bg-neutral-900 text-white ring-neutral-900 dark:bg-white dark:text-neutral-900 dark:ring-white"
    : "bg-white text-neutral-900 ring-black/10 hover:bg-neutral-50 dark:bg-white/5 dark:text-white dark:ring-white/15 dark:hover:bg-white/10";
}

function statusBadgeClass(status, active = false) {
  const palette = status === "approved" || status === "tenkhah_charged"
    ? ["border-[#DDF6E8] bg-[#DDF6E8] text-[#247A4D]", "border-[#247A4D] bg-[#247A4D] text-[#DDF6E8]"]
    : status === "tenkhah"
    ? ["border-[#EEE4FF] bg-[#EEE4FF] text-[#7042A6]", "border-[#7042A6] bg-[#7042A6] text-[#EEE4FF]"]
    : status === "awaiting_payment"
    ? ["border-[#F3E9DC] bg-[#F3E9DC] text-[#115E59]", "border-[#115E59] bg-[#115E59] text-[#F3E9DC]"]
    : status === "pending" || status === "tenkhah_pending"
    ? ["border-[#D5E6F1] bg-[#D5E6F1] text-[#036499]", "border-[#036499] bg-[#036499] text-[#D5E6F1]"]
    : status === "rejected"
    ? ["border-[#FCE2E5] bg-[#FCE2E5] text-[#B4233C]", "border-[#B4233C] bg-[#B4233C] text-[#FCE2E5]"]
    : status === "returned"
    ? ["border-[#FFF0D8] bg-[#FFF0D8] text-[#A65D00]", "border-[#A65D00] bg-[#A65D00] text-[#FFF0D8]"]
    : ["border-neutral-200 bg-neutral-100 text-neutral-700", "border-neutral-700 bg-neutral-700 text-neutral-100"];
  return `border shadow-sm ${palette[active ? 1 : 0]}`;
}

function StatusBadge({ status }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${statusBadgeClass(status)}`}>{STATUS_LABELS[status] || status || "—"}</span>;
}

function WaitingUnitCell({ item }) {
  const roleKey = item?.currentStepRoleKey || item?.stage;
  const isFinalPaymentWaiting = isAwaitingPayment(item);
  const unitName = isFinalPaymentWaiting ? "در انتظار پرداخت" : WAITING_UNIT_LABELS[roleKey];

  if (unitName) {
    return <span className={`inline-flex max-w-full truncate rounded-full px-2.5 py-1 text-xs ${isFinalPaymentWaiting ? statusBadgeClass("awaiting_payment") : statusBadgeClass("pending")}`} title={unitName}>{unitName}</span>;
  }

  return <StatusBadge status={item?.displayStatus || item?.status} />;
}

function tenkhahCreatedAt(item) {
  const value = item?.workflowHistory?.find?.((event) => event?.type === "created")?.at || item?.createdAt;
  if (!value) return toFa(String(item?.dateFa || "—").replaceAll("-", "/"));
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return toFa(String(item?.dateFa || "—").replaceAll("-", "/"));
  const day = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const time = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
  return `${day}، ${time}`;
}

function tenkhahWorkflowEntry(item, stage) {
  const history = Array.isArray(item?.workflowHistory) ? item.workflowHistory : [];
  if (stage === "created") return history.find((entry) => entry?.type === "created");
  return [...history].reverse().find((entry) => entry?.stage === stage && ["approve", "approved", "return", "returned", "reject", "rejected"].includes(entry?.type));
}

function tenkhahWorkflowActorName(entry, item) {
  return entry?.actorName || entry?.userName || (Number(entry?.byUserId) === Number(item?.createdById) ? item?.createdByName : "") || (entry?.byUserId ? `کاربر #${toFa(entry.byUserId)}` : "انجام‌دهنده");
}

function TenkhahActionOption({ kind, checked, onClick, label, children }) {
  const appearance = {
    approve: { icon: "✓", iconClass: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", selected: "border-emerald-300 bg-emerald-50/60 shadow-[0_0_0_2px_rgba(52,211,153,.12)] dark:border-emerald-400/40 dark:bg-emerald-500/10", description: "تایید و ارسال به مرحله بعد" },
    return: { icon: "↶", iconClass: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", selected: "border-amber-300 bg-amber-50/60 shadow-[0_0_0_2px_rgba(245,158,11,.12)] dark:border-amber-400/40 dark:bg-amber-500/10", description: "بازگشت برای اصلاح" },
    reject: { icon: "×", iconClass: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300", selected: "border-rose-300 bg-rose-50/60 shadow-[0_0_0_2px_rgba(244,63,94,.12)] dark:border-rose-400/40 dark:bg-rose-500/10", description: "رد درخواست و پایان فرایند" },
  }[kind];
  // Tenkhah workflow stages are unit queues. Selecting one person here would
  // wrongly turn the management stage into an individual assignment.
  const visibleChildren = children?.type === "select" ? null : children;
  return <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onClick(); }} className={`min-h-[154px] cursor-pointer rounded-2xl border p-4 text-center transition ${checked ? appearance.selected : "border-black/10 bg-white hover:border-black/20 hover:shadow-sm dark:border-white/10 dark:bg-white/[.03] dark:hover:border-white/20"}`}><div className={`mx-auto grid h-10 w-10 place-items-center rounded-full text-2xl font-bold ${appearance.iconClass}`}><img src={kind === "approve" ? "/images/icons/finishing-check.svg" : kind === "reject" ? "/images/icons/rad.svg" : "/images/icons/bazgasht.svg"} alt="" className="h-5 w-5" /></div><div className="mt-2 text-sm font-bold text-neutral-800 dark:text-neutral-100">{label}</div><p className="mt-1 text-[11px] leading-5 text-neutral-500 dark:text-neutral-400">{appearance.description}</p>{checked && visibleChildren && <div className="mt-2 text-right" onClick={(event) => event.stopPropagation()}>{visibleChildren}</div>}</div>;
}

function TenkhahDetailCards({ details }) {
  const detailRows = details.reduce((rows, detail, index) => {
    const rowIndex = Math.floor(index / 3);
    if (!rows[rowIndex]) rows[rowIndex] = [];
    rows[rowIndex].push(detail);
    return rows;
  }, []);

  return <section className="overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900">
    <div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-semibold dark:border-white/10 dark:bg-white/5">جزئیات درخواست تنخواه</div>
    <div>
      {detailRows.map((row, rowIndex) => <div key={rowIndex} className={`grid grid-cols-1 divide-y divide-black/10 dark:divide-white/10 md:grid-cols-3 md:divide-y-0 md:[&>*+*]:border-r md:[&>*+*]:border-black/20 dark:md:[&>*+*]:border-white/15 ${rowIndex < detailRows.length - 1 ? "border-b border-black/10 dark:border-white/10" : ""}`}>
        {row.map(([label, value]) => <div key={label} className="min-w-0 px-3 py-3 text-xs leading-6">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="shrink-0 whitespace-nowrap text-neutral-500 dark:text-neutral-400">{label}:</span>
            <span className="min-w-0 break-words font-medium text-neutral-900 dark:text-neutral-100">{value || "—"}</span>
          </div>
        </div>)}
      </div>)}
    </div>
  </section>;
}

function TenkhahFinalPaymentForm({
  currencyTypes, fallbackCurrency, cashPaymentAmount, setCashPaymentAmount,
  cashPaymentCurrency, setCashPaymentCurrency, cashPaymentMethod, setCashPaymentMethod,
  creditPaymentAmount, setCreditPaymentAmount, creditPaymentCurrency, setCreditPaymentCurrency,
  creditPaymentDescription, setCreditPaymentDescription, hasFinalPayment, busy, error, onSubmit,
}) {
  const currencies = Array.from(new Set([fallbackCurrency, ...(currencyTypes || []).map(itemLabel)].filter(Boolean)));
  return <section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
    <div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">ثبت پرداخت نهایی</div>
    <div className="space-y-4 p-4">
      <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
        <div className="mb-3 text-sm font-bold">پرداخت نقدی</div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="مبلغ"><MoneyInput value={cashPaymentAmount} onChange={setCashPaymentAmount} /></Field>
          <Field label="ارز"><select className={inputClass} value={cashPaymentCurrency} onChange={(event) => setCashPaymentCurrency(event.target.value)}>{currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></Field>
          <Field label="روش پرداخت"><select className={inputClass} value={cashPaymentMethod} onChange={(event) => setCashPaymentMethod(event.target.value)}><option value="">انتخاب کنید</option><option value="واریز بانکی - فیش">واریز بانکی - فیش</option><option value="چک">چک</option><option value="نقد">نقد</option></select></Field>
        </div>
      </div>
      <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
        <div className="mb-3 text-sm font-bold">پرداخت اعتباری</div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="مبلغ"><MoneyInput value={creditPaymentAmount} onChange={setCreditPaymentAmount} /></Field>
          <Field label="ارز"><select className={inputClass} value={creditPaymentCurrency} onChange={(event) => setCreditPaymentCurrency(event.target.value)}>{currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></Field>
        </div>
        <div className="mt-3"><Field label="شرح پرداخت"><textarea className={`${inputClass} min-h-24 py-3`} value={creditPaymentDescription} onChange={(event) => setCreditPaymentDescription(event.target.value)} /></Field></div>
      </div>
      {error && <div className="text-sm text-red-600">{error}</div>}
      <div className="flex justify-end"><button type="button" disabled={busy || !hasFinalPayment} onClick={onSubmit} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black" title="ثبت نهایی پرداخت" aria-label="ثبت نهایی پرداخت"><img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" /></button></div>
    </div>
  </section>;
}

function TenkhahEditModal({ item, api, onRefresh, onClose }) {
  const [form, setForm] = useState(() => ({
    requestDate: item.requestDate || item.dateFa || "",
    projectId: String(item.projectId || ""),
    beneficiaryUserId: String(item.beneficiaryUserId || ""),
    amount: money(item.requestedAmount || item.amount || ""),
    purpose: item.purpose || "",
    currency: item.currency || "ریال",
  }));
  const [projects, setProjects] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api("/projects?isActive=true"),
      api("/tenkhah?beneficiaries=1"),
      api("/base/currencies/types"),
    ]).then(([projectData, beneficiaryData, currencyData]) => {
      if (cancelled) return;
      setProjects(Array.isArray(projectData?.items) ? projectData.items : projectData?.projects || []);
      setBeneficiaries(Array.isArray(beneficiaryData?.users) ? beneficiaryData.users : []);
      setCurrencies(uniqueCurrencyTypes(currencyData?.items));
    }).catch(() => { if (!cancelled) setError("دریافت گزینه‌های ویرایش انجام نشد."); });
    return () => { cancelled = true; };
  }, [api]);

  const save = async () => {
    if (!form.requestDate || !form.projectId || !form.beneficiaryUserId || !form.amount || !form.purpose.trim()) {
      setError("همه فیلدهای الزامی را تکمیل کنید.");
      return;
    }
    setBusy(true); setError("");
    try {
      await api("/tenkhah", { method: "PATCH", body: JSON.stringify({ action: "edit_request", id: item.sourceId || item.id, ...form }) });
      await onRefresh();
      onClose();
    } catch (err) { setError(err?.message === "forbidden" ? "شما اجازه ویرایش این درخواست را ندارید." : "ویرایش درخواست تنخواه انجام نشد."); }
    finally { setBusy(false); }
  };

  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl"><div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} /><div className="absolute inset-0 flex items-center justify-center p-3 md:p-6"><section className="flex max-h-[88vh] w-[min(720px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white"><header className="flex items-center justify-between border-b border-black/10 px-5 py-4 dark:border-white/10"><b>ویرایش درخواست تنخواه</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-800 text-white dark:bg-white dark:text-neutral-900" aria-label="بستن">×</button></header><div className="grid gap-4 overflow-y-auto p-5 md:grid-cols-2"><label className="text-sm"><span className="mb-1 block">تاریخ درخواست</span><input className={inputClass} value={form.requestDate} onChange={(event) => setForm((old) => ({ ...old, requestDate: event.target.value }))} /></label><label className="text-sm"><span className="mb-1 block">مبلغ</span><input inputMode="numeric" className={inputClass} value={toFa(form.amount)} onChange={(event) => setForm((old) => ({ ...old, amount: money(event.target.value) }))} /></label><label className="text-sm"><span className="mb-1 block">پروژه</span><select className={inputClass} value={form.projectId} onChange={(event) => setForm((old) => ({ ...old, projectId: event.target.value }))}><option value="">انتخاب کنید</option>{projects.map((project) => <option key={project.id} value={project.id}>{projectLabel(project)}</option>)}</select></label><label className="text-sm"><span className="mb-1 block">ذی‌نفع</span><select className={inputClass} value={form.beneficiaryUserId} onChange={(event) => setForm((old) => ({ ...old, beneficiaryUserId: event.target.value }))}><option value="">انتخاب کنید</option>{beneficiaries.map((person) => <option key={person.id} value={person.id}>{person.name || person.username || person.email}</option>)}</select></label><label className="text-sm"><span className="mb-1 block">ارز</span><select className={inputClass} value={form.currency} onChange={(event) => setForm((old) => ({ ...old, currency: event.target.value }))}><option value={form.currency}>{form.currency}</option>{currencies.map((currency) => <option key={currency.id} value={itemLabel(currency)}>{itemLabel(currency)}</option>)}</select></label><label className="text-sm md:col-span-2"><span className="mb-1 block">بابت</span><textarea className={`${inputClass} min-h-24 py-2`} value={form.purpose} onChange={(event) => setForm((old) => ({ ...old, purpose: event.target.value }))} /></label>{error && <p className="md:col-span-2 text-sm text-red-600">{error}</p>}</div><footer className="flex justify-end gap-2 border-t border-black/10 px-5 py-4 dark:border-white/10"><button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm hover:bg-black/5 dark:hover:bg-white/10">انصراف</button><button type="button" disabled={busy} onClick={save} className="h-10 rounded-xl bg-black px-4 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-black">{busy ? "در حال ذخیره..." : "ذخیره"}</button></footer></section></div></div>, document.body);
}

export function TenkhahPreviewV4({ item, userId, api, onRefresh, onClose }) {
  return item.__editing
    ? <TenkhahEditModal item={item} api={api} onRefresh={onRefresh} onClose={onClose} />
    : <TenkhahPreviewV4View item={item} userId={userId} api={api} onRefresh={onRefresh} onClose={onClose} />;
}

function TenkhahPreviewV4View({ item, userId, api, onRefresh, onClose }) {
  const [choice, setChoice] = useState("approve");
  const [note, setNote] = useState("");
  const [nextUserId, setNextUserId] = useState("");
  const [recipients] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [currencyTypes, setCurrencyTypes] = useState([]);
  const [cashPaymentAmount, setCashPaymentAmount] = useState("");
  const [cashPaymentCurrency, setCashPaymentCurrency] = useState(item.currency || "ریال");
  const [cashPaymentMethod, setCashPaymentMethod] = useState("واریز بانکی - فیش");
  const [creditPaymentAmount, setCreditPaymentAmount] = useState("");
  const [creditPaymentCurrency, setCreditPaymentCurrency] = useState(item.currency || "ریال");
  const [creditPaymentDescription, setCreditPaymentDescription] = useState("");
  const canAct = (item.canAct === true || Number(item.currentAssigneeUserId) === Number(userId)) && item.status === "pending";
  const steps = [["created", "ثبت درخواست"], ["project_manager", "تایید نهایی (مدیریت پروژه)"], ["management", "دستور پرداخت (مدیریت ارشد)"], ["finance", "ثبت پرداخت (واحد مالی)"]];
  const activeStep = item.stage === "finance" ? 4 : item.stage === "management" ? 3 : 2;
  const details = [["شماره درخواست", item.serial || item.requestNumber || "—"], ["تاریخ درخواست", toFa(String(item.dateFa || item.requestDate || "—").replaceAll("-", "/"))], ["پروژه", `${item.projectCode || ""}${item.projectName ? ` - ${item.projectName}` : ""}` || "—"], ["درخواست‌کننده", item.createdByName || item.requesterName || "—"], ["ذینفع", item.beneficiaryName || item.beneficiaryUsername || "—"], ["بابت", item.purpose || "—"], ["مبلغ تنخواه", `${toFa(money(item.amount || item.requestedAmount || "0"))} ${item.currencyName || item.currency || "ریال"}`]];
  useEffect(() => {
    if (!canAct || item.stage !== "finance") return;
    api("/base/currencies/types").then((data) => setCurrencyTypes(uniqueCurrencyTypes(data.items))).catch(() => setCurrencyTypes([]));
  }, [api, canAct, item.stage]);
  // `money` adds thousand separators, so Number(money("10000000")) is NaN.
  // Validate the raw normalized digits instead to keep the submit button
  // enabled for any positive payment amount.
  const hasFinalPayment = hasPositiveAmount(cashPaymentAmount) || hasPositiveAmount(creditPaymentAmount);
  const submit = async () => {
    setBusy(true); setError("");
    try {
      const payload = { id: item.sourceId || item.id, action: choice, note };
      if (choice === "approve" && item.stage === "project_manager") Object.assign(payload, { approvedDate: today() });
      if (choice === "approve" && item.stage === "finance") Object.assign(payload, { chargedDate: today(), chargedAmount: item.chargedAmount || item.requestedAmount || item.amount, cashPaymentAmount, cashPaymentCurrency, cashPaymentMethod, creditPaymentAmount, creditPaymentCurrency, creditPaymentDescription });
      await api("/tenkhah", { method: "PATCH", body: JSON.stringify(payload) });
      await onRefresh(); onClose();
    } catch (err) { setError(err?.message || "ثبت اقدام انجام نشد."); } finally { setBusy(false); }
  };
  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl"><div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} /><div className="absolute inset-0 flex items-center justify-center p-3 md:p-6"><div className="flex max-h-[88vh] w-[min(1040px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white"><div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><b>جزئیات درخواست تنخواه</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-800 text-white shadow-sm transition hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200" aria-label="بستن" title="بستن"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg></button></div><div className="grid gap-4 overflow-y-auto p-4 md:grid-cols-[260px_minmax(0,1fr)]"><section className="self-start overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-semibold dark:border-white/10 dark:bg-white/5">فرآیند تنخواه</div><ol className="p-3">{steps.map(([key, label], index) => { const step = index + 1; const entry = tenkhahWorkflowEntry(item, key); const complete = key === "created" || step < activeStep || item.status === "charged"; const current = step === activeStep && item.status === "pending"; const audit = entry?.at ? `${tenkhahWorkflowActorName(entry, item)} · ${formatDateTime(entry.at)}` : null; return <li key={key} className="grid grid-cols-[minmax(0,1fr)_30px] gap-2 pb-3 last:pb-0"><div className={current ? "rounded-2xl bg-sky-50 px-3 py-2 dark:bg-sky-500/10" : "px-3 py-1"}><b className={current ? "text-sm text-sky-700 dark:text-sky-300" : complete ? "text-sm text-emerald-700 dark:text-emerald-300" : "text-sm text-neutral-400"}>{label}</b><div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{audit || (current ? "مرحله جاری" : complete ? "مرحله انجام شده" : "در انتظار شروع مرحله")}</div></div><span className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${current ? "border-sky-500 bg-sky-500 text-white" : complete ? "border-emerald-500 bg-emerald-500 text-white" : "border-neutral-300 text-neutral-400"}`}>{complete ? "✓" : toFa(step)}</span></li>; })}</ol></section><div className="space-y-4"><TenkhahDetailCards details={details} />{canAct && (item.stage === "finance" ? <TenkhahFinalPaymentForm currencyTypes={currencyTypes} fallbackCurrency={item.currency || "ریال"} cashPaymentAmount={cashPaymentAmount} setCashPaymentAmount={setCashPaymentAmount} cashPaymentCurrency={cashPaymentCurrency} setCashPaymentCurrency={setCashPaymentCurrency} cashPaymentMethod={cashPaymentMethod} setCashPaymentMethod={setCashPaymentMethod} creditPaymentAmount={creditPaymentAmount} setCreditPaymentAmount={setCreditPaymentAmount} creditPaymentCurrency={creditPaymentCurrency} setCreditPaymentCurrency={setCreditPaymentCurrency} creditPaymentDescription={creditPaymentDescription} setCreditPaymentDescription={setCreditPaymentDescription} hasFinalPayment={hasFinalPayment} busy={busy} error={error} onSubmit={submit} /> : <section className="rounded-2xl border border-black/10 p-4 dark:border-white/10"><div className="mb-3 text-sm font-bold">اقدام روی درخواست</div><div className="grid gap-3 md:grid-cols-3"><TenkhahActionOption kind="approve" checked={choice === "approve"} onClick={() => setChoice("approve")} label="تایید و ارسال">{item.stage === "project_manager" && <select className={`${inputClass} h-9 text-center text-xs`} value={nextUserId} onChange={(event) => setNextUserId(event.target.value)}><option value="">انتخاب کاربر مرحله بعد</option>{recipients.map((person) => <option key={person.id} value={person.id}>{person.name || person.username || person.email}</option>)}</select>}</TenkhahActionOption><TenkhahActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل برگشت..." /></TenkhahActionOption><TenkhahActionOption kind="reject" checked={choice === "reject"} onClick={() => setChoice("reject")} label="رد درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل رد..." /></TenkhahActionOption></div>{error && <div className="mt-3 text-sm text-red-600">{error}</div>}<div className="mt-3 flex justify-end"><button type="button" onClick={submit} disabled={busy} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white disabled:opacity-50 dark:bg-white dark:text-black">✓</button></div></section>)}</div></div></div></div></div>, document.body);
}

function TenkhahPreviewV3({ item, userId, api, onRefresh, onClose }) {
  const [choice, setChoice] = useState("approve");
  const [note, setNote] = useState("");
  const [nextUserId, setNextUserId] = useState("");
  const [recipients, setRecipients] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canAct = (item.canAct === true || Number(item.currentAssigneeUserId) === Number(userId)) && item.status === "pending";
  const steps = [["created", "ثبت درخواست"], ["project_manager", "تایید نهایی (مدیریت پروژه)"], ["management", "دستور پرداخت (مدیریت ارشد)"], ["finance", "ثبت پرداخت (واحد مالی)"]];
  const activeStep = item.stage === "finance" ? 4 : item.stage === "management" ? 3 : 2;
  useEffect(() => {
    if (!canAct || !["project_manager", "management"].includes(item.stage)) return;
    api(`/tenkhah?recipients=${item.stage === "project_manager" ? "management" : "finance"}`).then((data) => setRecipients(data.users || [])).catch(() => setRecipients([]));
  }, [api, canAct, item.stage]);
  const submit = async () => {
    if (choice === "approve" && ["project_manager", "management"].includes(item.stage) && !nextUserId) return setError("کاربر مرحله بعد را انتخاب کنید.");
    setBusy(true); setError("");
    try {
      const payload = { id: item.sourceId || item.id, action: choice, note };
      if (choice === "approve" && item.stage === "project_manager") Object.assign(payload, { managementUserId: nextUserId, approvedDate: today() });
      if (choice === "approve" && item.stage === "management") Object.assign(payload, { financeUserId: nextUserId });
      if (choice === "approve" && item.stage === "finance") Object.assign(payload, { chargedDate: today(), chargedAmount: item.chargedAmount || item.requestedAmount || item.amount });
      await api("/tenkhah", { method: "PATCH", body: JSON.stringify(payload) });
      await onRefresh(); onClose();
    } catch (err) { setError(err?.message || "ثبت اقدام انجام نشد."); } finally { setBusy(false); }
  };
  const details = [["شماره درخواست", item.serial || item.requestNumber], ["تاریخ درخواست", toFa(String(item.dateFa || item.requestDate || "—").replaceAll("-", "/"))], ["پروژه", `${item.projectCode || ""}${item.projectName ? ` - ${item.projectName}` : ""}`], ["درخواست‌کننده", item.createdByName || item.requesterName], ["ذینفع", item.beneficiaryName || item.beneficiaryUsername]];
  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl"><div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} /><div className="absolute inset-0 flex items-center justify-center p-3 md:p-6"><div className="flex max-h-[88vh] w-[min(1040px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white"><div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><b>جزئیات درخواست تنخواه</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black">×</button></div><div className="grid gap-4 overflow-y-auto p-4 md:grid-cols-[260px_minmax(0,1fr)]"><section className="self-start overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">فرآیند تنخواه</div><ol className="p-3">{steps.map(([key, label], index) => { const step = index + 1; const complete = key === "created" || step < activeStep || item.status === "charged"; const active = step === activeStep && item.status === "pending"; return <li key={key} className="grid grid-cols-[minmax(0,1fr)_30px] gap-2 pb-3 last:pb-0"><div className={`${active ? "rounded-2xl bg-sky-50 px-3 py-2 dark:bg-sky-500/10" : "px-3 py-1"}`}><b className={active ? "text-sm text-sky-700 dark:text-sky-300" : complete ? "text-sm text-emerald-700 dark:text-emerald-300" : "text-sm text-neutral-400"}>{label}</b><div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{key === "created" ? `${item.createdByName || item.requesterName || "—"}، ${tenkhahCreatedAt(item)}` : active ? "مرحله جاری" : complete ? "مرحله انجام شده" : "در انتظار شروع مرحله"}</div></div><span className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${active ? "border-sky-500 bg-sky-500 text-white" : complete ? "border-emerald-500 bg-emerald-500 text-white" : "border-neutral-300 text-neutral-400"}`}>{complete ? "✓" : toFa(step)}</span></li>; })}</ol></section><div className="space-y-4"><section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">جزئیات درخواست تنخواه</div><div className="grid grid-cols-1 divide-y divide-black/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-white/10">{details.map(([label, value]) => <PreviewRow key={label} compact label={label} value={value || "—"} />)}</div></section>{canAct && <section className="rounded-2xl border border-black/10 p-4 dark:border-white/10"><div className="mb-3 text-sm font-bold">اقدام روی درخواست</div><div className="grid gap-3 md:grid-cols-3"><TenkhahActionOption kind="approve" checked={choice === "approve"} onClick={() => setChoice("approve")} label="تایید و ارسال">{item.stage === "project_manager" && <select className={`${inputClass} h-9 text-center text-xs`} value={nextUserId} onChange={(event) => setNextUserId(event.target.value)}><option value="">انتخاب کاربر مرحله بعد</option>{recipients.map((person) => <option key={person.id} value={person.id}>{person.name || person.username || person.email}</option>)}</select>}</TenkhahActionOption><TenkhahActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل برگشت..." /></TenkhahActionOption><TenkhahActionOption kind="reject" checked={choice === "reject"} onClick={() => setChoice("reject")} label="رد درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل رد..." /></TenkhahActionOption></div>{error && <div className="mt-3 text-sm text-red-600">{error}</div>}<div className="mt-3 flex justify-end"><button type="button" onClick={submit} disabled={busy} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white disabled:opacity-50 dark:bg-white dark:text-black">✓</button></div></section>}</div></div></div></div></div>, document.body);
}

function TenkhahPreviewV2({ item, userId, api, onRefresh, onClose }) {
  const [choice, setChoice] = useState("approve");
  const [note, setNote] = useState("");
  const [nextUserId, setNextUserId] = useState("");
  const [recipients, setRecipients] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canAct = (item.canAct === true || Number(item.currentAssigneeUserId) === Number(userId)) && item.status === "pending";
  const active = item.status === "charged" ? 4 : item.stage === "finance" ? 4 : item.stage === "management" ? 3 : 2;
  const steps = [["created", "ثبت درخواست"], ["project_manager", "تایید نهایی (مدیریت پروژه)"], ["management", "دستور پرداخت (مدیریت ارشد)"], ["finance", "ثبت پرداخت (واحد مالی)"]];
  useEffect(() => {
    if (!canAct || !["project_manager", "management"].includes(item.stage)) return;
    api(`/tenkhah?recipients=${item.stage === "project_manager" ? "management" : "finance"}`).then((data) => setRecipients(data.users || [])).catch(() => setRecipients([]));
  }, [api, canAct, item.stage]);
  const submit = async () => {
    if (choice === "approve" && ["project_manager", "management"].includes(item.stage) && !nextUserId) return setError("کاربر مرحله بعد را انتخاب کنید.");
    setBusy(true); setError("");
    try {
      const payload = { id: item.sourceId || item.id, action: choice, note };
      if (choice === "approve" && item.stage === "project_manager") Object.assign(payload, { managementUserId: nextUserId, approvedDate: today() });
      else if (choice === "approve" && item.stage === "management") Object.assign(payload, { financeUserId: nextUserId });
      else if (choice === "approve" && item.stage === "finance") Object.assign(payload, { chargedDate: today(), chargedAmount: item.chargedAmount || item.requestedAmount || item.amount });
      await api("/tenkhah", { method: "PATCH", body: JSON.stringify(payload) });
      await onRefresh(); onClose();
    } catch (err) { setError(err.message || "ثبت اقدام انجام نشد."); } finally { setBusy(false); }
  };
  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl"><div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} /><div className="absolute inset-0 flex items-center justify-center p-3 md:p-6"><div className="flex max-h-[88vh] w-[min(1040px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white"><div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><b>جزئیات درخواست تنخواه</b><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black">×</button></div><div className="grid gap-4 overflow-y-auto p-4 md:grid-cols-[260px_minmax(0,1fr)]"><section className="self-start overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">فرآیند تنخواه</div><ol className="p-3">{steps.map(([key, label], index) => { const step = index + 1; const completed = key === "created" || step < active || item.status === "charged"; const current = step === active && item.status === "pending"; return <li key={key} className="relative grid grid-cols-[minmax(0,1fr)_30px] gap-2 pb-3 last:pb-0"><div className={`${current ? "rounded-2xl bg-sky-50 px-3 py-2 dark:bg-sky-500/10" : "px-3 py-1"}`}><div className={`text-sm font-bold ${current ? "text-sky-700 dark:text-sky-300" : completed ? "text-emerald-700 dark:text-emerald-300" : "text-neutral-400"}`}>{label}</div><div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{key === "created" ? `${item.createdByName || item.requesterName || `کاربر #${toFa(item.createdById || "")}`}، ${tenkhahCreatedAt(item)}` : current ? "مرحله جاری" : completed ? "مرحله انجام شده" : "در انتظار شروع مرحله"}</div></div><span className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${current ? "border-sky-500 bg-sky-500 text-white" : completed ? "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_5px_rgba(16,185,129,.13)]" : "border-neutral-300 text-neutral-400"}`}>{completed ? "✓" : toFa(step)}</span></li>; })}</ol></section><div className="space-y-4"><section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">جزئیات درخواست تنخواه</div><div className="grid grid-cols-2 divide-x divide-y divide-black/10 dark:divide-white/10"><PreviewRow compact label="شماره درخواست" value={item.serial || item.requestNumber || "—"} /><PreviewRow compact label="تاریخ درخواست" value={toFa(String(item.dateFa || item.requestDate || "—").replaceAll("-", "/"))} /><PreviewRow compact label="پروژه" value={`${item.projectCode || ""}${item.projectName ? ` - ${item.projectName}` : ""}`} /><PreviewRow compact label="درخواست‌کننده" value={item.createdByName || item.requesterName || "—"} /></div></section>{canAct && <section className="rounded-2xl border border-black/10 p-4 dark:border-white/10"><div className="mb-3 text-sm font-bold">اقدام روی درخواست</div><div className="grid gap-3 md:grid-cols-3"><TenkhahActionOption kind="approve" checked={choice === "approve"} onClick={() => setChoice("approve")} label="تایید و ارسال">{item.stage === "project_manager" && <select className={`${inputClass} h-9 text-center text-xs`} value={nextUserId} onChange={(event) => setNextUserId(event.target.value)}><option value="">انتخاب کاربر مرحله بعد</option>{recipients.map((person) => <option key={person.id} value={person.id}>{person.name || person.username || person.email}</option>)}</select>}</TenkhahActionOption><TenkhahActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل برگشت..." /></TenkhahActionOption><TenkhahActionOption kind="reject" checked={choice === "reject"} onClick={() => setChoice("reject")} label="رد درخواست"><textarea rows={1} className={`${inputClass} h-9 min-h-9 resize-none py-2 text-xs`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="دلیل رد..." /></TenkhahActionOption></div>{error && <div className="mt-3 text-sm text-red-600">{error}</div>}<div className="mt-3 flex justify-end"><button type="button" onClick={submit} disabled={busy} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white disabled:opacity-50 dark:bg-white dark:text-black" title="ثبت اقدام">✓</button></div></section>}</div></div></div></div></div>, document.body);
}

function TenkhahPreview({ item, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  const activeStep = item.status === "charged" ? 3 : item.stage === "finance" ? 3 : item.stage === "management" ? 2 : 1;
  const steps = ["تایید نهایی (مدیریت پروژه)", "دستور پرداخت (مدیریت ارشد)", "ثبت پرداخت (واحد مالی)"];
  return createPortal(<div className="fixed inset-0 z-[9999]" dir="rtl">
    <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
    <div className="absolute inset-0 flex items-center justify-center p-3 md:p-6">
      <div className="flex max-h-[min(88vh,720px)] w-[min(1040px,calc(100vw-20px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-black/10 px-4 py-3 dark:border-white/10"><div className="text-base font-bold">جزئیات درخواست تنخواه</div><button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-800 text-white shadow-sm transition hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200" title="بستن" aria-label="بستن"><img src="/images/icons/bastan.svg" alt="" className="h-5 w-5 invert dark:invert-0" /></button></div>
        <div className="grid min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-[260px_minmax(0,1fr)] md:p-5">
          <section className="self-start overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-semibold dark:border-white/10 dark:bg-white/5">فرآیند تنخواه</div><ol className="px-4 py-3">{steps.map((label, index) => { const step = index + 1; const completed = step < activeStep || item.status === "charged"; const active = step === activeStep && item.status !== "charged"; const finalCompleted = item.status === "charged" && index === steps.length - 1; return <li key={label} className="relative grid grid-cols-[minmax(0,1fr)_32px] gap-2 pb-3 last:pb-0"><div className={`min-w-0 ${active ? "rounded-2xl bg-sky-50 px-3 py-2.5 dark:bg-sky-500/10" : finalCompleted ? "rounded-2xl bg-emerald-50 px-3 py-2.5 dark:bg-emerald-500/10" : "px-3 py-1"}`}><div className={`text-sm font-bold ${finalCompleted ? "text-emerald-700 dark:text-emerald-300" : active ? "text-sky-700 dark:text-sky-300" : completed ? "text-neutral-800 dark:text-neutral-100" : "text-neutral-400 dark:text-neutral-500"}`}>{label}</div><div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{active ? "مرحله جاری" : completed ? "مرحله انجام شده" : "در انتظار شروع مرحله"}</div></div><div className="relative flex justify-center">{index < steps.length - 1 && <span className={`absolute bottom-[-6px] top-8 w-px ${completed ? "bg-sky-200 dark:bg-sky-500/30" : "bg-neutral-200 dark:bg-white/10"}`} />}<span className={`relative z-10 grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${finalCompleted ? "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_5px_rgba(16,185,129,.13)]" : active ? "border-sky-500 bg-sky-500 text-white shadow-[0_0_0_5px_rgba(14,165,233,.13)]" : completed ? "border-neutral-300 bg-white text-neutral-600 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200" : "border-neutral-300 bg-white text-neutral-400 dark:border-neutral-600 dark:bg-neutral-900"}`}>{completed ? "✓" : toFa(step)}</span></div></li>; })}</ol></section>
          <div className="space-y-4"><section className="overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-semibold dark:border-white/10 dark:bg-white/5">جزئیات درخواست تنخواه</div><div className="grid grid-cols-1 divide-y divide-black/10 dark:divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0"><PreviewRow compact label="شماره درخواست" value={item.serial || "—"} ltr /><PreviewRow compact label="تاریخ درخواست" value={toFa(String(item.dateFa || "—").replaceAll("-", "/"))} /><PreviewRow compact label="پروژه" value={`${item.projectCode || ""}${item.projectName ? ` - ${item.projectName}` : ""}` || "—"} /><PreviewRow compact label="درخواست‌کننده" value={item.createdByName || "—"} /><PreviewRow compact label="مبلغ" value={`${toFa(money(item.amount) || "0")} ${item.currencyName || "ریال"}`} ltr /><PreviewRow compact label="وضعیت" value={<StatusBadge status={item.displayStatus || item.status} />} /></div></section><section className="overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900"><div className="border-b border-black/10 bg-neutral-50 px-4 py-3 text-sm font-semibold dark:border-white/10 dark:bg-white/5">اطلاعات تنخواه</div><div className="grid grid-cols-1 divide-y divide-black/10 dark:divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0"><PreviewRow compact label="مجموع تنخواه های دریافت شده:" value={toFa(money(item.status === "charged" ? item.chargedAmount : 0) || "0")} ltr /><PreviewRow compact label="تسویه قدیمی در انتظار تأیید" value={toFa(money(item.unsettledBalance) || "0")} ltr /></div></section></div>
        </div>
      </div>
    </div>
  </div>, document.body);
}

export function PaymentPreview({ item, projects, letters, supplyRequests, currencyTypes, currencySources, documentTypes, userId, api, actionNote, setActionNote, actionBusy, actionError, onAction, onResubmit, onEdit, onClose }) {
  const project = projects.find((row) => String(row.id) === String(item.projectId));
  const currency = currencyTypes.find((row) => String(row.id) === String(item.currencyTypeId));
  const source = currencySources.find((row) => String(row.id) === String(item.currencySourceId));
  const currencyName = currency ? itemLabel(currency) : "ریال";
  const showCurrencyDecimals = currency ? currencyOptionKey(currency) !== "rial" : Boolean(item.currencyTypeId);
  const docName = item.docId === "other" ? (item.docOther || "سایر") : (DOC_OPTIONS.find(([value]) => value === item.docId)?.[1] || String(item.docId || "").trim() || "—");
  const attachments = Array.isArray(item.attachments) ? item.attachments : [];
  const [imageAttachment, setImageAttachment] = useState(null);
  const [previewAttachmentIndex, setPreviewAttachmentIndex] = useState(0);
  const [editUploadOpen, setEditUploadOpen] = useState(false);
  const [editAttachmentEditor, setEditAttachmentEditor] = useState(null);
  const [editAttachmentQueue, setEditAttachmentQueue] = useState([]);
  const relatedLetterIds = Array.isArray(item.relatedLetterIds) ? item.relatedLetterIds.map(String) : [];
  const embeddedRelatedLetters = useMemo(() => Array.isArray(item.relatedLetters) ? item.relatedLetters : [], [item.relatedLetters]);
  const [relatedLetterDetails, setRelatedLetterDetails] = useState({});
  const [relatedLetterPreview, setRelatedLetterPreview] = useState(null);
  const relatedLetterIdKey = relatedLetterIds.join("|");
  useEffect(() => {
    let live = true;
    const cachedIds = new Set([...(Array.isArray(letters) ? letters : []), ...embeddedRelatedLetters].flatMap(letterLookupKeys));
    const missingIds = relatedLetterIds.filter((id) => !cachedIds.has(normalizeDigits(id).trim()) && !relatedLetterDetails[id]);
    if (!missingIds.length || !api) return () => { live = false; };
    (async () => {
      const resolvedById = {};

      // Current records store the database id. Fetching each referenced
      // letter directly also includes its attachments for the preview.
      const directResults = await Promise.all(missingIds.map(async (id) => {
        if (!/^\d+$/.test(normalizeDigits(id).trim())) return [id, null];
        try {
          const response = await api(`/letters/${encodeURIComponent(normalizeDigits(id).trim())}`);
          const letter = response?.item || null;
          return [id, letter?.id != null ? letter : null];
        } catch {
          return [id, null];
        }
      }));
      directResults.forEach(([id, letter]) => { if (letter) resolvedById[id] = letter; });

      // Historic records may contain a former letter number instead of its
      // database id. Resolve those against the exact list used by Document
      // Management, matching every known number field.
      const unresolvedIds = missingIds.filter((id) => !resolvedById[id]);
      if (unresolvedIds.length) {
        try {
          const response = await api("/letters/mine");
          const byKey = new Map();
          (Array.isArray(response?.items) ? response.items : Array.isArray(response) ? response : []).forEach((letter) => {
            letterLookupKeys(letter).forEach((key) => byKey.set(key, letter));
          });
          unresolvedIds.forEach((id) => {
            const letter = byKey.get(normalizeDigits(id).trim());
            if (letter) resolvedById[id] = letter;
          });
        } catch {}
      }

      if (!live || !Object.keys(resolvedById).length) return;
      setRelatedLetterDetails((current) => ({ ...current, ...resolvedById }));
      // If the user clicked while the number was still loading, replace
      // the id-only placeholder in the open preview with the resolved row.
      setRelatedLetterPreview((current) => resolvedById[String(current?.id)] ? { ...current, ...resolvedById[String(current.id)] } : current);
    })().catch(() => {});
    return () => { live = false; };
  }, [api, letters, embeddedRelatedLetters, relatedLetterIdKey]);
  const relatedLetterById = useMemo(() => {
    const lookup = new Map();
    [...embeddedRelatedLetters, ...(Array.isArray(letters) ? letters : []), ...Object.values(relatedLetterDetails)].filter(Boolean).forEach((letter) => {
      letterLookupKeys(letter).forEach((key) => lookup.set(key, letter));
    });
    return lookup;
  }, [embeddedRelatedLetters, letters, relatedLetterDetails]);
  const relatedLetters = relatedLetterIds.map((id) => {
    const letter = relatedLetterById.get(normalizeDigits(id).trim());
    const number = letter?.secretariatNo || letter?.secretariat_no || letter?.letterNo || letter?.letter_no;
    return { id, label: number ? toFa(number) : `نامه #${toFa(id)}`, subject: letter?.subject || letter?.title, letter };
  });
  const history = Array.isArray(item.historyJson) ? item.historyJson : Array.isArray(item.history_json) ? item.history_json : [];
  const currentStepRoleKey = item.currentStepRoleKey || "";
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape" && !editUploadOpen && !editAttachmentEditor) onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editUploadOpen, editAttachmentEditor, onClose]);
  const canDecide = !item.__editing && item.status === "pending" && item.canAct === true && !item.__actionLocked && !actionBusy;
  const canReviewPlanning = canDecide && currentStepRoleKey === "project_control" && item.canEditPlanning === true && item.requestType !== "tenkhah";
  const canEditReturned = !item.__editing && item.status === "returned" && item.canAct === true && currentStepRoleKey === "requester";
  const isOwner = item.canEdit === true;
  const canEditRequest = isOwner && item.__editing === true;
  const canEditPaymentReceipts = canEditRequest && item.canEditPaymentReceipts === true && history.some((entry) => entry?.finalPayment);
  // Related documents belong to the requester. Even an administrator may not
  // change another user's references from this dialog.
  const canEditRelatedDocuments = Number(item.createdById) === Number(userId) && canEditRequest;
  const currentStepIndex = Number(item.currentStepIndex || 0);
  const finalAccounting = currentStepRoleKey === "accounting" && currentStepIndex >= 5;
  const [editForm, setEditForm] = useState(() => formFromItem(item));
  const [reviewProjectId, setReviewProjectId] = useState(String(item.projectId || ""));
  const [reviewBudgetCode, setReviewBudgetCode] = useState(String(item.budgetCode || ""));
  const [reviewBudgetItems, setReviewBudgetItems] = useState([]);
  const [reviewBudgetLoading, setReviewBudgetLoading] = useState(false);
  const [editBudgetItems, setEditBudgetItems] = useState([]);
  const [editBudgetLoading, setEditBudgetLoading] = useState(false);
  const [editUploading, setEditUploading] = useState(false);
  const [editUploadError, setEditUploadError] = useState("");
  const [editLetterPickerOpen, setEditLetterPickerOpen] = useState(false);
  const [editLetterPickerQuery, setEditLetterPickerQuery] = useState("");
  const [editLetters, setEditLetters] = useState(() => Array.isArray(letters) ? letters : []);
  const [editLettersLoading, setEditLettersLoading] = useState(false);
  const [baseBudget, setBaseBudget] = useState("");
  const [budgetName, setBudgetName] = useState("");
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [choice, setChoice] = useState("");
  const [approvalNote, setApprovalNote] = useState("");
  const decisionNote = choice === "approve" ? approvalNote : actionNote;
  const [urgentCash, setUrgentCash] = useState(false);
  const [cashPayAmount, setCashPayAmount] = useState("");
  const [cashPayCurrencyId, setCashPayCurrencyId] = useState(item.currencyTypeId || "");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHOD_OPTIONS[0]);
  const [cashPayDesc, setCashPayDesc] = useState("");
  const [creditPayAmount, setCreditPayAmount] = useState("");
  const [creditPayCurrencyId, setCreditPayCurrencyId] = useState(item.currencyTypeId || "");
  const [creditPayDesc, setCreditPayDesc] = useState("");
  const [paymentReceipts, setPaymentReceipts] = useState(() => item.__editing && item.canEditPaymentReceipts ? { cash: item.cashReceipts || [], credit: item.creditReceipts || [] } : { cash: [], credit: [] });
  const [receiptUploadKind, setReceiptUploadKind] = useState(null);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [receiptUploadError, setReceiptUploadError] = useState("");
  const [nextRecipients, setNextRecipients] = useState({ targetRoleKey: null, users: [] });
  const [nextRecipientsLoading, setNextRecipientsLoading] = useState(false);
  const [targetAssigneeUserId, setTargetAssigneeUserId] = useState("");
  const [liquidityRemaining, setLiquidityRemaining] = useState("");
  const [liquidityAvailableForRequest, setLiquidityAvailableForRequest] = useState(null);
  const amountMinorUnits = decimalMinorUnits(item.rialAmount || item.amount || 0);
  const hasEnoughLiquidity = liquidityAvailableForRequest != null && amountMinorUnits <= liquidityAvailableForRequest;
  const editProject = projects.find((row) => String(row.id) === String(editForm.projectId));
  const reviewProject = projects.find((row) => String(row.id) === reviewProjectId);
  const reviewProjectCode = normalizeProjectCode(reviewProject?.code || (reviewProjectId === String(item.projectId) ? project?.code || item.projectCode : ""));
  const reviewBudgetOptions = reviewBudgetItems.map((row) => ({
    code: budgetCodeForProject(row.budgetCode ?? row.budget_code ?? row.code, reviewProjectCode),
    name: String(row.budgetName ?? row.budget_name ?? row.name ?? ""),
  })).filter((row) => row.code);
  const reviewValuesValid = !canReviewPlanning || (Boolean(reviewProjectCode) &&
    reviewBudgetOptions.some((row) => row.code === reviewBudgetCode));
  const reviewSerial = canReviewPlanning && reviewProjectId !== String(item.projectId)
    ? normalizeDigits(String(item.serial || "")).replace(/^(\d{2})\/(?:\d{3}\/)?(\d{4,})$/, (_, year, sequence) => `${year}/${reviewProjectCode}/${sequence}`)
    : displayPaymentSerial(item, projects);
  const canEditAmount = canEditRequest && canChangeAmount(item, userId);
  const editAmountMinorUnits = editForm.currencyTypeId ? decimalMinorUnits(editForm.amount) : BigInt(amountDigits(editForm.amount) || "0") * 100n;
  const editRialMinorUnits = editForm.currencyTypeId
    ? editAmountMinorUnits * BigInt(amountDigits(editForm.exchangeRate) || "0")
    : editAmountMinorUnits;

  useEffect(() => {
    if (!canReviewPlanning || !reviewProjectId) { setReviewBudgetItems([]); return undefined; }
    const controller = new AbortController();
    setReviewBudgetLoading(true);
    setReviewBudgetItems([]);
    fetch(`/api/cost-breakdown?project_id=${encodeURIComponent(reviewProjectId)}`, { credentials: "include", signal: controller.signal })
      .then((response) => response.ok ? response.json() : { items: [] })
      .then((data) => { if (!controller.signal.aborted) setReviewBudgetItems(Array.isArray(data.items) ? data.items : []); })
      .catch(() => { if (!controller.signal.aborted) setReviewBudgetItems([]); })
      .finally(() => { if (!controller.signal.aborted) setReviewBudgetLoading(false); });
    return () => controller.abort();
  }, [canReviewPlanning, reviewProjectId]);

  useEffect(() => {
    const projectId = canEditRequest ? editForm.projectId : canReviewPlanning ? reviewProjectId : item.projectId;
    setLiquidityAvailableForRequest(null);
    if (!projectId) {
      setLiquidityRemaining("");
      return;
    }
    let cancelled = false;
    fetch(`/api/liquidity-allocations?projectId=${encodeURIComponent(projectId)}`, {
      credentials: "include",
      headers: userId != null ? { "x-user-id": String(userId) } : {},
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error || "liquidity_failed");
        const key = String(projectId);
        const totalBudgetMinorUnits = decimalMinorUnits(data?.allocations?.[key] || 0);
        const commitmentMinorUnits = decimalMinorUnits(data?.committed?.[key] || 0);
        const balance = totalBudgetMinorUnits - commitmentMinorUnits;
        const alreadyCommitted = String(projectId) === String(item.projectId) && ["pending", "approved"].includes(String(item.status || "").trim().toLowerCase());
        if (!cancelled) {
          setLiquidityRemaining(exactRialMoney(minorUnitsToDecimal(balance > 0n ? balance : 0n)));
          setLiquidityAvailableForRequest(balance + (alreadyCommitted ? amountMinorUnits : 0n));
        }
      })
    .catch(() => { if (!cancelled) { setLiquidityRemaining(""); setLiquidityAvailableForRequest(null); } });
    return () => { cancelled = true; };
  }, [canEditRequest, canReviewPlanning, editForm.projectId, reviewProjectId, item.projectId, item.status, amountMinorUnits, userId]);
  const editAttachments = Array.isArray(editForm.attachments) ? editForm.attachments : [];
  const previewBudgetProjectId = canEditRequest ? editForm.projectId : canReviewPlanning ? reviewProjectId : item.projectId;
  const previewBudgetCode = canEditRequest ? editForm.budgetCode : canReviewPlanning ? reviewBudgetCode : item.budgetCode;
  const previewProjectCode = canEditRequest ? editProject?.code : canReviewPlanning ? reviewProjectCode : (project?.code || item.projectCode || "");
  const editBudgetOptions = useMemo(() => {
    const rows = Array.isArray(editBudgetItems) ? editBudgetItems : [];
    const hasCurrent = rows.some((row) => normalizeBudgetCode(row.code || row.center_code) === normalizeBudgetCode(editForm.budgetCode));
    return hasCurrent || !editForm.budgetCode ? rows : [{ code: editForm.budgetCode, center_desc: "" }, ...rows];
  }, [editBudgetItems, editForm.budgetCode]);

  useEffect(() => {
    if (!canDecide && !canEditReturned) return undefined;
    let cancelled = false;
    setNextRecipientsLoading(true);
    fetch(`/api/requests?nextRecipientsForItem=${encodeURIComponent(item.id)}`, {
      credentials: "include",
      headers: userId != null ? { "x-user-id": String(userId) } : {},
    })
      .then((response) => (response.ok ? response.json() : { targetRoleKey: null, users: [] }))
      .then((data) => {
        if (!cancelled) {
          setNextRecipients({ targetRoleKey: data?.targetRoleKey || null, users: Array.isArray(data?.users) ? data.users : [] });
          setTargetAssigneeUserId("");
        }
      })
      .catch(() => { if (!cancelled) setNextRecipients({ targetRoleKey: null, users: [] }); })
      .finally(() => { if (!cancelled) setNextRecipientsLoading(false); });
    return () => { cancelled = true; };
  }, [canDecide, canEditReturned, item.id, userId]);

  useEffect(() => {
    setEditForm(formFromItem(item));
    setEditUploadError("");
    setPaymentReceipts(item.__editing && item.canEditPaymentReceipts ? { cash: item.cashReceipts || [], credit: item.creditReceipts || [] } : { cash: [], credit: [] });
  }, [item.id, item.updatedAt]);

  useEffect(() => {
    if (!canEditRequest || !editForm.projectId) {
      setEditBudgetItems([]);
      return undefined;
    }
    let cancelled = false;
    const projectCode = normalizeBudgetCode(editProject?.code);
    setEditBudgetLoading(true);
    fetch(`/api/cost-breakdown?project_id=${encodeURIComponent(editForm.projectId)}`, { credentials: "include" })
      .then((response) => response.ok ? response.json() : { items: [] })
      .then((data) => {
        if (cancelled) return;
        const byCode = new Map();
        (Array.isArray(data?.items) ? data.items : []).forEach((row) => {
          const code = budgetCodeForProject(row?.budgetCode ?? row?.budget_code ?? row?.code, projectCode);
          if (!code) return;
          byCode.set(code, {
            code,
            center_desc: String(row?.budgetName ?? row?.budget_name ?? row?.name ?? row?.center_desc ?? ""),
          });
        });
        setEditBudgetItems(Array.from(byCode.values()).sort((a, b) =>
          normalizeBudgetCode(a.code).localeCompare(normalizeBudgetCode(b.code), "fa", { numeric: true, sensitivity: "base" })
        ));
      })
      .catch(() => { if (!cancelled) setEditBudgetItems([]); })
      .finally(() => { if (!cancelled) setEditBudgetLoading(false); });
    return () => { cancelled = true; };
  }, [canEditRequest, editForm.projectId, editProject?.code]);

  const setEditField = (name, value) => {
    setEditForm((old) => ({ ...old, [name]: value }));
    setEditUploadError("");
  };

  useEffect(() => {
    if (!editLetterPickerOpen) return undefined;
    let cancelled = false;
    setEditLettersLoading(true);
    api("/letters/mine")
      .then((data) => {
        if (!cancelled) setEditLetters(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []);
      })
      .catch(() => { if (!cancelled) setEditLetters(Array.isArray(letters) ? letters : []); })
      .finally(() => { if (!cancelled) setEditLettersLoading(false); });
    return () => { cancelled = true; };
  }, [api, editLetterPickerOpen, letters]);

  const toggleEditRelatedLetter = (id) => {
    const normalizedId = String(id);
    setEditForm((old) => {
      const selectedIds = Array.isArray(old.relatedLetterIds) ? old.relatedLetterIds.map(String) : [];
      return {
        ...old,
        relatedLetterIds: selectedIds.includes(normalizedId)
          ? selectedIds.filter((value) => value !== normalizedId)
          : [...selectedIds, normalizedId],
      };
    });
  };

  const uploadEditFiles = async (fileList, replaceIndex = null) => {
    const files = Array.from(fileList || []);
    if (!files.length) return false;
    setEditUploading(true);
    setEditUploadError("");
    try {
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/upload/payment-doc", {
          method: "POST",
          credentials: "include",
          headers: userId != null ? { "x-user-id": String(userId) } : {},
          body,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "upload_failed");
        const uploaded = data.file || data;
        setEditForm((old) => ({ ...old, attachments: replaceIndex == null
          ? [...old.attachments, uploaded]
          : old.attachments.map((item, index) => index === replaceIndex ? uploaded : item) }));
      }
      return true;
    } catch {
      setEditUploadError("آپلود فایل انجام نشد.");
      return false;
    } finally {
      setEditUploading(false);
    }
  };

  const selectEditPaymentFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    const editable = files.filter((file) => /\.(jpe?g|jfif|jifi|png|webp|pdf)$/i.test(file.name));
    const other = files.filter((file) => !editable.includes(file));
    if (other.length && !(await uploadEditFiles(other))) return;
    if (editable.length) {
      setEditAttachmentQueue(editable);
      setEditAttachmentEditor({ file: editable[0], sequence: 0 });
      setEditUploadOpen(false);
    }
  };

  const confirmEditPaymentAttachment = async (file) => {
    if (!(await uploadEditFiles([file], editAttachmentEditor?.index ?? null))) return;
    const remaining = editAttachmentEditor?.existing ? editAttachmentQueue : editAttachmentQueue.slice(1);
    setEditAttachmentQueue(remaining);
    if (remaining.length) setEditAttachmentEditor({ file: remaining[0], sequence: (editAttachmentEditor?.sequence || 0) + 1 });
    else { setEditAttachmentEditor(null); setEditUploadOpen(true); }
  };

  const removeEditAttachment = (index) => {
    setEditForm((old) => ({ ...old, attachments: old.attachments.filter((_, i) => i !== index) }));
  };

  const uploadPaymentReceipts = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || !receiptUploadKind) return;
    setReceiptUploading(true);
    setReceiptUploadError("");
    try {
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/upload/payment-doc", {
          method: "POST", credentials: "include",
          headers: userId != null ? { "x-user-id": String(userId) } : {}, body,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "upload_failed");
        const uploaded = data.file || data;
        setPaymentReceipts((current) => ({ ...current, [receiptUploadKind]: [...current[receiptUploadKind], uploaded] }));
      }
    } catch {
      setReceiptUploadError("بارگذاری رسید انجام نشد.");
    } finally {
      setReceiptUploading(false);
    }
  };

  const removePaymentReceipt = (kind, index) => {
    setPaymentReceipts((current) => ({ ...current, [kind]: current[kind].filter((_, position) => position !== index) }));
  };

  useEffect(() => {
    let cancelled = false;
    setBaseBudget("");
    setBudgetName("");
    if (!previewBudgetProjectId || !previewBudgetCode) return undefined;
    setBudgetLoading(true);
    fetch(`/api/cost-breakdown?project_id=${encodeURIComponent(previewBudgetProjectId)}`, { credentials: "include" })
      .then((response) => response.ok ? response.json() : { items: [] })
      .then((data) => {
        if (cancelled) return;
        const rows = Array.isArray(data?.items) ? data.items : [];
        const target = normalizeBudgetCode(previewBudgetCode);
        const projectCode = normalizeProjectCode(previewProjectCode);
        const match = rows.find((row) => {
          const rawCode = row?.budgetCode ?? row?.budget_code ?? row?.code;
          return normalizeBudgetCode(rawCode) === target || budgetCodeForProject(rawCode, projectCode) === target;
        });
        const value = match?.baseBudget ?? match?.base_budget ?? "";
        setBudgetName(String(match?.budgetName ?? match?.budget_name ?? match?.name ?? ""));
        setBaseBudget(value === "" || value == null ? "" : money(value));
      })
      .catch(() => { if (!cancelled) { setBaseBudget(""); setBudgetName(""); } })
      .finally(() => { if (!cancelled) setBudgetLoading(false); });
    return () => { cancelled = true; };
  }, [previewBudgetCode, previewBudgetProjectId, previewProjectCode]);

  const submitWorkflow = () => {
    if (!choice && !finalAccounting) return;
    if (canReviewPlanning && choice === "approve" && !reviewValuesValid) return;
    const note = buildWorkflowNote({
      stepKey: currentStepRoleKey,
      stepIndex: currentStepIndex,
      choice,
      note: decisionNote?.trim(),
      urgentCash,
      cashPayAmount,
      cashPayCurrency: currencyNameOf(cashPayCurrencyId, currencyTypes),
      paymentMethod,
      cashPayDesc,
      creditPayAmount,
      creditPayCurrency: currencyNameOf(creditPayCurrencyId, currencyTypes),
      creditPayDesc,
    });
    const status = finalAccounting ? "approved" : choice === "reject" || choice === "stop" ? "rejected" : choice === "return" ? "returned" : "approved";
    onAction(status, note, {
      targetAssigneeUserId: targetAssigneeUserId || null,
      ...(canReviewPlanning && choice === "approve" ? { projectId: Number(reviewProjectId), budgetCode: reviewBudgetCode } : {}),
      ...(finalAccounting ? {
        cashAmount: paymentActionAmount(cashPayAmount, cashPayCurrencyId),
        cashCurrencyTypeId: cashPayCurrencyId || null,
        paymentMethod,
        cashDescription: cashPayDesc,
        creditAmount: paymentActionAmount(creditPayAmount, creditPayCurrencyId),
        creditCurrencyTypeId: creditPayCurrencyId || null,
        creditDescription: creditPayDesc,
        cashReceipts: cashPayAmount ? paymentReceipts.cash : [],
        creditReceipts: creditPayAmount ? paymentReceipts.credit : [],
      } : {}),
    });
  };

  const supplyRequestControl = canEditRequest ? (
    <div className="space-y-1">
      <div className="flex h-8 items-center gap-3 overflow-hidden px-1">
        {[['no', 'ندارد'], ['yes', 'دارد']].map(([value, label]) => {
          const checked = editForm.hasSupplyRequest === value;
          return <button key={value} type="button" onClick={() => setEditForm((old) => ({ ...old, hasSupplyRequest: value, supplyRequestId: value === "yes" ? old.supplyRequestId : "" }))} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-neutral-900 transition hover:opacity-75 dark:text-white">
            <span>{label}</span>
            <span className={`grid h-5 w-5 place-items-center rounded-full border ${checked ? "border-neutral-950 dark:border-white" : "border-neutral-400 dark:border-neutral-500"}`}>{checked && <span className="h-3 w-3 rounded-full bg-neutral-950 dark:bg-white" />}</span>
          </button>;
        })}
      </div>
      {editForm.hasSupplyRequest === "yes" && <select className={inputClass} value={editForm.supplyRequestId} onChange={(event) => setEditField("supplyRequestId", event.target.value)}><option value="">انتخاب کنید</option>{supplyRequests.map((row) => <option key={row.id} value={row.id}>{row.serial || `#${row.id}`}{row.title ? ` - ${row.title}` : ""}</option>)}</select>}
    </div>
  ) : (item.hasSupplyRequest === "yes" ? (supplyRequests.find((row) => String(row.id) === String(item.supplyRequestId))?.serial || `#${item.supplyRequestId || "—"}`) : "ندارد");

  const openPdfPreview = () => {
    const pdfWindow = window.open("", "_blank", "width=1150,height=850");
    if (!pdfWindow) {
      alert("امکان باز کردن پیش‌نمایش وجود ندارد. لطفاً نمایش پنجره‌های بازشو را برای این سایت فعال کنید.");
      return;
    }
    const value = (input, fallback = "—") => {
      const text = String(input ?? "").trim();
      const normalized = toFa(text || fallback).replace(/,/g, "٬");
      return escapePdfHtml(normalized);
    };
    const amount = (input) => {
      const parsed = Number(input || 0);
      return parsed > 0 ? `${escapePdfHtml(toFa(parsed.toLocaleString("en-US")))} ریال` : "—";
    };
    const projectName = project ? projectLabel(project) : (item.projectName || item.projectCode || item.projectId || "—");
    const supplyRequestName = item.hasSupplyRequest === "yes"
      ? (supplyRequests.find((row) => String(row.id) === String(item.supplyRequestId))?.serial || `#${item.supplyRequestId || "—"}`)
      : "ندارد";
    const reportAttachments = [
      ...attachments.map((file) => ({ file, label: "پیوست درخواست" })),
      ...(Array.isArray(item.cashReceipts) ? item.cashReceipts : []).map((file) => ({ file, label: "رسید پرداخت نقدی" })),
      ...(Array.isArray(item.creditReceipts) ? item.creditReceipts : []).map((file) => ({ file, label: "رسید پرداخت اعتباری" })),
    ];
    const attachmentNames = reportAttachments.map(({ file }, index) =>
      pdfAttachmentLabel(file?.name || file?.originalName || file?.filename || `فایل ${toFa(index + 1)}`)
    );
    const now = new Date();
    const reportDate = normalizeDigits(new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(now)).replaceAll("-", "/");
    const reportTime = normalizeDigits(new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(now));
    const reportDateTime = `${reportTime} - ${reportDate}`;
    const workflowRows = PAYMENT_WORKFLOW_STEPS.map((step) => ({
      step,
      state: paymentWorkflowStageState(step, history, item),
    })).filter(({ state }) => state.kind !== "waiting").map(({ step, state }, index) => {
      const stateLabel = state.kind === "active" ? "مرحله جاری" : state.kind === "rejected" ? "رد شده" : state.kind === "returned" ? "برگشت داده شده" : "انجام شده";
      return `<tr>
        <td>${toFa(index + 1)}</td>
        <td>${value(step.label)}</td>
        <td><span class="status status-${escapePdfHtml(state.kind)}">${value(stateLabel)}</span></td>
        <td>${state.entry ? value(paymentHistoryActorName(state.entry, item)) : "—"}</td>
        <td>${state.entry?.at ? value(formatPdfDateTime(state.entry.at)) : "—"}</td>
      </tr>`;
    }).join("");
    const attachmentPreviewPages = reportAttachments.map(({ file, label }, index) => {
      const name = attachmentNames[index];
      const rawUrl = String(file?.url || file?.path || "").trim();
      let url = "";
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        if (["http:", "https:"].includes(parsed.protocol)) url = parsed.href;
      } catch {
        url = "";
      }
      const type = String(file?.type || file?.mimeType || "").toLowerCase();
      const isImage = type.startsWith("image/") || /\.(png|jpe?g|jfif|jifi|webp|gif|bmp|svg|hei[cf])(?:\?|#|$)/i.test(rawUrl);
      if (isHeicAttachment(file)) url = attachmentViewUrl(file);
      const isPdf = type.includes("pdf") || /\.pdf(?:\?|#|$)/i.test(rawUrl) || /\.pdf$/i.test(name);
      const preview = !url
        ? `<div class="no-preview">آدرس فایل برای پیش‌نمایش در دسترس نیست.</div>`
        : isImage
          ? `<img class="attachment-image" src="${escapePdfHtml(url)}" alt="${value(name)}" />`
          : isPdf
            ? `<object class="attachment-pdf" data="${escapePdfHtml(url)}#view=FitH&toolbar=1" type="application/pdf"><iframe title="${value(name)}" src="${escapePdfHtml(url)}#view=FitH&toolbar=1"></iframe></object><a class="original-file" href="${escapePdfHtml(url)}" target="_blank" rel="noreferrer">باز کردن و چاپ فایل PDF اصلی</a>`
            : `<div class="no-preview">پیش‌نمایش این نوع فایل در مرورگر پشتیبانی نمی‌شود.</div><a class="original-file" href="${escapePdfHtml(url)}" target="_blank" rel="noreferrer">باز کردن فایل اصلی</a>`;
      return `<article class="sheet attachment-preview-page">
        <div class="attachment-preview-header"><span>${value(label)} ${toFa(index + 1)}</span><strong><bdi dir="auto">${value(name)}</bdi></strong></div>
        <div class="attachment-preview-body">${preview}</div>
        <footer class="footer"><span>سامانه فرآیندهای یکپارچه شرکت ایده پویان انرژی</span><span>${value(label)} ${toFa(index + 1)}</span></footer>
      </article>`;
    }).join("");
    const infoCard = (label, content, className = "") => `<div class="info-card ${className}"><div class="label">${escapePdfHtml(label)}</div><div class="value">${value(content)}</div></div>`;
    const logoUrl = `${window.location.origin}/images/IPEC%20Persian%20Energy%20Process%20Logo.webp`;
    const fontRegularUrl = `${window.location.origin}/fonts/Vazir.woff2`;
    const fontBoldUrl = `${window.location.origin}/fonts/Vazir-Bold.woff2`;

    const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>درخواست پرداخت ${value(displayPaymentSerial(item, projects), "")}</title>
  <style>
    @font-face { font-family: Vazir; src: url("${fontRegularUrl}") format("woff2"); font-weight: 400; }
    @font-face { font-family: Vazir; src: url("${fontBoldUrl}") format("woff2"); font-weight: 700; }
    @page { size: A4; margin: 8mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #eef1f4; color: #16202a; font-family: Vazir, Tahoma, Arial, sans-serif; font-size: 9.5px; line-height: 1.55; }
    .toolbar { position: sticky; top: 0; z-index: 20; display: flex; justify-content: center; gap: 8px; padding: 12px; background: rgba(238,241,244,.96); border-bottom: 1px solid #d7dde3; }
    .toolbar button { min-height: 38px; border: 1px solid #17212b; border-radius: 9px; padding: 0 16px; background: #17212b; color: #fff; font-family: inherit; font-weight: 700; cursor: pointer; }
    .toolbar button.secondary { background: #fff; color: #17212b; }
    .sheet { width: 210mm; min-height: 297mm; margin: 14px auto; padding: 8mm; background: #fff; box-shadow: 0 10px 35px rgba(20,30,40,.12); }
    .header { display: grid; grid-template-columns: 44mm 1fr 44mm; align-items: center; min-height: 21mm; border: 1.5px solid #182531; border-radius: 11px; overflow: hidden; }
    .logo { display: flex; height: 100%; align-items: center; justify-content: center; padding: 4px; border-left: 1px solid #d5dbe0; }
    .logo img { width: 38mm; max-height: 18mm; object-fit: contain; }
    .title { padding: 5px 10px; text-align: center; }
    .title h1 { margin: 0; color: #13212d; font-size: 17px; line-height: 1.4; }
    .title p { margin: 2px 0 0; color: #61707d; font-size: 9px; }
    .document-meta { height: 100%; display: grid; align-content: center; gap: 2px; padding: 5px 8px; border-right: 1px solid #d5dbe0; }
    .document-meta div { display: flex; justify-content: space-between; gap: 6px; }
    .document-meta span { color: #6b7782; }
    .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-top: 6px; }
    .summary-card { padding: 5px 8px; border-radius: 8px; background: #f4f7f9; border: 1px solid #dce3e8; }
    .summary-card .label { font-size: 9px; }
    .summary-card .value { margin-top: 2px; color: #14232f; font-size: 11px; }
    section { margin-top: 6px; break-inside: avoid; }
    .section-title { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; color: #172734; font-size: 10.5px; font-weight: 700; }
    .section-title::before { content: ""; width: 3px; height: 14px; border-radius: 4px; background: #1b6c91; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid #d8e0e6; border-radius: 11px; overflow: hidden; }
    .info-card { min-height: 38px; padding: 4px 7px; border-left: 1px solid #e1e6ea; border-bottom: 1px solid #e1e6ea; break-inside: avoid; }
    .info-card:nth-child(3n) { border-left: 0; }
    .info-card.full { grid-column: 1 / -1; border-left: 0; }
    .label { color: #6c7882; font-size: 9px; font-weight: 700; }
    .value { margin-top: 1px; color: #17232d; font-family: Vazir, Tahoma, Arial, sans-serif !important; font-size: 9.5px; font-weight: 700; font-feature-settings: "ss01" 1; font-variant-numeric: normal; letter-spacing: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
    table { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #d7dfe5; border-radius: 11px; overflow: hidden; }
    th, td { padding: 4px 6px; text-align: right; vertical-align: top; border-bottom: 1px solid #e3e8ec; border-left: 1px solid #e3e8ec; overflow-wrap: anywhere; }
    th { background: #eef3f6; color: #293945; font-size: 9px; font-weight: 700; }
    td { font-family: Vazir, Tahoma, Arial, sans-serif !important; font-size: 9px; font-feature-settings: "ss01" 1; font-variant-numeric: normal; }
    tr:last-child td { border-bottom: 0; }
    th:last-child, td:last-child { border-left: 0; }
    .status { display: inline-block; min-width: 44px; padding: 2px 6px; border-radius: 99px; text-align: center; background: #e8eef2; color: #354653; font-size: 8.5px; font-weight: 700; }
    .status-approved { background: #e3f5ea; color: #15713a; }
    .status-rejected { background: #fde7e7; color: #a32929; }
    .status-returned { background: #fff0d8; color: #965b00; }
    .status-completed { background: #e3f5ea; color: #15713a; }
    .status-active { background: #e1f1fa; color: #126087; }
    .attachment-state { display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 7px; background: ${reportAttachments.length ? "#e4f5eb" : "#f1f3f5"}; color: ${reportAttachments.length ? "#176c3a" : "#53606b"}; font-weight: 700; }
    .attachment-list { margin: 5px 0 0; padding: 0; list-style: none; border: 1px solid #d9e0e5; border-radius: 8px; overflow: hidden; }
    .attachment-list li { display: grid; grid-template-columns: 9mm 1fr; gap: 6px; padding: 4px 8px; border-bottom: 1px solid #e4e8eb; }
    .attachment-list li:last-child { border-bottom: 0; }
    .attachment-list .number { color: #1b6c91; font-weight: 700; }
    .attachment-file-name { unicode-bidi: isolate; }
    .attachment-preview-page { break-before: page; page-break-before: always; display: flex; flex-direction: column; }
    .attachment-preview-header { display: grid; grid-template-columns: 28mm 1fr; align-items: center; gap: 10px; min-height: 15mm; padding: 8px 11px; border: 1px solid #d6dee4; border-radius: 11px; background: #f4f7f9; }
    .attachment-preview-header span { color: #1b6c91; font-weight: 700; }
    .attachment-preview-header strong { overflow-wrap: anywhere; }
    .attachment-preview-body { display: flex; min-height: 235mm; flex: 1; flex-direction: column; align-items: center; justify-content: center; margin-top: 9px; overflow: hidden; border: 1px solid #d9e0e5; border-radius: 11px; background: #fafbfc; }
    .attachment-image { display: block; width: 100%; max-height: 235mm; object-fit: contain; }
    .attachment-pdf, .attachment-pdf iframe { display: block; width: 100%; min-height: 225mm; border: 0; }
    .original-file { display: inline-flex; margin: 8px; border-radius: 8px; background: #17212b; color: #fff; padding: 6px 12px; text-decoration: none; font-weight: 700; }
    .no-preview { padding: 25px; color: #697680; text-align: center; }
    .footer { display: flex; justify-content: space-between; gap: 10px; margin-top: 13px; padding-top: 7px; border-top: 1px solid #d9e0e5; color: #75818b; font-size: 8.5px; }
    @media print {
      body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .toolbar { display: none; }
      .sheet { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
      .sheet + .sheet { margin-top: 0; }
      .original-file { display: none; }
    }
    @media screen and (max-width: 900px) {
      .sheet { width: calc(100% - 20px); min-height: auto; padding: 18px; }
      .header { grid-template-columns: 1fr; }
      .logo, .document-meta { border: 0; border-bottom: 1px solid #d5dbe0; }
      .summary, .info-grid { grid-template-columns: 1fr; }
      .info-card, .info-card:nth-child(3n) { border-left: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button id="print-document" type="button">چاپ / ذخیره PDF</button>
    <button id="close-preview" class="secondary" type="button">بستن پیش‌نمایش</button>
  </div>
  <article class="sheet">
    <header class="header">
      <div class="logo"><img src="${logoUrl}" alt="IPEC" /></div>
      <div class="title"><h1>فرم درخواست پرداخت</h1><p>گزارش رسمی گردش و وضعیت درخواست</p></div>
      <div class="document-meta">
        <div><span>شماره:</span><strong dir="ltr">${value(displayPaymentSerial(item, projects))}</strong></div>
        <div><span>تاریخ:</span><strong>${value(toFa(String(item.dateFa || item.date_jalali || "—").replaceAll("-", "/")))}</strong></div>
      </div>
    </header>
    <section>
      <h2 class="section-title">مشخصات درخواست</h2>
      <div class="info-grid">
        ${infoCard("درخواست‌کننده", item.createdByName || `کاربر #${toFa(item.createdById)}`)}
        ${infoCard("پروژه", projectName)}
        ${infoCard("کد بودجه", item.budgetCode)}
        ${infoCard("موضوع درخواست", item.title)}
        ${infoCard("درخواست تأمین", supplyRequestName)}
        ${infoCard("مبلغ درخواست", `${toFa(paymentRequestAmount(item.amount, showCurrencyDecimals))} ${currencyName}`)}
        ${infoCard("شرح درخواست", item.description, "full")}
      </div>
    </section>

    <section>
      <h2 class="section-title">اطلاعات مالی و پرداخت</h2>
      <div class="info-grid">
        ${infoCard("نام ذینفع", item.beneficiaryName)}
        ${infoCard("شماره شبا", toFa(item.bankInfo))}
        ${infoCard("شرایط پرداخت", item.creditPay)}
        ${infoCard("پرداخت نقدی ثبت‌شده", amount(item.cashText || item.cashAmount))}
        ${item.cashDescription ? infoCard("شرح پرداخت نقدی", item.cashDescription) : ""}
        ${infoCard("تاریخ پرداخت نقدی", toFa(item.cashDate || item.cashDateJalali || "—"))}
        ${infoCard("پرداخت اعتباری ثبت‌شده", amount(item.creditSection || item.creditAmount))}
        ${item.creditDescription ? infoCard("شرح پرداخت اعتباری", item.creditDescription) : ""}
      </div>
    </section>

    <section>
      <h2 class="section-title">اطلاعات سند</h2>
      <div class="info-grid">
        ${infoCard("نوع سند", docName)}
        ${infoCard("شماره سند", item.docNumber)}
        ${infoCard("تاریخ سند", toFa(item.docDate || item.docDateJalali || "—"))}
      </div>
    </section>

    <section>
      <h2 class="section-title">فرآیند پرداخت</h2>
      <table>
        <thead><tr><th>ردیف</th><th>مرحله</th><th>وضعیت</th><th>انجام‌دهنده</th><th>تاریخ و ساعت</th></tr></thead>
        <tbody>${workflowRows || `<tr><td colspan="5">هنوز مرحله‌ای انجام نشده است.</td></tr>`}</tbody>
      </table>
    </section>
    <section>
      <h2 class="section-title">پیوست‌ها و رسیدهای پرداخت</h2>
      <div class="attachment-state">پیوست: ${reportAttachments.length ? "دارد" : "ندارد"}</div>
      ${reportAttachments.length ? `<ul class="attachment-list">${attachmentNames.map((name, index) => `<li><span class="number">${value(index + 1)}</span><strong class="attachment-file-name">${value(reportAttachments[index].label)}: <bdi dir="auto">${value(name)}</bdi></strong></li>`).join("")}</ul>` : ""}
    </section>
    <footer class="footer"><span>سامانه فرآیندهای یکپارچه شرکت ایده پویان انرژی</span><span>${escapePdfHtml(reportDateTime)}</span></footer>
  </article>
  ${attachmentPreviewPages}
</body>
</html>`;

    pdfWindow.document.open();
    pdfWindow.document.write(html);
    pdfWindow.document.close();
    const bindPreviewControls = () => {
      const printButton = pdfWindow.document.getElementById("print-document");
      const closeButton = pdfWindow.document.getElementById("close-preview");
      if (printButton && printButton.dataset.bound !== "true") {
        printButton.dataset.bound = "true";
        printButton.addEventListener("click", async (event) => {
          event.preventDefault();
          const mainSheet = pdfWindow.document.querySelector("article.sheet:not(.attachment-preview-page)");
          if (!mainSheet) return;
          printButton.disabled = true;
          printButton.textContent = "آماده‌سازی پیوست‌ها...";
          try {
            const sheets = [mainSheet.outerHTML];
            const attachmentSheets = [...pdfWindow.document.querySelectorAll("article.attachment-preview-page")];
            let pdfjs;
            for (const [index, { file, label }] of reportAttachments.entries()) {
              const sheet = attachmentSheets[index];
              if (!sheet) continue;
              const rawUrl = String(file?.url || file?.path || "").trim();
              const type = String(file?.type || file?.mimeType || "").toLowerCase();
              const name = String(file?.name || file?.originalName || file?.filename || "");
              const isPdf = type.includes("pdf") || /\.pdf(?:[?#]|$)/i.test(rawUrl) || /\.pdf$/i.test(name);
              if (!isPdf || !rawUrl) {
                sheets.push(sheet.outerHTML);
                continue;
              }
              try {
                if (!pdfjs) {
                  pdfjs = await import("pdfjs-dist");
                  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
                }
                const pdf = await pdfjs.getDocument({ url: new URL(rawUrl, window.location.href).href, withCredentials: true }).promise;
                try {
                  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
                    const page = await pdf.getPage(pageNumber);
                    const viewport = page.getViewport({ scale: 2 });
                    // PDF.js installs fonts in the document that loaded it. Render there
                    // so the canvas can use those fonts.
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.ceil(viewport.width);
                    canvas.height = Math.ceil(viewport.height);
                    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
                    const printableSheet = sheet.cloneNode(true);
                    printableSheet.querySelector(".attachment-preview-header span").textContent = `${label} ${toFa(index + 1)}، صفحه ${toFa(pageNumber)} از ${toFa(pdf.numPages)}`;
                    const previewBody = printableSheet.querySelector(".attachment-preview-body");
                    const image = pdfWindow.document.createElement("img");
                    image.className = "attachment-image";
                    image.alt = `${name}، صفحه ${pageNumber}`;
                    image.src = canvas.toDataURL("image/png");
                    previewBody.replaceChildren(image);
                    sheets.push(printableSheet.outerHTML);
                    canvas.width = 0;
                    canvas.height = 0;
                    page.cleanup();
                  }
                } finally {
                  await pdf.destroy();
                }
              } catch (attachmentError) {
                // A damaged or inaccessible attachment must not prevent the
                // payment request itself (or the other attachments) printing.
                console.warn("Unable to render payment attachment for printing", attachmentError);
                const fallbackSheet = sheet.cloneNode(true);
                const previewBody = fallbackSheet.querySelector(".attachment-preview-body");
                if (previewBody) previewBody.textContent = "نمایش این پیوست برای چاپ ممکن نشد. فایل اصلی را از صفحه درخواست باز کنید.";
                sheets.push(fallbackSheet.outerHTML);
              }
            }

            const oldPrintFrame = pdfWindow.document.getElementById("payment-request-print-frame");
            oldPrintFrame?.remove();
            const printFrame = pdfWindow.document.createElement("iframe");
            printFrame.id = "payment-request-print-frame";
            printFrame.setAttribute("title", "چاپ درخواست پرداخت و پیوست‌ها");
            printFrame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0";
            pdfWindow.document.body.appendChild(printFrame);
            const frameDocument = printFrame.contentDocument;
            const frameWindow = printFrame.contentWindow;
            if (!frameDocument || !frameWindow) throw new Error("print_frame_unavailable");
            frameWindow.addEventListener("afterprint", () => window.setTimeout(() => printFrame.remove(), 500), { once: true });
            frameDocument.open();
            frameDocument.write(`<!doctype html><html lang="fa" dir="rtl"><head>${pdfWindow.document.head.innerHTML}</head><body>${sheets.join("")}</body></html>`);
            frameDocument.close();
            await Promise.all([
              frameDocument.fonts?.ready,
              ...[...frameDocument.querySelectorAll(".attachment-preview-body img")].map((image) => image.decode().catch(() => {})),
            ]);
            frameWindow.focus();
            frameWindow.print();
          } catch (error) {
            console.error("Unable to prepare payment attachments for printing", error);
            pdfWindow.document.getElementById("payment-request-print-frame")?.remove();
            pdfWindow.alert("آماده‌سازی پیوست‌ها برای چاپ ممکن نشد. لطفاً فایل پیوست را بررسی کنید و دوباره تلاش کنید.");
          } finally {
            printButton.disabled = false;
            printButton.textContent = "چاپ / ذخیره PDF";
          }
        });
      }
      if (closeButton && closeButton.dataset.bound !== "true") {
        closeButton.dataset.bound = "true";
        closeButton.addEventListener("click", (event) => {
          event.preventDefault();
          pdfWindow.close();
        });
      }
    };
    bindPreviewControls();
    pdfWindow.document.addEventListener("DOMContentLoaded", bindPreviewControls, { once: true });
    pdfWindow.addEventListener("load", bindPreviewControls, { once: true });
    pdfWindow.focus();
  };

  return createPortal(<div className="fixed inset-0 z-[9999]">
    <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
    <div className="absolute inset-0 flex items-end justify-center sm:items-center sm:p-3 md:p-6">
      <div dir="rtl" className="flex h-[calc(100dvh-env(safe-area-inset-top,0px))] w-full flex-col overflow-hidden rounded-t-2xl border border-black/10 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white sm:h-[min(88vh,820px)] sm:w-[min(1500px,calc(100vw-32px))] sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-black/10 px-3 py-2.5 dark:border-white/10 sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="text-sm font-bold">اقدامات پرداخت</div>
          </div>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-800 text-white shadow-sm transition hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200" aria-label="بستن" title="بستن"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-4">
          <div className="mb-3 grid grid-cols-2 rounded-xl border border-neutral-200 bg-[#f8f7f2] dark:border-white/10 dark:bg-white/5 md:grid-cols-5">
             <PaymentMetadata label="شماره درخواست" value={toFa(reviewSerial)} Icon={FileText} />
            <PaymentMetadata label="تاریخ درخواست" value={canEditRequest ? <JalaliPopupDatePicker value={editForm.dateJalali} onChange={(value) => setEditField("dateJalali", value)} /> : toFa(String(item.dateFa || item.date_jalali || "—").replaceAll("-", "/"))} Icon={CalendarDays} />
            <PaymentMetadata label="درخواست‌کننده" value={item.createdByName || `کاربر #${toFa(item.createdById)}`} Icon={UserRound} />
            <div className="col-span-2 flex min-w-0 items-center gap-2 border-b border-neutral-200 px-3 py-2 dark:border-white/10 md:border-b-0">
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200 bg-white dark:border-white/10 dark:bg-neutral-900"><img src="/images/icons/modiriat-projects.svg" alt="" className="h-4 w-4 dark:invert" /></span>
              <div className="grid min-w-0 flex-1 grid-cols-2 items-center">
                <div className="min-w-0 pl-3"><div className="text-[11px] text-neutral-500 dark:text-neutral-400">پروژه</div><div className="mt-0.5 min-w-0 break-words font-[Vazir] text-xs font-bold">{canReviewPlanning ? (
                   <select aria-label="پروژه درخواست پرداخت" className={`${inputClass} font-[Vazir]`} value={reviewProjectId} disabled={actionBusy} onChange={(event) => { setReviewProjectId(event.target.value); setReviewBudgetCode(""); }}>
                     <option value="">انتخاب پروژه</option>
                     {projects.filter((row) => isActiveProject(row)).map((row) => <option key={row.id} value={row.id}>{toFa(projectLabel(row))}</option>)}
                   </select>
                 ) : canEditRequest ? (
                  <select className={`${inputClass} font-[Vazir]`} value={editForm.projectId} onChange={(event) => setEditForm((old) => ({ ...old, projectId: event.target.value, budgetCode: "" }))}>
                    <option value="">انتخاب پروژه</option>
                    {projects.map((row) => <option key={row.id} value={row.id}>{toFa(projectLabel(row))}</option>)}
                  </select>
                ) : toFa(project ? projectLabel(project) : (item.projectName || item.projectCode || item.projectId || "—"))}</div></div>
                <div className="min-w-0 border-r border-neutral-300 pr-3 dark:border-white/15"><div className="text-[11px] text-neutral-500 dark:text-neutral-400">نقدینگی پروژه</div><div className="mt-0.5 break-words font-[Vazir] text-xs font-bold">{liquidityRemaining ? `${toFa(liquidityRemaining)} ریال` : "—"}</div></div>
              </div>
            </div>
          </div>
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)_minmax(370px,28%)]">
          <aside className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 dark:border-white/10">
             <div className="bg-[#5d92b7] px-4 py-3 text-sm font-semibold text-white">فرآیند پرداخت</div>
            <div className="px-3"><PaymentWorkflowTimeline history={history} item={item} /></div>
          </aside>
          <main className="min-w-0 space-y-4">
            <div className="space-y-4">
              <PreviewSection title="جزئیات درخواست پرداخت" flush>
                  <PreviewRow compact editing={canEditRequest || canReviewPlanning} colon leader={!canEditRequest && !canReviewPlanning} label="کد بودجه" value={canReviewPlanning ? (
                    <select className={inputClass} value={reviewBudgetCode} disabled={!reviewProjectId || reviewBudgetLoading || actionBusy} onChange={(event) => setReviewBudgetCode(event.target.value)}>
                      <option value="">{reviewBudgetLoading ? "در حال دریافت..." : "انتخاب کد بودجه"}</option>
                      {reviewBudgetOptions.map((row) => <option key={row.code} value={row.code}>{toFa(row.code)}{row.name ? ` - ${row.name}` : ""}</option>)}
                    </select>
                  ) : canEditRequest ? (
                    <select className={inputClass} value={editForm.budgetCode} disabled={!editForm.projectId || editBudgetLoading} onChange={(event) => setEditField("budgetCode", event.target.value)}>
                      <option value="">{editBudgetLoading ? "در حال دریافت..." : editForm.projectId ? "انتخاب کد بودجه" : "ابتدا پروژه را انتخاب کنید"}</option>
                      {editBudgetOptions.map((row) => {
                        const code = normalizeBudgetCode(row.code || row.center_code);
                        const desc = row.budgetName || row.budget_name || row.center_desc || row.last_desc || row.name || row.description || "";
                        return <option key={code || row.id} value={code}>{code}{desc ? ` - ${desc}` : ""}</option>;
                      })}
                    </select>
                  ) : (item.budgetCode ? <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 font-sans"><bdi dir="ltr">{toFa(item.budgetCode)}</bdi>{budgetName ? <span className="min-w-0 break-words">- {budgetName}</span> : null}</span> : "—")} />
                <PreviewRow compact editing={canEditRequest} colon label="موضوع درخواست" value={canEditRequest ? <input className={inputClass} value={editForm.title} onChange={(event) => setEditField("title", event.target.value)} /> : (item.title || "—")} />
                <PreviewRow compact editing={canEditRequest} colon label="شرح درخواست" value={canEditRequest ? <textarea className={`${inputClass} h-[68px] min-h-[68px] resize-y py-1.5 leading-6`} value={editForm.description} onChange={(event) => setEditField("description", event.target.value)} /> : (item.description || "—")} />
                <div className="grid grid-cols-1 divide-y divide-black/10 md:grid-cols-3 md:divide-y-0 md:[&>*+*]:border-r md:[&>*+*]:border-black/20 dark:md:[&>*+*]:border-white/15 dark:divide-white/10">
                  <PreviewRow compact editing={canEditAmount} colon leader={!canEditAmount} label="مبلغ درخواست" ltr={!canEditAmount} value={canEditAmount ? <div className="flex flex-wrap items-center gap-2"><MoneyInput className="min-w-[110px] flex-1" decimals={editForm.currencyTypeId ? 2 : 0} value={editForm.amount} onChange={(value) => setEditField("amount", value)} /><select aria-label="ارز مبلغ درخواست" className={`${inputClass} !w-24 shrink-0`} value={editForm.currencyTypeId} onChange={(event) => setEditForm((old) => ({ ...old, currencyTypeId: event.target.value, amount: event.target.value ? decimalMoney(old.amount) : money(String(old.amount).split(".")[0]), exchangeRate: event.target.value ? old.exchangeRate : "" }))}><option value="">ریال</option>{currencyTypes.filter((currency) => currencyOptionKey(currency) !== "rial").map((currency) => <option key={currency.id} value={currency.id}>{itemLabel(currency)}</option>)}</select></div> : <span dir="ltr" className="inline-flex items-center gap-1 font-sans"><span>{currencyName}</span><span>{toFa(paymentRequestAmount(item.amount, showCurrencyDecimals))}</span></span>} />
                  <PreviewRow compact editing={canEditAmount} colon leader={!canEditAmount} label="نرخ" ltr={!canEditAmount} value={canEditAmount && editForm.currencyTypeId ? <MoneyInput value={editForm.exchangeRate} onChange={(value) => setEditField("exchangeRate", value)} /> : item.currencyTypeId ? toFa(Number(item.exchangeRate || 0).toLocaleString("en-US")) : "—"} />
                  <PreviewRow compact colon leader={!canEditAmount} label="مبلغ ریالی درخواست" ltr={!canEditAmount} value={<span dir="ltr" className="inline-flex items-center gap-1"><span>ریال</span><span>{toFa(canEditAmount ? exactRialMoney(minorUnitsToDecimal(editRialMinorUnits)) : exactRialMoney(item.rialAmount || item.amount || 0))}</span></span>} />
                </div>
                <div className="grid grid-cols-1 divide-y divide-black/10 md:grid-cols-3 md:divide-y-0 md:[&>*+*]:border-r md:[&>*+*]:border-black/20 dark:md:[&>*+*]:border-white/15 dark:divide-white/10">
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="نوع سند" value={canEditRequest ? (
                  <div className="space-y-2">
                    <select className={inputClass} value={(documentTypes || []).some((option) => String(option.title) === String(editForm.docId)) ? editForm.docId : ""} onChange={(event) => setEditForm((old) => ({ ...old, docId: event.target.value, docOther: "" }))}>
                      <option value="">انتخاب کنید</option>
                      {(documentTypes || []).map((option) => <option key={option.id} value={option.title}>{option.title}</option>)}
                    </select>
                  </div>
                ) : docName} />
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="شماره سند" value={canEditRequest ? <input className={inputClass} value={editForm.docNumber} onChange={(event) => setEditField("docNumber", event.target.value)} /> : (item.docNumber || "—")} />
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="تاریخ سند" value={canEditRequest ? <JalaliPopupDatePicker value={editForm.docDateJalali} onChange={(value) => setEditField("docDateJalali", value)} /> : toFa(item.docDate || item.docDateJalali || "—")} />
                </div>
                <div className="grid grid-cols-1 divide-y divide-black/10 md:grid-cols-[1.15fr_1fr_1fr] md:divide-y-0 md:[&>*+*]:border-r md:[&>*+*]:border-black/20 dark:md:[&>*+*]:border-white/15 dark:divide-white/10">
                  <PreviewRow compact editing={canEditRequest} colon valueClassName={!canEditRequest ? "whitespace-nowrap" : ""} label="درخواست تامین" value={supplyRequestControl} />
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="پیوست‌ها" value={canEditRequest ? (
                  <div className="flex min-w-0 max-w-full flex-wrap justify-end gap-2">
                    {editAttachments.map((file, index) => <span key={file.id || file.serverId || file.url || index} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-black/10 px-2 py-1 text-xs dark:border-white/10">
                      <a href={attachmentViewUrl(file) || "#"} target="_blank" rel="noreferrer" onClick={(event) => { if (isImageAttachment(file) && attachmentViewUrl(file)) { event.preventDefault(); setImageAttachment(file); } }} dir="ltr" title={file.name} className="block min-w-0 max-w-[160px] truncate hover:underline">{shortAttachmentName(file.name || `فایل ${toFa(index + 1)}`)}</a>
                      <button type="button" onClick={() => removeEditAttachment(index)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-black/5 dark:hover:bg-white/10" aria-label="حذف پیوست" title="حذف پیوست">×</button>
                    </span>)}
                    <button type="button" disabled={editUploading} onClick={() => setEditUploadOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title={editUploading ? "در حال آپلود" : "بارگذاری"} aria-label={editUploading ? "در حال آپلود" : "بارگذاری"}>
                      <img src="/images/icons/upload.svg" alt="" className={`h-4 w-4 dark:invert ${editUploading ? "animate-pulse opacity-60" : ""}`} />
                    </button>
                  </div>
                ) : (attachments.length ? <div className="flex min-w-0 max-w-full flex-wrap justify-end gap-2">{attachments.map((file, index) => <a key={file.id || file.serverId || index} href={attachmentViewUrl(file) || "#"} target="_blank" rel="noreferrer" onClick={(event) => { if (isImageAttachment(file) && attachmentViewUrl(file)) { event.preventDefault(); setImageAttachment(file); } }} dir="ltr" title={file.name} className="block min-w-0 max-w-full truncate rounded-lg border border-black/10 px-2 py-1 text-xs hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10">{shortAttachmentName(file.name || `فایل ${toFa(index + 1)}`)}</a>)}</div> : "—")} />
                  <PreviewRow compact editing={canEditRelatedDocuments} colon leader={!canEditRelatedDocuments} label="اسناد مرتبط" value={canEditRelatedDocuments ? <div className="flex flex-wrap items-center justify-end gap-2">
                    <button type="button" onClick={() => { setEditLetterPickerQuery(""); setEditLetterPickerOpen(true); }} className="inline-flex min-h-8 items-center gap-2 rounded-lg border border-black/10 bg-white px-2 py-1 text-xs font-semibold transition hover:bg-black/[0.03] dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title="انتخاب اسناد مرتبط">
                      <img src="/images/icons/asnad-mortabet.svg" alt="" className="h-4 w-4 dark:invert" />
                      <span>انتخاب اسناد</span>
                      {editForm.relatedLetterIds.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-neutral-900 px-1 text-[10px] text-white dark:bg-white dark:text-neutral-900">{toFa(editForm.relatedLetterIds.length)}</span>}
                    </button>
                    {relatedLetters.map((letter) => <button key={letter.id} type="button" onClick={() => setRelatedLetterPreview(letter.letter || { id: letter.id })} className="rounded-lg border border-black/10 px-2 py-1 text-xs font-semibold underline underline-offset-4 transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10" title={letter.subject || "پیش‌نمایش نامه"}>{letter.label}</button>)}
                  </div> : (relatedLetters.length ? <div className="flex flex-wrap justify-end gap-2">{relatedLetters.map((letter) => <button key={letter.id} type="button" onClick={() => setRelatedLetterPreview(letter.letter || { id: letter.id })} className="rounded-lg border border-black/10 px-2 py-1 text-xs font-semibold underline underline-offset-4 transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10" title={letter.subject || "پیش‌نمایش نامه"}>{letter.label}</button>)}</div> : "—")} />
                </div>
                <div className="grid grid-cols-1 divide-y divide-black/10 md:grid-cols-[1fr_0.78fr_1.22fr] md:divide-y-0 md:[&>*+*]:border-r md:[&>*+*]:border-black/20 dark:md:[&>*+*]:border-white/15 dark:divide-white/10">
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="شرایط پرداخت" value={canEditRequest ? <input className={inputClass} value={editForm.creditPay} onChange={(event) => setEditField("creditPay", event.target.value)} /> : (item.creditPay || "—")} />
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="نام ذینفع" value={canEditRequest ? <input className={inputClass} value={editForm.beneficiaryName} onChange={(event) => setEditField("beneficiaryName", event.target.value)} /> : (item.beneficiaryName || "—")} />
                  <PreviewRow compact editing={canEditRequest} colon leader={!canEditRequest} label="شماره شبا" ltr={!canEditRequest} value={canEditRequest ? <input dir="ltr" inputMode="numeric" className={`${inputClass} text-left font-sans tabular-nums`} value={toFa(editForm.bankInfo || "IR")} onChange={(event) => setEditField("bankInfo", formatSheba(event.target.value))} onFocus={() => { if (!editForm.bankInfo) setEditField("bankInfo", "IR"); }} placeholder="IR" /> : (toFa(item.bankInfo) || "—")} />
                </div>
              </PreviewSection>
              {canEditPaymentReceipts ? <PreviewSection title="رسیدهای پرداخت">
                <div className="grid gap-3 py-3 md:grid-cols-2">
                  {[["cash", "نقدی"], ["credit", "اعتباری"]].map(([kind, label]) => <div key={kind} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                    <div className="mb-2 text-xs font-semibold">پرداخت {label}</div>
                    <PaymentReceiptField files={paymentReceipts[kind]} uploading={receiptUploading} onOpen={() => setReceiptUploadKind(kind)} onRemove={(index) => removePaymentReceipt(kind, index)} />
                  </div>)}
                </div>
              </PreviewSection> : ((item.cashReceipts?.length > 0 || item.creditReceipts?.length > 0) && <PreviewSection title="رسیدهای پرداخت">
                <div className="grid gap-3 py-3 md:grid-cols-2">
                  {[["نقدی", item.cashReceipts], ["اعتباری", item.creditReceipts]].map(([label, files]) => files?.length > 0 && <div key={label} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                    <div className="mb-2 text-xs font-semibold">پرداخت {label}</div>
                    <div className="flex flex-wrap gap-2">{files.map((file, index) => <a key={file.serverId || file.url || index} href={attachmentViewUrl(file) || "#"} target="_blank" rel="noreferrer" className="max-w-full truncate rounded-lg border border-black/10 px-2 py-1 text-xs hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10">{file.name || `رسید ${toFa(index + 1)}`}</a>)}</div>
                  </div>)}
                </div>
              </PreviewSection>)}
              {canDecide && <WorkflowPanel
                stepKey={currentStepRoleKey}
                stepIndex={currentStepIndex}
                choice={choice}
                setChoice={setChoice}
                actionNote={decisionNote}
                setActionNote={choice === "approve" ? setApprovalNote : setActionNote}
                actionBusy={actionBusy}
                hasEnoughLiquidity={hasEnoughLiquidity}
                urgentCash={urgentCash}
                setUrgentCash={setUrgentCash}
                cashPayAmount={cashPayAmount}
                setCashPayAmount={setCashPayAmount}
                cashPayCurrencyId={cashPayCurrencyId}
                setCashPayCurrencyId={setCashPayCurrencyId}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                cashPayDesc={cashPayDesc}
                setCashPayDesc={setCashPayDesc}
                creditPayAmount={creditPayAmount}
                setCreditPayAmount={setCreditPayAmount}
                creditPayCurrencyId={creditPayCurrencyId}
                setCreditPayCurrencyId={setCreditPayCurrencyId}
                creditPayDesc={creditPayDesc}
                setCreditPayDesc={setCreditPayDesc}
                paymentReceipts={paymentReceipts}
                onOpenReceiptUpload={setReceiptUploadKind}
                onRemoveReceipt={removePaymentReceipt}
                receiptUploading={receiptUploading}
                currencyTypes={currencyTypes}
                nextRecipients={nextRecipients}
                nextRecipientsLoading={nextRecipientsLoading}
                targetAssigneeUserId={targetAssigneeUserId}
                setTargetAssigneeUserId={setTargetAssigneeUserId}
              />}
              {(canEditRequest || canEditReturned) && <>
                {editUploadError && <div className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{editUploadError}</div>}
                {canEditReturned ? <>
                  <NextRecipientSelect recipients={nextRecipients} loading={nextRecipientsLoading} value={targetAssigneeUserId} onChange={setTargetAssigneeUserId} />
                </> : null}
              </>}
              {!canDecide && !canEditRequest && !canEditReturned && !isOwner && <div className="rounded-2xl border border-black/10 p-4 text-sm text-neutral-500 dark:border-white/10 dark:text-neutral-400">در این مرحله اقدامی برای شما فعال نیست.</div>}
            </div>
          </main>
          <PaymentAttachmentPreview
            files={canEditRequest ? editAttachments : attachments}
            selectedIndex={previewAttachmentIndex}
            onSelect={setPreviewAttachmentIndex}
            onOpenImage={setImageAttachment}
            onOpenPdf={openPdfPreview}
          />
          </div>
          {relatedLetterPreview && <DocumentPreviewModal letter={relatedLetterPreview} api={api} onClose={() => setRelatedLetterPreview(null)} />}
          {imageAttachment && <ImageAttachmentViewer file={imageAttachment} onClose={() => setImageAttachment(null)} />}
          {editUploadOpen && <AdvancedFileUploadModal title="بارگذاری اسناد درخواست پرداخت" files={editAttachments} uploading={editUploading} onSelectFiles={selectEditPaymentFiles} onRemove={removeEditAttachment}
            onEditFile={(file, index) => { setEditAttachmentQueue([]); setEditAttachmentEditor({ existing: file, index }); setEditUploadOpen(false); }}
            isEditableFile={(file) => /\.(jpe?g|jfif|jifi|png|webp|pdf)$/i.test(file.name || file.url || "")}
            accept="image/*,.jfif,.jifi,.pdf,.doc,.docx,.rtf,.xls,.xlsx,.xlsm,.csv" allowedTypes="تصویر، PDF، Word و Excel" multiple selectionHint="می‌توانید چند فایل را هم‌زمان انتخاب یا رها کنید."
            zIndex={10000} onClose={() => setEditUploadOpen(false)} />}
          {receiptUploadKind && <AdvancedFileUploadModal title={`بارگذاری رسید پرداخت ${receiptUploadKind === "cash" ? "نقدی" : "اعتباری"}`} files={paymentReceipts[receiptUploadKind]} uploading={receiptUploading} onSelectFiles={uploadPaymentReceipts} onRemove={(index) => removePaymentReceipt(receiptUploadKind, index)} accept="image/*,.jfif,.jifi,.pdf,.doc,.docx,.rtf,.xls,.xlsx,.xlsm,.csv" allowedTypes="تصویر، PDF، Word و Excel" multiple selectionHint="می‌توانید چند رسید را هم‌زمان انتخاب یا رها کنید." zIndex={10000} onClose={() => setReceiptUploadKind(null)} />}
          {editAttachmentEditor && <AttachmentImageEditor allowJfif
            key={editAttachmentEditor.file ? `${editAttachmentEditor.file.name}-${editAttachmentEditor.file.lastModified}-${editAttachmentEditor.sequence}` : `${editAttachmentEditor.existing?.url}-${editAttachmentEditor.index}`}
            title="پیوست درخواست پرداخت" initialFile={editAttachmentEditor.file} initialUrl={editAttachmentEditor.existing?.url} initialName={editAttachmentEditor.existing?.name}
            zIndex={10001} onClose={() => { setEditAttachmentQueue([]); setEditAttachmentEditor(null); setEditUploadOpen(true); }}
            onConfirm={confirmEditPaymentAttachment}
            onAddImages={(fileList) => setEditAttachmentQueue((queue) => [...queue, ...Array.from(fileList || []).filter((file) => /\.(jpe?g|jfif|jifi|png|webp)$/i.test(file.name))])} />}
          {editLetterPickerOpen && <RelatedLettersPickerModal
            api={api}
            query={editLetterPickerQuery}
            onQueryChange={setEditLetterPickerQuery}
            loading={editLettersLoading}
            items={editLetters}
            selectedIds={editForm.relatedLetterIds}
            onToggle={toggleEditRelatedLetter}
            onClose={() => setEditLetterPickerOpen(false)}
          />}
        </div>
        {(canDecide || canEditRequest || canEditReturned) && <footer className="shrink-0 border-t border-neutral-100 px-3 py-3 dark:border-white/10 sm:px-5">
          <ActionFooter actionBusy={actionBusy} actionError={actionError || receiptUploadError}
            label={canEditRequest ? "ذخیره ویرایش" : canEditReturned ? "ارسال مجدد درخواست" : "ثبت"}
            disabled={canEditRequest ? editUploading || receiptUploading
              : canEditReturned ? nextRecipients.users?.length > 0 && !targetAssigneeUserId
                : finalAccounting ? receiptUploading || (!cashPayAmount && !creditPayAmount) : !choice || (choice === "approve" && ((!reviewValuesValid) || (nextRecipients.users?.length > 0 && !targetAssigneeUserId)))}
            onSubmit={canEditRequest ? () => onEdit(item, { ...editForm, ...(canEditPaymentReceipts ? { cashReceipts: paymentReceipts.cash, creditReceipts: paymentReceipts.credit } : {}) })
              : canEditReturned ? () => onResubmit(item, editForm, actionNote, { targetAssigneeUserId: targetAssigneeUserId || null })
                : submitWorkflow} />
        </footer>}
      </div>
    </div>
  </div>, document.body);
}

function PaymentMetadata({ label, value, Icon }) {
  return <div className="flex min-w-0 items-center gap-2 border-l border-b border-neutral-200 px-3 py-2 last:border-l-0 dark:border-white/10 md:border-b-0">
    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200 bg-white text-neutral-700 dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-200"><Icon className="h-4 w-4 stroke-[1.6]" /></span>
    <div className="min-w-0 flex-1"><div className="text-[11px] text-neutral-500 dark:text-neutral-400">{label}</div><div className="mt-0.5 min-w-0 break-words font-[Vazir] text-xs font-bold">{value}</div></div>
  </div>;
}

function shortAttachmentName(name, maxLength = 24) {
  const text = String(name || "");
  if (text.length <= maxLength) return text;
  const extension = text.match(/(\.[^.]+)$/)?.[1] || "";
  return `${text.slice(0, Math.max(1, maxLength - extension.length - 3))}...${extension}`;
}

function attachmentSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return "—";
  return size >= 1024 * 1024
    ? `${toFa((size / (1024 * 1024)).toFixed(2))} مگابایت`
    : `${toFa(Math.max(1, Math.round(size / 1024)))} کیلوبایت`;
}

function PaymentAttachmentPreview({ files, selectedIndex, onSelect, onOpenImage, onOpenPdf }) {
  const index = Math.min(selectedIndex, Math.max(files.length - 1, 0));
  const file = files[index];
  const url = file ? attachmentViewUrl(file) : "";
  const name = file?.name || file?.originalName || `پیوست ${toFa(index + 1)}`;
  const isPdf = /\.pdf(?:[?#]|$)/i.test(file?.name || url || "") || /application\/pdf/i.test(file?.type || file?.mimeType || "");
  const storedSize = Number(file?.size ?? file?.fileSize ?? 0);
  const [measuredSize, setMeasuredSize] = useState({ url: "", size: null });
  useEffect(() => {
    if (!url || storedSize > 0) return;
    const controller = new AbortController();
    fetch(url, { credentials: "include", signal: controller.signal })
      .then((response) => response.ok ? response.blob() : null)
      .then((blob) => { if (blob && !controller.signal.aborted) setMeasuredSize({ url, size: blob.size }); })
      .catch(() => {});
    return () => controller.abort();
  }, [url, storedSize]);
  const displaySize = storedSize > 0 ? storedSize : measuredSize.url === url ? measuredSize.size : null;
  return <div className="min-w-0">
    <aside className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-neutral-900">
      <h3 className="bg-[#5d92b7] px-3 py-3 text-sm font-bold text-white">پیش‌نمایش پیوست‌ها</h3>
      <div className="p-3">
      <div className="relative grid h-64 place-items-center overflow-hidden rounded-xl bg-neutral-100 dark:bg-white/5 xl:h-[min(44vh,430px)]">
        {!url ? <p className="px-4 text-center text-xs text-neutral-500">پیوستی برای نمایش وجود ندارد.</p>
          : isPdf ? <iframe key={url} src={url} title={`پیش‌نمایش ${name}`} className="h-full w-full border-0" />
          : isImageAttachment(file) ? <button type="button" onClick={() => onOpenImage(file)} className="grid h-full w-full place-items-center" title="نمایش تصویر در اندازه بزرگ"><img src={url} alt={name} className="max-h-full max-w-full object-contain" /></button>
          : <div className="px-4 text-center text-xs text-neutral-500">پیش‌نمایش این نوع فایل در مرورگر در دسترس نیست.</div>}
      </div>
      {file && <div className="mt-3 flex min-w-0 items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-right text-xs font-semibold" dir="ltr" title={name}>{shortAttachmentName(name)}</p><p className="mt-1 text-right text-[11px] text-neutral-500 dark:text-neutral-400">{attachmentSize(displaySize)}</p></div>{url && <a href={url} target="_blank" rel="noreferrer" title="باز کردن فایل" aria-label="باز کردن فایل" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200 transition hover:bg-neutral-100 dark:border-white/10 dark:hover:bg-white/5"><ExternalLink className="h-4 w-4" /></a>}</div>}
      {files.length > 1 && <div className="mt-3 flex flex-wrap gap-1.5" aria-label="انتخاب پیوست">{files.map((entry, fileIndex) => <button key={entry.id || entry.serverId || entry.url || fileIndex} type="button" onClick={() => onSelect(fileIndex)} aria-current={fileIndex === index ? "true" : undefined} className={`rounded-lg border px-2 py-1 text-xs transition ${fileIndex === index ? "border-neutral-800 bg-neutral-800 text-white dark:border-white dark:bg-white dark:text-neutral-900" : "border-neutral-200 hover:bg-neutral-50 dark:border-white/10 dark:hover:bg-white/5"}`}>پیوست {toFa(fileIndex + 1)}</button>)}</div>}
      </div>
      <div className="border-t border-neutral-200 p-3 dark:border-white/10"><button type="button" onClick={onOpenPdf} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white text-sm font-semibold transition hover:bg-neutral-100 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"><img src="/images/icons/pdf.svg" alt="" className="h-4 w-4" />گزارش درخواست پرداخت</button></div>
    </aside>
  </div>;
}

function WorkflowPanel({
  stepKey, stepIndex, choice, setChoice, actionNote, setActionNote, actionBusy,
  hasEnoughLiquidity, urgentCash, setUrgentCash,
  cashPayAmount, setCashPayAmount, cashPayCurrencyId, setCashPayCurrencyId, paymentMethod, setPaymentMethod, cashPayDesc, setCashPayDesc,
  creditPayAmount, setCreditPayAmount, creditPayCurrencyId, setCreditPayCurrencyId, creditPayDesc, setCreditPayDesc,
  paymentReceipts, onOpenReceiptUpload, onRemoveReceipt, receiptUploading,
  currencyTypes, nextRecipients, nextRecipientsLoading, targetAssigneeUserId, setTargetAssigneeUserId,
}) {
  const finalAccounting = stepKey === "accounting" && Number(stepIndex) >= 5;
  if (finalAccounting) {
    return <PreviewSection title="ثبت پرداخت نهایی">
      <div className="space-y-4 py-4">
        <div className="rounded-xl border border-black/10 p-3 dark:border-white/10">
          <div className="mb-3 text-sm font-semibold">پرداخت نقدی</div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(3,minmax(0,1fr))_minmax(80px,auto)]">
            <Field label="مبلغ"><MoneyInput decimals={cashPayCurrencyId ? 2 : 0} value={cashPayAmount} onChange={setCashPayAmount} /></Field>
            <Field label="ارز"><CurrencySelect value={cashPayCurrencyId} onChange={setCashPayCurrencyId} currencyTypes={currencyTypes} /></Field>
            <Field label="روش پرداخت"><select className={inputClass} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>{PAYMENT_METHOD_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <PaymentReceiptField files={paymentReceipts.cash} uploading={receiptUploading} onOpen={() => onOpenReceiptUpload("cash")} onRemove={(index) => onRemoveReceipt("cash", index)} />
          </div>
          <div className="mt-3"><Field label="شرح پرداخت"><textarea className={`${inputClass} min-h-11 resize-y py-2.5`} rows={1} value={cashPayDesc} onChange={(event) => setCashPayDesc(event.target.value)} /></Field></div>
        </div>
        <div className="rounded-xl border border-black/10 p-3 dark:border-white/10">
          <div className="mb-3 text-sm font-semibold">پرداخت اعتباری</div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,14rem)_4.5rem_minmax(0,1fr)]">
            <Field label="مبلغ"><div className="relative min-w-0"><MoneyInput className="!pl-[72px]" decimals={creditPayCurrencyId ? 2 : 0} value={creditPayAmount} onChange={setCreditPayAmount} /><CurrencySelect compact value={creditPayCurrencyId} onChange={setCreditPayCurrencyId} currencyTypes={currencyTypes} /></div></Field>
            <PaymentReceiptField files={paymentReceipts.credit} uploading={receiptUploading} onOpen={() => onOpenReceiptUpload("credit")} onRemove={(index) => onRemoveReceipt("credit", index)} centered />
            <Field label="شرح پرداخت"><textarea className={`${inputClass} min-h-11 resize-y py-2.5`} rows={1} value={creditPayDesc} onChange={(event) => setCreditPayDesc(event.target.value)} /></Field>
          </div>
        </div>
      </div>
    </PreviewSection>;
  }

  const approvalFields = <>
    <NextRecipientSelect recipients={nextRecipients} loading={nextRecipientsLoading} value={targetAssigneeUserId} onChange={setTargetAssigneeUserId} disabled={choice !== "approve" || actionBusy} compact />
    <textarea
      aria-label="توضیحات تأیید"
      placeholder="توضیحات تأیید (اختیاری)"
      value={actionNote}
      onChange={(event) => setActionNote(event.target.value)}
      disabled={actionBusy}
      className={`${inputClass} mt-2 min-h-20 py-2 text-xs`}
    />
  </>;

  if (stepKey === "project_manager") {
    return <PreviewSection title="نتیجه بررسی">
      <div className="space-y-3 py-4">
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={urgentCash} onChange={(event) => setUrgentCash(event.target.checked)} className="h-4 w-4 accent-black dark:accent-white" />پرداخت فوری و نقدی</label>
        <div className="grid gap-3 md:grid-cols-3">
          <ActionOption kind="approve" checked={choice === "approve"} disabled={!hasEnoughLiquidity} onClick={() => setChoice("approve")} label="تایید درخواست">
            {approvalFields}
          </ActionOption>
          <ActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست"><textarea value={actionNote} onChange={(event) => setActionNote(event.target.value)} className={`${inputClass} mt-2 min-h-20 py-2 text-xs`} placeholder="توضیح..." /></ActionOption>
          <ActionOption kind="reject" checked={choice === "reject"} onClick={() => setChoice("reject")} label="رد درخواست"><textarea value={actionNote} onChange={(event) => setActionNote(event.target.value)} className={`${inputClass} mt-2 min-h-20 py-2 text-xs`} placeholder="توضیح..." /></ActionOption>
          {!hasEnoughLiquidity && <ActionOption kind="reject" checked={choice === "stop"} onClick={() => setChoice("stop")} label="توقف پرداخت به دلیل عدم نقدینگی"><textarea value={actionNote} onChange={(event) => setActionNote(event.target.value)} className={`${inputClass} mt-2 min-h-20 py-2 text-xs`} placeholder="توضیح..." /></ActionOption>}
        </div>
      </div>
    </PreviewSection>;
  }

  if (stepKey === "project_control") {
    return <PreviewSection title="نتیجه بررسی">
      <div className="space-y-3 py-4">
        <div className="grid gap-3 md:grid-cols-3">
          <ActionOption kind="approve" checked={choice === "approve"} onClick={() => setChoice("approve")} label="تایید درخواست پرداخت">
            {approvalFields}
          </ActionOption>
          <ActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست پرداخت">
            <input value={actionNote} onClick={(event) => event.stopPropagation()} onChange={(event) => setActionNote(event.target.value)} disabled={choice !== "return" || actionBusy} className={`${inputClass} mt-2 h-9 text-center text-xs`} placeholder="دلیل برگشت را وارد کنید..." />
          </ActionOption>
          <ActionOption kind="reject" checked={choice === "reject"} onClick={() => setChoice("reject")} label="رد درخواست پرداخت">
            <input value={actionNote} onClick={(event) => event.stopPropagation()} onChange={(event) => setActionNote(event.target.value)} disabled={choice !== "reject" || actionBusy} className={`${inputClass} mt-2 h-9 text-center text-xs`} placeholder="دلیل رد را وارد کنید..." />
          </ActionOption>
        </div>
      </div>
    </PreviewSection>;
  }

  return <PreviewSection title="نتیجه بررسی">
    <div className="space-y-3 py-4">
      <div className="grid gap-3 md:grid-cols-2">
        <ActionOption kind="approve" checked={choice === "approve"} onClick={() => setChoice("approve")} label={stepKey === "management" ? "تایید درخواست پرداخت" : "تایید درخواست"}>
          {approvalFields}
        </ActionOption>
        <ActionOption kind="return" checked={choice === "return"} onClick={() => setChoice("return")} label="برگشت درخواست پرداخت"><textarea value={actionNote} onChange={(event) => setActionNote(event.target.value)} className={`${inputClass} mt-2 min-h-20 py-2 text-xs`} placeholder="توضیح..." /></ActionOption>
      </div>
    </div>
  </PreviewSection>;
}

function PaymentReceiptField({ files, uploading, onOpen, onRemove, centered = false }) {
  return <Field label="رسید پرداخت"><div className={`flex min-h-11 flex-wrap items-center gap-2 ${centered ? "justify-center" : ""}`}>
    {files.map((file, index) => <span key={file.serverId || file.url || index} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-black/10 px-2 py-1 text-xs dark:border-white/10">
      <a href={attachmentViewUrl(file) || "#"} target="_blank" rel="noreferrer" className="max-w-40 truncate hover:underline">{file.name || `رسید ${toFa(index + 1)}`}</a>
      <button type="button" onClick={() => onRemove(index)} aria-label="حذف رسید" title="حذف رسید" className="grid h-5 w-5 place-items-center rounded hover:bg-black/5 dark:hover:bg-white/10">×</button>
    </span>)}
    <button type="button" disabled={uploading} onClick={onOpen} className="grid h-11 w-11 place-items-center rounded-lg border border-black/10 bg-white transition hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10" title={uploading ? "در حال آپلود" : "بارگذاری"} aria-label={uploading ? "در حال آپلود" : "بارگذاری"}>
      <img src="/images/icons/upload.svg" alt="" className={`h-5 w-5 dark:invert ${uploading ? "animate-pulse opacity-60" : ""}`} />
    </button>
  </div></Field>;
}

function ActionOption({ kind = "approve", checked, disabled, onClick, label, children }) {
  const appearance = {
    approve: { icon: "✓", iconClass: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", selected: "border-emerald-300 bg-emerald-50/60 shadow-[0_0_0_2px_rgba(52,211,153,.12)] dark:border-emerald-400/40 dark:bg-emerald-500/10", description: "تایید و ارسال به مرحله بعد" },
    return: { icon: "↶", iconClass: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", selected: "border-amber-300 bg-amber-50/60 shadow-[0_0_0_2px_rgba(245,158,11,.12)] dark:border-amber-400/40 dark:bg-amber-500/10", description: "برگشت به درخواست کننده جهت اصلاح" },
    reject: { icon: "×", iconClass: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300", selected: "border-rose-300 bg-rose-50/60 shadow-[0_0_0_2px_rgba(244,63,94,.12)] dark:border-rose-400/40 dark:bg-rose-500/10", description: "رد درخواست و پایان فرآیند" },
  }[kind];
  return <div role="button" tabIndex={disabled ? -1 : 0} onClick={() => !disabled && onClick()} onKeyDown={(event) => { if (!disabled && (event.key === "Enter" || event.key === " ")) onClick(); }} className={`min-h-[154px] cursor-pointer rounded-2xl border p-4 text-center transition ${checked ? appearance.selected : "border-black/10 bg-white hover:border-black/20 hover:shadow-sm dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20"} ${disabled ? "cursor-not-allowed opacity-45" : ""}`}>
    <div className={`mx-auto grid h-10 w-10 place-items-center rounded-full text-2xl font-bold ${appearance.iconClass}`}>{kind === "approve" || kind === "reject" || kind === "return" ? <img src={kind === "approve" ? "/images/icons/finishing-check.svg" : kind === "reject" ? "/images/icons/rad.svg" : "/images/icons/bazgasht.svg"} alt="" className="h-5 w-5" /> : appearance.icon}</div>
    <div className="mt-2 text-sm font-bold text-neutral-800 dark:text-neutral-100">{label}</div>
    <p className="mt-1 text-[11px] leading-5 text-neutral-500 dark:text-neutral-400">{appearance.description}</p>
    {checked && children && <div className="mt-2 text-right" onClick={(event) => event.stopPropagation()}>{children}</div>}
  </div>;
}

function NextRecipientSelect({ recipients, loading, value, onChange, visible = true, disabled = false, compact = false }) {
  if (!visible) return null;
  const targetRoleKey = recipients?.targetRoleKey;
  if (!(recipients?.users || []).length && !loading) return null;
  if (!targetRoleKey && !loading) return null;
  return <Field label="ارسال به کاربر مرحله بعد" required>
    <select className={`${inputClass} ${compact ? "h-9 text-center text-xs" : ""}`} value={value || ""} onChange={(event) => onChange(event.target.value)} disabled={disabled || loading || !targetRoleKey}>
      <option value="">{loading ? "در حال دریافت کاربران..." : "انتخاب کنید"}</option>
      {(recipients?.users || []).map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.name || recipient.username || recipient.email || `کاربر #${recipient.id}`}</option>)}
    </select>
  </Field>;
}

function ActionFooter({ actionBusy, actionError, disabled, onSubmit, label = "ثبت" }) {
  return <div className="flex items-center justify-end gap-3">
    {actionError && <div role="alert" className="ml-auto text-xs text-red-600 dark:text-red-400">{actionError}</div>}
    <button type="button" onClick={onSubmit} disabled={disabled || actionBusy} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 disabled:opacity-50 dark:bg-white dark:text-black" title={label} aria-label={label}>
      <img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" />
    </button>
  </div>;
}

function CurrencySelect({ value, onChange, currencyTypes, compact = false }) {
  return <select aria-label={compact ? "ارز مبلغ پرداخت اعتباری" : undefined} className={compact ? "absolute left-1 top-1 h-9 w-16 cursor-pointer appearance-auto rounded-lg border border-neutral-200 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 shadow-sm outline-none transition hover:bg-neutral-200 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-900/10 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/[.15] dark:focus:border-white/30 dark:focus:ring-white/10" : inputClass} value={value || ""} onChange={(event) => onChange(event.target.value)}>
    <option value="">ریال</option>
    {uniqueCurrencyTypes(currencyTypes).filter((item) => currencyOptionKey(item) !== "rial").map((item) => <option key={item.id} value={item.id}>{itemLabel(item)}</option>)}
  </select>;
}

function currencyNameOf(id, currencyTypes) {
  const item = (currencyTypes || []).find((row) => String(row.id) === String(id));
  return item ? itemLabel(item) : "ریال";
}

function buildWorkflowNote({ stepKey, stepIndex, choice, note, urgentCash, cashPayAmount, cashPayCurrency, paymentMethod, cashPayDesc, creditPayAmount, creditPayCurrency, creditPayDesc }) {
  const finalAccounting = stepKey === "accounting" && Number(stepIndex) >= 5;
  if (finalAccounting) {
    const parts = [];
    if (cashPayAmount) parts.push(`پرداخت نقدی: ${cashPayAmount} ${cashPayCurrency}، روش پرداخت: ${paymentMethod}${cashPayDesc ? `، شرح: ${cashPayDesc}` : ""}`);
    if (creditPayAmount) parts.push(`پرداخت اعتباری: ${creditPayAmount} ${creditPayCurrency}${creditPayDesc ? `، شرح: ${creditPayDesc}` : ""}`);
    return parts.join(" | ") || "پرداخت ثبت شد";
  }
  const labels = {
    approve: "تایید درخواست",
    reject: "رد درخواست",
    return: "ارجاع به درخواست کننده",
    stop: "توقف پرداخت به دلیل عدم نقدینگی",
  };
  return [labels[choice] || "اقدام", urgentCash ? "پرداخت فوری و نقدی" : "", note].filter(Boolean).join(" - ");
}

function paymentWorkflowStageState(step, history, item) {
  const entries = Array.isArray(history) ? history : [];
  const entry = step.index === 0
    ? entries.find((row) => row?.type === "created")
    : [...entries].reverse().find((row) => Number(row?.index) === step.index && ["approved", "rejected", "returned"].includes(row?.type));
  if (Number(item?.currentStepIndex) === step.index && item?.currentStepRoleKey) return { kind: "active", entry };
  if (entry?.type === "rejected") return { kind: "rejected", entry };
  if (entry?.type === "returned") return { kind: "returned", entry };
  if (entry?.type === "created" || entry?.type === "approved") return { kind: "completed", entry };
  return { kind: "waiting", entry: null };
}

function paymentHistoryActorName(entry, item) {
  return entry?.actorName || entry?.userName || entry?.registrationInfo?.userName || (Number(entry?.byUserId) === Number(item?.createdById) ? item?.createdByName : "") || (entry?.byUserId ? `کاربر #${toFa(entry.byUserId)}` : "انجام‌دهنده");
}

function paymentWorkflowStyle(kind) {
  if (kind === "active") return { marker: "border-sky-500 bg-sky-500 text-white", line: "bg-neutral-200 dark:bg-white/10", card: "", title: "text-black dark:text-white" };
  if (kind === "rejected") return { marker: "border-rose-500 bg-white text-rose-500 dark:bg-neutral-900", line: "bg-neutral-200 dark:bg-white/10", card: "", title: "text-black dark:text-white" };
  if (kind === "returned") return { marker: "border-amber-500 bg-white text-amber-500 dark:bg-neutral-900", line: "bg-neutral-200 dark:bg-white/10", card: "", title: "text-black dark:text-white" };
  if (kind === "completed") return { marker: "border-emerald-500 bg-emerald-500 text-white", line: "bg-neutral-200 dark:bg-white/10", card: "", title: "text-black dark:text-white" };
  return { marker: "border-neutral-300 bg-white text-neutral-400 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-500", line: "bg-neutral-200 dark:bg-white/10", card: "", title: "text-black dark:text-white" };
}

function PaymentWorkflowTimeline({ history, item }) {
  const completedAll = !item?.currentStepRoleKey && item?.status === "approved";
  return <ol className="flex flex-col justify-start px-1 pb-2 pt-2" aria-label="مراحل فرآیند پرداخت">
    {PAYMENT_WORKFLOW_STEPS.map((step, index) => {
      const state = paymentWorkflowStageState(step, history, item);
      const kind = state.kind === "completed" && completedAll && index === PAYMENT_WORKFLOW_STEPS.length - 1 ? "final_completed" : state.kind;
      const style = kind === "final_completed" ? paymentWorkflowStyle("completed") : paymentWorkflowStyle(kind);
      return <li key={step.index} className="relative grid grid-cols-[minmax(0,1fr)_32px] gap-2 pb-2 last:pb-0">
        <div className={`min-w-0 ${style.card ? `rounded-2xl px-3 py-2.5 ${style.card}` : "px-3 py-1"}`}>
          <div className={`text-sm font-bold leading-6 ${style.title}`}>{step.label}</div>
          {state.entry?.at ? <div className="mt-1 text-[11px] leading-5 text-black dark:text-white">{paymentHistoryActorName(state.entry, item)} · {formatDateTime(state.entry.at)}</div> : null}
          {state.entry?.note ? <div className="mt-2 border-t border-black/5 pt-2 text-[11px] leading-5 text-black dark:border-white/10 dark:text-white">توضیح: {state.entry.note}</div> : null}
        </div>
        <div className="relative flex justify-center" aria-hidden="true">
          {index < PAYMENT_WORKFLOW_STEPS.length - 1 ? <span className={`absolute bottom-[-12px] top-[22px] z-0 w-px ${style.line}`} /> : null}
          <span className={`relative z-10 mt-0.5 grid h-7 w-7 place-items-center rounded-full border-2 ${style.marker}`}>
            {kind === "completed" || kind === "final_completed" ? <span className="text-base font-bold leading-none">✓</span> : kind === "rejected" ? <span className="text-base font-bold leading-none">×</span> : kind === "returned" ? <img src="/images/icons/bazgasht.svg" alt="" className="h-3.5 w-3.5" /> : kind === "active" ? <span className="h-2.5 w-2.5 rounded-full bg-white" /> : <span className="text-[11px] font-bold leading-none">{toFa(index + 1)}</span>}
          </span>
        </div>
      </li>;
    })}
  </ol>;
}

function PreviewSection({ title, children, flush = false }) { return <section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="bg-[#5d92b7] px-4 py-3 text-sm font-semibold text-white">{title}</div><div className={`divide-y divide-black/10 dark:divide-white/10 ${flush ? "" : "px-4"}`}>{children}</div></section>; }
function PreviewRow({ label, value, ltr, compact = false, valueClassName = "", colon = false, fixedLabel = false, editing = false }) { return <div className={`min-w-0 ${compact ? `grid items-start gap-2 px-3 py-3 text-xs ${fixedLabel ? "grid-cols-[minmax(74px,92px)_minmax(0,1fr)]" : "grid-cols-[auto_minmax(0,1fr)]"}` : "grid grid-cols-1 gap-1.5 px-3 py-2.5 text-sm sm:grid-cols-[135px_1fr] sm:gap-3 sm:px-4"} ${editing ? "[&_input]:h-8 [&_select]:h-8 [&_input]:rounded-lg [&_select]:rounded-lg [&_textarea]:rounded-lg [&_input]:border-transparent [&_select]:border-transparent [&_textarea]:border-transparent [&_input]:bg-neutral-50 [&_select]:bg-neutral-50 [&_textarea]:bg-neutral-50 [&_input]:px-2 [&_select]:px-2 focus-within:[&_input]:border-black/20 focus-within:[&_select]:border-black/20 focus-within:[&_textarea]:border-black/20 dark:[&_input]:bg-white/5 dark:[&_select]:bg-white/5 dark:[&_textarea]:bg-white/5" : ""}`}><div className={`text-neutral-500 dark:text-neutral-400 ${compact ? "whitespace-nowrap" : ""}`}>{label}{colon ? ":" : ""}</div><div dir={ltr ? "ltr" : "rtl"} className={`min-w-0 break-words font-medium ${ltr ? "text-left" : "text-right"} ${valueClassName}`}>{value}</div></div>; }
function historyLabel(value) { return ({ created: "ثبت درخواست", approved: "تأیید", rejected: "رد", returned: "برگشت", edited: "ویرایش" })[value] || value || "—"; }
function formatDateTime(value) { if (!value) return "—"; try { return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); } catch { return "—"; } }
function formatPdfDateTime(value) {
  if (!value) return "—";
  try {
    const date = new Date(value);
    const dateText = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric", month: "numeric", day: "numeric",
    }).format(date).replaceAll("-", "/");
    const timeText = new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(date);
    return `${timeText} - ${dateText}`;
  } catch {
    return "—";
  }
}

function RegistrationNotice({ info, onClose }) {
  return createPortal(<div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/20 px-3" onClick={onClose}>
    <div dir="rtl" className="w-[min(520px,calc(100vw-24px))] rounded-2xl border border-black/10 bg-white p-4 text-sm text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-neutral-900 dark:text-white" onClick={(event) => event.stopPropagation()}>
      <div className="leading-7">{registrationMessage(info)}</div>
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 dark:bg-white dark:text-black" aria-label="بستن" title="بستن">
          <img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" />
        </button>
      </div>
    </div>
  </div>, document.body);
}

