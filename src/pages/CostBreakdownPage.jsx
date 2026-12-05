import { confirmationButtonClass, confirmationIconClass } from "../components/ui/confirmationButtonStyle.js";
// ساختار شکست هزینه ها
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import Card from "../components/ui/Card.jsx";
import RowActionIconBtn from "../components/ui/RowActionIconBtn.jsx";
import { api } from "../utils/api.js";
import { useFeatureAccess } from "../hooks/useFeatureAccess.js";

const PAGE_ICON = "/images/icons/sakhtar-shekast.svg";

const tableWrapCls =
  "rounded-2xl border border-black/10 overflow-hidden bg-white text-black " +
  "dark:bg-neutral-900 dark:text-neutral-100 dark:border-neutral-800";

const theadRowCls =
  "bg-[#184a6b] text-white border-b border-[#184a6b]";

const tbodyCls =
  "[&_td]:text-black dark:[&_td]:text-neutral-100 " +
  "[&_tr:nth-child(odd)]:bg-white [&_tr:nth-child(even)]:bg-neutral-50 " +
  "dark:[&_tr:nth-child(odd)]:bg-neutral-900 dark:[&_tr:nth-child(even)]:bg-neutral-800/50";

const rowDividerCls = "border-b border-neutral-300 dark:border-neutral-700";

const toEnDigits = (value = "") =>
  String(value)
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

const toFaDigits = (value = "") =>
  String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const parseMoney = (value) => {
  const normalized = toEnDigits(value).replace(/[^\d]/g, "");
  if (!normalized) return "0";
  return String(BigInt(normalized));
};

const formatMoney = (value) => {
  const raw = parseMoney(value);
  return raw.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

const normalizeItem = (item) => ({
  id: item?.id,
  projectId: item?.projectId ?? item?.project_id,
  budgetCode: String(item?.budgetCode ?? item?.budget_code ?? "").trim(),
  budgetName: String(item?.budgetName ?? item?.budget_name ?? "").trim(),
  baseBudget: parseMoney(item?.baseBudget ?? item?.base_budget ?? 0),
});

const normalizeCode = (value = "") => {
  const raw = toEnDigits(value).trim().toUpperCase();
  return raw
    .replace(/[^\d.-]/g, "-")
    .replace(/[.-]+/g, "-")
    .replace(/^-/, "")
    .replace(/-$/, "");
};

const isTopProjectCode = (code) => /^\d{3}$/.test(toEnDigits(String(code || "")).trim());

const displayCode = (value = "") => normalizeCode(value);

const cleanBudgetCodeInput = (value = "") =>
  toEnDigits(value)
    .toUpperCase()
    .replace(/[^0-9A-Z.-]/g, "");

// Budget codes are hierarchical (for example: 10-4).  A lexical sort puts
// "10" before "2", so compare each code segment numerically when possible.
const compareBudgetCodes = (left = "", right = "") => {
  const leftParts = normalizeCode(left).split("-").filter(Boolean);
  const rightParts = normalizeCode(right).split("-").filter(Boolean);
  const length = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < length; index += 1) {
    const a = leftParts[index];
    const b = rightParts[index];
    if (a === undefined) return -1;
    if (b === undefined) return 1;

    const aIsNumber = /^\d+$/.test(a);
    const bIsNumber = /^\d+$/.test(b);
    if (aIsNumber && bIsNumber) {
      const comparison = BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
      if (comparison) return comparison;
      continue;
    }

    const comparison = a.localeCompare(b, "fa", { numeric: true, sensitivity: "base" });
    if (comparison) return comparison;
  }

  return 0;
};

export default function CostBreakdownPage() {
  const { can } = useFeatureAccess("ساختار شکست هزینه‌ها");
  const canModify = can("افزودن");
  const canDelete = can("حذف");
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [currencyLabels, setCurrencyLabels] = useState([]);

  const [budgetCode, setBudgetCode] = useState("");
  const [budgetName, setBudgetName] = useState("");

  const [rows, setRows] = useState([]);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [template, setTemplate] = useState(null);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [expandedCodes, setExpandedCodes] = useState(() => new Set());
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const tableMenuRef = useRef(null);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(0);

  const [editIds, setEditIds] = useState(() => new Set());
  const [editDrafts, setEditDrafts] = useState({});
  const showRowActions = rows.some((row) => row.draft) || editIds.size > 0;

  const sortedProjects = useMemo(
    () =>
      (projects || [])
        .slice()
        .sort((a, b) =>
          String(a?.code || "").localeCompare(String(b?.code || ""), "fa", {
            numeric: true,
            sensitivity: "base",
          })
        ),
    [projects]
  );

  const selectedProjectCode = useMemo(() => {
    if (!projectId) return "";
    const project = (projects || []).find((p) => String(p.id) === String(projectId));
    return normalizeCode(project?.code || "");
  }, [projectId, projects]);

  useEffect(() => {
    let active = true;
    setCurrencyLabels([]);
    if (!projectId) return () => { active = false; };
    Promise.all([
      api(`/contracts?projectId=${encodeURIComponent(projectId)}&documentType=main`),
      api("/base/currencies/types"),
    ]).then(([contracts, currencies]) => {
      if (!active) return;
      const mainContracts = (Array.isArray(contracts?.items) ? contracts.items : [])
        .filter((item) => String(item.projectId ?? item.project_id) === String(projectId) && (item.documentType ?? item.document_type) === "main" && !(item.parentContractId ?? item.parent_contract_id))
        .sort((a, b) => String(a.calendar?.startDate || "9999").localeCompare(String(b.calendar?.startDate || "9999"), "en", { numeric: true }));
      const currencyById = new Map((Array.isArray(currencies?.items) ? currencies.items : []).map((currency) => [String(currency.id), String(currency.title ?? currency.label ?? "").trim()]));
      const amounts = mainContracts[0]?.financial?.contractAmounts;
      const labels = (Array.isArray(amounts) ? amounts : []).map((amount) => String(amount.currencyLabel ?? amount.currency_label ?? "").trim() || currencyById.get(String(amount.currencyId ?? amount.currency_id ?? "")) || "").filter(Boolean);
      setCurrencyLabels([...new Set(labels)]);
    }).catch(() => { if (active) setCurrencyLabels([]); });
    return () => { active = false; };
  }, [projectId]);

  const currencyLabel = currencyLabels.length === 1 ? currencyLabels[0] : "";

  const projectBudgetCode = useCallback(
    (value = "") => {
      const code = normalizeCode(value);
      if (!code || !selectedProjectCode) return code;
      if (code === selectedProjectCode || code.startsWith(`${selectedProjectCode}-`)) return code;
      return `${selectedProjectCode}-${code}`;
    },
    [selectedProjectCode]
  );

  const tableRows = useMemo(() => {
    return rows
      .slice()
      .sort((a, b) => compareBudgetCodes(projectBudgetCode(a.budgetCode), projectBudgetCode(b.budgetCode)))
      .map((row, idx) => ({
      kind: "saved",
      key: `saved:${row.id}`,
      row,
      label: String(idx + 1),
      }));
  }, [projectBudgetCode, rows]);

  const childRowsByParentCode = useMemo(() => {
    const codes = new Set(tableRows.map((item) => projectBudgetCode(item.row?.budgetCode)));
    const map = new Map();
    for (const item of tableRows) {
      const code = projectBudgetCode(item.row?.budgetCode);
      const parts = code.split("-").filter(Boolean);
      let parentCode = "";
      for (let i = parts.length - 1; i > 0; i -= 1) {
        const candidate = parts.slice(0, i).join("-");
        if (codes.has(candidate)) {
          parentCode = candidate;
          break;
        }
      }
      if (!parentCode) continue;
      const list = map.get(parentCode) || [];
      list.push(item);
      map.set(parentCode, list);
    }
    return map;
  }, [projectBudgetCode, tableRows]);

  const budgetTotalsByCode = useMemo(() => {
    const totals = new Map();
    const calculate = (item) => {
      const code = projectBudgetCode(item.row?.budgetCode);
      if (totals.has(code)) return totals.get(code);
      const children = childRowsByParentCode.get(code) || [];
      const amount = children.length
        ? children.reduce((sum, child) => sum + calculate(child), 0n)
        : BigInt(parseMoney(editDrafts[item.row.id]?.baseBudget ?? item.row.baseBudget));
      totals.set(code, amount);
      return amount;
    };
    tableRows.forEach(calculate);
    return totals;
  }, [childRowsByParentCode, editDrafts, projectBudgetCode, tableRows]);

  const expandableCodes = useMemo(() => Array.from(childRowsByParentCode.keys()), [childRowsByParentCode]);
  const allRowsExpanded = expandableCodes.length > 0 && expandableCodes.every((code) => expandedCodes.has(code));

  const displayRows = useMemo(() => {
    const childKeys = new Set();
    childRowsByParentCode.forEach((children) => {
      children.forEach((child) => childKeys.add(child.key));
    });

    const result = [];
    const used = new Set();

    const pushRow = (item, depth = 0) => {
      if (!item || used.has(item.key)) return;
      used.add(item.key);
      const code = projectBudgetCode(item.row?.budgetCode);
      const children = childRowsByParentCode.get(code) || [];
      result.push({ ...item, depth, hasChildren: children.length > 0 });
      if (expandedCodes.has(code)) {
        children.forEach((child) => pushRow(child, depth + 1));
      }
    };

    tableRows.forEach((item) => {
      if (!childKeys.has(item.key)) pushRow(item, 0);
    });

    return result;
  }, [childRowsByParentCode, expandedCodes, projectBudgetCode, tableRows]);

  const totalRows = displayRows.length;
  const safeRowsPerPage = Number(rowsPerPage) || 10;
  const totalPages = Math.max(1, Math.ceil(totalRows / safeRowsPerPage));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * safeRowsPerPage;
  const endIdx = Math.min(totalRows, startIdx + safeRowsPerPage);
  const visibleIds = displayRows.map((item) => item.key);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id)) && !allVisibleSelected;

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleRowSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExpandedCode = (code) => {
    setExpandedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleAllRowsExpanded = () => {
    setExpandedCodes((prev) =>
      expandableCodes.length > 0 && expandableCodes.every((code) => prev.has(code))
        ? new Set()
        : new Set(expandableCodes)
    );
  };

  const handleBudgetCodeChange = (value) => {
    setBudgetCode(cleanBudgetCodeInput(value));
  };

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      // Same source as ProjectsPage; this page only keeps active, top-level projects.
      const res = await api("/projects");
      const raw = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      const clean = raw
        .filter((p) => p && typeof p === "object")
        .map((p) => ({
          id: String(p.id),
          code: toEnDigits(String(p.code ?? "")).trim(),
          name: String(p.name ?? "").trim(),
          isActive: Boolean(p.isActive ?? true),
        }))
        .filter((p) => p.id && p.code && p.isActive)
        .filter((p) => isTopProjectCode(p.code));

      setProjects(clean);
    } catch {
      setProjects([]);
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  const loadRows = useCallback(async (nextProjectId = projectId) => {
    if (!nextProjectId) {
      setRows([]);
      return;
    }

    setLoading(true);
    setErr("");
    try {
      const res = await api(`/cost-breakdown?project_id=${encodeURIComponent(nextProjectId)}`);
      const items = Array.isArray(res?.items) ? res.items : [];
      setRows(items.map(normalizeItem).sort((a, b) =>
        compareBudgetCodes(projectBudgetCode(a.budgetCode), projectBudgetCode(b.budgetCode))
      ));
    } catch (ex) {
      setRows([]);
      setErr(ex.message || "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (!projectId) {
      setRows([]);
      setSelectedIds(new Set());
      setExpandedCodes(new Set());
      return;
    }
    clearDraft();
    setSelectedIds(new Set());
    setExpandedCodes(new Set());
    loadRows(projectId);
  }, [projectId, loadRows]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = new Set(tableRows.map((item) => item.key));
      const next = new Set();
      prev.forEach((id) => {
        if (valid.has(id)) next.add(id);
      });
      return next;
    });
  }, [tableRows]);

  useEffect(() => {
    if (!projectId) return;
    const exists = (projects || []).some((p) => String(p.id) === String(projectId));
    if (!exists) setProjectId("");
  }, [projectId, projects]);

  useEffect(() => {
    if (!tableMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!tableMenuRef.current?.contains(event.target)) setTableMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setTableMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [tableMenuOpen]);

  const clearDraft = () => {
    setBudgetCode("");
    setBudgetName("");
    setErr("");
  };

  const addRow = async () => {
    const code = projectBudgetCode(budgetCode);
    const name = String(budgetName || "").trim();

    setErr("");
    if (!projectId) {
      setErr("مرکز/پروژه را انتخاب کنید.");
      return;
    }
    if (!code || !name) {
      setErr("کد بودجه معتبر وارد کنید تا نام بودجه به‌صورت خودکار پر شود.");
      return;
    }

    const existsSaved = rows.some((row) => projectBudgetCode((editDrafts[row.id] || row).budgetCode) === code);
    if (existsSaved) {
      setErr("این کد بودجه قبلاً در جدول وجود دارد.");
      return false;
    }

    const id = `draft-${crypto.randomUUID()}`;
    const row = { id, budgetCode: code, budgetName: name, baseBudget: "0", draft: true };
    setRows((current) => [...current, row]);
    setEditDrafts((current) => ({ ...current, [id]: draftForRow(row) }));
    clearDraft();
    return true;
  };

  const openTemplates = async () => {
    if (!projectId) { setErr("ابتدا پروژه را انتخاب کنید."); return; }
    setTemplateOpen(true); setTemplateLoading(true); setErr("");
    try {
      const list = await api("/base/sample-cost-structure?list=1");
      setTemplate(await Promise.all((list.templates || []).map((item) => api(item.id === "execution" ? "/base/sample-cost-structure?type=execution" : `/base/sample-cost-structure?templateId=${item.id}`))));
    }
    catch { setTemplate(null); setErr("دریافت قالب انجام نشد."); }
    finally { setTemplateLoading(false); }
  };

  const importTemplate = (selectedTemplate) => {
    const existing = new Set(rows.map((row) => projectBudgetCode((editDrafts[row.id] || row).budgetCode)));
    const items = (selectedTemplate?.rows || []).map((row) => ({ ...row, budgetCode: `${selectedProjectCode}-${normalizeCode(row.budgetCode).split("-").slice(1).join("-")}` }));
    if (!items.length) { setErr("قالب ردیفی برای وارد کردن ندارد."); return; }
    if (items.some((row) => existing.has(row.budgetCode))) { setErr("برخی کدهای قالب در جدول وجود دارند. برای جلوگیری از ثبت تکراری، قالب وارد نشد."); setTemplateOpen(false); return; }
    const drafts = items.map((row) => ({ ...row, id: `draft-${crypto.randomUUID()}`, draft: true }));
    setRows((current) => [...current, ...drafts]);
    setEditDrafts((current) => ({ ...current, ...Object.fromEntries(drafts.map((row) => [row.id, draftForRow(row)])) }));
    setExpandedCodes(new Set(drafts.map((row) => row.budgetCode)));
    setTemplateOpen(false);
  };

  const saveDraftRows = async () => {
    const drafts = rows.filter((row) => row.draft).map((row) => ({ ...row, ...editDrafts[row.id] }));
    const payload = drafts.map((row) => ({ budgetCode: projectBudgetCode(row.budgetCode), budgetName: String(row.budgetName || "").trim(), baseBudget: parseMoney(row.baseBudget) }));
    const savedCodes = new Set(rows.filter((row) => !row.draft).map((row) => projectBudgetCode(row.budgetCode)));
    if (payload.some((row) => !/^\d+(?:-\d+)+$/.test(row.budgetCode) || !row.budgetName || savedCodes.has(row.budgetCode)) || new Set(payload.map((row) => row.budgetCode)).size !== payload.length) { setErr("کد و نام همه ردیف‌ها را وارد کنید و کدهای تکراری را اصلاح کنید."); return; }
    setSaving(true); setErr("");
    try {
      await api("/cost-breakdown/batch", { method: "POST", body: JSON.stringify({ projectId: Number(projectId), rows: payload }) });
      setEditDrafts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !id.startsWith("draft-")))); await loadRows(projectId);
    } catch (ex) { setErr(ex.message === "duplicate_budget_code" ? "یکی از کدها قبلاً برای این پروژه ثبت شده است؛ اطلاعات را بازخوانی کنید." : "ثبت ردیف‌ها انجام نشد. دوباره تلاش کنید."); }
    finally { setSaving(false); }
  };

  const canAddDraft = Boolean(canModify && projectId && !saving && projectBudgetCode(budgetCode) && String(budgetName || "").trim());

  const handleDraftKeyDown = async (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      clearDraft();
      event.currentTarget.blur();
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (canAddDraft) {
      const saved = await addRow();
      if (saved) event.currentTarget.blur();
    }
  };

  const upsertSavedRow = (item) => {
    const normalized = normalizeItem(item);
    if (!normalized.id) return;
    setRows((prev) => {
      const exists = prev.some((row) => String(row.id) === String(normalized.id));
      const nextRows = exists
        ? prev.map((row) => (String(row.id) === String(normalized.id) ? normalized : row))
        : [...prev, normalized];
      return nextRows.sort((a, b) =>
        compareBudgetCodes(projectBudgetCode(a.budgetCode), projectBudgetCode(b.budgetCode))
      );
    });
  };

  const draftForRow = (row) => ({
    budgetCode: projectBudgetCode(row.budgetCode),
    budgetName: row.budgetName,
    baseBudget: row.baseBudget,
  });

  const beginEdit = (row) => {
    setEditIds((prev) => new Set([...prev, String(row.id)]));
    setEditDrafts((prev) => ({ ...prev, [row.id]: prev[row.id] || draftForRow(row) }));
    setErr("");
  };

  const cancelEdit = (id) => {
    if (id === undefined) {
      setEditIds(new Set());
      setEditDrafts({});
      return;
    }
    setEditIds((prev) => {
      const next = new Set(prev);
      next.delete(String(id));
      return next;
    });
    setEditDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const saveEdit = async (id) => {
    const row = rows.find((item) => String(item.id) === String(id));
    const draft = editDrafts[id];
    if (!row || !draft) return;

    const code = projectBudgetCode(draft.budgetCode);
    const name = String(draft.budgetName || "").trim();
    if (!code || !name) {
      setErr("کد بودجه و نام بودجه را وارد کنید.");
      return;
    }

    setSaving(true);
    setErr("");
    try {
      const res = await api("/cost-breakdown", {
        method: "PATCH",
        body: JSON.stringify({
          id: Number(id),
          project_id: Number(projectId),
          budget_code: code,
          budget_name: name,
          base_budget: parseMoney(draft.baseBudget),
        }),
      });
      if (res?.item) upsertSavedRow(res.item);
      cancelEdit(id);
    } catch (ex) {
      setErr(ex.message === "duplicate_budget_code" ? "این کد بودجه برای پروژه انتخاب‌شده قبلاً ثبت شده است." : ex.message || "خطا در ویرایش");
    } finally {
      setSaving(false);
    }
  };

  const handleEditKeyDown = async (event, id) => {
    if (String(id).startsWith("draft-")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit(id);
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    await saveEdit(id);
  };

  const selectedRows = useMemo(
    () => tableRows.filter((item) => selectedIds.has(item.key)).map((item) => item.row),
    [selectedIds, tableRows]
  );

  const editSelectedRows = () => {
    if (!selectedRows.length) return;
    if (selectedRows.some((row) => row.draft)) { setErr("ردیف‌های جدید در حالت ویرایش هستند."); setTableMenuOpen(false); return; }
    setEditIds(new Set(selectedRows.map((row) => String(row.id))));
    setEditDrafts((prev) => Object.fromEntries(selectedRows.map((row) => [row.id, prev[row.id] || draftForRow(row)])));
    setTableMenuOpen(false);
  };

  const deleteSelectedRows = async () => {
    if (!selectedRows.length) return;
    if (rows.some((row) => row.draft) && selectedRows.some((row) => !row.draft)) { setErr("برای حذف ردیف ثبت‌شده ابتدا ردیف‌های جدید را ثبت یا حذف کنید."); return; }
    const message = selectedRows.length === 1 ? "حذف این ردیف؟" : `حذف ${toFaDigits(selectedRows.length)} ردیف انتخاب‌شده؟`;
    if (!window.confirm(message)) return;

    setSaving(true);
    setErr("");
    try {
      await Promise.all(selectedRows.filter((row) => !row.draft).map((row) => api(`/cost-breakdown?id=${encodeURIComponent(row.id)}`, { method: "DELETE" })));
      if (selectedRows.some((row) => !row.draft)) await loadRows(projectId);
      else setRows((current) => current.filter((row) => !selectedRows.some((selected) => selected.id === row.id)));
      setSelectedIds(new Set());
      setTableMenuOpen(false);
    } catch (ex) {
      setErr(ex.message || "خطا در حذف موارد انتخاب‌شده");
    } finally {
      setSaving(false);
    }
  };

  const exportExcel = async () => {
    if (!rows.length) {
      setErr("برای دریافت خروجی، ابتدا حداقل یک ردیف ثبت کنید.");
      return;
    }

    const exceljsMod = await import("exceljs");
    const ExcelJS = exceljsMod.default || exceljsMod;
    const project = projects.find((item) => String(item.id) === String(projectId));
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "سامانه مدیریت پروژه";
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet("ساختار هزینه", {
      views: [{ rightToLeft: true, showGridLines: false }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      properties: { tabColor: { argb: "1F4E78" } },
    });
    worksheet.columns = [{ width: 12 }, { width: 24 }, { width: 54 }, { width: 22 }];
    worksheet.mergeCells("A1:D1");
    worksheet.getCell("A1").value = "گزارش ساختار شکست هزینه‌ها";
    worksheet.getCell("A2").value = "پروژه:";
    worksheet.mergeCells("B2:D2");
    worksheet.getCell("B2").value = project ? `${project.code}${project.name ? ` - ${project.name}` : ""}` : "—";
    worksheet.getRow(1).height = 32;
    worksheet.getRow(2).height = 24;
    worksheet.getRow(4).values = ["ردیف", "کد بودجه", "نام بودجه", currencyLabel ? `بودجه مبنا (${currencyLabel})` : "بودجه مبنا"];
    worksheet.getRow(4).height = 26;
    const border = { style: "thin", color: { argb: "D6E1EA" } };
    worksheet.getCell("A1").font = { name: "Vazirmatn", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "1F4E78" } };
    worksheet.getCell("A1").alignment = { horizontal: "right", vertical: "middle", readingOrder: "rtl" };
    ["A2", "B2"].forEach((address) => {
      const cell = worksheet.getCell(address);
      cell.font = { name: "Vazirmatn", bold: true, color: { argb: "1F2937" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "EAF2F8" } };
      cell.alignment = { horizontal: "right", vertical: "middle", readingOrder: "rtl" };
    });
    worksheet.getRow(4).eachCell((cell) => {
      cell.font = { name: "Vazirmatn", bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "3B82B6" } };
      cell.alignment = { horizontal: "right", vertical: "middle", readingOrder: "rtl" };
      cell.border = { top: border, left: border, bottom: border, right: border };
    });
    rows.forEach((row, index) => {
      const code = projectBudgetCode(row.budgetCode);
      const excelRow = worksheet.addRow([index + 1, code, row.budgetName || "—", Number(budgetTotalsByCode.get(code) ?? 0n)]);
      excelRow.height = 22;
      excelRow.eachCell((cell, column) => {
        cell.font = { name: "Vazirmatn", size: 11, color: { argb: "1F2937" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index % 2 ? "F8FBFD" : "EAF2F8" } };
        cell.alignment = { horizontal: column === 3 ? "right" : "center", vertical: "middle", readingOrder: "rtl" };
        cell.border = { top: border, left: border, bottom: border, right: border };
      });
      excelRow.getCell(4).numFmt = "#,##0";
    });
    worksheet.autoFilter = { from: "A4", to: `D${rows.length + 4}` };
    worksheet.views = [{ rightToLeft: true, showGridLines: false, state: "frozen", ySplit: 4 }];
    const buffer = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(
      new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `cost-breakdown-${project?.code || "project"}.xlsx`;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Safari needs the object URL to remain available briefly after the click.
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  const inputCls =
    "h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-right text-neutral-900 outline-none placeholder:text-neutral-400 " +
    "focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-500";

  const moneyInputCls =
    "h-10 w-full max-w-[230px] rounded-xl border border-neutral-300 bg-white px-3 text-right text-neutral-900 outline-none ltr " +
    "dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100";

  const PagerBtn = ({ direction, disabled, onClick }) => (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-9 w-9 grid place-items-center rounded-lg bg-transparent hover:bg-black/5 active:bg-black/10 disabled:opacity-40 disabled:cursor-not-allowed dark:hover:bg-white/10 dark:active:bg-white/15"
      aria-label={direction === "prev" ? "صفحه قبل" : "صفحه بعد"}
      title={direction === "prev" ? "صفحه قبل" : "صفحه بعد"}
    >
      {direction === "prev" ? (
        <svg className="w-5 h-5 text-black/70 dark:text-neutral-200" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M10.7 6.3a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 1 1-1.4-1.4L15.29 12 10.7 7.7a1 1 0 0 1 0-1.4z" />
        </svg>
      ) : (
        <svg className="w-5 h-5 text-black/70 dark:text-neutral-200" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M13.3 17.7a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1 0-1.4l5-5a1 1 0 1 1 1.4 1.4L8.71 12l4.59 4.3a1 1 0 0 1 0 1.4z" />
        </svg>
      )}
    </button>
  );

  return (
    <Card className="rounded-2xl border bg-white text-neutral-900 border-neutral-200 dark:bg-neutral-900 dark:text-neutral-100 dark:border-neutral-800">
      <div className="p-3 md:p-4">
        <div className="mb-4 flex min-w-0 items-center gap-3 border-b border-black/[0.07] pb-3 dark:border-white/10 sm:mb-5 sm:pb-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.06]">
            <span aria-hidden="true" className="h-6 w-6 bg-[#184a6b] dark:bg-[#8fc4e3]" style={{ WebkitMask: `url(${PAGE_ICON}) center / contain no-repeat`, mask: `url(${PAGE_ICON}) center / contain no-repeat` }} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold text-[#184a6b] dark:text-[#8fc4e3] md:text-lg">ساختار شکست هزینه ها</span>
            <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">مدیریت پروژه</span>
          </span>
          <button type="button" onClick={openTemplates} disabled={!canModify || !projectId || loading || saving} className="mr-auto h-10 rounded-xl border border-neutral-200 px-4 text-sm font-bold transition hover:bg-neutral-50 disabled:opacity-45 dark:border-white/15 dark:hover:bg-white/10">فراخوانی از ساختار نمونه قالب</button>
          <button
            type="button"
            onClick={exportExcel}
            disabled={!rows.length}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 shadow-sm transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
            title="خروجی اکسل"
          >
            <img src="/images/icons8-excel-50.png" alt="" className="h-5 w-5" />
          </button>
        </div>

      <div className="rounded-2xl border border-black/10 bg-white dark:bg-neutral-900 dark:border-neutral-800">
        <div className="px-[15px] py-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(220px,1.15fr)_minmax(130px,0.65fr)_minmax(260px,1.45fr)] md:items-end">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-sm text-neutral-700 dark:text-neutral-300">پروژه</span>
              <select
                value={projectId}
                disabled={saving}
                onChange={(e) => {
                  if (rows.some((row) => row.draft) && !window.confirm("ردیف‌های ثبت‌نشده حذف می‌شوند. پروژه تغییر کند؟")) return;
                  setProjectId(e.target.value);
                  cancelEdit();
                  clearDraft();
                  setErr("");
                }}
                className={inputCls}
              >
                <option value="">{projectsLoading ? "در حال دریافت..." : "انتخاب کنید"}</option>
                {sortedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code}
                    {p.name ? ` - ${p.name}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-sm text-neutral-700 dark:text-neutral-300">کد بودجه</span>
              <input
                value={budgetCode}
                onChange={(e) => handleBudgetCodeChange(e.target.value)}
                onKeyDown={handleDraftKeyDown}
                disabled={!projectId}
                className={inputCls + " ltr text-left font-sans tabular-nums"}
                spellCheck={false}
              />
            </label>

            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-sm text-neutral-700 dark:text-neutral-300">نام بودجه</span>
              <span className="flex min-w-0 items-center gap-2">
                <input
                  value={budgetName}
                  onChange={(e) => setBudgetName(e.target.value)}
                  onKeyDown={handleDraftKeyDown}
                  className={inputCls}
                  placeholder="نام بودجه"
                />
                <button
                  type="button"
                  onClick={addRow}
                  disabled={!canAddDraft}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#f48120] bg-[#f48120] text-white transition hover:bg-[#d97018] disabled:opacity-50"
                  aria-label="افزودن به جدول"
                  title="افزودن به جدول"
                >
                  <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />
                </button>
              </span>
            </label>
          </div>
        </div>

        <div className="relative px-[15px] pb-4">
          <div ref={tableMenuRef} className="absolute left-5 top-1.5 z-40">
            <button type="button" onClick={() => setTableMenuOpen((open) => !open)} className="grid h-8 w-8 place-items-center rounded-lg transition hover:bg-black/[0.08] dark:hover:bg-white/10" title="عملیات انتخاب‌شده" aria-label="عملیات انتخاب‌شده" aria-expanded={tableMenuOpen}>
              <img src="/images/icons/menu-table.svg" alt="" className="h-4 w-3 invert" />
            </button>
            {tableMenuOpen && <div className="absolute left-0 top-full mt-2 w-60 rounded-2xl border border-black/10 bg-white p-1.5 text-right text-neutral-900 shadow-[0_18px_45px_rgba(0,0,0,0.18)] dark:border-white/10 dark:bg-neutral-900 dark:text-neutral-100">
              <div className="px-2.5 pb-2 pt-1.5 text-xs text-neutral-500 dark:text-neutral-400">{selectedRows.length ? `${toFaDigits(selectedRows.length)} مورد انتخاب شده` : "ابتدا موارد موردنظر را انتخاب کنید"}</div>
              <button type="button" disabled={!canModify || !selectedRows.length || saving} onClick={editSelectedRows} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-white/10"><img src="/images/icons/pencil.svg" alt="" className="h-4 w-4 dark:invert" /><span className="text-sm font-semibold">ویرایش</span></button>
              <button type="button" disabled={!canDelete || !selectedRows.length || saving} onClick={deleteSelectedRows} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-right text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:text-red-300 dark:hover:bg-red-500/10"><img src="/images/icons/hazf.svg" alt="" className="h-4 w-4" /><span className="text-sm font-semibold">حذف</span></button>
            </div>}
          </div>
          <div className={tableWrapCls}>
            <div className="overflow-x-auto">
              <table
                dir="rtl"
                className="w-full min-w-[760px] table-fixed text-sm [&_th]:text-right [&_td]:text-right [&_th]:py-2 [&_td]:py-1.5"
              >
                <colgroup>
                  <col style={{ width: 48 }} />
                  <col style={{ width: 192 }} />
                  <col />
                  <col style={{ width: 210 }} />
                  {showRowActions && <col style={{ width: 96 }} />}
                </colgroup>
                <thead>
                  <tr className={theadRowCls}>
                    <th className="!text-center !text-[14px] md:!text-[15px] !font-semibold">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-black dark:accent-neutral-200"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someVisibleSelected;
                        }}
                        onChange={toggleSelectAllVisible}
                        aria-label="انتخاب همه"
                        title="انتخاب همه"
                      />
                    </th>
                    <th className="px-3 !text-[14px] md:!text-[15px] !font-semibold">
                      <span className="flex items-center gap-1.5">
                        <button type="button" onClick={toggleAllRowsExpanded} disabled={!expandableCodes.length} className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/40 text-base font-semibold leading-none text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40" aria-label={allRowsExpanded ? "بستن همه زیرمجموعه‌ها" : "باز کردن همه زیرمجموعه‌ها"} title={allRowsExpanded ? "بستن همه زیرمجموعه‌ها" : "باز کردن همه زیرمجموعه‌ها"}>
                          {allRowsExpanded ? "−" : "+"}
                        </button>
                        کد بودجه
                      </span>
                    </th>
                    <th className="px-3 !text-[14px] md:!text-[15px] !font-semibold">نام بودجه</th>
                    <th className="px-3 !text-[14px] md:!text-[15px] !font-semibold">بودجه مبنا</th>
                    {showRowActions && <th aria-label="دکمه‌های ردیف" />}
                  </tr>
                </thead>

                <tbody className={tbodyCls}>
                  {!projectId ? (
                    <tr>
                      <td colSpan={showRowActions ? 5 : 4} className="py-6 text-black/60 dark:text-neutral-400">
                        پروژه را انتخاب کنید.
                      </td>
                    </tr>
                  ) : loading ? (
                    <tr>
                      <td colSpan={showRowActions ? 5 : 4} className="py-6 text-black/60 dark:text-neutral-400">
                        در حال بارگذاری...
                      </td>
                    </tr>
                  ) : tableRows.length === 0 ? (
                    <tr>
                      <td colSpan={showRowActions ? 5 : 4} className="py-6 text-black/60 dark:text-neutral-400">
                        موردی ثبت نشده.
                      </td>
                    </tr>
                  ) : (
                    displayRows.map((item, pageIdx) => {
                      const row = item.row;
                      const isEditing = row.draft || editIds.has(String(row.id));
                      const editDraft = editDrafts[row.id] || draftForRow(row);
                      const divider = pageIdx === displayRows.length - 1 ? "" : rowDividerCls;
                      const rowSelected = selectedIds.has(item.key);
                      const displayBudgetCode = projectBudgetCode(row.budgetCode);
                      const isExpanded = expandedCodes.has(displayBudgetCode);
                      const isParentRow = Boolean(item.hasChildren);
                      const rowIndent = `${Math.min(Number(item.depth || 0), 4) * 36}px`;
                      const rowIndentStyle = { paddingRight: rowIndent };
                      const parentWeightCls = isParentRow ? "font-semibold" : "";

                      return (
                          <tr key={item.key} className={`group transition-colors hover:bg-black/[0.04] dark:hover:bg-white/10 ${parentWeightCls}`}>
                            <td className={`px-3 text-center ${divider}`}>
                              <input
                                type="checkbox"
                                className="w-4 h-4 accent-black dark:accent-neutral-200"
                                checked={rowSelected}
                                onChange={() => toggleRowSelect(item.key)}
                                aria-label="انتخاب"
                                title="انتخاب"
                              />
                            </td>
                            <td className={`px-3 ${divider}`}>
                              {isEditing ? (
                                <div className="flex items-center justify-start" dir="rtl" style={rowIndentStyle}>
                                  {item.hasChildren && <button type="button" onClick={() => toggleExpandedCode(displayBudgetCode)} aria-label={isExpanded ? "بستن زیرمجموعه" : "نمایش زیرمجموعه"} className="ml-2 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-black/15 dark:border-white/15">{isExpanded ? "−" : "+"}</button>}
                                  <input
                                    value={editDraft.budgetCode}
                                    onChange={(e) =>
                                      setEditDrafts((prev) => ({ ...prev, [row.id]: { ...editDraft, budgetCode: cleanBudgetCodeInput(e.target.value) } }))
                                    }
                                    onKeyDown={(event) => handleEditKeyDown(event, row.id)}
                                    className={moneyInputCls + " text-right font-sans tabular-nums"}
                                    spellCheck={false}
                                    autoFocus={!row.draft}
                                  />
                                </div>
                              ) : (
                                <div className="flex items-center justify-start gap-2" dir="rtl" style={rowIndentStyle}>
                                  {item.hasChildren ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleExpandedCode(displayBudgetCode)}
                                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-black/15 bg-white text-base font-semibold leading-none text-black transition hover:bg-black/5 dark:border-white/15 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-white/10"
                                      aria-label={isExpanded ? "بستن زیرمجموعه" : "نمایش زیرمجموعه"}
                                      title={isExpanded ? "بستن زیرمجموعه" : "نمایش زیرمجموعه"}
                                    >
                                      {isExpanded ? "−" : "+"}
                                    </button>
                                  ) : (
                                    <span className="h-7 w-7 shrink-0" />
                                  )}
                                  <span dir="ltr" className={`inline-block min-w-0 text-center font-sans tabular-nums ${parentWeightCls}`}>
                                    {displayBudgetCode || "—"}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className={`px-3 whitespace-normal break-words leading-6 ${divider}`}>
                              <div className="flex items-center justify-start" style={rowIndentStyle}>
                                {isEditing ? (
                                  <input
                                    value={editDraft.budgetName}
                                    onChange={(e) =>
                                      setEditDrafts((prev) => ({ ...prev, [row.id]: { ...editDraft, budgetName: e.target.value } }))
                                    }
                                    onKeyDown={(event) => handleEditKeyDown(event, row.id)}
                                    className="h-10 w-full max-w-xl rounded-xl border border-neutral-300 bg-white px-3 text-right text-neutral-900 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                                  />
                                ) : (
                                  <span className={parentWeightCls}>{row.budgetName || "—"}</span>
                                )}
                              </div>
                            </td>
                            <td className={`px-3 ${divider}`}>
                              <div className="flex items-center justify-start gap-2">
                                {isEditing && !isParentRow ? (
                                  <input
                                    value={editDraft.baseBudget ? toFaDigits(formatMoney(editDraft.baseBudget)) : ""}
                                    onChange={(e) =>
                                      setEditDrafts((prev) => ({ ...prev, [row.id]: { ...editDraft, baseBudget: parseMoney(e.target.value) } }))
                                    }
                                    onKeyDown={(event) => handleEditKeyDown(event, row.id)}
                                    className={moneyInputCls + " text-right"}
                                    inputMode="numeric"
                                  />
                                ) : (
                                  <span className={parentWeightCls}>{toFaDigits(formatMoney(budgetTotalsByCode.get(displayBudgetCode) ?? 0n))}</span>
                                )}
                                {currencyLabel && <span className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400">{currencyLabel}</span>}
                              </div>
                            </td>
                            {showRowActions && <td className={`px-3 text-center ${divider}`}>
                              {row.draft ? <button type="button" onClick={() => setRows((current) => current.filter((entry) => entry.id !== row.id))} disabled={saving} aria-label="حذف ردیف ثبت‌نشده" className="text-red-600">×</button> : isEditing ? <div className="flex items-center justify-center gap-1"><RowActionIconBtn action="save" onClick={() => saveEdit(row.id)} disabled={saving} size={34} iconSize={15} /><RowActionIconBtn action="cancel" onClick={() => cancelEdit(row.id)} disabled={saving} size={34} iconSize={14} /></div> : null}
                            </td>}
                          </tr>
                        );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="hidden border-t border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-900">
              <div className="flex flex-col items-stretch gap-2 px-3 py-2 md:flex-row md:items-center md:justify-between" dir="rtl">
                <div className="flex items-center justify-between gap-2 md:justify-start">
                  <div className="flex items-center gap-1">
                    <PagerBtn
                      direction="prev"
                      disabled={safePage <= 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                    />
                    <PagerBtn
                      direction="next"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    />
                  </div>
                  <div className="whitespace-nowrap text-sm text-black/70 dark:text-neutral-300">
                    {totalRows === 0
                      ? "۰ از ۰"
                      : `${toFaDigits(startIdx + 1)}–${toFaDigits(endIdx)} از ${toFaDigits(totalRows)}`}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 md:justify-start">
                  <span className="text-sm text-black/70 dark:text-neutral-400">تعداد در هر صفحه:</span>
                  <div className="inline-flex h-9 overflow-hidden rounded-lg border border-black/15 dark:border-neutral-700">
                    {[10, 25, 100].map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setRowsPerPage(size);
                          setPage(0);
                        }}
                        className={
                          "min-w-10 px-3 text-sm transition " +
                          (safeRowsPerPage === size
                            ? "bg-[#184a6b] text-white"
                            : "bg-[#184a6b]/10 text-[#184a6b] hover:bg-[#184a6b]/20 dark:text-sky-200")
                        }
                      >
                        {toFaDigits(size)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {err && <div className="mt-3 text-center text-sm text-red-600 dark:text-red-400">{err}</div>}
      <div className="mt-4 flex justify-end border-t border-black/10 pt-4 dark:border-white/10"><button type="button" onClick={saveDraftRows} disabled={!canModify || saving || !rows.some((row) => row.draft)} className={confirmationButtonClass} title="ثبت" aria-label="ثبت"><img src="/images/icons/check.svg" alt="" className={confirmationIconClass} /></button></div>
      {templateOpen && <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="template-title"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-neutral-900"><div className="flex items-center justify-between"><h2 id="template-title" className="text-sm font-bold">انتخاب قالب</h2><button type="button" onClick={() => setTemplateOpen(false)} aria-label="بستن" className="text-xl">×</button></div>{templateLoading ? <p className="mt-5 text-sm">در حال دریافت...</p> : template ? <div className="mt-5 space-y-2">{template.map((item) => <button key={item.templateId || item.type} type="button" onClick={() => importTemplate(item)} className="w-full rounded-xl border border-black/10 p-4 text-right text-sm font-semibold hover:bg-neutral-50 dark:border-white/10 dark:hover:bg-white/5">{item.project}</button>)}</div> : <p className="mt-5 text-sm text-red-600">دریافت قالب انجام نشد.</p>}</div></div>}
      </div>
    </Card>
  );
}
