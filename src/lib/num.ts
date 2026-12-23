/** الأرقام العربية: العرض دائمًا ٠١٢٣، والإدخال يقبل الصيغتين. */
const D = '٠١٢٣٤٥٦٧٨٩';
export const ar = (v: unknown): string => String(v ?? '').replace(/\d/g, d => D[+d]);
export const en = (v: unknown): string =>
  String(v ?? '').replace(/[٠-٩]/g, d => String(D.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/٫/g, '.').replace(/[٬,،\s]/g, '');
export const toNum = (v: unknown): number => { const n = parseFloat(en(v)); return Number.isFinite(n) ? n : 0; };
export const fix = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
export const num = (n: number, d = 1): string => ar(fix(n, d).toString().replace(/\B(?=(\d{3})+(?!\d)(?=\.|$))/g, '٬').replace('.', '٫'));
export const pct = (r: number): string => ar(Math.round(Math.max(0, r) * 100)) + '٪';
export const money = (n: number) => num(n, 2) + ' ر.س';
/** صياغة العدد مع المعدود: plural(3,'مهمة','مهمتان','مهام','مهمة') */
export function plural(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 0) return `لا ${few}`;
  if (n === 1) return `${one} واحدة`.replace(/^(يوم|هدف|موعد|إنجاز|ورد|كتاب|مشروع|جزء|شاهد|وجه|يوم) واحدة/, '$1 واحد');
  if (n === 2) return two;
  const r = n % 100;
  return `${num(n)} ${r >= 3 && r <= 10 ? few : many}`;
}
export const awrad = (n: number) => plural(n, 'ورد', 'وردان', 'أوراد', 'وردًا');
export const awjuh = (n: number) => plural(n, 'وجه', 'وجهان', 'أوجه', 'وجهًا');
export const days = (n: number) => plural(n, 'يوم', 'يومان', 'أيام', 'يومًا');
/** تطبيع للبحث: إزالة التشكيل وتوحيد الهمزات والأرقام */
export const norm = (s: unknown): string =>
  String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, d => String(D.indexOf(d))).toLowerCase().trim();
