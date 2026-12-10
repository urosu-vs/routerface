import { useState } from 'react';
import { api, setToken } from '../api';
import { RouterIcon } from './Icons';
import { Field } from './ui';

export default function Auth({ onLoggedIn }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!isLogin && !name.trim()) return setError('Vpiši svoje ime.');
    if (!email.includes('@')) return setError('Vpiši veljaven e-poštni naslov.');
    if (!isLogin && password.length < 8) return setError('Geslo mora imeti vsaj 8 znakov.');
    if (isLogin && !password) return setError('Vpiši geslo.');
    setBusy(true);
    try {
      const res = isLogin ? await api.login(email, password) : await api.register(name.trim(), email, password);
      setToken(res.access_token);
      onLoggedIn(res.user, isLogin ? 'Pozdravljen, ' + res.user.name + '!' : 'Račun ustvarjen. Dobrodošel, ' + res.user.name + '!');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(m) { setMode(m); setError(''); setPassword(''); }

  return (
    <div className="auth">
      {/* zamegljeno ime projekta v ozadju – samo okras */}
      <div className="auth-bg" aria-hidden="true">
        {/* tekoči trak: besedilo drsi v desno in na levi pride nazaj (vsebina je podvojena, da je prehod brez preskoka) */}
        {['first', 'second'].map(row => (
          <div key={row} className={'marquee ' + row}>
            <div className="marquee-track">
              {[0, 1].map(half => (
                <div key={half} className="marquee-half">
                  {[0, 1, 2].map(i => <span key={i} className="auth-bg-word">routerface</span>)}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="auth-box">
        <div className="logo"><div className="logo-mark"><RouterIcon size={30} /></div>routerface</div>
        <div className="card">
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600 }}>{isLogin ? 'Prijava' : 'Ustvari račun'}</h1>
            {isLogin && <p className="muted" style={{ margin: '6px 0 0' }}>Vsi tvoji routerji in switchi na enem mestu.</p>}
          </div>
          <form onSubmit={submit} noValidate>
            {!isLogin && <Field label="Ime" value={name} onChange={e => setName(e.target.value)} placeholder="Ana Novak" autoComplete="name" />}
            <Field label="E-pošta" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ime@primer.si" autoComplete="email" />
            <Field label={isLogin ? 'Geslo' : 'Geslo (vsaj 8 znakov)'} type="password" value={password}
                   onChange={e => setPassword(e.target.value)} autoComplete={isLogin ? 'current-password' : 'new-password'} />
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Počakaj …' : isLogin ? 'Prijava' : 'Ustvari račun'}</button>
          </form>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            {isLogin ? 'Še nimaš računa? ' : 'Že imaš račun? '}
            <button type="button" className="link-btn" onClick={() => switchMode(isLogin ? 'register' : 'login')}>
              {isLogin ? 'Registracija' : 'Prijava'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
