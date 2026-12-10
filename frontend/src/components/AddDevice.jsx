import { useState } from 'react';
import { api } from '../api';
import { Back, Check, Spinner } from './Icons';
import { Field } from './ui';

const TYPES = [
  ['Router', 'Usmerjevalnik, ki povezuje tvoje omrežje z internetom.'],
  ['Switch', 'Upravljivo stikalo za žične povezave.'],
  ['Dostopna točka', 'Naprava za brezžično (Wi-Fi) omrežje.']
];

const DRIVERS = [
  ['simulated', 'Simulirana naprava', 'Za preizkus aplikacije brez prave opreme.'],
  ['zte', 'ZTE mobilni router (SIM)', 'Pravi ZTE 4G/5G router. Backend mora teči v istem omrežju.']
];

export default function AddDevice({ onCancel, onAdded }) {
  const [step, setStep] = useState(1);
  const [type, setType] = useState('');
  const [driver, setDriver] = useState('simulated');
  const [form, setForm] = useState({ name: '', ip: '', location: '', username: 'admin', password: '' });
  const [error, setError] = useState('');
  const [device, setDevice] = useState(null);
  const set = k => e => { setForm({ ...form, [k]: e.target.value }); setError(''); };

  function pickType(t) {
    setType(t);
    setDriver('simulated');
    setForm(f => ({ ...f, ip: f.ip || (t === 'Router' ? '192.168.1.1' : '') }));
    setStep(2);
  }

  async function connect(e) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Vpiši ime naprave.');
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(form.ip.trim())) return setError('Vpiši veljaven IP naslov, npr. 192.168.1.1.');
    if (driver === 'zte' && !form.password) return setError('Vpiši geslo za prijavo v router.');
    setStep(3);
    try {
      const d = await api.addDevice({
        name: form.name.trim(), type, driver, ip_address: form.ip.trim(), location: form.location.trim() || null,
        username: driver === 'zte' ? null : form.username || null, password: form.password || null
      });
      setDevice(d);
    } catch (err) {
      setError(err.message);
      setStep(2);
    }
  }

  return (
    <main className="page narrow">
      <button className="back" onClick={onCancel}><Back size={18} />Prekliči</button>
      <div>
        <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>Korak {step} od 3</span>
        <h1>Dodaj napravo</h1>
      </div>
      <div className="progress" aria-hidden="true">{[1, 2, 3].map(i => <span key={i} className={step >= i ? 'on' : ''} />)}</div>

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Kakšno napravo dodajaš?</h2>
          {TYPES.map(([t, d]) => (
            <button key={t} className="card choice" onClick={() => pickType(t)}><strong>{t}</strong><span className="muted">{d}</span></button>
          ))}
        </div>
      )}

      {step === 2 && (
        <form className="card pad" onSubmit={connect} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2>Podatki naprave: {type}</h2>
          {type === 'Router' && (
            <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
              <legend className="field" style={{ marginBottom: 6, padding: 0 }}>Način povezave</legend>
              <div className="grid-2">
                {DRIVERS.map(([id, label, desc]) => (
                  <button type="button" key={id} className="card choice" aria-pressed={driver === id} onClick={() => { setDriver(id); setError(''); }}>
                    <strong style={{ fontSize: 15 }}>{label}</strong><span className="muted">{desc}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <Field label="Ime naprave" value={form.name} onChange={set('name')} placeholder="npr. Glavni router" />
          <div className="grid-2">
            <Field label="IP naslov" className="mono" value={form.ip} onChange={set('ip')} placeholder="192.168.1.1"
                   hint={driver === 'zte' ? 'ZTE routerji imajo navadno 192.168.0.1 ali 192.168.1.1.' : null} />
            <Field label="Lokacija" value={form.location} onChange={set('location')} placeholder="npr. Dnevna soba" />
            {driver !== 'zte' && <Field label="Uporabniško ime naprave" value={form.username} onChange={set('username')} />}
            <Field label={driver === 'zte' ? 'Geslo za spletni vmesnik routerja' : 'Geslo naprave'} type="password"
                   value={form.password} onChange={set('password')} autoComplete="off" />
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Podatke za prijavo najdeš na nalepki na dnu naprave. Geslo shranimo šifrirano.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row wrap">
            <button className="btn btn-primary" type="submit">Poveži</button>
            <button className="btn btn-secondary" type="button" onClick={() => { setStep(1); setError(''); }}>Nazaj</button>
          </div>
        </form>
      )}

      {step === 3 && !device && (
        <div className="card center" role="status">
          <span style={{ color: 'var(--accent-text)' }}><Spinner size={36} /></span>
          <strong style={{ fontSize: 17 }}>Povezujem se z napravo <span className="mono">{form.ip}</span> …</strong>
          <span className="muted">Preverjam dostop in berem seznam povezanih naprav.</span>
        </div>
      )}

      {step === 3 && device && (
        <div className="card center">
          <div className="ok-circle"><Check size={28} /></div>
          <strong style={{ fontSize: 20 }}>{device.name} je povezan</strong>
          <span className="muted">Zaznan model: {device.model || 'neznan'} · {device.clients.length} povezanih naprav</span>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => onAdded(device.id, true)}>Odpri napravo</button>
            <button className="btn btn-secondary" onClick={() => onAdded(device.id, false)}>Na nadzorno ploščo</button>
          </div>
        </div>
      )}
    </main>
  );
}
