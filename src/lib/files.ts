import { all, allFiles, mergeSnap, putFile, replaceAll, snapshot, type Snapshot } from './store';
import { today } from './dates';
import { ar } from './num';
/* ---------- التنزيل ---------- */
export async function download(name: string, data: Blob | string, type = 'text/plain;charset=utf-8'): Promise<boolean> {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  if (__ARTIFACT__) { const d = await (window as any).claude?.use?.('downloads'); if (!d) throw new Error('التنزيل غير متاح في هذا العرض'); try { await d.save({ filename: name, data: blob }); return true; } catch { return false; } }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4); return true;
}
const b64 = (b: ArrayBuffer | Uint8Array) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/* ---------- النسخ الاحتياطي ---------- */
export async function backup(withFiles = true) {
  const s = snapshot(); return JSON.stringify({ app: 'madarij-2027', version: 1, exportedAt: new Date().toISOString(), ...s, files: withFiles ? (await allFiles()).map(f => ({ id: f.id, name: f.name, type: f.type, b64: b64(f.data) })) : [] });
}
export function readBackup(txt: string): Snapshot & { files: any[]; exportedAt?: string } {
  let j: any; try { j = JSON.parse(txt); } catch { throw new Error('الملف ليس بصيغة JSON صحيحة'); }
  if (j?.app !== 'madarij-2027' || !Array.isArray(j.records)) throw new Error('هذا الملف ليس نسخة احتياطية من مَدَارِج');
  const records = j.records.filter((r: any) => r && typeof r.id === 'string' && typeof r.col === 'string').map((r: any) => ({ ...r, createdAt: +r.createdAt || Date.now(), updatedAt: +r.updatedAt || Date.now() }));
  return { records, tombs: Array.isArray(j.tombs) ? j.tombs.filter((t: any) => typeof t?.id === 'string' && +t.at) : [], files: Array.isArray(j.files) ? j.files : [], exportedAt: j.exportedAt };
}
export async function applyBackup(b: ReturnType<typeof readBackup>, mode: 'replace' | 'merge') {
  for (const f of b.files) if (f?.id && f.b64) await putFile(new Blob([unb64(f.b64)], { type: f.type }), f.name, f.id);
  await replaceAll(mode === 'replace' ? { records: b.records, tombs: b.tombs } : mergeSnap(snapshot(), b));
}
/* ---------- CSV و Excel ---------- */
export type Table = { name: string; head: string[]; rows: (string | number)[][] };
/** منع تنفيذ الصيغ عند فتح CSV في برامج الجداول */
const safe = (v: string | number) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v));
export const csv = (t: Table) => '\uFEFF' + [t.head, ...t.rows].map(r => r.map(c => `"${safe(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (u: Uint8Array) => { let c = ~0; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files: { name: string; text: string }[]): Uint8Array {
  const E = new TextEncoder(), parts: Uint8Array[] = [], cen: Uint8Array[] = []; let off = 0;
  for (const f of files) {
    const n = E.encode(f.name), d = E.encode(f.text), c = crc(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x800, true); z.setUint16(14, 0x21, true); z.setUint32(16, c, true); z.setUint32(20, d.length, true); z.setUint32(24, d.length, true); z.setUint16(28, n.length, true); z.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, d); cen.push(new Uint8Array(z.buffer), n); off += 30 + n.length + d.length;
  }
  const cs = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const o = new Uint8Array(off + cs + 22); let p = 0; for (const x of [...parts, ...cen, new Uint8Array(e.buffer)]) { o.set(x, p); p += x.length; } return o;
}
const esc = (s: unknown) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
export function xlsx(tables: Table[]): Blob {
  const used = new Set<string>(); const names = tables.map(t => { let n = t.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'ورقة', k = n, i = 2; while (used.has(k)) k = n + ' ' + i++; used.add(k); return k; });
  const sheet = (t: Table) => {
    const w = t.head.map((h, i) => Math.min(48, Math.max(10, h.length + 4, ...t.rows.slice(0, 200).map(r => String(r[i] ?? '').length + 2))));
    const row = (r: (string | number)[], y: number, s: number) => `<row r="${y}">${r.map((c, x) => typeof c === 'number' && Number.isFinite(c) ? `<c r="${colName(x)}${y}" s="${s}"><v>${c}</v></c>` : `<c r="${colName(x)}${y}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(c ?? '')}</t></is></c>`).join('')}</row>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${row(t.head, 1, 1)}${t.rows.map((r, i) => row(r, i + 2, 2)).join('')}</sheetData></worksheet>`;
  };
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const al = (b: string) => `<alignment horizontal="right" vertical="top" wrapText="${b}" readingOrder="2"/>`;
  return new Blob([zip([
    { name: '[Content_Types].xml', text: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${tables.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', text: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', text: `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${tables.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tables.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', text: `${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Tajawal"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tajawal"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF354B40"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">${al('0')}</xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">${al('1')}</xf></cellXfs></styleSheet>` },
    ...tables.map((t, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheet(t) })),
  ]) as any], { type: CT + 'sheet' });
}
/* ---------- ملف التقويم ICS: تنبيهات حقيقية عبر تقويم الجهاز ---------- */
export function ics(events: any[]): string {
  const E = (s: string) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'), day = (s: string) => s.replace(/-/g, '');
  const next = (s: string) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + 1); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), F: Record<string, string> = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }, W = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const fold = (l: string) => { const o: string[] = []; let cur = '', n = 0; for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) { o.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } o.push(cur); return o.join('\r\n'); };
  const body = events.filter(e => e.date).flatMap(e => ['BEGIN:VEVENT', `UID:${e.id}@madarij`, `DTSTAMP:${stamp}`,
    e.time ? `DTSTART:${day(e.date)}T${e.time.replace(':', '')}00` : `DTSTART;VALUE=DATE:${day(e.date)}`,
    ...(e.time && e.end > e.time ? [`DTEND:${day(e.date)}T${e.end.replace(':', '')}00`] : e.time ? [] : [`DTEND;VALUE=DATE:${next(e.date)}`]),
    `SUMMARY:${E(e.title)}`, ...(e.place ? [`LOCATION:${E(e.place)}`] : []), ...(e.note ? [`DESCRIPTION:${E(e.note)}`] : []),
    ...(F[e.repeat] ? [`RRULE:FREQ=${F[e.repeat]}${e.repeat === 'weekly' && e.days?.length ? ';BYDAY=' + e.days.map((d: number) => W[d]).join(',') : ''}${e.until ? ';UNTIL=' + day(e.until) + (e.time ? 'T235959' : '') : ''}`] : []),
    ...(e.remind !== '' && e.remind != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${E(e.title)}`, `TRIGGER:-PT${+e.remind}M`, 'END:VALARM'] : []), 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Madarij 2027//AR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:مَدَارِج ٢٠٢٧', ...body, 'END:VCALENDAR'].map(fold).join('\r\n');
}
/* ---------- تصغير الصور قبل الحفظ ---------- */
export async function shrink(f: File, max = 1600): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)/.test(f.type) || f.size < 250_000) return f;
  try { const b = await createImageBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); const r = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', 0.85)); return r && r.size < f.size ? r : f; } catch { return f; }
}
export const stampName = (base: string, ext: string) => `${base} ${ar(today()).replace(/\//g, '-')}.${ext}`;
/* ---------- التشفير ---------- */
const key = async (pass: string, salt: Uint8Array) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as any, iterations: 310_000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const pipe = async (d: Uint8Array, s: any) => new Uint8Array(await new Response(new Blob([d as any]).stream().pipeThrough(s)).arrayBuffer());
export async function encrypt(txt: string, pass: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), await pipe(new TextEncoder().encode(txt), new CompressionStream('gzip')) as any);
  return JSON.stringify({ app: 'madarij-enc', v: 1, salt: b64(salt), iv: b64(iv), data: b64(d) });
}
export async function decrypt(s: string, pass: string): Promise<string> {
  const j = JSON.parse(s); if (j.app !== 'madarij-enc') throw new Error('ملف غير معروف');
  let d: ArrayBuffer; try { d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, await key(pass, unb64(j.salt)), unb64(j.data)); } catch { throw new Error('عبارة المرور غير صحيحة'); }
  return new TextDecoder().decode(await pipe(new Uint8Array(d), new DecompressionStream('gzip')));
}
/* ---------- المزامنة الاختيارية: Gist سري في حساب GitHub الخاص بالمستخدمة، مشفّر قبل مغادرة الجهاز ---------- */
export interface SyncCfg { token: string; pass: string; gist: string; last: number }
const LS = 'madarij-sync', FN = 'madarij-2027.enc.json';
export const syncCfg = (): SyncCfg | null => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } };
export const setSyncCfg = (c: SyncCfg | null) => { try { c ? localStorage.setItem(LS, JSON.stringify(c)) : localStorage.removeItem(LS); } catch { /* التخزين غير متاح */ } };
async function gh(path: string, c: SyncCfg, init: RequestInit = {}) {
  const r = await fetch('https://api.github.com' + path, { ...init, cache: 'no-store', headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.status === 401) throw new Error('رمز GitHub غير صالح'); if (r.status === 403) throw new Error('الرمز لا يملك صلاحية gist'); if (!r.ok) throw new Error('تعذّر الاتصال بـ GitHub (' + ar(r.status) + ')'); return r.json();
}
export async function syncNow(c: SyncCfg): Promise<SyncCfg> {
  if (!c.gist) { const l: any[] = await gh('/gists?per_page=100', c); c = { ...c, gist: l.find(g => g.files?.[FN])?.id ?? '' }; }
  if (c.gist) {
    const g = await gh('/gists/' + c.gist, c), f = g.files?.[FN]; let txt = f?.content; if (f?.truncated) txt = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    if (txt) await replaceAll(mergeSnap(snapshot(), JSON.parse(await decrypt(txt, c.pass))));
  }
  const body = JSON.stringify({ description: 'مَدَارِج ٢٠٢٧ — نسخة مشفرة', public: false, files: { [FN]: { content: await encrypt(JSON.stringify(snapshot()), c.pass) } } });
  const r = await gh(c.gist ? '/gists/' + c.gist : '/gists', c, { method: c.gist ? 'PATCH' : 'POST', body }); const n = { ...c, gist: r.id, last: Date.now() }; setSyncCfg(n); return n;
}
export const totalRecords = () => all().length;
