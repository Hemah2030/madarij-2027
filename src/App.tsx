import { Component, useEffect, useMemo, useState } from 'react';
import { LuLayoutGrid, LuListTodo, LuPlus, LuSearch } from 'react-icons/lu';
import { all, list, status, useVersion, type Rec } from './lib/store';
import { add, bounds, greg, short, today } from './lib/dates';
import { ar, norm } from './lib/num';
import { applyTheme, settings, useSettings } from './lib/settings';
import { occurs, doneOn } from './lib/progress';
import { plain } from './lib/sanitize';
import { syncCfg, syncNow } from './lib/files';
import { useTimer } from './lib/timer';
import { SCHEMA } from './data/schema';
import { SURAHS } from './data/quran';
import { SECTIONS } from './nav';
import { closeAll, closeModal, Layers, nameOf, openForm, openModal, Star8, toast } from './ui/kit';
import { openRec, show } from './ui/collection';
import { openTask } from './ui/task';
import { Dashboard, quickAdd } from './pages/dashboard';
import { Calendar } from './pages/calendar';
import { Goals, openGoal } from './pages/goals';
import { Compass } from './pages/compass';
import { Quran } from './pages/quran';
import { Knowledge } from './pages/knowledge';
import { Worship } from './pages/worship';
import { Career, Learning, openProject, Projects } from './pages/work';
import { Habits } from './pages/habits';
import { clock, Focus } from './pages/focus';
import { Health } from './pages/health';
import { Finance } from './pages/finance';
import { Journal } from './pages/journal';
import { Harvest, Reviews } from './pages/reviews';
import { Assistant } from './pages/assistant';
import { Settings } from './pages/settings';
const PAGES: Record<string, () => any> = { home: Dashboard, calendar: Calendar, goals: Goals, quran: Quran, knowledge: Knowledge, worship: Worship, compass: Compass, career: Career, projects: Projects, learning: Learning, habits: Habits, focus: Focus, health: Health, finance: Finance, journal: Journal, reviews: Reviews, harvest: Harvest, assistant: Assistant, prefs: Settings };
const openAny = (r: Rec) => (r.col === 'goals' ? openGoal(r) : r.col === 'projects' ? openProject(r) : r.col === 'tasks' ? openTask(r) : openRec(r));
function Search() {
  useVersion(); const [q, setQ] = useState(''), [f, setF] = useState(''), s = settings(), n = norm(q); const res = useMemo(() => { if (n.length < 2) return []; return all().filter(r => { const c = SCHEMA[r.col]; if (!c || (c.priv && !(r.col === 'journal' && s.privateSearch))) return false; return norm(nameOf(r)).includes(n) || c.f.some(x => r[x.k] && norm(x.t === 'rich' ? plain(r[x.k]) : show(x, r[x.k])).includes(n)); }).sort((a, b) => +norm(nameOf(b)).includes(n) - +norm(nameOf(a)).includes(n) || b.updatedAt - a.updatedAt); }, [n, s.privateSearch, all().length]); const cols = [...new Set(res.map(r => r.col))], rows = res.filter(r => !f || r.col === f).slice(0, 60), sec = n.length > 1 ? Object.entries(SECTIONS).filter(([, v]) => norm(v[0]).includes(n)) : [], su = n.length > 1 ? SURAHS.filter(x => norm(x.name).includes(n)).slice(0, 3) : [];
  return <div><input type="search" className="bigs" value={q} data-autofocus placeholder="ابحثي في كل الأقسام" aria-label="البحث الشامل" onChange={(e: any) => setQ(e.target.value)} />{sec.length > 0 && <div className="chips">{sec.map(([k, v]) => <button className="chip" key={k} onClick={() => { closeAll(); location.hash = k; }}>{v[0]}</button>)}</div>}{su.map(x => <p key={x.n}>سورة {x.name}: صفحة {ar(x.page)}، {ar(x.ayat)} آية</p>)}{cols.length > 1 && <div className="chips"><button className="chip" aria-pressed={!f} onClick={() => setF('')}>الكل ({ar(res.length)})</button>{cols.map(c => <button className="chip" key={c} aria-pressed={f === c} onClick={() => setF(c)}>{SCHEMA[c].title} ({ar(res.filter(r => r.col === c).length)})</button>)}</div>}
    <ul className="evs">{rows.map(r => <li key={r.id}><button onClick={() => openAny(r)}><i style={{ background: 'var(--gold)' }} /><span><b>{nameOf(r)}</b><small>{SCHEMA[r.col].title}{r[SCHEMA[r.col].date ?? ''] && ' · ' + greg(r[SCHEMA[r.col].date!])}</small></span></button></li>)}</ul>{n.length > 1 && !res.length && !sec.length && !su.length && <p className="muted pad">لا نتائج لهذا البحث.</p>}{n.length < 2 && <p className="muted pad">يشمل البحث المهام والأهداف والفوائد والكتب والشواهد وكل ما سجلتِه.</p>}</div>;
}
const search = () => openModal('البحث الشامل', <Search />);
const ALL: [string, string][] = [['tasks', 'مهمة'], ['events', 'موعد'], ['goals', 'هدف'], ['achievements', 'إنجاز'], ['qlogs', 'ورد قرآني'], ['thoughts', 'فكرة'], ['tx', 'مصروف'], ['fawaid', 'فائدة'], ['hadith', 'حديث'], ['career', 'عمل مهني'], ['evidence', 'شاهد'], ['courses', 'دورة'], ['projects', 'مشروع'], ['habits', 'عادة']];
const quick = () => { const id = openModal('إضافة سريعة', <div className="qall">{ALL.map(([c, l]) => <button key={c} onClick={() => { closeModal(id); openForm(c, null, ['tasks', 'events', 'achievements', 'qlogs', 'tx', 'career', 'evidence', 'habits'].includes(c) ? { [c === 'habits' ? 'start' : 'date']: today() } : {}); }}>{l}</button>)}</div>); };
/* التنبيهات: داخل التطبيق دائمًا، وإشعار نظام عند الإذن */
const fired = new Set<string>(); try { JSON.parse(localStorage.getItem('madarij-fired') || '[]').forEach((x: string) => fired.add(x)); } catch { /* لا تخزين */ }
export function checkReminders(now = Date.now()) { const t = today(); for (const d of [t, add(t, 1)]) for (const e of [...list('events').filter(x => x.remind !== '' && x.remind != null), ...list('tasks').filter(x => x.time && !doneOn(x, d) && !x.later).map(x => ({ ...x, remind: '0' }))] as Rec[]) { if (!occurs(e, d)) continue; const at = +new Date(`${d}T${e.time || '08:00'}`) - +e.remind * 6e4, k = `${e.id}|${d}|${at}`; if (now >= at && now - at < 9e5 && !fired.has(k)) { fired.add(k); try { localStorage.setItem('madarij-fired', JSON.stringify([...fired].slice(-200))); } catch { /* لا تخزين */ } const m = `${e.title}${+e.remind ? ` · ${short(d)}` : ' الآن'}`; toast('تذكير: ' + m); if (settings().notify && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('مَدَارِج ٢٠٢٧', { body: m, icon: '/icons/icon-192.png', dir: 'rtl', lang: 'ar', tag: k })).catch(() => {}); } } }
class Guard extends Component<{ k: string; children?: any }, { e: any }> { constructor(p: { k: string; children?: any }) { super(p); this.state = { e: null }; } static getDerivedStateFromError(e: any) { return { e }; } componentDidUpdate(p: any) { if (p.k !== this.props.k && this.state.e) this.setState({ e: null }); } render() { return this.state.e ? <div className="empty"><p>تعذّر عرض هذا القسم. بياناتك محفوظة.</p><small dir="ltr">{String(this.state.e?.message ?? this.state.e)}</small><button className="btn" onClick={() => this.setState({ e: null })}>إعادة المحاولة</button></div> : this.props.children; } }
const route = () => { const h = location.hash.slice(1); return PAGES[h] ? h : 'home'; };
const TimerPill = () => { const t = useTimer(); return t.run ? <button className="tpill" onClick={() => { location.hash = 'focus'; }} aria-label="المؤقت يعمل">{clock(t.left)}</button> : null; };
export function App() {
  useVersion(); const [p, setP] = useState(route), [s] = useSettings();
  useEffect(() => { const f = () => { closeAll(); setP(route()); scrollTo({ top: 0 }); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { const f = () => applyTheme(settings()); f(); const m = matchMedia('(prefers-color-scheme: dark)'); m.addEventListener('change', f); const o = new MutationObserver(f); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => { m.removeEventListener('change', f); o.disconnect(); }; }, [s.mode, s.palette, s.font, s.display, s.scale, JSON.stringify(s.colors)]);
  useEffect(() => { checkReminders(); const i = setInterval(checkReminders, 3e4); return () => clearInterval(i); }, []);
  useEffect(() => { const c = syncCfg(); if (!__ARTIFACT__ && s.autosync && c && navigator.onLine) syncNow(c).catch(e => toast('تعذّرت المزامنة: ' + e.message)); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const ks = [...s.nav.filter(k => SECTIONS[k]), ...Object.keys(SECTIONS).filter(k => !s.nav.includes(k))].filter(k => !s.navOff.includes(k)), P = PAGES[p]; const go = (k: string) => { location.hash = k; }; const mob = ks.filter(k => k !== 'prefs').slice(0, 3); const Nav = ({ list: l }: { list: string[] }) => <>{l.map(k => { const [t, I] = SECTIONS[k]; return <a key={k} href={'#' + k} aria-current={p === k ? 'page' : undefined}><I /><span>{t}</span></a>; })}</>;
  return <div className={'app' + (s.simple ? ' simple' : '')}><a className="skip" href="#main" onClick={(e: any) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>إلى المحتوى</a>
    <aside className="side"><a className="brand" href="#home"><Star8 s={34} c="var(--gold)" /><span><b className="disp">مَدَارِج</b><small>٢٠٢٧</small></span></a><nav aria-label="الأقسام"><Nav list={s.simple ? ks.filter(k => ['home', 'calendar', 'quran', 'journal', 'prefs'].includes(k)) : ks} /></nav><p className="who">{s.full}<small>{s.bio}</small></p></aside>
    <header className="top"><a className="brand m" href="#home"><Star8 s={26} c="var(--gold)" /><b className="disp">مَدَارِج</b></a><span className="sp" /><TimerPill /><button className="sbtn" onClick={search}><LuSearch /><span>بحث</span></button><button className="btn primary add" onClick={quick}><LuPlus /><span>إضافة</span></button></header>
    <main id="main" tabIndex={-1}>{!status.persistent && <p className="note">المتصفح لا يسمح بالحفظ الدائم في هذا العرض. خذي نسخة احتياطية قبل الإغلاق.</p>}{status.error && status.persistent && <p className="note">{status.error}</p>}<Guard k={p}><div className="page" key={p}><P /></div></Guard></main>
    <nav className="tabbar" aria-label="تنقل سريع">{mob.slice(0, 2).map(k => { const [t, I] = SECTIONS[k]; return <a key={k} href={'#' + k} aria-current={p === k ? 'page' : undefined}><I /><span>{t.split(' ')[0]}</span></a>; })}<button className="fab" aria-label="إضافة سريعة" onClick={quick}><LuPlus /></button>{mob.slice(2).map(k => { const [t, I] = SECTIONS[k]; return <a key={k} href={'#' + k} aria-current={p === k ? 'page' : undefined}><I /><span>{t.split(' ')[0]}</span></a>; })}<button onClick={() => { const id = openModal('الأقسام', <div className="allnav" onClick={() => closeModal(id)}><Nav list={ks} /></div>); }}><LuLayoutGrid /><span>الأقسام</span></button></nav><Layers /></div>;
}

