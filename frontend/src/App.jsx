import { useCallback, useEffect, useRef, useState } from 'react';
import { api, hasToken, setToken } from './api';
import AddDevice from './components/AddDevice';
import Assistant from './components/Assistant';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import DeviceDetail from './components/DeviceDetail';
import { Moon, RouterIcon, Spinner, Sun } from './components/Icons';
import { Toast } from './components/ui';

function useTheme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');
  const toggle = () => {
    const t = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('rf_theme', t); } catch (e) {}
    setTheme(t);
  };
  return [theme, toggle];
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(hasToken());
  const [view, setView] = useState({ screen: 'dash' });   // dash | add | detail
  const [devices, setDevices] = useState([]);
  const [stats, setStats] = useState({ total: 0, online: 0, clients: 0, blocked: 0 });
  const [events, setEvents] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [toast, setToastState] = useState(null);
  const [theme, toggleTheme] = useTheme();
  const toastTimer = useRef();

  const notify = useCallback((text, error = false) => {
    setToastState({ text, error });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(null), 3500);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const [d, s, ev] = await Promise.all([api.devices(), api.stats(), api.events(null, 8)]);
      setDevices(d);
      setStats(s);
      setEvents(ev);
      setUpdatedAt(Date.now());
    } catch (e) {
      if (e.status === 401) logout(); else notify(e.message, true);
    }
  }, []);

  // Ob zagonu: če je žeton shranjen, preveri, ali je še veljaven.
  useEffect(() => {
    if (!hasToken()) return;
    api.me().then(u => { setUser(u); loadDashboard(); }).catch(() => setToken(null)).finally(() => setBooting(false));
  }, []);

  // Nadzorna plošča se osvežuje sama: vsake 3 s med ponovnim zagonom, sicer vsakih 15 s.
  useEffect(() => {
    if (view.screen !== 'dash' || !user) return;
    const ms = devices.some(d => d.status === 'rebooting') ? 3000 : 15000;
    const t = setInterval(() => { if (!document.hidden) loadDashboard(); }, ms);
    return () => clearInterval(t);
  }, [view.screen, devices, user]);

  function logout() {
    setToken(null);
    setUser(null);
    setDevices([]);
    setView({ screen: 'dash' });
  }

  function goDash() { setView({ screen: 'dash' }); loadDashboard(); }

  // Pomočnik: odpre pravo stran ali vrne sporočilo, zakaj ne gre.
  function assistantGo(kind) {
    if (kind === 'add') { setView({ screen: 'add' }); notify('Tukaj dodaš novo napravo.'); return null; }
    const router = devices.find(d => d.type === 'Router');
    const target = kind === 'ports' ? router : router || devices[0];
    if (!target) {
      return { text: kind === 'ports' ? 'Preusmeritev vrat je na voljo pri routerju, ti pa ga še nimaš. Najprej ga dodaj.' : 'Še nimaš dodane nobene naprave. Najprej jo dodaj.', action: ['Odpri dodajanje naprave', 'add'] };
    }
    setView({ screen: 'detail', id: target.id, tab: kind, openRule: kind === 'ports', key: Date.now() });
    notify({ clients: 'Tukaj so povezane naprave – ob vsaki je gumb »Blokiraj«.', ports: 'Izpolni obrazec in klikni »Shrani pravilo«.', overview: 'Ukazi so v kartici »Upravljanje«.' }[kind]);
    return null;
  }

  const themeBtnLabel = theme === 'dark' ? 'Vklopi svetli način' : 'Vklopi temni način';
  const ThemeIcon = theme === 'dark' ? Sun : Moon;

  if (booting) return <div className="loading"><Spinner size={28} /></div>;

  if (!user) {
    return (
      <div className="app">
        <button className="theme-fixed" onClick={toggleTheme} aria-label={themeBtnLabel} title={themeBtnLabel}><ThemeIcon /></button>
        <Auth onLoggedIn={(u, msg) => { setUser(u); loadDashboard(); notify(msg); }} />
        <Toast toast={toast} />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <button className="brand" onClick={goDash}><span className="brand-mark"><RouterIcon size={18} /></span>routerface</button>
          <span className="spacer" />
          <span className="user">{user.email}</span>
          <button className="icon-btn" onClick={toggleTheme} aria-label={themeBtnLabel} title={themeBtnLabel}><ThemeIcon size={18} /></button>
          <button className="btn-ghost" onClick={logout}>Odjava</button>
        </div>
      </header>

      {view.screen === 'dash' && (
        <Dashboard devices={devices} stats={stats} events={events} updatedAt={updatedAt} onAdd={() => setView({ screen: 'add' })}
                   onOpen={id => setView({ screen: 'detail', id, tab: 'overview' })} />
      )}
      {view.screen === 'add' && (
        <AddDevice onCancel={goDash}
                   onAdded={(id, open) => { loadDashboard(); setView(open ? { screen: 'detail', id, tab: 'overview' } : { screen: 'dash' }); }} />
      )}
      {view.screen === 'detail' && (
        <DeviceDetail key={view.id + ':' + (view.key || '')} id={view.id} initialTab={view.tab} openRuleForm={view.openRule}
                      onBack={goDash} notify={notify}
                      onRemoved={name => { notify(name + ' je odstranjen.'); goDash(); }} />
      )}

      <Assistant onGo={assistantGo} />
      <Toast toast={toast} />
    </div>
  );
}
