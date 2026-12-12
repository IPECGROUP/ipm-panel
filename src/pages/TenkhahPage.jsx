import { confirmationButtonClass, confirmationIconClass } from "../components/ui/confirmationButtonStyle.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Card from "../components/ui/Card.jsx";
import RowActionIconBtn from "../components/ui/RowActionIconBtn.jsx";
import JalaliPopupDatePicker from "../components/JalaliPopupDatePicker.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import { todayJalaliYmd } from "../utils/date.js";
import { format3, toEnglishDigits } from "../utils/format.js";
const SettlementErrorsContext = React.createContext({});
const RequestErrorsContext = React.createContext({});
const input =
  "h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-right text-sm outline-none focus:border-neutral-400 dark:border-white/15 dark:bg-white/5 dark:text-white";
const fa = (v) => String(v ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const sumAmounts = (...values) => values.reduce((total, value) => total + BigInt(toEnglishDigits(String(value ?? "")).replace(/[^\d]/g, "") || "0"), 0n).toString();
const today = () => todayJalaliYmd().replaceAll("-", "/");
const name = (u) => u?.name || u?.username || "—";
const currencyTitle = (currency) => String(currency?.title || currency?.name || currency?.label || "").trim();
const normalizedCurrencyTitle = (value) => {
  const normalized = currencyTitle({ title: value }).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim().toLowerCase();
  return /ریال|rial|﷼|(^|\s)irr(\s|$)/i.test(normalized) ? "rial" : normalized;
};
const RIAL_CURRENCY = "ریال";
const PETTY_CASH_LIMIT_MESSAGE = "سقف مجاز درخواست تنخواه شما پر شده است. جهت دریافت تنخواه، موارد باقی‌مانده ثبت‌نشده را ثبت یا تأیید موارد ثبت‌شده را پیگیری نمایید.";
const isRialCurrency = (currency) => {
  const raw = `${currencyTitle(currency)} ${Object.values(currency || {}).join(" ")}`;
  const title = normalizedCurrencyTitle(raw);
  return /\u0631\u06cc\u0627\u0644|\u0631\u064a\u0627\u0644|\ufdfc/.test(raw) || /(^|\s)irr(\s|$)/i.test(title);
};
const empty = () => ({
  // شماره و تاریخ همچنان برای ثبت نگهداری می‌شوند، ولی در فرم نمایش داده نمی‌شوند.
  requestNumber: "",
  requestDate: today(),
  projectId: "",
  beneficiaryUserId: "",
  amount: "",
  currency: "",
  unregisteredBalance: "",
  unsettledBalance: "",
  purpose: "",
  projectManagerId: "",
});
function Field({ label, required, children, className = "" }) {
  const settlementErrors = React.useContext(SettlementErrorsContext);
  const requestErrors = React.useContext(RequestErrorsContext);
  const orderClass = label === "مبلغ" ? "md:order-3" : label === "کد بودجه" ? "md:order-4" : label === "فایل" ? "md:order-5" : "";
  const displayLabel = label === "مبلغ" ? "مبلغ تسویه" : label;
  const invalid = (label === "تاریخ" && settlementErrors.date) || (label === "کد بودجه" && settlementErrors.budgetCode) || (label === "مبلغ" && settlementErrors.amount) || (label === "ارسال به" && settlementErrors.recipient) || (label === "شماره درخواست" && requestErrors.requestNumber) || (label === "تاریخ درخواست" && requestErrors.requestDate) || (label === "پروژه" && requestErrors.projectId) || (label === "ذینفع" && requestErrors.beneficiaryUserId) || (label === "مبلغ تنخواه درخواستی" && requestErrors.amount) || (label === "بابت" && requestErrors.purpose) || (label === "ارسال درخواست به" && requestErrors.projectManagerId);
  return (
    <label className={`block ${orderClass} ${invalid ? "[&_input]:!border-red-500 [&_input]:!ring-1 [&_input]:!ring-red-500 [&_textarea]:!border-red-500 [&_textarea]:!ring-1 [&_textarea]:!ring-red-500 [&_select]:!border-red-500 [&_select]:!ring-1 [&_select]:!ring-red-500 [&_button]:!border-red-500 [&_button]:!ring-1 [&_button]:!ring-red-500" : ""} ${className}`}>
      <span className="mb-1 block text-xs font-normal text-neutral-600 dark:text-neutral-300">
        {displayLabel}
        {required && <b className="mr-1 text-red-500">*</b>}
      </span>
      {children}
      {label === "مبلغ" && settlementErrors.amount && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">مبلغ نمی‌تواند بیشتر از مبلغ تنخواه باشد.</span>}
    </label>
  );
}
function DetailCell({ label, children, className = "" }) {
  return <div className={`min-h-[76px] rounded-xl border border-black/10 bg-gradient-to-b from-white to-neutral-50/80 px-4 py-3 shadow-sm transition hover:border-black/20 hover:shadow dark:border-white/10 dark:from-white/[.06] dark:to-white/[.02] dark:hover:border-white/20 ${className}`}><div className="mb-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</div><div className="flex min-h-6 items-center text-sm font-semibold text-neutral-900 dark:text-white">{children || "—"}</div></div>;
}
function workflowDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replaceAll("-", "/");
  const time = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
  return `${day}، ${time}`;
}
function TenkhahWorkflow({ item }) {
  const { stage, status } = item;
  const steps = [
    ["created", "ثبت درخواست"],
    ["project_manager", "تایید نهایی (مدیریت پروژه)"],
    ["management", "دستور پرداخت (مدیریت ارشد)"],
    ["finance", "ثبت پرداخت (واحد مالی)"],
  ];
  const activeIndex = steps.findIndex(([key]) => key === stage);
  const active = status === "charged" ? steps.length - 1 : activeIndex;
  const history = Array.isArray(item.workflowHistory) ? item.workflowHistory : [];
  const eventFor = (key) => key === "created"
    ? history.find((event) => event?.type === "created")
    : [...history].reverse().find((event) => event?.stage === key && ["approve", "approved", "return", "returned", "reject", "rejected"].includes(event?.type));
  const actorFor = (event) => event?.actorName || event?.userName || (Number(event?.byUserId) === Number(item.createdById) ? item.requesterName || item.requesterUsername : "") || (event?.byUserId ? `کاربر #${fa(event.byUserId)}` : "");
  return <aside className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-white/[.03]"><h3 className="mb-4 text-sm font-bold">فرآیند تنخواه</h3><div className="space-y-1">{steps.map(([key, label], index) => { const event = eventFor(key); const isRejected = ["reject", "rejected"].includes(event?.type); const isReturned = ["return", "returned"].includes(event?.type); const done = index < active || status === "charged"; const current = index === active && !["charged", "rejected", "returned"].includes(status); const completed = key === "created" || done || Boolean(event); const actor = key === "created" ? item.requesterName || item.requesterUsername || `کاربر #${fa(item.createdById || "")}` : actorFor(event); const eventTime = workflowDateTime(event?.at || (key === "created" ? item.createdAt : "")); const marker = isRejected ? "border-red-500 bg-white text-red-500" : isReturned ? "border-amber-500 bg-white text-amber-500" : current ? "border-sky-500 bg-sky-500 text-white" : completed ? "border-emerald-500 bg-emerald-500 text-white" : "border-neutral-300 bg-white text-neutral-400 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-500"; return <div key={key} className="relative flex min-h-16 items-start gap-3"><span className={`z-10 mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${marker}`}>{isRejected ? "×" : isReturned ? "↶" : completed ? <img src="/images/icons/finishing-check.svg" alt="تأیید شده" className="h-4 w-4" /> : index + 1}</span>{index < steps.length - 1 && <span className="absolute right-[13px] top-9 h-9 w-px bg-neutral-200 dark:bg-white/10" />}<div className="min-w-0 pb-2"><div className="text-sm font-medium text-black dark:text-white">{label}</div>{actor && eventTime && <div className="mt-1 text-[11px] text-black dark:text-white">{actor} · {eventTime}</div>}{event?.note && <div className="mt-1 text-[11px] text-black dark:text-white">توضیح: {event.note}</div>}{current && <div className="mt-1 text-[11px] text-black dark:text-white">مرحله جاری</div>}</div></div>; })}</div></aside>;
}
function TenkhahActionCards({ choice, setChoice, note, setNote, onSubmit, disabled }) {
  const options = [["approve", "تایید و ارسال", "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"], ["return", "برگشت درخواست", "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"], ["reject", "رد درخواست", "bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200"]];
  return <div className="mt-4 rounded-2xl border border-black/10 p-3 dark:border-white/10"><div className="mb-2 text-sm font-bold">اقدام روی درخواست</div><div className="space-y-2">{options.map(([value, label, color]) => <button key={value} type="button" onClick={() => setChoice(value)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right transition ${choice === value ? `${color} ring-1 ring-current/20` : "hover:bg-black/[0.04] dark:hover:bg-white/10"}`}><span className={`grid h-5 w-5 place-items-center rounded-full border ${choice === value ? "border-current" : "border-neutral-300 dark:border-neutral-600"}`}>{choice === value ? "✓" : ""}</span><span className="font-semibold">{label}</span></button>)}</div>{choice !== "approve" && <textarea value={note} onChange={(event) => setNote(event.target.value)} className={`${input} mt-3 min-h-20 py-2`} placeholder="توضیح اقدام..." />}<button type="button" disabled={disabled} onClick={onSubmit} className="mt-3 inline-flex h-10 items-center rounded-xl bg-black px-4 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50 dark:bg-white dark:text-black">ثبت اقدام</button></div>;
}
function SettlementTable({ entries, request, onRemove, onEdit, editingEntryId, editForm, budgetItems = [], onEditChange, onEditSave, onEditCancel }) {
  const total = sumAmounts(...entries.map((entry) => entry.amount));
  return <section className="mt-5 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10"><div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-sm"><thead className="bg-neutral-200 dark:bg-white/10"><tr>{["", "تاریخ", "شرح", "کد بودجه", "شارژ تنخواه", "مبلغ تسویه", "فایل", "وضعیت", "عملیات"].map(h=><th key={h} className="px-3 py-3 text-center">{h}</th>)}</tr></thead><tbody>{entries.length ? entries.map(e=>{const editing=String(editingEntryId)===String(e.id);return <tr key={e.id} className="border-t border-black/10 dark:border-white/10"><td className="p-3 text-center"><input type="checkbox" className="h-4 w-4 rounded border-neutral-400" /></td><td className="p-3 text-center">{editing ? <input value={editForm.expenseDate} onChange={x=>onEditChange("expenseDate",x.target.value)} className="h-9 w-28 rounded-lg border px-2 text-center"/> : fa(e.expenseDate)}</td><td className="p-3 text-center">{editing ? <input value={editForm.description} onChange={x=>onEditChange("description",x.target.value)} className="h-9 w-full min-w-32 rounded-lg border px-2"/> : e.description || "—"}</td><td className="p-3 text-center">{editing ? <select value={editForm.budgetCode} onChange={x=>onEditChange("budgetCode",x.target.value)} className="h-9 w-full min-w-32 rounded-lg border px-2"><option value="">انتخاب کنید</option>{budgetItems.map(b=><option key={b.id} value={b.budgetCode}>{b.budgetCode}</option>)}</select> : e.budgetCode}</td><td className="p-3 text-center">{fa(format3(request.chargedAmount || request.requestedAmount))}</td><td className="p-3 text-center">{editing ? <input inputMode="numeric" value={fa(editForm.amount)} onChange={x=>onEditChange("amount",format3(toEnglishDigits(x.target.value).replace(/[^\d]/g,"")))} className="h-9 w-28 rounded-lg border px-2 text-center"/> : fa(format3(e.amount))}</td><td className="p-3 text-center">{e.fileUrl ? <a className="text-blue-600 underline" href={e.fileUrl} target="_blank" rel="noreferrer">{e.fileName || "مشاهده"}</a> : "—"}</td><td className="p-3 text-center">در جریان</td><td className="p-3 text-center">{onEdit ? <span className="flex justify-center gap-1">{editing ? <><RowActionIconBtn action="save" title="ذخیره" onClick={onEditSave}/><RowActionIconBtn action="cancel" title="انصراف" onClick={onEditCancel}/></> : <><RowActionIconBtn action="edit" title="ویرایش" onClick={()=>onEdit(e)} />{onRemove && <RowActionIconBtn action="delete" title="حذف" onClick={()=>onRemove(e.id)} />}</>}</span> : <span>—</span>}</td></tr>}) : <tr><td colSpan="9" className="p-8 text-center text-neutral-500">هنوز هزینه‌ای افزوده نشده است.</td></tr>}</tbody>{entries.length > 0 && <tfoot className="border-t-2 border-black/10 bg-neutral-50 font-bold dark:border-white/10 dark:bg-white/[.04]"><tr><td colSpan="5" className="px-3 py-3 text-left">جمع کل مبلغ تسویه</td><td className="px-3 py-3 text-center tabular-nums">{fa(format3(total))}</td><td colSpan="3" /></tr></tfoot>}</table></div></section>;
}
function SettlementEntryEditor({ form, setForm, budgetItems, busy, onSave, onUpload, onOpenUpload = () => {} }) {
  return <div className="mb-4 rounded-2xl bg-neutral-100 p-4 dark:bg-white/10"><div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-6"><Field label="تاریخ"><JalaliPopupDatePicker value={form.expenseDate} onChange={(value)=>setForm(x=>({...x,expenseDate:value}))} buttonClassName={`${input} flex items-center justify-between`} /></Field><Field label="شرح هزینه"><input className={input} value={form.description} onChange={e=>setForm(x=>({...x,description:e.target.value}))}/></Field><Field label="مبلغ" className="xl:order-3"><input className={input} inputMode="numeric" value={fa(form.amount)} onChange={e=>setForm(x=>({...x,amount:format3(toEnglishDigits(e.target.value).replace(/[^\d]/g,""))}))}/></Field><Field label="کد بودجه" className="xl:order-4"><select className={input} value={form.budgetCode} onChange={e=>setForm(x=>({...x,budgetCode:e.target.value}))}><option value="">انتخاب کنید</option>{budgetItems.map(b=><option key={b.id} value={b.budgetCode}>{b.budgetCode} - {b.budgetName}</option>)}</select></Field><Field label="فایل"><div className="flex items-end gap-2"><button type="button" onClick={onOpenUpload} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white dark:border-white/15 dark:bg-white/5" title="بارگذاری فایل"><img src="/images/icons/Uplod.svg" alt="بارگذاری" className="h-5 w-5 dark:invert"/></button><button type="button" disabled={busy} onClick={onSave} title="افزودن به جدول" className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white text-xl dark:border-white/15 dark:bg-white/5">+</button></div></Field></div></div>;
}
export default function TenkhahPage({ embedded = false, active = true, onRequestCreated = null, focusRequestId = "" }) {
  const { user } = useAuth();
  const focusedRequestRef = useRef("");
  const [items, setItems] = useState([]),
    [form, setForm] = useState(empty),
    [open, setOpen] = useState(false),
    [projects, setProjects] = useState([]),
    [beneficiaries, setBeneficiaries] = useState([]),
    [currencies, setCurrencies] = useState([]),
    [selected, setSelected] = useState(null),
    [editingRequest, setEditingRequest] = useState(false),
    [settlement, setSettlement] = useState(null),
    [settlementEntries, setSettlementEntries] = useState([]),
    [editingEntryId, setEditingEntryId] = useState(null),
    [settlementForm, setSettlementForm] = useState({ expenseDate: today(), description: "", budgetCode: "", amount: "", sendToUserId: "", fileName: "", fileUrl: "" }),
    [budgetItems, setBudgetItems] = useState([]),
    [settlementRecipients, setSettlementRecipients] = useState([]),
    [settlementErrors, setSettlementErrors] = useState({}),
    [formErrors, setFormErrors] = useState({}),
    [financeRecipients, setFinanceRecipients] = useState([]),
    [workflowRecipients, setWorkflowRecipients] = useState({ project_manager: [], management: [] }),
    [userIsFinance, setUserIsFinance] = useState(false),
    [beneficiaryBalances, setBeneficiaryBalances] = useState({ unregisteredBalance: "0", unsettledBalance: "0", receivedAmount: "0" }),
    [projectLiquidity, setProjectLiquidity] = useState("0"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [limitState, setLimitState] = useState({ loading: true, blocked: false, error: "" }),
    [currencyTouched, setCurrencyTouched] = useState(false),
    [workflowChoice, setWorkflowChoice] = useState("approve"),
    [workflowNote, setWorkflowNote] = useState("");
  const api = async (path, opt = {}) => {
    const r = await fetch(`/api${path}`, {
      credentials: "include",
      ...opt,
      headers: {
        "Content-Type": "application/json",
        "x-user-id": String(user?.id || ""),
        ...(opt.headers || {}),
      },
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.message || d.error || "خطا در ثبت اطلاعات");
    return d;
  };
  const preferredCurrency = useMemo(() => currencies.find(isRialCurrency) || { title: RIAL_CURRENCY }, [currencies]);
  const displayedCurrency = !currencyTouched && preferredCurrency ? currencyTitle(preferredCurrency) : form.currency;
  const load = async () => {
    if (!user?.id) return;
    try {
      const d = await api("/tenkhah");
      const nextItems = d.items || [];
      setItems(nextItems);
      return nextItems;
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    api("/tenkhah?limit=1")
      .then((status) => { if (active) setLimitState({ loading: false, blocked: !!status.blocked, error: "" }); })
      .catch(() => { if (active) setLimitState({ loading: false, blocked: false, error: "دریافت حد تنخواه انجام نشد." }); });
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!focusRequestId || focusedRequestRef.current === String(focusRequestId)) return;
    const request = items.find((item) => String(item.id) === String(focusRequestId));
    if (!request) return;
    focusedRequestRef.current = String(focusRequestId);
    setSelected({
      ...request,
      managerApprovedDate: request.managerApprovedDate || today(),
      chargedDate: request.chargedDate || today(),
      chargedAmount: request.chargedAmount || request.requestedAmount,
      cashPaymentAmount: request.cashPaymentAmount || "",
      cashPaymentCurrency: request.cashPaymentCurrency || request.currency,
      cashPaymentMethod: request.cashPaymentMethod || "واریز بانکی - فیش",
      creditPaymentAmount: request.creditPaymentAmount || "",
      creditPaymentCurrency: request.creditPaymentCurrency || request.currency,
      creditPaymentDescription: request.creditPaymentDescription || "",
    });
    setWorkflowChoice("approve");
    setWorkflowNote("");
  }, [focusRequestId, items]);
  useEffect(() => {
    if (embedded && active && user?.id) add();
  }, [embedded, active, user?.id]);
  useEffect(() => {
    const rial = currencies.find(isRialCurrency);
    if (rial) setForm((current) => current.currency === currencyTitle(rial) ? current : { ...current, currency: currencyTitle(rial) });
  }, [currencies]);
  const loadOptions = async () => {
    // Do not let one supplementary option call discard the projects and
    // currencies that are otherwise available to the requester.
    const results = await Promise.allSettled([
      api("/projects?isActive=true"),
      api("/base/currencies/types"),
      api("/tenkhah?currentUserFinance=1"),
      api("/tenkhah?recipients=project_manager"),
      api("/tenkhah?recipients=finance_request_management"),
      api("/tenkhah?beneficiaries=1"),
    ]);
    const valueAt = (index, fallback) =>
      results[index]?.status === "fulfilled" ? results[index].value : fallback;
    const p = valueAt(0, { items: [], projects: [] });
    const c = valueAt(1, { items: [] });
    const financeState = valueAt(2, { isFinance: false });
    const projectManagement = valueAt(3, { users: [] });
    const seniorManagement = valueAt(4, { users: [] });
    const beneficiaryData = valueAt(5, { users: [] });
    setProjects(
      (p.items || p.projects || []).filter((x) => x.isActive !== false && /^\d{3}$/.test(String(x.code || "").trim())),
    );
    const currencyRows = Array.isArray(c.items) ? c.items : [];
    // Currency choices must come only from the shared currency definitions.
    // De-duplicate legacy spellings such as ريـال / ریال as well.
    const uniqueCurrencies = currencyRows.filter((row, index, all) => {
      const title = normalizedCurrencyTitle(currencyTitle(row));
      return title && all.findIndex((candidate) => normalizedCurrencyTitle(currencyTitle(candidate)) === title) === index;
    });
    setCurrencies(uniqueCurrencies);
    setForm((current) => {
      const hasCurrent = uniqueCurrencies.some((row) => normalizedCurrencyTitle(currencyTitle(row)) === normalizedCurrencyTitle(current.currency));
      const rial = uniqueCurrencies.find(isRialCurrency);
      return hasCurrent ? current : { ...current, currency: currencyTitle(rial || uniqueCurrencies[0]) };
    });
    setUserIsFinance(Boolean(financeState.isFinance));
    setWorkflowRecipients({ project_manager: projectManagement.users || [], management: seniorManagement.users || [] });
    const beneficiaryItems = Array.isArray(beneficiaryData.users) ? beneficiaryData.users : [];
    setBeneficiaries(beneficiaryItems.map((person) => ({ id: person.id, name: person.name, username: person.username, email: person.email, isActive: person.isActive })).sort((a, b) => name(a).localeCompare(name(b), "fa")));
    return uniqueCurrencies;
  };
  const add = async () => {
    try {
      const status = await api("/tenkhah?limit=1");
      setLimitState({ loading: false, blocked: !!status.blocked, error: "" });
      if (status.blocked) { setOpen(false); return; }
    } catch { setLimitState({ loading: false, blocked: false, error: "دریافت حد تنخواه انجام نشد." }); return; }
    setOpen(true);
    setForm(empty());
    setCurrencyTouched(false);
    setBeneficiaryBalances({ unregisteredBalance: "0", unsettledBalance: "0", receivedAmount: "0" });
    setError("");
    try {
      const loadedCurrencies = await loadOptions();
      const rial = (loadedCurrencies || []).find(isRialCurrency);
      // Apply this after all option state has loaded so the native select
      // never falls back to its first (often Dollar) option.
      if (rial) setForm((current) => ({ ...current, currency: currencyTitle(rial) }));
    } catch (e) {
      setError(e.message);
    }
  };
  const loadSettlementRecipients = async (stage) => {
    const d = await api(`/tenkhah?recipients=${encodeURIComponent(stage)}`);
    setSettlementRecipients(d.users || []);
  };
  const loadWorkflowRecipients = async (stage) => {
    const d = await api(`/tenkhah?recipients=${encodeURIComponent(stage)}`);
    setFinanceRecipients(d.users || []);
  };
  const openSettlement = async (item, existing = null) => {
    setError(""); setSettlement(existing ? { ...existing, request: item } : { request: item, stage: "control_project", status: "draft" });
    setSettlementEntries(existing?.entries || []); setEditingEntryId(null); setSettlementErrors({}); setSettlementForm({ expenseDate: today(), description: "", budgetCode: "", amount: "", sendToUserId: "", fileName: "", fileUrl: "" });
    const recipientStage = !existing ? "control_project" : existing.stage === "control_project" ? "finance" : existing.stage === "finance" ? "project_manager" : null;
    try { await Promise.all([loadOptions(), recipientStage ? loadSettlementRecipients(recipientStage) : Promise.resolve(setSettlementRecipients([]))]); const d = await api(`/cost-breakdown?project_id=${encodeURIComponent(item.projectId)}`); setBudgetItems(d.items || []); } catch (e) { setError(e.message); }
  };
  const uploadSettlementFile = async (file) => {
    if (!file) return; setBusy(true); setError("");
    try { const fd = new FormData(); fd.append("file", file); const r = await fetch("/api/upload/payment-doc", { method: "POST", credentials: "include", headers: { "x-user-id": String(user?.id || "") }, body: fd }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "خطا در بارگذاری فایل"); setSettlementForm((x) => ({ ...x, fileName: d.file.name, fileUrl: d.file.url })); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const addSettlementEntry = async () => {
    const entryErrors = { date: !settlementForm.expenseDate, budgetCode: !settlementForm.budgetCode, amount: !settlementForm.amount };
    const requestAmount = BigInt(toEnglishDigits(String(settlement.request.chargedAmount || settlement.request.requestedAmount || "0")).replace(/[^\d]/g, "") || "0");
    const otherEntries = settlementEntries.filter((entry) => String(entry.id) !== String(editingEntryId));
    const usedAmount = BigInt(sumAmounts(...otherEntries.map((entry) => entry.amount)));
    const enteredAmount = BigInt(toEnglishDigits(String(settlementForm.amount || "0")).replace(/[^\d]/g, "") || "0");
    const remainingAmount = requestAmount > usedAmount ? requestAmount - usedAmount : 0n;
    if (enteredAmount > remainingAmount) entryErrors.amount = true;
    if (Object.values(entryErrors).some(Boolean)) { setSettlementErrors(entryErrors); return; }
    if (editingEntryId) { if (String(editingEntryId).startsWith("draft-")) { setSettlementEntries(x=>x.map(entry=>String(entry.id)===String(editingEntryId)?{...entry,...settlementForm}:entry)); setEditingEntryId(null); setSettlementForm(x=>({...x,expenseDate:today(),description:"",budgetCode:"",amount:"",fileName:"",fileUrl:""})); return; } setBusy(true); try { await api("/tenkhah/entry", { method:"PATCH", body:JSON.stringify({ entryId:editingEntryId, ...settlementForm }) }); setSettlementEntries(x=>x.map(entry=>entry.id===editingEntryId?{...entry,...settlementForm}:entry)); setEditingEntryId(null); setSettlementForm(x=>({...x,expenseDate:today(),description:"",budgetCode:"",amount:"",fileName:"",fileUrl:""})); } catch(e) { setError(e.message); } finally { setBusy(false); } return; }
    setSettlementEntries((x) => [...x, { ...settlementForm, id: `draft-${Date.now()}` }]); setSettlementErrors({}); setSettlementForm((x) => ({ ...x, expenseDate: today(), description: "", budgetCode: "", amount: "", fileName: "", fileUrl: "" }));
  };
  const submitSettlement = async () => { if (!settlementForm.sendToUserId) { setSettlementErrors({ recipient: true }); return; } setBusy(true); try { await api("/tenkhah", { method: "POST", body: JSON.stringify({ action: "create_settlement", tenkhahRequestId: settlement.request.id, sendToUserId: settlementForm.sendToUserId, entries: settlementEntries }) }); setSettlement(null); await load(); window.dispatchEvent(new Event("tenkhah-notifications-refresh")); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const advanceSettlement = async () => { setBusy(true); setError(""); try { await api("/tenkhah", { method: "PATCH", body: JSON.stringify({ action: "advance_settlement", settlementId: settlement.id, sendToUserId: settlementForm.sendToUserId }) }); setSettlement(null); await load(); window.dispatchEvent(new Event("tenkhah-notifications-refresh")); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const money = (k, v) =>
    setForm((x) => ({
      ...x,
      [k]: format3(toEnglishDigits(v).replace(/[^\d]/g, "")),
    }));
  const loadBeneficiaryBalances = async (beneficiaryUserId) => {
    if (!beneficiaryUserId) { setBeneficiaryBalances({ unregisteredBalance: "0", unsettledBalance: "0", receivedAmount: "0" }); return; }
    try {
      const balances = await api(`/tenkhah?beneficiaryId=${encodeURIComponent(beneficiaryUserId)}`);
      setBeneficiaryBalances({ unregisteredBalance: balances.unregisteredBalance || "0", unsettledBalance: balances.unsettledBalance || "0", receivedAmount: balances.receivedAmount || "0" });
    } catch (e) { setError(e.message); }
  };
  const selectProject = async (projectId) => {
    setForm((x) => ({ ...x, projectId }));
    if (!projectId) { setProjectLiquidity("0"); return; }
    try {
      const liquidity = await api(`/liquidity-allocations?projectId=${encodeURIComponent(projectId)}`);
      const allocated = BigInt(liquidity.allocations?.[String(projectId)] || "0");
      const committed = BigInt(liquidity.committed?.[String(projectId)] || "0");
      setProjectLiquidity((allocated > committed ? allocated - committed : 0n).toString());
    } catch (e) { setError(e.message); }
    // The selected project must never reset or narrow the beneficiary's debt.
  };
  const selectBeneficiary = async (beneficiaryUserId) => {
    setForm((x) => ({ ...x, beneficiaryUserId }));
    await loadBeneficiaryBalances(beneficiaryUserId);
  };
  const create = async () => {
    const requiredErrors = { requestNumber: false, requestDate: !form.requestDate, projectId: !form.projectId, beneficiaryUserId: !form.beneficiaryUserId, amount: !form.amount, purpose: !form.purpose.trim(), projectManagerId: !form.projectManagerId };
    if (Object.values(requiredErrors).some(Boolean)) { setFormErrors(requiredErrors); return; }
    setBusy(true);
    setError("");
    try {
      const status = await api("/tenkhah?limit=1");
      setLimitState({ loading: false, blocked: !!status.blocked, error: "" });
      if (status.blocked) return;
      await api("/tenkhah", { method: "POST", body: JSON.stringify({ ...form, currency: displayedCurrency, projectLiquidity }) });
      setOpen(false);
      await load();
      await onRequestCreated?.();
      window.dispatchEvent(new Event("tenkhah-notifications-refresh"));
    } catch (e) {
      setError(e.message === "petty_cash_limit_reached" ? PETTY_CASH_LIMIT_MESSAGE : e.message);
    } finally {
      setBusy(false);
    }
  };
  const action = async (decision = "approve") => {
    setBusy(true);
    setError("");
    try {
      const isManager = selected.stage === "project_manager";
      const isManagement = selected.stage === "management";
      await api("/tenkhah", {
        method: "PATCH",
        body: JSON.stringify(
          isManager
            ? {
                id: selected.id,
                approvedDate: selected.managerApprovedDate || today(),
                action: decision, note: workflowNote,
              }
            : isManagement
              ? { id: selected.id, action: decision, note: workflowNote }
            : {
                id: selected.id,
                chargedDate: selected.chargedDate || today(),
                action: decision, note: workflowNote,
                chargedAmount:
                  selected.chargedAmount ?? selected.requestedAmount,
                cashPaymentAmount: selected.cashPaymentAmount,
                cashPaymentCurrency: selected.cashPaymentCurrency || selected.currency,
                cashPaymentMethod: selected.cashPaymentMethod,
                creditPaymentAmount: selected.creditPaymentAmount,
                creditPaymentCurrency: selected.creditPaymentCurrency || selected.currency,
                creditPaymentDescription: selected.creditPaymentDescription,
              },
        ),
      });
      setSelected(null);
      await load();
      window.dispatchEvent(new CustomEvent("request-notification-completed", {
        detail: { notificationTarget: "tenkhah", id: selected.id },
      }));
      window.dispatchEvent(new Event("tenkhah-notifications-refresh"));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const updateSelected = (k, v) => setSelected((s) => ({ ...s, [k]: v }));
  const startRequestEdit = async () => {
    setEditingRequest(true);
    try { await loadOptions(); } catch (e) { setError(e.message); }
  };
  const saveRequestEdit = async () => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api("/tenkhah", {
        method: "PATCH",
        body: JSON.stringify({
          action: "edit_request",
          id: selected.id,
          requestDate: selected.requestDate,
          projectId: selected.projectId,
          beneficiaryUserId: selected.beneficiaryUserId,
          amount: selected.requestedAmount,
          purpose: selected.purpose,
          currency: selected.currency,
        }),
      });
      setEditingRequest(false);
      const refreshedItems = await load();
      const refreshed = refreshedItems?.find((item) => Number(item.id) === Number(selected.id));
      if (refreshed) setSelected(refreshed);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const incoming =
    selected &&
    (selected.canAct === true || Number(selected.currentAssigneeUserId) === Number(user?.id)) &&
    selected.status === "pending";
  const hasCashPayment = Number(toEnglishDigits(String(selected?.cashPaymentAmount || "")).replace(/[^\d]/g, "")) > 0;
  const hasCreditPayment = Number(toEnglishDigits(String(selected?.creditPaymentAmount || "")).replace(/[^\d]/g, "")) > 0;
  // A final payment may be cash-only, credit-only, or a combination of both.
  const hasFinalPaymentAmount = hasCashPayment || hasCreditPayment;
  useEffect(() => {
    if (!selected || !incoming || selected.stage !== "project_manager") return;
    loadWorkflowRecipients("management").catch((e) => setError(e.message));
  }, [selected?.id, selected?.stage, selected?.status, selected?.currentAssigneeUserId, user?.id]);
  const canEditSettlement = settlement && settlement.status === "pending" && Number(settlement.currentAssigneeUserId) === Number(user?.id);
  return (
    <SettlementErrorsContext.Provider value={settlementErrors}><RequestErrorsContext.Provider value={formErrors}>
    <div dir="rtl" className="mx-auto max-w-[1400px]">
      <Card className={`${embedded ? "!border-0 !bg-transparent !p-0 !shadow-none dark:!bg-transparent" : "rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-neutral-900 md:p-4"}`}>
        {!embedded && <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-black/[.03] dark:border-white/10 dark:bg-white/[.06]">
              <img
                src="/images/icons/tenkhah.svg"
                className="h-6 w-6 dark:invert"
              />
            </span>
            <span>
              <h1 className="text-base font-bold md:text-lg">تنخواه</h1>
              <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">
                مدیریت مالی
              </span>
            </span>
          </div>
          <button
            onClick={open ? () => setOpen(false) : add}
            className="grid h-10 w-10 place-items-center rounded-xl ring-1 ring-black/15 hover:bg-black/5 dark:ring-white/15"
          >
            <img
              src={
                open
                  ? "/images/icons/listdarkhast.svg"
                  : "/images/icons/afzodan.svg"
              }
              className="h-5 w-5 dark:invert"
            />
          </button>
        </div>}
        {limitState.blocked && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{PETTY_CASH_LIMIT_MESSAGE}</div>}
        {limitState.error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{limitState.error}</div>}
        {open && !limitState.blocked && (
          <section className="mb-5 rounded-2xl border border-black/10 bg-neutral-50/70 p-4 dark:border-white/10 dark:bg-white/[.03] md:p-5">
            {!embedded && <h2 className="mb-5 text-base font-bold">درخواست تنخواه جدید</h2>}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[minmax(210px,1fr)_minmax(310px,1.35fr)_minmax(220px,0.9fr)_minmax(24px,0.1fr)]">
              <Field label="پروژه" required>
                <select
                  value={form.projectId}
                  onChange={(e) => selectProject(e.target.value)}
                  className={input}
                >
                  <option value="">انتخاب کنید</option>
                  {projects.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.code} - {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="flex min-h-11 items-end pb-2 text-sm text-neutral-700 dark:text-neutral-200">باقی‌مانده نقدینگی پروژه: <span className="mr-1 font-medium tabular-nums">{fa(format3(projectLiquidity))} ریال</span></div>
              <div className="hidden xl:block" aria-hidden="true" />
              <div className="hidden xl:block" aria-hidden="true" />
              <Field label="ذینفع" required>
                <select value={form.beneficiaryUserId} onChange={(e) => selectBeneficiary(e.target.value)} className={input}>
                  <option value="">انتخاب کنید</option>
                  {beneficiaries.map((person) => <option value={person.id} key={person.id}>{name(person)}</option>)}
                </select>
              </Field>
              <div className="flex min-h-11 items-end pb-2 text-sm text-neutral-700 dark:text-neutral-200">مجموع تنخواه دریافت‌شدهٔ ذی‌نفع: <span className="mr-1 font-medium tabular-nums">{fa(format3(beneficiaryBalances.receivedAmount))} ریال</span></div>
              <div className="flex min-h-11 items-end pb-2 text-sm font-medium text-red-600 dark:text-red-400">مانده تنخواه تسویه‌نشدهٔ ذی‌نفع: <span className="mr-1 tabular-nums">{fa(format3(beneficiaryBalances.unsettledBalance))} ریال</span></div>
              <div className="hidden xl:block" aria-hidden="true" />
              <Field label="مبلغ تنخواه درخواستی" required>
                <div className="flex overflow-hidden rounded-xl border border-black/10 bg-white dark:border-white/15 dark:bg-white/5">
                  <input
                    inputMode="numeric"
                    value={fa(form.amount)}
                    onChange={(e) => money("amount", e.target.value)}
                    className="h-11 min-w-0 flex-1 bg-white px-3 outline-none dark:bg-white/5 dark:text-white"
                  />
                  <select
                    value={displayedCurrency}
                    onChange={(e) =>
                      { setCurrencyTouched(true); setForm((x) => ({ ...x, currency: e.target.value })); }
                    }
                    className="m-1 w-[62px] shrink-0 rounded-lg border border-black/10 bg-neutral-100 px-1 text-center text-xs font-semibold text-neutral-700 outline-none transition hover:bg-neutral-200 dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                  >
                    <option value={currencyTitle(preferredCurrency)} className="bg-white text-neutral-900">{currencyTitle(preferredCurrency)}</option>
                    {currencies.filter((currency) => normalizedCurrencyTitle(currencyTitle(currency)) !== normalizedCurrencyTitle(currencyTitle(preferredCurrency))).map((currency) => <option key={currency.id} value={currencyTitle(currency)} className="bg-white text-neutral-900">{currencyTitle(currency)}</option>)}
                  </select>
                </div>
              </Field>
              <Field label="بابت" required className="md:col-span-2 xl:col-span-3">
                <input value={form.purpose} onChange={(e) => setForm((x) => ({ ...x, purpose: e.target.value }))} className={input} placeholder="بابت تنخواه را وارد کنید" />
              </Field>
            </div>
            <div className="mt-5 flex flex-col gap-3 border-t border-black/10 pt-4 sm:flex-row sm:items-end sm:justify-end dark:border-white/10">
              <Field label="ارسال درخواست به" required className="w-full sm:w-[20rem]">
                <select
                  value={form.projectManagerId}
                  onChange={(e) =>
                    setForm((x) => ({ ...x, projectManagerId: e.target.value }))
                  }
                  className={input}
                >
                  <option value="">انتخاب کنید</option>
                  {(userIsFinance ? workflowRecipients.management : workflowRecipients.project_manager).map((u) => (
                    <option value={u.id} key={u.id}>
                      {name(u)}
                    </option>
                  ))}
                </select>
                </Field>
              <button
                disabled={busy}
                onClick={create}
                title="ثبت درخواست"
                aria-label="ثبت درخواست"
                className={confirmationButtonClass}
              >
                <img
                  src="/images/icons/check.svg"
                  alt=""
                  className={confirmationIconClass}
                />
              </button>
            </div>
          </section>
        )}
        {error && (
          <div className="mb-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}
        {!embedded && <section className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-neutral-200 dark:bg-white/10">
                <tr>
                  {[
                    "شماره درخواست",
                    "تاریخ درخواست",
                    "پروژه",
                    "مبلغ",
                    "ارز",
                    "وضعیت",
                    "اقدامات",
                  ].map((x) => (
                    <th className="px-3 py-2 text-center" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.length ? (
                  items.map((x) => (
                    <tr
                      className="border-t border-black/10 dark:border-white/10"
                      key={x.id}
                    >
                      <td className="p-3 text-center">{x.requestNumber}</td>
                      <td className="p-3 text-center">{fa(x.requestDate)}</td>
                      <td className="p-3 text-center">
                        {x.projectCode} - {x.projectName}
                      </td>
                      <td className="p-3 text-center">
                        {fa(format3(x.chargedAmount || x.requestedAmount))}
                      </td>
                      <td className="p-3 text-center">{x.currency}</td>
                      <td className="p-3 text-center">
                        {x.status === "charged"
                          ? "شارژ شد"
                          : x.stage === "finance"
                            ? "در انتظار مالی"
                            : "در انتظار مدیر پروژه"}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex justify-center gap-2"><button
                          onClick={() => {
                            setSelected({
                              ...x,
                              managerApprovedDate: today(),
                              chargedDate: today(),
                              chargedAmount: x.requestedAmount,
                              cashPaymentAmount: "",
                              cashPaymentCurrency: x.currency,
                              cashPaymentMethod: "واریز بانکی - فیش",
                              creditPaymentAmount: "",
                              creditPaymentCurrency: x.currency,
                              creditPaymentDescription: "",
                            });
                            setWorkflowChoice("approve");
                            setWorkflowNote("");
                          }}
                          className="grid h-10 w-10 place-items-center bg-transparent transition hover:opacity-70"
                          title={(x.canAct === true || Number(x.currentAssigneeUserId) === Number(user?.id)) && x.status === "pending" ? "اقدامات" : "نمایش درخواست"}
                          aria-label={(x.canAct === true || Number(x.currentAssigneeUserId) === Number(user?.id)) && x.status === "pending" ? "اقدامات" : "نمایش درخواست"}
                        >
                          <img src="/images/icons/list.svg" alt="" className="h-4 w-4 dark:invert" />
                        </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan="8"
                      className="p-10 text-center text-neutral-500"
                    >
                      هنوز درخواست تنخواهی ثبت نشده است.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>}
        {selected && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4">
            <div className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-2xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-neutral-900">
              <div className="sticky top-0 z-10 mb-5 flex items-center justify-between border-b border-black/10 bg-white px-5 py-4 dark:border-white/10 dark:bg-neutral-900">
                <span><b className="block">
                  {incoming ? "بررسی درخواست تنخواه" : "جزئیات درخواست تنخواه"}
                </b><small className="mt-1 block text-xs font-normal text-neutral-500">مشاهده وضعیت و اطلاعات درخواست</small></span>
                <div className="flex items-center gap-2">
                  {selected.canEdit && !editingRequest && <button type="button" onClick={startRequestEdit} className="rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold transition hover:bg-black/[.04] dark:border-white/15 dark:hover:bg-white/10">ویرایش درخواست</button>}
                  <button onClick={() => { setSelected(null); setEditingRequest(false); }} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black"><img src="/images/icons/bastan.svg" alt="بستن" className="h-4 w-4 invert dark:invert-0" /></button>
                </div>
              </div>
              {editingRequest && selected.canEdit && <section className="mx-4 mb-4 grid gap-3 rounded-2xl border border-black/10 bg-neutral-50 p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-white/10 dark:bg-white/[.04]">
                <Field label="تاریخ درخواست"><JalaliPopupDatePicker value={selected.requestDate || today()} onChange={(value) => updateSelected("requestDate", value)} buttonClassName={`${input} flex items-center justify-between`} /></Field>
                <Field label="پروژه"><select value={selected.projectId || ""} onChange={(event) => updateSelected("projectId", event.target.value)} className={input}>{projects.map((project) => <option key={project.id} value={project.id}>{project.code} - {project.name}</option>)}</select></Field>
                <Field label="ذینفع"><select value={selected.beneficiaryUserId || ""} onChange={(event) => updateSelected("beneficiaryUserId", event.target.value)} className={input}>{beneficiaries.map((person) => <option key={person.id} value={person.id}>{name(person)}</option>)}</select></Field>
                <Field label="مبلغ"><input inputMode="numeric" value={fa(selected.requestedAmount || "")} onChange={(event) => updateSelected("requestedAmount", toEnglishDigits(event.target.value).replace(/[^\d]/g, ""))} className={input} /></Field>
                <Field label="ارز"><select value={selected.currency || ""} onChange={(event) => updateSelected("currency", event.target.value)} className={input}>{currencies.map((currency) => <option key={currency.id || currencyTitle(currency)} value={currencyTitle(currency)}>{currencyTitle(currency)}</option>)}</select></Field>
                <Field label="بابت"><input value={selected.purpose || ""} onChange={(event) => updateSelected("purpose", event.target.value)} className={input} /></Field>
                <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-3"><button type="button" onClick={() => setEditingRequest(false)} className="rounded-xl border border-black/10 px-4 py-2 text-sm dark:border-white/15">انصراف</button><button type="button" disabled={busy} onClick={saveRequestEdit} className="rounded-xl bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">ذخیره</button></div>
              </section>}
              <div className="grid items-start gap-5 p-4 pt-0 md:grid-cols-[280px_minmax(0,1fr)] md:p-5 md:pt-0"><div className="order-last rounded-2xl border border-black/10 bg-neutral-50/60 p-2 shadow-sm dark:border-white/10 dark:bg-white/[.025]"><div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                <DetailCell label="درخواست‌کننده">{selected.requesterName || selected.requesterUsername}</DetailCell>
                <DetailCell label="ذینفع">{selected.beneficiaryName || selected.beneficiaryUsername}</DetailCell>
                <DetailCell label="پروژه">{selected.projectCode} - {selected.projectName}</DetailCell>
                <DetailCell label="شماره درخواست">{selected.requestNumber}</DetailCell>
                <DetailCell label={selected.stage === "finance" ? "تاریخ شارژ تنخواه" : "تاریخ تایید"}>{fa(selected.stage === "finance" ? selected.chargedDate || today() : selected.managerApprovedDate || today())}</DetailCell>
                <DetailCell label="تسویه‌های قدیمی در انتظار تأیید">{fa((String(selected.unsettledBalance).startsWith("-") ? "-" : "") + format3(selected.unsettledBalance))}</DetailCell>
                <DetailCell label="مبلغ تنخواه درخواستی">{fa(format3(selected.requestedAmount))} {selected.currency}</DetailCell>
                <DetailCell label="بابت">{selected.purpose}</DetailCell>
                <DetailCell label="مانده درخواست پس از تسویه‌های قدیمی">{fa((String(selected.unregisteredBalance).startsWith("-") ? "-" : "") + format3(selected.unregisteredBalance))}</DetailCell>
                {selected.stage !== "project_manager" && (
                  <DetailCell label="نقدینگی پروژه">{fa(format3(selected.projectLiquidity || 0))}</DetailCell>
                )}
                {incoming && selected.stage === "finance" && (
                  <section className="col-span-full overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/[.03]">
                    <div className="border-b border-black/10 px-4 py-3 text-sm font-bold dark:border-white/10">ثبت پرداخت نهایی</div>
                    <div className="space-y-4 p-4">
                      <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
                        <div className="mb-3 text-sm font-bold">پرداخت نقدی</div>
                        <div className="grid gap-3 md:grid-cols-3">
                          <Field label="مبلغ"><input inputMode="numeric" value={fa(selected.cashPaymentAmount || "")} onChange={(event) => updateSelected("cashPaymentAmount", format3(toEnglishDigits(event.target.value).replace(/[^\d]/g, "")))} className={input} placeholder="۰" /></Field>
                          <Field label="ارز"><select value={selected.cashPaymentCurrency || selected.currency} onChange={(event) => updateSelected("cashPaymentCurrency", event.target.value)} className={input}>{currencies.map((currency) => <option key={currency.id || currencyTitle(currency)} value={currencyTitle(currency)}>{currencyTitle(currency)}</option>)}</select></Field>
                          <Field label="روش پرداخت"><select value={selected.cashPaymentMethod || ""} onChange={(event) => updateSelected("cashPaymentMethod", event.target.value)} className={input}><option value="">انتخاب کنید</option><option value="واریز بانکی - فیش">واریز بانکی - فیش</option><option value="چک">چک</option><option value="نقد">نقد</option></select></Field>
                        </div>
                      </div>
                      <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
                        <div className="mb-3 text-sm font-bold">پرداخت اعتباری</div>
                        <div className="grid gap-3 md:grid-cols-2"><Field label="مبلغ"><input inputMode="numeric" value={fa(selected.creditPaymentAmount || "")} onChange={(event) => updateSelected("creditPaymentAmount", format3(toEnglishDigits(event.target.value).replace(/[^\d]/g, "")))} className={input} placeholder="۰" /></Field><Field label="ارز"><select value={selected.creditPaymentCurrency || selected.currency} onChange={(event) => updateSelected("creditPaymentCurrency", event.target.value)} className={input}>{currencies.map((currency) => <option key={currency.id || currencyTitle(currency)} value={currencyTitle(currency)}>{currencyTitle(currency)}</option>)}</select></Field></div>
                        <div className="mt-3"><Field label="شرح پرداخت"><textarea value={selected.creditPaymentDescription || ""} onChange={(event) => updateSelected("creditPaymentDescription", event.target.value)} className={`${input} min-h-24 resize-y py-2`} /></Field></div>
                      </div>
                      <div className="flex justify-end"><button type="button" disabled={busy || !hasFinalPaymentAmount} onClick={() => action("approve")} className="grid h-11 w-11 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black" title="ثبت نهایی پرداخت" aria-label="ثبت نهایی پرداخت"><img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" /></button></div>
                    </div>
                  </section>
                )}
                {incoming && selected.stage !== "finance" && <div className="col-span-full border-t border-black/10 p-3 dark:border-white/10"><TenkhahActionCards choice={workflowChoice} setChoice={setWorkflowChoice} note={workflowNote} setNote={setWorkflowNote} onSubmit={() => action(workflowChoice)} disabled={busy} /></div>}
              </div></div><div className="order-first self-start"><TenkhahWorkflow item={selected} /></div></div>
            </div>
          </div>
        )}
        {settlement && (
          <div className="fixed inset-0 z-[1001] flex items-center justify-center bg-black/40 p-4">
            <div className="max-h-[92vh] w-full max-w-[1280px] overflow-auto rounded-2xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-neutral-900">
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-black/10 bg-white px-5 py-4 dark:border-white/10 dark:bg-neutral-900"><div><b className="block text-base">تسویه تنخواه</b><span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">ثبت و ارسال اسناد هزینه</span></div><button onClick={() => setSettlement(null)} className="grid h-10 w-10 place-items-center rounded-xl bg-black text-white transition hover:bg-black/85 dark:bg-white dark:text-black" title="بستن"><img src="/images/icons/bastan.svg" alt="بستن" className="h-4 w-4 invert dark:invert-0" /></button></div>
              <div className="p-4 md:p-5"><div className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-black/10 bg-neutral-50 p-4 md:grid-cols-3 dark:border-white/10 dark:bg-white/[.04]"><Field label="تنخواه‌گیرنده"><div className={`${input} flex items-center bg-white dark:bg-white/5`}>{settlement.request.requesterName || settlement.request.requesterUsername}</div></Field><Field label="پروژه"><div className={`${input} flex items-center bg-white dark:bg-white/5`}>{settlement.request.projectCode} - {settlement.request.projectName}</div></Field><Field label="مبلغ تنخواه"><div className={`${input} flex items-center bg-white font-medium tabular-nums dark:bg-white/5`}>{fa(format3(settlement.request.chargedAmount || settlement.request.requestedAmount))} {settlement.request.currency}</div></Field></div>
              {settlement.status === "draft" ? <>
                <div className="rounded-2xl bg-neutral-100 p-4 dark:bg-white/10"><div className="grid grid-cols-1 gap-3 md:grid-cols-6"><Field label="تاریخ"><JalaliPopupDatePicker value={settlementForm.expenseDate} onChange={(v) => setSettlementForm(x => ({...x,expenseDate:v}))} buttonClassName={`${input} flex justify-between`} /></Field><Field label="شرح هزینه"><input value={settlementForm.description} onChange={e=>setSettlementForm(x=>({...x,description:e.target.value}))} className={input}/></Field><Field label="مبلغ"><input inputMode="numeric" value={fa(settlementForm.amount)} onChange={e=>setSettlementForm(x=>({...x,amount:format3(toEnglishDigits(e.target.value).replace(/[^\d]/g,""))}))} className={input}/></Field><Field label="کد بودجه"><select value={settlementForm.budgetCode} onChange={e=>setSettlementForm(x=>({...x,budgetCode:e.target.value}))} className={input}><option value="">انتخاب کنید</option>{budgetItems.map(b=><option key={b.id} value={b.budgetCode}>{b.budgetCode} - {b.budgetName}</option>)}</select></Field><Field label="فایل"><div className="flex gap-2"><label className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl border border-black/10 bg-white transition hover:bg-black/[.03] dark:border-white/15 dark:bg-white/5" title="بارگذاری فایل"><img src="/images/icons/Uplod.svg" alt="بارگذاری" className={`h-5 w-5 dark:invert ${busy ? "animate-pulse opacity-60" : ""}`} /><input type="file" className="hidden" accept="image/*,.pdf" onChange={e=>uploadSettlementFile(e.target.files?.[0])}/></label><button onClick={addSettlementEntry} className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white text-xl transition hover:bg-black/[.03] dark:border-white/15 dark:bg-white/5" title="افزودن">+</button></div></Field></div>{settlementForm.fileName && <p className="mt-2 text-xs">فایل انتخاب‌شده: {settlementForm.fileName}</p>}</div>
                <SettlementTable entries={settlementEntries} request={settlement.request} budgetItems={budgetItems} editingEntryId={editingEntryId} editForm={settlementForm} onEditChange={(key,value)=>setSettlementForm(x=>({...x,[key]:value}))} onEditSave={addSettlementEntry} onEditCancel={()=>{setEditingEntryId(null);setSettlementForm(x=>({...x,expenseDate:today(),description:"",budgetCode:"",amount:"",fileName:"",fileUrl:""}));}} onRemove={(id)=>setSettlementEntries(x=>x.filter(e=>e.id!==id))} onEdit={(entry)=>{setEditingEntryId(entry.id);setSettlementForm(x=>({...x,...entry}));}}/>
                <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-black/10 bg-neutral-50 p-4 sm:flex-row sm:items-end sm:justify-end dark:border-white/10 dark:bg-white/[.04]"><Field label="ارسال به" required className="w-full sm:max-w-xs"><select value={settlementForm.sendToUserId} onChange={e=>{setSettlementForm(x=>({...x,sendToUserId:e.target.value}));setSettlementErrors(x=>({...x,recipient:false}));}} className={`${input} ${settlementErrors.recipient ? "!border-red-500 !ring-1 !ring-red-500" : ""}`}><option value="">انتخاب کنید</option>{settlementRecipients.map(u=><option key={u.id} value={u.id}>{name(u)}</option>)}</select></Field><button disabled={busy || !settlementEntries.length || !settlementForm.sendToUserId} onClick={submitSettlement} title="ارسال برای بررسی" aria-label="ارسال برای بررسی" className="grid h-11 w-11 place-items-center rounded-xl bg-black text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black"><img src="/images/icons/check.svg" alt="" className="h-4 w-4 invert dark:invert-0" /></button></div>
              </> : <>{canEditSettlement && !editingEntryId && <SettlementEntryEditor form={settlementForm} setForm={setSettlementForm} budgetItems={budgetItems} busy={busy} onSave={addSettlementEntry} onCancel={()=>setSettlementForm(x=>({...x,expenseDate:today(),description:"",budgetCode:"",amount:"",fileName:"",fileUrl:""}))} onUpload={uploadSettlementFile}/>}<SettlementTable entries={settlementEntries} request={settlement.request} budgetItems={budgetItems} editingEntryId={editingEntryId} editForm={settlementForm} onEditChange={(key,value)=>setSettlementForm(x=>({...x,[key]:value}))} onEditSave={addSettlementEntry} onEditCancel={()=>{setEditingEntryId(null);setSettlementForm(x=>({...x,expenseDate:today(),description:"",budgetCode:"",amount:"",fileName:"",fileUrl:""}));}} onEdit={canEditSettlement ? (entry)=>{setEditingEntryId(entry.id);setSettlementForm(x=>({...x,...entry}));} : null}/><div className="mt-4 rounded-xl bg-neutral-100 p-4 dark:bg-white/10">وضعیت: {settlement.status === "completed" ? "تکمیل شده" : settlement.stage === "control_project" ? "در انتظار کنترل پروژه" : settlement.stage === "finance" ? "در انتظار مالی" : settlement.stage === "project_manager" ? "در انتظار مدیر پروژه" : "در انتظار اعلام تحویل فیزیکی اسناد"}</div>{Number(settlement.currentAssigneeUserId)===Number(user?.id) && settlement.status === "pending" && <div className="mt-4 flex items-end justify-end gap-3">{settlement.stage !== "project_manager" && settlement.stage !== "requester_delivery" && <select value={settlementForm.sendToUserId} onChange={e=>setSettlementForm(x=>({...x,sendToUserId:e.target.value}))} className={`${input} max-w-xs`}><option value="">انتخاب کنید</option>{settlementRecipients.map(u=><option key={u.id} value={u.id}>{name(u)}</option>)}</select>}<button disabled={busy || ((settlement.stage === "control_project" || settlement.stage === "finance") && !settlementForm.sendToUserId)} onClick={advanceSettlement} className="rounded-xl bg-black px-5 py-2 text-white dark:bg-white dark:text-black">{settlement.stage === "requester_delivery" ? "اسناد ارسال شد" : "تأیید و ارسال"}</button></div>}</>}
              </div></div>
          </div>
        )}
      </Card>
    </div>
    </RequestErrorsContext.Provider></SettlementErrorsContext.Provider>
  );
}
