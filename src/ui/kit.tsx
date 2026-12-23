import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { LuArrowDown, LuArrowUp, LuBold, LuCheck, LuDownload, LuGripVertical, LuHeading, LuHighlighter, LuItalic, LuLink, LuList, LuListOrdered, LuPaperclip, LuPlus, LuQuote, LuRotateCcw, LuStar, LuTrash2, LuUnderline, LuX } from 'react-icons/lu';
import { SCHEMA, type Field } from '../data/schema';
import { SURAHS } from '../data/quran';
import { add, get, getFile, list, patch, putFile, remove, restore, uid, useCol, useVersion, type FileRef, type Rec } from '../lib/store';
import { DAYS, DAYS1, greg, hij, today } from '../lib/dates';
import { ar, en, num } from '../lib/num';
import { descendants } from '../lib/progress';
import { clean, safeUrl } from '../lib/sanitize';
import { download, shrink } from '../lib/files';

/* ================= الطبقات: نوافذ وتنبيهات ================= */
type Layer = { id: string; title: string; body: ReactNode; wide?: boolean; guard?: { dirty: boolean } };
type Toast = { id: string; msg: string; undo?: () => void; label?: string };
let layers: Layer[] = [], toasts: Toast[] = []; const ls = new Set<() => void>(); const ping = () => ls.forEach(f => f());
const lsub = (f: () => void) => { ls.add(f); return () => { ls.delete(f); }; };
export const openModal = (title: string, body: ReactNode, o: Partial<Layer> = {}) => { const id = uid(); layers = [...layers, { id, title, body, ...o }]; ping(); return id; };
export const closeModal = (id?: string) => { layers = id ? layers.filter(l => l.id !== id) : layers.slice(0, -1); ping(); };
export const closeAll = () => { layers = []; ping(); };
export const toast = (msg: string, undo?: () => void, label = 'تراجع') => { const id = uid(); toasts = [...toasts.slice(-2), { id, msg, undo, label }]; ping(); setTimeout(() => { toasts = toasts.filter(t => t.id !== id); ping(); }, undo ? 8000 : 4000); };
export function ask(title: string, text: string, yes: string, fn: () => void, danger = true) {
  const id = openModal(title, <div><p className="lead">{text}</p><div className="acts"><button className={'btn ' + (danger ? 'danger' : 'primary')} data-autofocus onClick={() => { closeModal(id); fn(); }}>{yes}</button><button className="btn" onClick={() => closeModal(id)}>إلغاء</button></div></div>);
}
export function confirmDelete(r: Rec, after?: () => void) {
  const s = SCHEMA[r.col]; ask(`حذف ${s?.one ?? 'العنصر'}`, `هل تريدين حذف «${nameOf(r)}»؟ يمكنكِ التراجع خلال ثوانٍ بعد الحذف.`, 'حذف', () => { const gone = remove(r.id); after?.(); toast('حُذف', () => restore(gone)); });
}
export function Layers() {
  useSyncExternalStore(lsub, () => layers); useSyncExternalStore(lsub, () => toasts);
  return <>{layers.map((l, i) => <Modal key={l.id} l={l} top={i === layers.length - 1} />)}
    <div className="toasts" role="status" aria-live="polite">{toasts.map(t => <div className="toast" key={t.id}><span>{t.msg}</span>{t.undo && <button onClick={() => { t.undo!(); toasts = toasts.filter(x => x.id !== t.id); ping(); }}>{t.label}</button>}</div>)}</div></>;
}
function Modal({ l, top }: { l: Layer; top: boolean }) {
  const ref = useRef<HTMLDivElement>(null), tid = useId();
  const close = () => { if (l.guard?.dirty) ask('تعديلات غير محفوظة', 'هل تريدين إغلاق النموذج دون حفظ ما كتبتِه؟', 'إغلاق دون حفظ', () => closeModal(l.id)); else closeModal(l.id); };
  useEffect(() => { const prev = document.activeElement as HTMLElement; const el = ref.current!; ((el.querySelector('[data-autofocus]') ?? el) as HTMLElement).focus(); document.body.classList.add('locked'); return () => { prev?.focus?.(); if (!layers.length) document.body.classList.remove('locked'); }; }, []);
  useEffect(() => { if (!top) return; const k = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') { const f = [...ref.current!.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[contenteditable],summary')].filter(x => x.offsetParent && !(x as any).disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === ref.current)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <div className="veil" onPointerDown={(e: any) => { if (e.target === e.currentTarget) close(); }}><div className={'modal' + (l.wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1} ref={ref}><header><h2 id={tid}>{l.title}</h2><button className="ico" aria-label="إغلاق" onClick={close}><LuX /></button></header><div className="mbody">{l.body}</div></div></div>;
}
/* ================= الحفظ الذكي ================= */
export const nameOf = (r?: Rec): string => { if (!r) return ''; const t = r.title || (r.col === 'qlogs' ? get(r.trackId)?.title || 'ورد ' + r.kind : r.col === 'headaches' ? 'نوبة ' + (r.level ?? '') : r.col === 'tx' ? r.cat || r.type : 'بلا عنوان'); return t.length > 90 ? t.slice(0, 90) + '…' : t; };
const PRAISE = ['بارك الله في سعيك', 'خطوة مباركة', 'أثرٌ يُضاف إلى أثرك', 'تقبّل الله منك'];
export const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
/** يحفظ ويختم تاريخ الاكتمال ويسجل التحديثات تلقائيًا */
export function saveRec(col: string, data: Record<string, any>, id?: string): Rec {
  const s = SCHEMA[col], old = get(id); const d = { ...data }; const st = s?.status;
  if (st && s.doneWhen && d[st] !== undefined) { const now = s.doneWhen.includes(d[st]), was = old && s.doneWhen.includes(old[st]); if (now && !was) { d.doneAt = today(); if (old) toast(`اكتمل «${nameOf({ ...old, ...d } as Rec)}» — ${praise()}. ستجدينه في حصاد السعي`); } if (!now && was) d.doneAt = null; }
  if (col === 'khatmas' && +d.page >= 604 && !(+(old?.page ?? 0) >= 604)) d.doneAt = today();
  if (col === 'tasks' && d.stage !== undefined && old && d.stage !== old.stage) { d.done = d.stage === 'مكتمل'; d.doneAt = d.done ? old.doneAt || today() : null; }
  if (old && (col === 'goals' || col === 'projects')) { const log: any[] = [...(d.log ?? old.log ?? [])]; const push = (text: string) => log.unshift({ id: uid(), date: today(), text, auto: true });
    if (st && d[st] !== undefined && d[st] !== old[st]) push(`${col === 'goals' ? 'الحالة' : 'المرحلة'}: ${old[st] || '—'} ← ${d[st]}`); if (d.current !== undefined && String(d.current ?? '') !== String(old.current ?? '')) push(`المؤشر: ${ar(old.current || 0)} ← ${ar(d.current || 0)}`); if (d.end !== undefined && (d.end || '') !== (old.end || '')) push(`تاريخ النهاية: ${d.end ? greg(d.end) : 'بلا تاريخ'}`); d.log = log; }
  return old ? patch(id!, d)! : add(col, d);
}
/* ================= النماذج ================= */
export function openForm(col: string, rec?: Rec | null, preset: Record<string, any> = {}, onSaved?: (r: Rec) => void) {
  const s = SCHEMA[col], guard = { dirty: false }; const id = openModal(`${rec ? 'تعديل' : s.fem ? 'إضافة' : 'إضافة'} ${s.one}`, <Form col={col} rec={rec} preset={preset} guard={guard} done={r => { closeModal(id); r && onSaved?.(r); }} />, { guard });
}
function Form({ col, rec, preset, guard, done }: { col: string; rec?: Rec | null; preset: any; guard: { dirty: boolean }; done: (r?: Rec) => void }) {
  const s = SCHEMA[col];
  const [v, setV] = useState<any>(() => { if (rec) return { ...rec }; const o: any = {}; s.f.forEach(f => { if (f.def !== undefined) o[f.k] = f.def; if (f.t === 'date' && f.req) o[f.k] = today(); }); return { ...o, ...preset }; });
  const [err, setErr] = useState<Record<string, string>>({}); const set = (k: string, x: any, extra = {}) => { guard.dirty = true; setV((p: any) => ({ ...p, [k]: x, ...extra })); };
  const submit = (e?: any) => {
    e?.preventDefault(); const er: Record<string, string> = {}, out = { ...v };
    s.f.forEach(f => { if (f.t === 'num') out[f.k] = v[f.k] === '' || v[f.k] == null ? null : parseFloat(en(v[f.k])); if (f.t === 'num' && Number.isNaN(out[f.k])) er[f.k] = 'اكتبي رقمًا صحيحًا'; if (f.t === 'num' && out[f.k] < 0) er[f.k] = 'الرقم أكبر من صفر'; if (f.req && (out[f.k] == null || String(out[f.k]).trim() === '')) er[f.k] = 'هذا الحقل مطلوب'; if (typeof out[f.k] === 'string') out[f.k] = out[f.k].trim(); });
    if (out.repeat && !out.date) er.date = 'اختاري يوم بداية التكرار'; if (col !== 'events' && out.start && out.end && out.start > out.end) er.end = 'النهاية قبل البداية'; if (col === 'events' && out.time && out.end && out.end <= out.time) er.end = 'وقت النهاية قبل البداية';
    if (out.link && !safeUrl(out.link)) er.link = 'الرابط غير صحيح'; if (col === 'khatmas' && out.page > 604) er.page = 'المصحف ٦٠٤ صفحات'; if (out.until && out.date && out.until < out.date) er.until = 'قبل تاريخ البداية';
    setErr(er); if (Object.keys(er).length) { requestAnimationFrame(() => (document.querySelector('.modal .bad input,.modal .bad textarea,.modal .bad select') as HTMLElement)?.focus()); return; }
    if (out.link) out.link = safeUrl(out.link); guard.dirty = false; const isNew = !rec; const r = saveRec(col, out, rec?.id); if (isNew) toast(`حُفظ`); done(r);
  };
  const vis = s.f.filter(f => !f.show || f.show(v)), main = vis.filter(f => !f.adv), adv = vis.filter(f => f.adv); const advErr = adv.some(f => err[f.k]);
  const row = (f: Field) => <FieldRow key={f.k} f={f} v={v} err={err[f.k]} set={set} self={rec?.id} col={col} />;
  return <form onSubmit={submit} className="form" noValidate>
    <div className="fgrid">{main.map(row)}</div>
    {adv.length > 0 && <details className="more" open={advErr || undefined}><summary>تفاصيل إضافية</summary><div className="fgrid">{adv.map(row)}</div></details>}
    <div className="acts stick"><button className="btn primary" type="submit">{rec ? 'حفظ التعديل' : 'حفظ'}</button>{rec && <button type="button" className="btn ghost dangerT" onClick={() => confirmDelete(rec, () => { guard.dirty = false; done(); })}><LuTrash2 /> حذف</button>}</div>
  </form>;
}
function FieldRow({ f, v, set, err, self, col }: { f: Field; v: any; set: (k: string, x: any, e?: any) => void; err?: string; self?: string; col: string }) {
  const id = useId(), x = v[f.k]; const wide = ['long', 'rich', 'files', 'steps', 'days', 'goal', 'project'].includes(f.t) || f.k === 'title';
  let c: ReactNode;
  if (f.t === 'long') c = <textarea id={id} value={x ?? ''} rows={3} onChange={(e: any) => set(f.k, e.target.value)} data-autofocus={f.k === 'title' || undefined} />;
  else if (f.t === 'rich') c = <Rich html={x ?? ''} onChange={h => set(f.k, h)} />;
  else if (f.t === 'date') c = <DateIn id={id} v={x ?? ''} on={d => set(f.k, d)} />;
  else if (f.t === 'time') c = <input id={id} type="time" value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value)} />;
  else if (f.t === 'num') c = <input id={id} inputMode="decimal" value={x == null ? '' : ar(x).replace('.', '٫')} onChange={(e: any) => set(f.k, e.target.value)} data-autofocus={f.k === 'amount' || undefined} />;
  else if (f.t === 'select' && f.free) c = <><input id={id} list={id + 'l'} value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value)} placeholder="اختاري أو اكتبي" /><datalist id={id + 'l'}>{opts(col, f).map(o => <option key={o} value={o} />)}</datalist></>;
  else if (f.t === 'select' && f.o!.length <= 4) c = <Seg v={x ?? ''} o={f.o!} labels={f.labels} on={y => set(f.k, y === x && !f.req && f.def === undefined ? '' : y)} label={f.label} />;
  else if (f.t === 'select') c = <select id={id} value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value)}>{!f.o!.includes('') && f.def === undefined && <option value="">—</option>}{f.o!.map(o => <option key={o} value={o}>{f.labels?.[o] ?? o}</option>)}</select>;
  else if (f.t === 'check') return <div className="fld chk"><label><input type="checkbox" checked={!!x} onChange={(e: any) => set(f.k, e.target.checked)} /> {f.label}</label></div>;
  else if (f.t === 'rating') c = <Rating v={+x || 0} on={n => set(f.k, n)} />;
  else if (f.t === 'link') c = <input id={id} type="url" dir="ltr" value={x ?? ''} placeholder="https://" onChange={(e: any) => set(f.k, e.target.value)} />;
  else if (f.t === 'files') c = <FilesIn v={x ?? []} on={n => set(f.k, n)} />;
  else if (f.t === 'steps') c = <Steps v={x ?? []} on={n => set(f.k, n)} />;
  else if (f.t === 'days') c = <DaysIn v={x ?? []} on={n => set(f.k, n)} />;
  else if (f.t === 'goal') c = <GoalSel id={id} v={x ?? ''} on={n => { const g = get(n); set(f.k, n, col === 'tasks' && g && !v.area ? { area: g.area } : {}); }} not={col === 'goals' ? self : undefined} />;
  else if (f.t === 'project') c = <select id={id} value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value, col === 'tasks' && e.target.value && !v.stage ? { stage: 'فكرة' } : {})}><option value="">—</option>{list('projects').map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>;
  else if (f.t === 'surah') c = <select id={id} value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value)}><option value="">—</option>{SURAHS.map(z => <option key={z.n} value={z.name}>{ar(z.n)}. {z.name}</option>)}</select>;
  else if (f.t === 'track') c = <select id={id} value={x ?? ''} onChange={(e: any) => { const t = get(e.target.value); set(f.k, e.target.value, t ? { kind: t.kind, unit: t.unit, ...(t.amount ? { amount: t.amount } : {}) } : {}); }}><option value="">ورد حر</option>{list('qtracks').map(z => <option key={z.id} value={z.id}>{z.title}</option>)}</select>;
  else c = <input id={id} value={x ?? ''} onChange={(e: any) => set(f.k, e.target.value)} data-autofocus={f.k === 'title' || undefined} />;
  return <div className={'fld' + (wide ? ' w' : '') + (err ? ' bad' : '')}><label htmlFor={id}>{f.label}{f.req && <span className="reqd"> (مطلوب)</span>}</label>{c}{err ? <small className="err" role="alert">{err}</small> : f.hint && <small>{f.hint}</small>}</div>;
}
/** خيارات مفتوحة: الأصلية وما أضافته المستخدمة سابقًا */
export const opts = (col: string, f: Field) => [...new Set([...(f.o ?? []), ...list(col).map(r => r[f.k]).filter(Boolean)])] as string[];
export const DateIn = ({ id, v, on }: { id?: string; v: string; on: (d: string) => void }) => <div className="datein"><input id={id} type="date" value={v} onChange={(e: any) => on(e.target.value)} />{v ? <small>{greg(v)} · {hij(v)}</small> : null}</div>;
export const Seg = ({ v, o, on, labels, label }: { v: string; o: string[]; on: (x: string) => void; labels?: Record<string, string>; label?: string }) => <div className="seg" role="group" aria-label={label}>{o.map(x => <button type="button" key={x} aria-pressed={v === x} onClick={() => on(x)}>{labels?.[x] ?? x}</button>)}</div>;
export const DaysIn = ({ v, on }: { v: number[]; on: (d: number[]) => void }) => <div className="seg days" role="group" aria-label="الأيام">{DAYS.map((d, i) => <button type="button" key={d} aria-pressed={v.includes(i)} aria-label={d} onClick={() => on(v.includes(i) ? v.filter(x => x !== i) : [...v, i].sort())}><span className="lg">{d}</span><span className="sm">{DAYS1[i]}</span></button>)}</div>;
export const Rating = ({ v, on }: { v: number; on?: (n: number) => void }) => <div className="stars" role="group" aria-label={`التقييم ${ar(v)} من ٥`}>{[1, 2, 3, 4, 5].map(n => on ? <button type="button" key={n} aria-label={`${ar(n)} من ٥`} aria-pressed={n <= v} onClick={() => on(n === v ? 0 : n)}><LuStar /></button> : <LuStar key={n} className={n <= v ? 'on' : ''} />)}</div>;
export function GoalSel({ id, v, on, not }: { id?: string; v: string; on: (x: string) => void; not?: string }) {
  const goals = useCol('goals'), bad = useMemo(() => (not ? descendants(not, goals) : new Set<string>()), [goals, not]);
  const tree: { g: Rec; d: number }[] = []; const walk = (p: string | undefined, d: number) => goals.forEach(g => { const root = !g.parentId || !goals.some(x => x.id === g.parentId); if ((p ? g.parentId === p : root) && !tree.some(t => t.g.id === g.id)) { tree.push({ g, d }); walk(g.id, d + 1); } }); walk(undefined, 0);
  return <select id={id} value={v} onChange={(e: any) => on(e.target.value)}><option value="">بلا ارتباط</option>{tree.filter(t => !bad.has(t.g.id)).map(({ g, d }) => <option key={g.id} value={g.id}>{'— '.repeat(d)}{g.title} ({g.horizon})</option>)}</select>;
}
function Steps({ v, on }: { v: any[]; on: (s: any[]) => void }) {
  const [t, setT] = useState(''); const addS = () => { if (t.trim()) { on([...v, { id: uid(), text: t.trim(), done: false }]); setT(''); } };
  return <div className="steps">{v.map((s, i) => <div key={s.id}><input type="checkbox" aria-label={s.text} checked={s.done} onChange={() => on(v.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)))} /><input value={s.text} aria-label={`الخطوة ${ar(i + 1)}`} onChange={(e: any) => on(v.map(x => (x.id === s.id ? { ...x, text: e.target.value } : x)))} /><button type="button" className="ico" aria-label="تقديم الخطوة" disabled={!i} onClick={() => { const a = [...v]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; on(a); }}><LuArrowUp /></button><button type="button" className="ico" aria-label="حذف الخطوة" onClick={() => on(v.filter(x => x.id !== s.id))}><LuX /></button></div>)}<div><input value={t} placeholder="أضيفي خطوة ثم اضغطي إدخال" aria-label="خطوة جديدة" onChange={(e: any) => setT(e.target.value)} onBlur={addS} onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); addS(); } }} /><button type="button" className="ico" aria-label="إضافة الخطوة" onClick={addS}><LuPlus /></button></div></div>;
}
/* ================= المرفقات ================= */
export function useBlob(id?: string): string { const [u, setU] = useState(''); useEffect(() => { let url = '', live = true; if (id) getFile(id).then(b => { if (b && live) setU((url = URL.createObjectURL(b))); }).catch(() => {}); return () => { live = false; if (url) URL.revokeObjectURL(url); setU(''); }; }, [id]); return u; }
export const Img = ({ f, className }: { f: FileRef; className?: string }) => { const u = useBlob(f.id); return u ? <img src={u} alt={f.name} className={className} /> : <span className="imgph" />; };
export async function takeFiles(fs: FileList | File[]): Promise<FileRef[]> { const o: FileRef[] = []; for (const f of [...fs]) { if (f.size > 25e6) { toast(`«${f.name}» أكبر من ٢٥ ميجابايت`); continue; } try { o.push(await putFile(await shrink(f), f.name)); } catch { toast('تعذّر حفظ المرفق، قد تكون مساحة الجهاز ممتلئة'); } } return o; }
export const FileBtn = ({ on, accept, children }: { on: (f: FileRef[]) => void; accept?: string; children: ReactNode }) => <label className="btn file"><input type="file" multiple accept={accept} onChange={async (e: any) => { const fs = [...e.target.files]; e.target.value = ''; const r = await takeFiles(fs); if (r.length) on(r); }} />{children}</label>;
function FilesIn({ v, on }: { v: FileRef[]; on: (f: FileRef[]) => void }) { return <div className="files"><FileList v={v} rm={id => on(v.filter(f => f.id !== id))} /><FileBtn on={n => on([...v, ...n])}><LuPaperclip /> إرفاق ملف أو صورة</FileBtn></div>; }
export function FileList({ v, rm }: { v: FileRef[]; rm?: (id: string) => void }) {
  const view = (f: FileRef) => /^image\/(?!svg)/.test(f.type) ? openModal(f.name, <div className="imgview"><Img f={f} /><div className="acts"><button className="btn" onClick={() => save(f)}><LuDownload /> تنزيل</button></div></div>, { wide: true }) : save(f);
  const save = async (f: FileRef) => { const b = await getFile(f.id); if (b) try { await download(f.name, b); } catch (e: any) { toast(e.message); } else toast('الملف غير موجود على هذا الجهاز'); };
  return v.length ? <ul className="flist">{v.map(f => <li key={f.id}><button type="button" onClick={() => view(f)}>{/^image\/(?!svg)/.test(f.type) ? <Img f={f} /> : <LuPaperclip />}<span>{f.name}</span></button>{rm && <button type="button" className="ico" aria-label={'إزالة ' + f.name} onClick={() => rm(f.id)}><LuX /></button>}</li>)}</ul> : null;
}
/* ================= محرر النصوص ================= */
export function Rich({ html, onChange, placeholder = 'اكتبي هنا بحرية…' }: { html: string; onChange: (h: string) => void; placeholder?: string }) {
  const ref = useRef<HTMLDivElement>(null); useEffect(() => { ref.current!.innerHTML = clean(html); }, []);
  const out = () => onChange(clean(ref.current!.innerHTML)); const cmd = (c: string, a?: string) => (e: any) => { e.preventDefault(); ref.current!.focus(); document.execCommand('styleWithCSS', false, 'false'); if (c === 'mark') { const s = getSelection(); if (s && s.rangeCount && !s.isCollapsed && ref.current!.contains(s.anchorNode)) { const r = s.getRangeAt(0), m = document.createElement('mark'); try { m.append(r.extractContents()); r.insertNode(m); } catch { /* تحديد غير صالح */ } } else toast('حددي النص أولًا لتظليله'); } else if (c === 'block') { const now = document.queryCommandValue('formatBlock').toLowerCase(); document.execCommand('formatBlock', false, now === a ? 'p' : a); } else document.execCommand(c, false, a); out(); };
  const B = ({ i: I, l, c, a }: any) => <button type="button" className="ico" aria-label={l} title={l} onMouseDown={(e: any) => e.preventDefault()} onClick={cmd(c, a)}><I /></button>;
  return <div className="rich"><div className="rbar" role="toolbar" aria-label="التنسيق"><B i={LuBold} l="عريض" c="bold" /><B i={LuItalic} l="مائل" c="italic" /><B i={LuUnderline} l="تسطير" c="underline" /><B i={LuHighlighter} l="تظليل" c="mark" /><B i={LuHeading} l="عنوان" c="block" a="h3" /><B i={LuQuote} l="اقتباس" c="block" a="blockquote" /><B i={LuList} l="قائمة نقطية" c="insertUnorderedList" /><B i={LuListOrdered} l="قائمة مرقمة" c="insertOrderedList" /><B i={LuRotateCcw} l="تراجع" c="undo" /></div>
    <div ref={ref} className="rtext prose" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="النص" data-ph={placeholder} onInput={out} onBlur={out} onPaste={(e: any) => { e.preventDefault(); const d = e.clipboardData, h = d.getData('text/html'); document.execCommand('insertHTML', false, h ? clean(h) : clean(d.getData('text/plain').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'))); }} /></div>;
}
export const Html = ({ h }: { h: string }) => <div className="prose" dangerouslySetInnerHTML={{ __html: clean(h) }} />;
/* ================= السحب والإفلات (لمس وفأرة) ================= */
/** أي عنصر يحمل data-drop هدف للإفلات. المقبض وحده يبدأ السحب كي لا يتعطل التمرير. */
export function Grip({ on, label = 'اسحبي لإعادة الترتيب' }: { on: (target: string) => void; label?: string }) {
  const start = (e: any) => {
    if (e.button) return; e.preventDefault(); const h = e.currentTarget as HTMLElement, item = h.closest('[data-item]') as HTMLElement; if (!item) return; const r = item.getBoundingClientRect(), g = item.cloneNode(true) as HTMLElement; g.className += ' dragging'; Object.assign(g.style, { position: 'fixed', width: r.width + 'px', left: '0', top: '0', transform: `translate(${r.left}px,${r.top}px)` }); document.body.append(g); item.classList.add('drag'); const ox = e.clientX - r.left, oy = e.clientY - r.top; let hot: Element | null = null;
    const find = (x: number, y: number) => document.elementsFromPoint(x, y).filter(n => !g.contains(n)).map(n => n.closest('[data-drop]')).find(n => n && n !== item && !item.contains(n)) ?? null;
    const mv = (ev: PointerEvent) => { g.style.transform = `translate(${ev.clientX - ox}px,${ev.clientY - oy}px)`; const t = find(ev.clientX, ev.clientY); if (t !== hot) { hot?.classList.remove('hot'); t?.classList.add('hot'); hot = t; } if (ev.clientY < 70) scrollBy(0, -12); else if (ev.clientY > innerHeight - 90) scrollBy(0, 12); };
    const end = (ev: PointerEvent) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); g.remove(); item.classList.remove('drag'); hot?.classList.remove('hot'); if (ev.type === 'pointerup') { const t = find(ev.clientX, ev.clientY); if (t) on((t as HTMLElement).dataset.drop!); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  };
  return <span className="grip" onPointerDown={start} title={label} aria-hidden="true"><LuGripVertical /></span>;
}
export const reorder = <T,>(a: T[], from: number, to: number): T[] => { const b = [...a], [x] = b.splice(from, 1); b.splice(to, 0, x); return b; };
/* ================= عناصر صغيرة ================= */
export const Card = ({ title, icon: I, act, children, className = '', ...p }: any) => <section className={'card ' + className} {...p}>{title && <header className="ch">{I && <I className="ci" />}<h3>{title}</h3>{act && <div className="cact">{act}</div>}</header>}{children}</section>;
export const Empty = ({ t, act }: { t: string; act?: ReactNode }) => <div className="empty"><Sprig /><p>{t}</p>{act}</div>;
export const Tick = ({ on, set, label }: { on: boolean; set: () => void; label: string }) => <button type="button" role="checkbox" aria-checked={on} aria-label={label} className={'tick' + (on ? ' on' : '')} onClick={(e: any) => { e.stopPropagation(); set(); }}>{on && <LuCheck />}</button>;
export const Tabs = ({ v, o, on }: { v: string; o: [string, string][]; on: (k: string) => void }) => { const r = useRef<HTMLDivElement>(null); useEffect(() => { const n = r.current, b = n?.querySelector('[aria-selected=true]') as HTMLElement; if (n && b && n.scrollWidth > n.clientWidth) n.scrollBy({ left: b.getBoundingClientRect().left + b.offsetWidth / 2 - n.getBoundingClientRect().left - n.clientWidth / 2 }); }, [v]); return <div className="tabs" role="tablist" ref={r}>{o.map(([k, l]) => <button key={k} role="tab" aria-selected={v === k} onClick={() => on(k)}>{l}</button>)}</div>; };
export const Chip = ({ c, children }: { c?: string; children: ReactNode }) => <span className="chip">{c && <i style={{ background: c }} />}{children}</span>;
export const Ext = ({ u }: { u: string }) => { const h = safeUrl(u); return h ? <a className="ext" href={h} target="_blank" rel="noopener noreferrer"><LuLink /> فتح الرابط</a> : null; };
/** حقل نص يحفظ تلقائيًا */
export function Auto({ v, on, rows = 3, ph, label, one }: { v: string; on: (s: string) => void; rows?: number; ph?: string; label: string; one?: boolean }) {
  const [t, setT] = useState(v), tm = useRef<any>(0), last = useRef(v), fn = useRef(on); fn.current = on; useEffect(() => { if (v !== last.current) { last.current = v; setT(v); } }, [v]);
  const flush = (x: string) => { clearTimeout(tm.current); if (x !== last.current) { last.current = x; fn.current(x); } }; const cur = useRef(t); cur.current = t; useEffect(() => () => flush(cur.current), []);
  const p = { value: t, 'aria-label': label, placeholder: ph, onChange: (e: any) => { const x = e.target.value; setT(x); clearTimeout(tm.current); tm.current = setTimeout(() => flush(x), 400); }, onBlur: () => flush(t) }; return one ? <input {...p} /> : <textarea rows={rows} {...p} />;
}
export const NumIn = ({ v, on, label, w }: { v: number | null | undefined; on: (n: number | null) => void; label: string; w?: number }) => { const [t, setT] = useState<string | null>(null); return <input inputMode="decimal" aria-label={label} style={w ? { width: w } : undefined} value={t ?? (v == null ? '' : num(v, 2))} onFocus={(e: any) => e.target.select()} onChange={(e: any) => { setT(ar(e.target.value)); const s = en(e.target.value), n = parseFloat(s); on(s === '' ? null : Number.isFinite(n) ? Math.max(0, n) : v ?? null); }} onBlur={() => setT(null)} />; };
export { LuArrowDown, LuArrowUp, useVersion };
/* ================= زخارف ================= */
export const Star8 = ({ s = 24, c = 'currentColor' }: { s?: number; c?: string }) => <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={c} strokeWidth="1.2"><rect x="5.5" y="5.5" width="13" height="13" /><rect x="5.5" y="5.5" width="13" height="13" transform="rotate(45 12 12)" /><circle cx="12" cy="12" r="2.6" /></svg>;
export const Sprig = () => <svg className="sprig" viewBox="0 0 120 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"><path d="M8 32C34 30 74 26 112 8" />{[0, 1, 2, 3, 4, 5].map(i => { const x = 22 + i * 16, y = 31 - i * 3.4 - (i > 3 ? (i - 3) * 1.6 : 0); return <g key={i}><path d={`M${x} ${y}q2-11 13-13q-1 11-13 13`} /><path d={`M${x + 4} ${y}q9 6 15 1q-6-6-15-1`} /></g>; })}</svg>;
