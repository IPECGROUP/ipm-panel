import React, { useEffect, useRef, useState } from "react";
import { AtSign, MessageSquare, Reply, Trash2, X } from "lucide-react";
import { useNotificationView } from "../hooks/useNotifications.js";

const normalize = text => text.toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک")
  .replace(/[\s\u200c\u064b-\u065f]/g, "");
const author = item => item.author?.name || item.author?.username || "کاربر حذف‌شده";
const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" });

export default function LetterComments({ api, letterId, target, userId }) {
  const path = "/letter-comments/" + letterId;
  const input = useRef(null);
  const [data, setData] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState(null);
  const [tags, setTags] = useState([]);
  const [query, setQuery] = useState(null);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const busy = saving || deleting !== null;
  const [focusId, setFocusId] = useState(target);

  useEffect(() => {
    const controller = new AbortController();
    api(path, { signal: controller.signal }).then(setData).catch(() => {
      if (!controller.signal.aborted) setError("دریافت نظرات انجام نشد.");
    });
    return () => controller.abort();
  }, [path, retry]);

  const items = data?.items || [];
  const selected = items.find(item => item.id === target);
  useNotificationView("letter_comment", selected && {
    id: target, version: selected.mentions.some(tag => tag.id === Number(userId)) ? "mention" : "reply",
  });
  useEffect(() => {
    if (data && focusId) document.getElementById("comment-" + focusId)?.scrollIntoView({ block: "center" });
  }, [data, focusId]);

  function search(value, end) {
    const match = value.slice(0, end).match(/@([^@\n]*)$/);
    setQuery(match ? { start: end - match[0].length, end, text: match[1] } : null);
    setIndex(0);
  }
  const matches = query ? data.users.filter(u => !tags.some(t => t.id === u.id) &&
    normalize(u.name + " " + u.username).includes(normalize(query.text))) : [];
  function replace(start, end, value) {
    const next = body.slice(0, start) + value + body.slice(end);
    const pos = start + value.length;
    setBody(next);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(pos, pos);
    });
    return { next, pos };
  }
  function choose(user) {
    if (!user?.allowed) return;
    setTags([...tags, user]);
    replace(query.start, query.end, "");
    setQuery(null);
  }
  function keyboard(e) {
    if (!query || e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      setQuery(null);
    } else if (matches.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      setIndex(next);
      document.getElementById("mention-" + next)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && !e.shiftKey && matches[index]?.allowed) {
      e.preventDefault();
      choose(matches[index]);
    }
  }
  async function submit() {
    if (!body.trim() || busy) return;
    setSaving(true);
    setError("");
    setQuery(null);
    try {
      const { item } = await api(path, { method: "POST", body: JSON.stringify({
        body, parentId: reply?.id, mentions: tags.map(t => t.id),
      }) });
      setData({ ...data, items: [...items, item] });
      setFocusId(item.id);
      setTags([]);
      setReply(null);
      setBody("");
    } catch (e) {
      setError(e.message === "invalid_mentions" ? "دسترسی افراد تگ‌شده تغییر کرده است." : "ثبت نظر انجام نشد. دوباره تلاش کنید.");
    } finally { setSaving(false); }
  }

  async function removeComment(id) {
    const message = parents.has(id) ? "این نظر حذف شود؟ پاسخ‌های مستقیم به صورت نظر مستقل باقی می‌مانند." : "این نظر حذف شود؟";
    if (busy || !window.confirm(message)) return;
    setDeleting(id);
    setError("");
    try {
      await api(path, { method: "DELETE", body: JSON.stringify({ id }) });
      setData(prev => ({ ...prev, items: prev.items
        .filter(item => item.id !== id)
        .map(item => item.parentId === id ? { ...item, parentId: null } : item) }));
      if (reply?.id === id) setReply(null);
      setFocusId(null);
    } catch (e) {
      if (e.message === "has_replies" || e.message === "not_found") {
        setRetry(n => n + 1);
        window.alert(e.message === "has_replies" ? "این نظر پاسخ گرفته و قابل حذف نیست." : "این نظر دیگر در دسترس نیست.");
      } else {
        window.alert("حذف نظر انجام نشد. دوباره تلاش کنید.");
      }
    } finally { setDeleting(null); }
  }

  const parents = new Set(items.map(item => item.parentId));
  const byId = new Map(items.map(item => [item.id, item]));
  const threads = new Map();
  const roots = new Map();
  for (const item of items) {
    const root = roots.get(item.parentId) ?? item.id;
    roots.set(item.id, root);
    if (!threads.has(root)) threads.set(root, []);
    threads.get(root).push(item);
  }
  return <section dir="rtl" className="mt-4 rounded-2xl border border-black/10 dark:border-white/10 text-sm">
    <h3 className="flex items-center gap-2 rounded-t-2xl bg-[#5d92b7] px-4 py-3 font-bold text-white">
      <MessageSquare size={17}/> نظرات نامه {data && <span>({items.length.toLocaleString("fa-IR")})</span>}
    </h3>
    <div className="space-y-3 p-3">
      {error && <div role="alert" className="text-red-500">{error} {!data && <button type="button" onClick={() => {
        setError(""); setRetry(retry + 1);
      }}>تلاش مجدد</button>}</div>}
      {!data && !error && "در حال دریافت نظرات…"}
      {data && <>
        {target && !selected && <p>نظر مورد نظر در دسترس نیست.</p>}
        <fieldset disabled={busy} className="min-w-0 space-y-2">
          {reply && <div className="flex items-center gap-2 border-r-2 border-sky-500 pr-2 text-xs">
            <span className="truncate">پاسخ به {author(reply)} · {reply.body}</span>
            <button type="button" aria-label="لغو پاسخ" onClick={() => setReply(null)}><X size={16}/></button>
          </div>}
          <div className="flex flex-wrap gap-1">
            {tags.map(t => <button key={t.id} type="button" title={"حذف تگ " + t.username}
              className="flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-1 text-xs"
              onClick={() => setTags(tags.filter(u => u.id !== t.id))}>@{t.name}<X size={13}/></button>)}
          </div>
          <textarea ref={input} rows={3} maxLength={4000} value={body} aria-label="متن نظر"
            className="block w-full rounded-xl border border-neutral-300 bg-transparent p-3 outline-none focus:border-sky-500 dark:border-neutral-600"
            placeholder="نظر خود را بنویسید. برای تگ کردن افراد @ بزنید."
            onKeyDown={keyboard} onClick={e => search(body, e.target.selectionStart)}
            onChange={e => { setBody(e.target.value); search(e.target.value, e.target.selectionStart); }}/>
          {query && <div className="max-h-44 overflow-y-auto rounded-xl border border-neutral-400/40 p-1 text-xs">
            <div className="flex justify-between p-2">
              {matches.length ? "انتخاب کاربر" : "کاربری پیدا نشد"}
              <button type="button" aria-label="بستن فهرست" onClick={() => setQuery(null)}><X size={15}/></button>
            </div>
            {matches.map((u, i) => <button type="button" key={u.id} id={"mention-" + i}
              disabled={!u.allowed} onClick={() => choose(u)}
              className={"flex w-full items-center justify-between gap-2 rounded-lg p-2 hover:bg-sky-500/10 disabled:opacity-50 " + (i === index ? "bg-sky-500/15" : "")}>
              <span>{u.name} {!u.allowed && "· بدون دسترسی به نامه"}</span><bdi>{u.username}</bdi>
            </button>)}
          </div>}
          <div className="flex items-center justify-between">
            <button type="button" className="flex items-center gap-1 rounded-lg px-2 py-2 text-xs hover:bg-sky-500/10"
              onClick={() => {
                if (query) return input.current.focus();
                const { next, pos } = replace(input.current.selectionStart, input.current.selectionEnd, "@");
                search(next, pos);
              }}><AtSign size={17}/> تگ افراد</button>
            <button type="button" disabled={!body.trim()} onClick={submit}
              className="rounded-xl bg-[#386e95] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
              {saving ? "در حال ثبت…" : reply ? "ارسال پاسخ" : "ثبت نظر"}
            </button>
          </div>
        </fieldset>
        {!items.length && <p className="text-center text-xs opacity-70">هنوز نظری ثبت نشده است.</p>}
        {[...threads.values()].flat().map(item => {
          const parent = byId.get(item.parentId);
          return <article key={item.id} id={"comment-" + item.id}
            className={"space-y-2 rounded-xl p-3 " + (parent ? "mr-5 border-r-2 border-sky-500/40 " : "") +
              (item.id === focusId ? "bg-sky-500/10 ring-1 ring-sky-500" : "bg-neutral-500/5")}>
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <strong>{author(item)}</strong><time className="opacity-70">{date.format(new Date(item.createdAt))}</time>
            </div>
            {parent && <button type="button" className="block w-full truncate text-right text-xs opacity-70"
              onClick={() => document.getElementById("comment-" + parent.id)?.scrollIntoView({ block: "center" })}>
              در پاسخ به {author(parent)} · {parent.body}
            </button>}
            {item.mentions.map(t => <span className="ml-1 inline-block rounded-lg bg-sky-500/15 px-2 py-1 text-xs" key={t.id}>@{t.name}</span>)}
            <p className="whitespace-pre-wrap break-words leading-7">{item.body}</p>
            <div className="flex items-center gap-4 text-xs font-bold">
              <button type="button" disabled={busy} className="flex items-center gap-1 text-sky-700 dark:text-sky-300"
                onClick={() => { setReply(item); input.current.focus(); input.current.scrollIntoView({ block: "center" }); }}>
                <Reply size={14}/> پاسخ
              </button>
              {(data.canDeleteAny || (item.authorId === Number(userId) && !parents.has(item.id))) && (
                <button type="button" disabled={busy} onClick={() => removeComment(item.id)}
                  className="flex items-center gap-1 text-red-600 dark:text-red-400">
                  <Trash2 size={14}/> {deleting === item.id ? "در حال حذف…" : "حذف"}
                </button>
              )}
            </div>
          </article>;
        })}
      </>}
    </div>
  </section>;
}
