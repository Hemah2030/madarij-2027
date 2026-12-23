import { useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuPlus } from 'react-icons/lu';
import { patch, useCol, type Rec } from '../lib/store';
import { bounds, DAYS1, dow, greg, MONTHS, range, shift, today, weekStart } from '../lib/dates';
import { ar, num, pct } from '../lib/num';
import { due, habitStats, streak } from '../lib/progress';
import { Card, Empty, openForm, Seg } from '../ui/kit';
import { HBars, Ring } from '../ui/charts';
import { openRec } from '../ui/collection';
export function toggleHabit(h: Rec, d: string) { const log: string[] = h.log ?? [], on = log.includes(d); patch(h.id, { log: on ? log.filter(x => x !== d) : [...log, d], rest: (h.rest ?? []).filter((x: string) => x !== d) }); }
export function Habits() {
  const [m, setM] = useState(bounds('month', today())[0]), [mode, setMode] = useState('إنجاز'), hs = useCol('habits'), [a, b] = bounds('month', m), ds = range(a, b), t = today(); const st = hs.map(h => ({ h, s: habitStats(h, a, b) })), P = st.reduce((x, y) => x + y.s.plan, 0), D = st.reduce((x, y) => x + y.s.done, 0);
  const tap = (h: Rec, d: string) => { if (mode === 'إنجاز') toggleHabit(h, d); else { const r: string[] = h.rest ?? []; patch(h.id, { rest: r.includes(d) ? r.filter(x => x !== d) : [...r, d], log: (h.log ?? []).filter((x: string) => x !== d) }); } };
  return <><div className="phead"><h1>عاداتي</h1><button className="btn primary" onClick={() => openForm('habits')}><LuPlus /> عادة</button></div>{!hs.length ? <Empty t="ابدئي بعادة واحدة خفيفة. أيام الراحة جزء من الخطة، ولا تُحسب تعثرًا." /> : <><div className="cnav"><button className="ico" aria-label="الشهر السابق" onClick={() => setM(shift('month', m, -1))}><LuChevronRight /></button><h2>{MONTHS[+m.slice(5, 7) - 1]} {ar(m.slice(0, 4))}</h2><button className="ico" aria-label="الشهر التالي" onClick={() => setM(shift('month', m, 1))}><LuChevronLeft /></button></div><div className="tools"><Seg v={mode} o={['إنجاز', 'يوم راحة']} on={setMode} label="وضع التسجيل" /><span className="muted">{mode === 'إنجاز' ? 'اضغطي على اليوم لتسجيل الإنجاز' : 'اضغطي على اليوم لجعله راحة'}</span></div>
    <div className="scroll habg"><table><thead><tr><th>العادة</th>{ds.map(d => <th key={d} className={(d === t ? 'now ' : '') + (dow(d) === 0 ? 'ws' : '')}><small>{DAYS1[dow(d)]}</small>{ar(+d.slice(8))}</th>)}</tr></thead><tbody>{hs.map(h => <tr key={h.id}><th scope="row"><button className="lk" onClick={() => openRec(h)}>{h.title}</button></th>{ds.map(d => { const on = (h.log ?? []).includes(d), r = (h.rest ?? []).includes(d), q = due(h, d), no = d > t || d < h.start; return <td key={d} className={dow(d) === 0 ? 'ws' : ''}><button disabled={no && mode === 'إنجاز'} aria-pressed={on} aria-label={`${h.title}، ${greg(d)}${r ? '، راحة' : on ? '، أُنجزت' : ''}`} className={on ? 'on' : r ? 'rest' : q && !no ? 'due' : 'na'} onClick={() => tap(h, d)}>{r ? '–' : ''}</button></td>; })}</tr>)}</tbody></table></div>
    <div className="legend"><span><i style={{ background: 'var(--c1)' }} />أُنجزت</span><span><i className="due" />يوم محدد</span><span><i className="rest" />راحة</span></div>
    <div className="two"><Card title="التزام الشهر"><div className="gsum"><Ring r={P ? D / P : 0} s={92} label="الالتزام" /><p>{P ? <>{num(D)} من {num(P)} في الأيام المحددة حتى الآن. أيام الراحة لا تدخل في الحساب.</> : 'تبدأ النسبة مع أول يوم محدد.'}</p></div></Card><Card title="الاستمرارية والالتزام"><HBars max={1} rows={st.map(({ h, s }) => ({ l: h.title, v: s.rate, x: `· ${num(streak(h))} ${h.freq === 'يومية' ? 'يوم' : h.freq === 'أسبوعية' ? 'أسبوع' : 'شهر'} متصل` }))} fmt={pct} /></Card></div></>}</>;
}
export { weekStart };
