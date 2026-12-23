import { useMemo, useState, type ReactNode } from 'react';
import { LuArrowUpLeft, LuCalendarClock, LuPlus, LuRepeat, LuTarget } from 'react-icons/lu';
import { add as addRec, get, list, patch, patchMany, useCol, type Rec } from '../lib/store';
import { add, short, time12, today } from '../lib/dates';
import { doneOn, impact, occurs, toggleDone } from '../lib/progress';
import { pct } from '../lib/num';
import { closeModal, Grip, openModal, reorder, Tick, toast } from './kit';
import { openRec } from './collection';
import { AREA_COLOR } from '../data/schema';
export const PR: Record<string, number> = { 'عالية': 0, 'متوسطة': 1, 'عادية': 2 };
export const dayTasks = (tasks: Rec[], d: string) => tasks.filter(t => !t.later && occurs(t, d));
export const overdue = (tasks: Rec[], d = today()) => tasks.filter(t => t.date && t.date < d && !t.repeat && !t.done && !t.later);
export function tickTask(t: Rec, d: string) {
  const was = doneOn(t, d), c = { goals: list('goals'), tasks: list('tasks') }, im = !was && !t.repeat ? impact(t, c) : []; patch(t.id, toggleDone(t, d));
  if (!was) { const top = im[im.length - 1]; toast(top && top.delta >= 0.005 ? `أحسنتِ. قرّبتكِ هذه المهمة ${pct(top.delta)} من «${top.goal.title}»` : 'أحسنتِ، خطوة مباركة', () => patch(t.id, { done: t.done ?? false, doneAt: t.doneAt ?? null, doneDates: t.doneDates ?? [], ...(t.stage ? { stage: t.stage } : {}) })); }
}
export function Impact({ t }: { t: Rec }) { const goals = useCol('goals'), tasks = useCol('tasks'), im = useMemo(() => impact(t, { goals, tasks }), [t, goals, tasks]); if (!im.length) return null; return <div className="impact"><b><LuArrowUpLeft /> أثر هذه المهمة</b><ol>{im.map(x => <li key={x.goal.id}><span>{x.goal.title} <small>({x.goal.horizon})</small></span><strong>{t.repeat ? 'جهد متواصل' : x.delta < 0.005 ? 'أقل من ١٪' : '+' + pct(x.delta)}</strong></li>)}</ol></div>; }
export const openTask = (t: Rec) => openRec(t, <TaskExtra id={t.id} />);
const TaskExtra = ({ id }: { id: string }) => { const t = useCol('tasks').find(x => x.id === id); if (!t) return null; return <><Impact t={t} />{!t.repeat && !t.done && <div className="acts">{[['اليوم', today()], ['غدًا', add(today(), 1)], ['بعد أسبوع', add(today(), 7)]].map(([l, d]) => t.date !== d && <button key={l} className="btn" onClick={() => { patch(id, { date: d, later: false }); toast('نُقلت إلى ' + l); }}><LuCalendarClock /> {l}</button>)}{!t.later && <button className="btn" onClick={() => { patch(id, { later: true, date: '' }); toast('في قائمة الانتظار، بلا استعجال'); }}>قائمة الانتظار</button>}</div>}</>; };
export function TaskRow({ t, d, drag, extra }: { t: Rec; d: string; drag?: (to: string) => void; extra?: ReactNode; key?: any }) {
  const on = doneOn(t, d), g = get(t.goalId);
  return <div className={'task' + (on ? ' done' : '')} data-item data-drop={drag ? 't:' + t.id : undefined} style={{ '--ac': AREA_COLOR[t.area] ?? 'var(--line)' }}>{drag && <Grip on={drag} />}<Tick on={on} set={() => tickTask(t, d)} label={`إنجاز ${t.title}`} /><button className="tt" onClick={() => openTask(t)}><span>{t.title}</span><small>{t.priority === 'عالية' && <em>أولوية عالية</em>}{t.time && <span>{time12(t.time)}</span>}{t.repeat && <span><LuRepeat /> متكررة</span>}{g && <span><LuTarget /> {g.title}</span>}{!t.repeat && t.date && t.date !== d && <span>{short(t.date)}</span>}</small></button>{extra}</div>;
}
/** ترتيب يدوي محفوظ */
export function reorderTasks(rows: Rec[], id: string, to: string) { const a = rows.findIndex(r => r.id === id), b = rows.findIndex(r => 't:' + r.id === to); if (a < 0 || b < 0) return; patchMany(reorder(rows, a, b).map((r, i) => ({ id: r.id, p: { sort: i + 1 } }))); }
export const sortTasks = (a: Rec[], d: string) => [...a].sort((x, y) => +doneOn(x, d) - +doneOn(y, d) || (x.sort ?? 999) - (y.sort ?? 999) || (PR[x.priority] ?? 2) - (PR[y.priority] ?? 2) || (x.time || '99').localeCompare(y.time || '99'));
export function QuickTask({ date, preset = {}, ph = 'مهمة جديدة ثم إدخال' }: { date: string; preset?: any; ph?: string }) { const [v, set] = useState(''); const go = (e: any) => { e.preventDefault(); if (!v.trim()) return; addRec('tasks', { title: v.trim(), date, priority: 'عادية', repeat: '', ...preset }); set(''); }; return <form className="quick" onSubmit={go}><input value={v} onChange={(e: any) => set(e.target.value)} placeholder={ph} aria-label="مهمة جديدة" /><button className="ico" aria-label="إضافة المهمة"><LuPlus /></button></form>; }
/** ترحيل المهام بعد الموافقة فقط */
export function openRollover() { const id = openModal('مهام من أيام سابقة', <Roll done={() => closeModal(id)} />); }
function Roll({ done }: { done: () => void }) {
  const rows = overdue(useCol('tasks')), [off, setOff] = useState<string[]>([]), sel = rows.filter(r => !off.includes(r.id)); const mv = (p: any, m: string) => { const old = sel.map(t => ({ id: t.id, p: { date: t.date, later: t.later ?? false } })); patchMany(sel.map(t => ({ id: t.id, p }))); toast(m, () => patchMany(old)); if (sel.length === rows.length) done(); };
  if (!rows.length) return <p className="lead">لا مهام معلّقة. طابت أيامك.</p>;
  return <div><p className="lead">لا شيء ينتقل دون موافقتك. اختاري ما يناسب، واتركي الباقي بلا حرج.</p><div className="picks">{rows.map(t => <label key={t.id}><input type="checkbox" checked={!off.includes(t.id)} onChange={() => setOff(off.includes(t.id) ? off.filter(x => x !== t.id) : [...off, t.id])} /><span>{t.title}<small>{short(t.date)}</small></span></label>)}</div><div className="acts"><button className="btn primary" disabled={!sel.length} onClick={() => mv({ date: today() }, 'انتقلت إلى اليوم')}>إلى اليوم</button><button className="btn" disabled={!sel.length} onClick={() => mv({ date: add(today(), 1) }, 'انتقلت إلى الغد')}>إلى الغد</button><button className="btn" disabled={!sel.length} onClick={() => mv({ date: '', later: true }, 'انتقلت إلى قائمة الانتظار')}>إلى قائمة الانتظار</button></div></div>;
}
