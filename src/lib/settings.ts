import { getDoc, setDoc, useDoc } from './store';
import { setHijri, type HijriCfg } from './dates';
export interface Settings { first: string; full: string; bio: string; slogan: string; phrase: string; mode: 'auto' | 'light' | 'dark'; palette: string; colors: Record<string, string>; font: string; display: string; scale: number; nav: string[]; navOff: string[]; dash: string[]; dashOff: string[]; hijri: HijriCfg; simple: boolean; notify: boolean; rollSeen: string; autosync: boolean; lastBackup: number; privateSearch: boolean; pomo: number; rest: number; reviewDays: number }
export const DASH: Record<string, string> = { top: 'أولويات اليوم', tasks: 'مهام اليوم', quran: 'الأوراد القرآنية', events: 'المواعيد القادمة', focus: 'مؤقت التركيز', goals: 'أهداف العام', life: 'جوانب الحياة', phrase: 'عبارة ملهمة', wins: 'أبرز الإنجازات', habits: 'عادات اليوم', health: 'عافيتي اليوم' };
export const PALETTES: Record<string, { name: string; c: Record<string, string> }> = {
  sage: { name: 'مريمي', c: { sage: '#839784', mist: '#C7D3C1', ivory: '#F8F5ED', sand: '#DCCDBB', gold: '#B39A70', deep: '#354B40' } },
  olive: { name: 'زيتوني', c: { sage: '#8f9473', mist: '#d5d8c0', ivory: '#f8f6ec', sand: '#ddd0b4', gold: '#b0935c', deep: '#424a30' } },
  sea: { name: 'بحري هادئ', c: { sage: '#7c959b', mist: '#c4d3d6', ivory: '#f5f6f2', sand: '#d8cfc0', gold: '#b0996f', deep: '#2f474e' } },
  rose: { name: 'وردي ترابي', c: { sage: '#a38a86', mist: '#e0cfca', ivory: '#faf5f1', sand: '#e0cdbb', gold: '#b39a70', deep: '#573f3f' } },
};
export const FONTS: Record<string, string> = { plex: 'IBM Plex Sans Arabic', tajawal: 'Tajawal', naskh: 'Noto Naskh Arabic', amiri: 'Amiri' };
export const DISPLAY: Record<string, string> = { ruqaa: 'Aref Ruqaa', amiri: 'Amiri', naskh: 'Noto Naskh Arabic', plex: 'IBM Plex Sans Arabic' };
export const DEF: Settings = { first: 'عائشة', full: 'عائشة بنت حامد البحيري', bio: 'معلمة خبيرة في التربية الخاصة والإعاقة الفكرية، ومؤلفة', slogan: 'عامٌ من السعي المبارك والأثر الممتد', phrase: 'عامٌ من السعي المبارك والأثر الممتد', mode: 'auto', palette: 'sage', colors: {}, font: 'plex', display: 'ruqaa', scale: 1, nav: [], navOff: [], dash: Object.keys(DASH), dashOff: ['habits', 'health'], hijri: { cal: 'islamic-umalqura', offset: 0 }, simple: false, notify: false, rollSeen: '', autosync: false, lastBackup: 0, privateSearch: false, pomo: 25, rest: 5, reviewDays: 30 };
export const useSettings = () => { const [s, set] = useDoc<Settings>('settings', DEF); setHijri(s.hijri); return [s, set] as [Settings, (p: Partial<Settings>) => void]; };
export const settings = () => getDoc<Settings>('settings', DEF);
const mix = (a: string, b: string, k: number) => { const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v * (1 - k) + y[i] * k).toString(16).padStart(2, '0')).join(''); };
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** يضمن بقاء النص مقروءًا مهما كانت الألوان المختارة */
const readable = (c: string, bg: string, to: string, min = 4.6) => { let k = 0, x = c; while (contrast(x, bg) < min && k < 1) { k += 0.08; x = mix(c, to, Math.min(1, k)); } return x; };
export function applyTheme(s: Settings) {
  const c = { ...PALETTES[s.palette]?.c ?? PALETTES.sage.c, ...s.colors }, host = document.documentElement.dataset.theme; const dark = s.mode === 'dark' || (s.mode === 'auto' && (host ? host === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)), r = document.documentElement;
  const bg = dark ? mix(c.deep, '#0a100d', 0.62) : c.ivory, card = dark ? mix(c.deep, '#0f1613', 0.42) : mix(c.ivory, '#ffffff', 0.78), ink = dark ? mix(c.ivory, '#ffffff', 0.1) : mix(c.deep, '#101a15', 0.35), end = dark ? '#ffffff' : '#0b120e';
  const v: Record<string, string> = { sage: c.sage, mist: c.mist, sand: c.sand, gold: c.gold, deep: dark ? mix(c.deep, '#0f1613', 0.15) : c.deep, bg, card, ink, soft: readable(mix(ink, bg, 0.34), card, end), line: mix(card, dark ? c.mist : c.sage, dark ? 0.16 : 0.24), tint: mix(card, c.mist, dark ? 0.1 : 0.4), accent: readable(dark ? c.mist : c.deep, card, end), goldt: readable(c.gold, card, end), ondeep: readable(c.ivory, c.deep, '#ffffff'), c1: dark ? '#35935f' : '#2f7a50', c2: dark ? '#c4944a' : '#c08a35', c3: dark ? '#4a8bd0' : '#3a7fbd', danger: dark ? '#e59a8c' : '#9c3b2e' };
  Object.entries(v).forEach(([k, x]) => r.style.setProperty('--' + k, x)); r.style.setProperty('--font', `'${FONTS[s.font] ?? FONTS.plex}','Tajawal','Noto Naskh Arabic',Tahoma,sans-serif`); r.style.setProperty('--disp', `'${DISPLAY[s.display] ?? DISPLAY.ruqaa}','Amiri','Noto Naskh Arabic',serif`); r.style.fontSize = 16 * s.scale + 'px'; r.style.colorScheme = dark ? 'dark' : 'light'; r.dataset.mode = dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', v.deep);
}
export { setDoc };
