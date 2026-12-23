import { createRoot } from 'react-dom/client';
import { App } from './App';
import { init } from './lib/store';
import { seed } from './data/seed';
import { applyTheme, settings } from './lib/settings';
import { setHijri } from './lib/dates';
init().then(seed).then(() => { const s = settings(); setHijri(s.hijri); applyTheme(s); createRoot(document.getElementById('root')!).render(<App />); });
if (!__ARTIFACT__ && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
