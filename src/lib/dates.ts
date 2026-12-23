import { ar } from './num';
/** كل التواريخ نصوص YYYY-MM-DD بالتوقيت المحلي، تفاديًا لانزياح المناطق الزمنية. */
export type Iso = string;
const p2 = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date): Iso => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = (): Iso => iso(new Date());
export const D = (s: Iso): Date => { const [y, m, d] = s.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1, 12); };
export const add = (s: Iso, n: number): Iso => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s: Iso, n: number): Iso => { const d = D(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, daysIn(d.getFullYear(), d.getMonth() + 1))); return iso(d); };
export const diff = (a: Iso, b: Iso): number => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
const ymd = (s: Iso): [number, number, number] => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };
export const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
export const dow = (s: Iso) => D(s).getDay();
export const range = (a: Iso, b: Iso): Iso[] => { const o: Iso[] = []; for (let x = a; x <= b && o.length < 1200; x = add(x, 1)) o.push(x); return o; };
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const DAYS1 = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const QUARTERS = ['الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الرابع'];
export const HMONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
/** بداية الأسبوع الأحد */
export const weekStart = (s: Iso) => add(s, -dow(s));
export const quarterOf = (s: Iso) => Math.floor((+s.slice(5, 7) - 1) / 3) + 1;
/** الأسبوع الأول هو الذي يضم ١ يناير */
export function weekNo(s: Iso): { y: number; w: number } {
  const ws = weekStart(s), end = add(ws, 6), y = +end.slice(0, 4);
  return { y, w: diff(weekStart(`${y}-01-01`), ws) / 7 + 1 };
}
export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
export function bounds(p: Period, s: Iso): [Iso, Iso] {
  const y = s.slice(0, 4), m = +s.slice(5, 7);
  if (p === 'day') return [s, s];
  if (p === 'week') return [weekStart(s), add(weekStart(s), 6)];
  if (p === 'month') return [`${y}-${p2(m)}-01`, `${y}-${p2(m)}-${p2(daysIn(+y, m))}`];
  if (p === 'quarter') { const q = quarterOf(s), a = q * 3 - 2; return [`${y}-${p2(a)}-01`, `${y}-${p2(a + 2)}-${p2(daysIn(+y, a + 2))}`]; }
  return [`${y}-01-01`, `${y}-12-31`];
}
export const shift = (p: Period, s: Iso, n: number): Iso =>
  p === 'day' ? add(s, n) : p === 'week' ? add(s, 7 * n) : addMonths(s, n * (p === 'month' ? 1 : p === 'quarter' ? 3 : 12));
export const periodKey = (p: Period, s: Iso) => `${p}:${bounds(p, s)[0]}`;
export function periodLabel(p: Period, s: Iso): string {
  const y = ar(s.slice(0, 4));
  if (p === 'day') return `${DAYS[dow(s)]} ${greg(s)}`;
  if (p === 'week') { const [a, b] = bounds('week', s); return `الأسبوع ${ar(weekNo(s).w)}: ${short(a)} – ${short(b)}`; }
  if (p === 'month') return `${MONTHS[+s.slice(5, 7) - 1]} ${y}`;
  if (p === 'quarter') return `${QUARTERS[quarterOf(s) - 1]} ${y}`;
  return `عام ${y}`;
}
export const greg = (s: Iso) => s ? `${ar(+s.slice(8))} ${MONTHS[+s.slice(5, 7) - 1]} ${ar(s.slice(0, 4))}` : '';
export const short = (s: Iso) => s ? `${ar(+s.slice(8))} ${MONTHS[+s.slice(5, 7) - 1]}` : '';
export const time12 = (t: string) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${ar(h % 12 || 12)}:${ar(p2(m))} ${h < 12 ? 'ص' : 'م'}`; };

/* ---------- التقويم الهجري ---------- */
export interface HijriCfg { cal: 'islamic-umalqura' | 'islamic-civil' | 'islamic-tbla'; offset: number }
let cfg: HijriCfg = { cal: 'islamic-umalqura', offset: 0 };
let fmtr: Intl.DateTimeFormat | null = null;
const cache = new Map<string, H>();
export interface H { y: number; m: number; d: number }
export function setHijri(c: HijriCfg) { if (c.cal !== cfg.cal || c.offset !== cfg.offset) { cfg = { ...c }; fmtr = null; cache.clear(); } }
/** حساب مدني احتياطي إن لم يدعم المتصفح التقويم */
function civil(s: Iso): H {
  const jd = Math.floor(Date.UTC(...ymd(s)) / 864e5) + 2440588;
  let l = jd - 1948440 + 10632; const n = Math.floor((l - 1) / 10631); l = l - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l) / 709);
  return { m, d: l - Math.floor((709 * m) / 24), y: 30 * n + j - 30 };
}
export function hijri(s: Iso): H {
  const hit = cache.get(s); if (hit) return hit;
  const x = cfg.offset ? add(s, cfg.offset) : s; let r: H;
  try {
    fmtr ??= new Intl.DateTimeFormat(`en-u-ca-${cfg.cal}-nu-latn`, { day: 'numeric', month: 'numeric', year: 'numeric' });
    if (fmtr.resolvedOptions().calendar !== cfg.cal) throw 0;
    const o: Record<string, number> = {}; for (const p of fmtr.formatToParts(D(x))) o[p.type] = parseInt(p.value);
    if (!o.year || !o.month || !o.day) throw 0;
    r = { y: o.year, m: o.month, d: o.day };
  } catch { r = civil(x); }
  cache.set(s, r); return r;
}
export const hij = (s: Iso) => { const h = hijri(s); return `${ar(h.d)} ${HMONTHS[h.m - 1]} ${ar(h.y)}هـ`; };
export const hijShort = (s: Iso) => { const h = hijri(s); return h.d === 1 ? `١ ${HMONTHS[h.m - 1]}` : ar(h.d); };
/** أول يوم ميلادي يوافق يومًا هجريًا داخل مدى */
export const findHijri = (m: number, d: number, from: Iso, to: Iso): Iso | null => { for (let x = from; x <= to; x = add(x, 1)) { const h = hijri(x); if (h.m === m && h.d === d) return x; } return null; };
