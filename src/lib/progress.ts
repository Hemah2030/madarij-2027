import type { Rec } from './store';
import { add, bounds, daysIn, diff, dow, range, today, weekStart, type Iso } from './dates';
/* ---------- المهام المتكررة ---------- */
/** هل تقع المهمة في هذا اليوم؟ */
export function occurs(t: Rec, d: Iso): boolean {
  if (!t.date) return false; if (!t.repeat) return t.date === d;
  if (d < t.date || (t.until && d > t.until)) return false; if ((t.skip ?? []).includes(d)) return false;
  if (t.repeat === 'daily') return true;
  if (t.repeat === 'weekly') return t.days?.length ? t.days.includes(dow(d)) : dow(d) === dow(t.date);
  if (t.repeat === 'monthly') { const want = +t.date.slice(8), last = daysIn(+d.slice(0, 4), +d.slice(5, 7)); return +d.slice(8) === Math.min(want, last); }
  if (t.repeat === 'yearly') return d.slice(5) === t.date.slice(5) || (t.date.slice(5) === '02-29' && d.slice(5) === '02-28' && daysIn(+d.slice(0, 4), 2) === 28);
  return false;
}
export const doneOn = (t: Rec, d: Iso): boolean => (t.repeat ? !!t.doneDates?.includes(d) : !!t.done);
export const toggleDone = (t: Rec, d: Iso): Record<string, any> => t.repeat
  ? { doneDates: doneOn(t, d) ? t.doneDates.filter((x: Iso) => x !== d) : [...(t.doneDates ?? []), d] }
  : t.done ? { done: false, doneAt: null, ...(t.projectId ? { stage: 'تنفيذ' } : {}) } : { done: true, doneAt: today(), ...(t.projectId ? { stage: 'مكتمل' } : {}) };
/** المخطط والمنجز في فترة */
export function planVsDone(tasks: Rec[], a: Iso, b: Iso): { plan: number; done: number } {
  let plan = 0, done = 0; for (const t of tasks) {
    if (t.repeat) { if (!t.date || t.date > b) continue; for (const d of range(a > t.date ? a : t.date, b)) if (occurs(t, d)) { plan++; if (doneOn(t, d)) done++; } }
    else if (t.done && t.doneAt >= a && t.doneAt <= b) { plan++; done++; } else if (t.date >= a && t.date <= b) { if (!t.done) plan++; else if (t.doneAt > b) plan++; }
  } return { plan, done };
}
/* ---------- الأهداف ---------- */
export interface Ctx { goals: Rec[]; tasks: Rec[] }
/**
 * نسبة الهدف = متوسط وحداته: كل خطوة وحدة، وكل مهمة غير متكررة وحدة، وكل هدف فرعي وحدة بنسبته، والمؤشر الرقمي وحدة.
 * المهام المتكررة لا نهاية لها فلا تدخل في النسبة، ويُعرض عدد مرات إنجازها جهدًا داعمًا.
 */
export function goalProgress(g: Rec, c: Ctx, seen: Set<string> = new Set()): number {
  if (g.status === 'مكتمل') return 1; if (seen.has(g.id)) return 0; const s2 = new Set(seen).add(g.id); const u: number[] = [];
  (g.steps ?? []).forEach((s: any) => u.push(s.done ? 1 : 0));
  c.tasks.forEach(t => { if (t.goalId === g.id && !t.repeat) u.push(t.done ? 1 : 0); });
  c.goals.forEach(x => { if (x.parentId === g.id && x.id !== g.id && x.status !== 'ملغى') u.push(goalProgress(x, c, s2)); });
  if (+g.target > 0) u.push(Math.min(1, Math.max(0, (+g.current || 0) / +g.target)));
  return u.length ? u.reduce((a, b) => a + b, 0) / u.length : 0;
}
/** أثر المهمة: كم تضيف إلى هدفها وإلى كل هدف أعلى منه */
export function impact(t: Rec, c: Ctx): { goal: Rec; delta: number }[] {
  if (!t.goalId) return []; const on: Ctx = { goals: c.goals, tasks: c.tasks.map(x => (x.id === t.id ? { ...x, done: true } : x)) }, off: Ctx = { goals: c.goals, tasks: c.tasks.map(x => (x.id === t.id ? { ...x, done: false } : x)) };
  const out: { goal: Rec; delta: number }[] = []; let g = c.goals.find(x => x.id === t.goalId); const seen = new Set<string>();
  while (g && !seen.has(g.id)) { seen.add(g.id); out.push({ goal: g, delta: goalProgress(g, on) - goalProgress(g, off) }); g = c.goals.find(x => x.id === g!.parentId); } return out;
}
export const effort = (g: Rec, tasks: Rec[]) => tasks.filter(t => t.goalId === g.id && t.repeat).reduce((n, t) => n + (t.doneDates?.length ?? 0), 0);
export function descendants(id: string, goals: Rec[]): Set<string> { const s = new Set([id]); let n = 0; while (n !== s.size) { n = s.size; goals.forEach(g => { if (s.has(g.parentId)) s.add(g.id); }); } return s; }
/* ---------- المشاريع ---------- */
export const STAGES = ['فكرة', 'تخطيط', 'تنفيذ', 'مراجعة', 'نشر', 'مكتمل'];
export function projectProgress(p: Rec, tasks: Rec[]): number { const k = tasks.filter(t => t.projectId === p.id && !t.repeat); if (p.stage === 'مكتمل') return 1; return k.length ? k.filter(t => t.done).length / k.length : 0; }
/* ---------- العادات ---------- */
const isRest = (h: Rec, d: Iso) => (h.rest ?? []).includes(d);
/** اليوم المطلوب للعادة اليومية: من أيامها المحددة وليس يوم راحة */
export const due = (h: Rec, d: Iso) => d >= (h.start || '0') && (!h.end || d <= h.end) && !isRest(h, d) && (h.freq === 'يومية' ? !h.days?.length || h.days.includes(dow(d)) : true);
export function habitStats(h: Rec, a: Iso, b: Iso, now = today()): { done: number; plan: number; rate: number } {
  const from = h.start > a ? h.start : a, to = b < now ? b : now; if (from > to) return { done: 0, plan: 0, rate: 0 }; const log: Iso[] = h.log ?? []; let done = 0, plan = 0;
  if (h.freq === 'يومية') for (const d of range(from, to)) { const on = log.includes(d); if (due(h, d) && !(d === now && !on)) { plan++; if (on) done++; } }
  else {
    const per = h.freq === 'أسبوعية' ? 'week' : 'month', times = Math.max(1, +h.times || 1); let x = from;
    while (x <= to) { const [s, e] = bounds(per as any, x), inn = log.filter(d => d >= s && d <= e && d >= from && d <= to).length; if (e <= to || inn >= times) { plan += times; done += Math.min(times, inn); } else { plan += inn; done += inn; } x = add(e, 1); }
  }
  return { done, plan, rate: plan ? done / plan : 0 };
}
/** الاستمرارية: أيام الراحة والأيام غير المحددة لا تقطع السلسلة، ولا يقطعها يوم لم ينتهِ بعد */
export function streak(h: Rec, now = today()): number {
  const log = new Set<Iso>(h.log ?? []); let n = 0;
  if (h.freq === 'يومية') { for (let d = now, i = 0; i < 800 && d >= (h.start || '0'); i++, d = add(d, -1)) { if (log.has(d)) n++; else if (due(h, d) && d !== now) break; } return n; }
  const per = h.freq === 'أسبوعية' ? 'week' : 'month', times = Math.max(1, +h.times || 1); let x = now;
  for (let i = 0; i < 120; i++) { const [s, e] = bounds(per as any, x); if (e < (h.start || '0')) break; const k = [...log].filter(d => d >= s && d <= e).length; if (k >= times) n++; else if (i) break; x = add(s, -1); } return n;
}
/* ---------- المال ---------- */
export function allowance(c: { amount: number; start: Iso; end: Iso }, tx: Rec[], now = today()) {
  const total = diff(c.start, c.end) + 1; const spent = tx.filter(t => t.type === 'مصروف' && t.kind !== 'ثابت' && t.date >= c.start && t.date <= c.end).reduce((s, t) => s + (+t.amount || 0), 0);
  const ref = now < c.start ? c.start : now, left = Math.max(0, diff(ref, c.end) + 1), balance = c.amount - spent;
  const spentToday = tx.filter(t => t.type === 'مصروف' && t.kind !== 'ثابت' && t.date === now && now >= c.start && now <= c.end).reduce((s, t) => s + (+t.amount || 0), 0);
  const perDay = left ? Math.max(0, (balance + spentToday) / left) : 0; return { total, left, spent, balance, base: total > 0 ? c.amount / total : 0, perDay, todayLeft: perDay - spentToday, spentToday };
}
/* ---------- المراجعة المتباعدة (SM-2 مبسطة) ---------- */
export function sm2(c: Rec, q: 0 | 1 | 2 | 3, now = today()) {
  let ease = c.ease ?? 2.5, reps = c.reps ?? 0, gap = c.gap ?? 0;
  if (q === 0) { reps = 0; gap = 1; ease = Math.max(1.3, ease - 0.2); }
  else { if (q === 1) ease = Math.max(1.3, ease - 0.15); if (q === 3) ease += 0.1; gap = reps === 0 ? (q === 3 ? 3 : 1) : reps === 1 ? (q === 1 ? 3 : 6) : Math.round(gap * (q === 1 ? 1.2 : ease)); reps++; }
  return { ease, reps, gap, due: add(now, gap), last: now };
}
export const QUNIT: Record<string, number> = { 'جزء': 1, 'حزب': 0.5, 'نصف حزب': 0.25, 'ربع': 0.125, 'وجه': 1 / 20 };
export const toJuz = (l: Rec) => (+l.amount || 0) * (QUNIT[l.unit] ?? 0);
export { weekStart };
