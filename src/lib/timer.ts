import { useSyncExternalStore } from 'react';
import { add, get, patch } from './store';
import { today } from './dates';
import { toast } from '../ui/kit';
/** مؤقت مستقل عن الصفحات: يستند إلى وقت الانتهاء، فلا يتأثر بالتنقل أو إغلاق الشاشة */
export interface T { mode: 'focus' | 'rest'; kind: string; len: number; end: number; left: number; run: boolean; title: string; taskId: string }
const K = 'madarij-timer', DEF: T = { mode: 'focus', kind: 'بومودورو', len: 25, end: 0, left: 25 * 60, run: false, title: '', taskId: '' };
let t: T = DEF; try { t = { ...DEF, ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { /* لا تخزين */ }
const subs = new Set<() => void>(); const set = (p: Partial<T>) => { t = { ...t, ...p }; try { localStorage.setItem(K, JSON.stringify(t)); } catch { /* لا تخزين */ } subs.forEach(f => f()); };
let au: AudioContext | null = null; const chime = () => { try { au ??= new AudioContext(); [523, 659, 784].forEach((f, i) => { const o = au!.createOscillator(), g = au!.createGain(), s = au!.currentTime + i * 0.28; o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.16, s + 0.03); g.gain.exponentialRampToValueAtTime(0.001, s + 1.1); o.connect(g).connect(au!.destination); o.start(s); o.stop(s + 1.2); }); } catch { /* الصوت غير متاح */ } };
const log = (mins: number) => { if (mins < 1) return; add('sessions', { title: t.title || get(t.taskId)?.title || 'جلسة تركيز', date: today(), mins, kind: t.kind, area: get(t.taskId)?.area ?? '', taskId: t.taskId }); };
setInterval(() => { if (!t.run) return; const left = Math.max(0, Math.round((t.end - Date.now()) / 1000)); if (left <= 0) { chime(); if (t.mode === 'focus') { log(t.len); toast('انتهت الجلسة وسُجّلت. خذي نفسًا هادئًا'); } else toast('انتهت الراحة. متى ما كنتِ مستعدة'); set({ run: false, left: t.len * 60 }); } else set({ left }); }, 500);
export const timer = {
  start: () => { try { au ??= new AudioContext(); au.resume(); } catch { /* الصوت غير متاح */ } set({ run: true, end: Date.now() + t.left * 1000 }); }, pause: () => set({ run: false }), reset: () => set({ run: false, left: t.len * 60 }),
  setup: (p: Partial<T>) => { const len = p.len ?? t.len; set({ ...p, len, run: false, left: len * 60 }); }, meta: (p: Partial<T>) => set(p),
  finish: () => { const m = Math.round((t.len * 60 - t.left) / 60); if (t.mode === 'focus') { log(m); toast(m ? 'سُجّلت الجلسة' : 'الجلسة أقصر من دقيقة، لم تُسجّل'); } set({ run: false, left: t.len * 60 }); },
};
export const useTimer = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => t);
export { patch };
