import { useSyncExternalStore } from 'react';
/**
 * مخزن محلي: نسخة كاملة في الذاكرة للسرعة، وكل تعديل يُكتب فورًا في IndexedDB.
 * records: كل السجلات | files: المرفقات | الحذف يترك أثرًا (tombstone) لتعمل المزامنة بدقة.
 */
export interface Rec { id: string; col: string; createdAt: number; updatedAt: number; [k: string]: any }
export interface FileRef { id: string; name: string; type: string; size: number }
const DB = 'madarij-2027';
let db: IDBDatabase | null = null;
const recs = new Map<string, Rec>();
export const tombs = new Map<string, number>();
const memFiles = new Map<string, Blob>();
const subs = new Set<() => void>();
const byCol = new Map<string, Rec[]>();
export const status = { persistent: false, saving: 0, savedAt: 0, error: '' };
const EMPTY: Rec[] = [];
export const uid = () => (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16);
const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB) : null;

const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('files', { keyPath: 'id' }); r.result.createObjectStore('tombs', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
}
export async function init(): Promise<void> {
  try {
    db = await Promise.race([open(), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 6000))]);
    status.persistent = true; await reload();
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) { status.error = String(e); }
  if (chan) chan.onmessage = () => { reload().then(() => emit()); };
}
async function reload() {
  if (!db) return;
  const t = db.transaction(['records', 'tombs']);
  const [a, b] = await Promise.all([req(t.objectStore('records').getAll()), req(t.objectStore('tombs').getAll())]);
  recs.clear(); tombs.clear(); a.forEach((r: Rec) => recs.set(r.id, r)); b.forEach((x: any) => tombs.set(x.id, x.at)); byCol.clear();
}
let version = 0;
function emit(cols?: string[]) { version++; if (cols) cols.forEach(c => byCol.delete(c)); else byCol.clear(); subs.forEach(f => f()); }
async function write(puts: Rec[], dels: { id: string; at: number }[] = [], untomb: string[] = []) {
  if (!db) return; status.saving++;
  try {
    const t = db.transaction(['records', 'tombs'], 'readwrite'), r = t.objectStore('records'), z = t.objectStore('tombs');
    puts.forEach(x => r.put(x)); dels.forEach(x => { r.delete(x.id); z.put(x); }); untomb.forEach(id => z.delete(id));
    await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
    status.savedAt = Date.now(); status.error = ''; chan?.postMessage(1);
  } catch (e) { status.error = 'تعذّر الحفظ على الجهاز: ' + e; emit([]); } finally { status.saving--; }
}
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useVersion = () => useSyncExternalStore(sub, () => version);
export const list = (col: string): Rec[] => { let a = byCol.get(col); if (!a) { a = [...recs.values()].filter(r => r.col === col).sort((x, y) => (x.order ?? x.createdAt) - (y.order ?? y.createdAt)); byCol.set(col, a.length ? a : EMPTY); a = byCol.get(col)!; } return a; };
export const useCol = (col: string) => useSyncExternalStore(sub, () => list(col));
export const get = (id?: string | null) => (id ? recs.get(id) : undefined);
export const all = () => [...recs.values()];
let stamp = 0;
export function add(col: string, data: Record<string, any> = {}): Rec {
  const now = (stamp = Math.max(Date.now(), stamp + 1)); const r: Rec = { ...data, id: data.id ?? uid(), col, createdAt: data.createdAt ?? now, updatedAt: now };
  recs.set(r.id, r); const had = tombs.delete(r.id); emit([col]); write([r], [], had ? [r.id] : []); return r;
}
export function patch(id: string, p: Record<string, any>): Rec | undefined {
  const o = recs.get(id); if (!o) return; const r = { ...o, ...p, id, col: o.col, updatedAt: Date.now() }; recs.set(id, r); emit([r.col]); write([r]); return r;
}
export function patchMany(ps: { id: string; p: Record<string, any> }[]) {
  const out: Rec[] = []; for (const { id, p } of ps) { const o = recs.get(id); if (o) { const r = { ...o, ...p, updatedAt: Date.now() }; recs.set(id, r); out.push(r); } } emit([...new Set(out.map(r => r.col))]); write(out);
}
export function remove(ids: string | string[]): Rec[] {
  const at = Date.now(), gone: Rec[] = []; for (const id of [ids].flat()) { const r = recs.get(id); if (r) { gone.push(r); recs.delete(id); tombs.set(id, at); } }
  emit([...new Set(gone.map(r => r.col))]); write([], gone.map(r => ({ id: r.id, at }))); return gone;
}
export function restore(rs: Rec[]) { const x = rs.map(r => ({ ...r, updatedAt: Date.now() })); x.forEach(r => { recs.set(r.id, r); tombs.delete(r.id); }); emit([...new Set(x.map(r => r.col))]); write(x, [], x.map(r => r.id)); }

/* سجل مفرد (إعدادات، بوصلة، ...) */
export function useDoc<T extends object>(id: string, def: T): [T, (p: Partial<T>) => void] {
  const r = useSyncExternalStore(sub, () => recs.get(id)); return [{ ...def, ...(r as any) }, p => setDoc(id, p)];
}
export const getDoc = <T extends object>(id: string, def: T): T => ({ ...def, ...(recs.get(id) as any) });
export const setDoc = (id: string, p: Record<string, any>) => { recs.has(id) ? patch(id, p) : add('doc', { ...p, id }); };

/* ---------- المرفقات ---------- */
export async function putFile(f: Blob, name: string, id = uid()): Promise<FileRef> {
  const type = f.type || 'application/octet-stream';
  if (db) { const data = await f.arrayBuffer(); const t = db.transaction('files', 'readwrite'); t.objectStore('files').put({ id, name, type, data }); await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); }
  else memFiles.set(id, f);
  return { id, name, type, size: f.size };
}
export async function getFile(id: string): Promise<Blob | null> {
  if (!db) return memFiles.get(id) ?? null;
  const r: any = await req(db.transaction('files').objectStore('files').get(id)); return r ? new Blob([r.data], { type: r.type }) : null;
}
export async function allFiles(): Promise<{ id: string; name: string; type: string; data: ArrayBuffer }[]> { return db ? req(db.transaction('files').objectStore('files').getAll()) : []; }
/** إزالة مرفقات لم يعد أي سجل يشير إليها */
export async function purgeFiles(): Promise<number> {
  if (!db) return 0; const keys = (await req(db.transaction('files').objectStore('files').getAllKeys())) as string[]; if (!keys.length) return 0;
  const txt = JSON.stringify(all()), dead = keys.filter(k => !txt.includes(k)); if (dead.length) { const s = db.transaction('files', 'readwrite').objectStore('files'); dead.forEach(k => s.delete(k)); } return dead.length;
}
/* ---------- الاستبدال والدمج ---------- */
export interface Snapshot { records: Rec[]; tombs: { id: string; at: number }[] }
export const snapshot = (): Snapshot => ({ records: all(), tombs: [...tombs].map(([id, at]) => ({ id, at })) });
/** دمج: الأحدث يفوز لكل سجل، والحذف يُحترم إن كان أحدث من آخر تعديل */
export function mergeSnap(a: Snapshot, b: Snapshot): Snapshot {
  const t = new Map<string, number>(); [...a.tombs, ...b.tombs].forEach(x => t.set(x.id, Math.max(t.get(x.id) ?? 0, x.at)));
  const m = new Map<string, Rec>(); [...a.records, ...b.records].forEach(r => { const o = m.get(r.id); if (!o || r.updatedAt > o.updatedAt) m.set(r.id, r); });
  const records = [...m.values()].filter(r => { const at = t.get(r.id); if (at === undefined) return true; if (at >= r.updatedAt) return false; t.delete(r.id); return true; });
  return { records, tombs: [...t].filter(([id]) => !records.some(r => r.id === id)).map(([id, at]) => ({ id, at })) };
}
export async function replaceAll(s: Snapshot) {
  recs.clear(); tombs.clear(); s.records.forEach(r => recs.set(r.id, r)); s.tombs.forEach(x => tombs.set(x.id, x.at));
  if (db) { const t = db.transaction(['records', 'tombs'], 'readwrite'), r = t.objectStore('records'), z = t.objectStore('tombs'); r.clear(); z.clear(); s.records.forEach(x => r.put(x)); s.tombs.forEach(x => z.put(x)); await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); chan?.postMessage(1); }
  emit();
}
