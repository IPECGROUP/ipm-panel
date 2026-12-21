import { readPettyCashDraft, writePettyCashDraft, removePettyCashDraft, pendingDraftKeys } from "./pettyCashDraftStorage.js";

const pending = new Map();
const uploads = new WeakMap();

export async function uploadExpenseFiles(files, userId) {
  const result = [];
  for (const { file, url, name } of files) {
    if (url && !url.startsWith("blob:")) {
      result.push({ name, url });
      continue;
    }
    if (!uploads.has(file)) {
      const body = new FormData();
      body.append("file", file);
      const upload = fetch("/api/petty-cash-expenses/upload", {
        method: "POST", credentials: "include", headers: { "x-user-id": String(userId) }, body,
      }).then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.file?.url) throw new Error(data.error || "بارگذاری پیوست انجام نشد.");
        return data.file;
      }).catch((error) => { uploads.delete(file); throw error; });
      uploads.set(file, upload);
    }
    result.push(await uploads.get(file));
  }
  return result;
}

export async function prepareExpenseItems(items, userId) {
  const prepared = [];
  for (const item of items) {
    const files = await uploadExpenseFiles(item.files || [], userId);
    prepared.push({ entryMode: item.entryMode, expenseDate: item.expenseDate, description: item.description,
      budgetCode: item.budgetCode, amount: item.amount, currencyTypeId: item.currencyTypeId || null,
      currencyName: item.currencyName || "ریال", currencyAmount: item.currencyAmount ?? item.amount,
      exchangeRate: item.exchangeRate ?? "1", files, fileName: files[0]?.name, fileUrl: files[0]?.url,
      stage: item.stage, id: item.id });
  }
  return prepared;
}

export class DraftSync {
  constructor(key, userId, report, recovery) {
    this.key = key;
    this.userId = userId;
    this.report = recovery?.serverReport || (report ? { id: report.id, version: report.version } : null);
    this.writer = recovery?.writer || crypto.randomUUID();
    this.sequence = recovery?.sequence || 0;
    this.latest = recovery;
    this.status = recovery ? "pending" : "idle";
  }

  update(fields) {
    const previous = this.latest;
    this.latest = { ...fields, writer: this.writer, sequence: ++this.sequence, serverReport: this.report };
    pending.set(this.key, this);
    writePettyCashDraft(this.key, {
      ...this.latest,
      items: fields.items === previous?.items ? undefined : fields.items,
      attachments: fields.attachments === previous?.attachments ? undefined : fields.attachments,
    }).catch(() => this.storageError?.());
    // Bound the delay even if the user types continuously.
    this.dirtySince ??= Date.now();
    this.schedule(Math.min(650, Math.max(0, this.dirtySince + 4000 - Date.now())));
  }

  schedule(delay) {
    clearTimeout(this.timer);
    this.setStatus(navigator.onLine ? "pending" : "offline");
    if (navigator.onLine) this.timer = setTimeout(() => this.flush().catch(() => {}), delay);
  }

  setStatus(status) {
    this.status = status;
    this.onStatus?.(status);
  }

  async send(snapshot) {
    const { projectId, reportName, form, manualEntryOpen, entryMode, editingExpenseId, sequence } = snapshot;
    // The server already has these rows for this editor. Send only the
    // open form until a row is added, removed or changed.
    const reuseRows = snapshot.items === this.savedItems && !!this.report;
    const items = reuseRows ? undefined : await prepareExpenseItems(snapshot.items, this.userId);
    const attachments = await uploadExpenseFiles(snapshot.attachments, this.userId);
    const body = JSON.stringify({
      action: "save_expense_draft", ownerId: this.userId, submissionKey: this.writer, sequence,
      reportId: this.report?.id, expectedVersion: this.report?.version, projectId, reportName, items, reuseRows,
      draftPayload: { form, attachments, manualEntryOpen, entryMode,
        editingExpenseIndex: editingExpenseId == null ? null : snapshot.items.findIndex((item) => item.id === editingExpenseId) },
    });
    const response = await fetch("/api/petty-cash-expenses", {
      method: "POST", credentials: "include", keepalive: body.length < 15000,
      headers: { "Content-Type": "application/json", "x-user-id": String(this.userId) }, body,
    });
    const data = await response.json();
    if (!response.ok || !data.item?.id) throw new Error(data.error || "internal_error");
    this.savedItems = snapshot.items;
    this.report = { id: data.item.id, version: data.item.version };
    if (this.latest !== snapshot) return;
    this.latest = null;
    pending.delete(this.key);
    await removePettyCashDraft(this.key, snapshot).catch(() => this.storageError?.());
    if (!this.latest) this.setStatus("saved");
    if (!this.onStatus) window.dispatchEvent(new Event("petty-drafts-refresh"));
  }

  async flush() {
    clearTimeout(this.timer);
    while (this.running) await this.running;
    if (!this.latest) return this.report;
    this.dirtySince = null;
    const snapshot = this.latest;
    this.running = this.send(snapshot).catch((error) => {
      clearTimeout(this.timer);
      if (["workflow_changed", "not_allowed"].includes(error.message)) this.setStatus("conflict");
      else {
        this.setStatus(navigator.onLine ? "failed" : "offline");
        if (navigator.onLine) this.timer = setTimeout(() => this.flush().catch(() => {}), 15000);
      }
      throw error;
    }).finally(() => { this.running = null; });
    await this.running;
    return this.latest ? this.flush() : this.report;
  }
}

export async function recoverDraft(key, userId, report) {
  const recovery = await readPettyCashDraft(key);
  if (pending.has(key)) return pending.get(key);
  const sync = new DraftSync(key, userId, report, recovery);
  if (recovery?.writer) pending.set(key, sync);
  return sync;
}

export async function resumeDrafts(userId) {
  const keys = await pendingDraftKeys(userId).catch(() => []);
  for (const key of new Set([...keys, ...pending.keys()])) {
    if (!key.startsWith(`expense:${userId}:`)) continue;
    const sync = pending.get(key) || await recoverDraft(key, userId).catch(() => null);
    if (sync?.latest?.writer && sync.status !== "conflict") sync.flush().catch(() => {});
  }
}
