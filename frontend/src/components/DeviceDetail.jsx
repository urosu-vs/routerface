import { useEffect, useState } from 'react';
import { api } from '../api';
import DeviceLog from './EventLog';
import { Back, Edit, Reboot, Refresh, Spinner, Trash } from './Icons';
import Topology from './Topology';
import { ConfirmDialog, Field, StatusBadge } from './ui';

const fmtDate = d => (d ? new Date(d).toLocaleString('sl-SI') : '–');

export default function DeviceDetail({ id, initialTab = 'overview', openRuleForm = false, onBack, onRemoved, notify }) {
  const [dev, setDev] = useState(null);
  const [tab, setTab] = useState(initialTab);
  const [confirm, setConfirm] = useState(null);   // { title, body, cta, danger, action }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState(null);   // { id, name }
  const [logKey, setLogKey] = useState(0);

  const load = () => api.device(id).then(setDev).catch(e => setError(e.message));
  useEffect(() => { load(); }, [id]);
  useEffect(() => { setTab(initialTab); }, [initialTab]);

  // Med ponovnim zagonom vsake 2 sekundi preveri stanje.
  useEffect(() => {
    if (dev?.status !== 'rebooting') return;
    const t = setInterval(async () => {
      const d = await api.device(id).catch(() => null);
      if (d) {
        setDev(d);
        if (d.status === 'online') notify(d.name + ' je spet povezan.');
      }
    }, 2000);
    return () => clearInterval(t);
  }, [dev?.status, id]);

  async function run(fn, okMsg) {
    setBusy(true);
    try {
      const res = await fn();
      if (res && res.id === dev.id && res.clients) setDev(res); else await load();
      if (okMsg) notify(okMsg);
      setLogKey(k => k + 1);
      return true;
    } catch (e) {
      notify(e.message, true);
      return false;
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function saveRename(e) {
    e.preventDefault();
    const name = renaming.name.trim();
    if (!name) return;
    if (await run(() => api.renameClient(dev.id, renaming.id, name), 'Naprava preimenovana v »' + name + '«.')) setRenaming(null);
  }

  if (error) return <main className="page"><button className="back" onClick={onBack}><Back size={18} />Vse naprave</button><p className="error">{error}</p></main>;
  if (!dev) return <div className="loading"><Spinner size={28} /></div>;

  const caps = dev.capabilities;
  const isRouter = dev.type === 'Router';
  const tabs = [['overview', 'Pregled'], ['clients', 'Povezane naprave']];
  if (isRouter) tabs.push(['ports', 'Preusmeritev vrat']);
  tabs.push(['log', 'Dnevnik']);

  return (
    <main className="page">
      <button className="back" onClick={onBack}><Back size={18} />Vse naprave</button>
      <div>
        <div className="row wrap" style={{ gap: '12px 16px' }}><h1>{dev.name}</h1><StatusBadge status={dev.status} /></div>
        <p className="muted" style={{ margin: '6px 0 0' }}>{dev.type} · {dev.model || 'neznan model'} · <span className="mono">{dev.ip_address}</span></p>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="split">
          <section className="card pad info">
            <div className="info-head">
              <h2>Podatki naprave</h2>
              <button className="btn btn-sm btn-secondary" onClick={() => setEditing(true)} disabled={busy}><Edit size={16} />Uredi</button>
            </div>
            <div><span>IP naslov</span><span className="mono">{dev.ip_address}</span></div>
            <div><span>MAC naslov</span><span className="mono">{dev.mac_address || '–'}</span></div>
            <div><span>Model</span><span>{dev.model || '–'}</span></div>
            <div><span>Lokacija</span><span>{dev.location || '–'}</span></div>
            <div><span>Nazadnje dosegljiva</span><span>{fmtDate(dev.last_seen)}</span></div>
            <div><span>Povezanih odjemalcev</span><span>{dev.client_count}</span></div>
            <div><span>Način povezave</span><span>{{ zte: 'ZTE (pravi router)', generic: 'Splošna naprava (samo pregled)' }[dev.driver] || 'Simulirana naprava'}</span></div>
          </section>
          <section className="card pad manage">
            <h2>Upravljanje</h2>
            {dev.status === 'rebooting' ? (
              <div className="notice notice-warn" role="status"><Spinner size={20} />Naprava se ponovno zaganja …</div>
            ) : (
              <>
                <p>Ponovni zagon pogosto reši počasno ali prekinjeno povezavo. Naprava bo nekaj časa nedosegljiva.</p>
                <button className="btn btn-primary" disabled={busy || !caps.reboot}
                        onClick={() => setConfirm({
                          title: 'Ponovno zaženem ' + dev.name + '?',
                          body: 'Naprava bo nekaj časa nedosegljiva. Naprave v omrežju bodo ta čas brez interneta.',
                          cta: 'Ponovno zaženi', action: () => run(() => api.reboot(dev.id), 'Ukaz za ponovni zagon poslan.')
                        })}>
                  <Reboot size={18} />Ponovno zaženi
                </button>
                <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.refresh(dev.id), 'Podatki naprave osveženi.')}>
                  <Refresh size={18} />Osveži podatke
                </button>
              </>
            )}
            <div className="divider" />
            <button className="btn btn-danger-outline" disabled={busy}
                    onClick={() => setConfirm({
                      title: 'Odstranim ' + dev.name + '?', danger: true, cta: 'Odstrani',
                      body: dev.name + ' bo odstranjen iz RouterFace, skupaj s seznamom povezanih naprav in pravili. Na sami napravi se nič ne spremeni.',
                      action: async () => { setBusy(true); try { await api.removeDevice(dev.id); onRemoved(dev.name); } catch (e) { notify(e.message, true); setBusy(false); setConfirm(null); } }
                    })}>
              <Trash size={18} />Odstrani napravo
            </button>
          </section>
        </div>
      )}

      {tab === 'clients' && (
        <>
          {!caps.block && <div className="notice notice-info">{dev.driver === 'generic'
            ? 'Seznam je dobljen s pregledom omrežja (ping in ARP). Ta naprava upravljanja navzven ne omogoča, zato blokiranja ni.'
            : 'Seznam naprav je prebran z routerja. Blokiranje za ta model še ni podprto.'}</div>}
          {dev.clients.length > 0 && (
            <section className="card topo-card">
              <Topology center={{ label: dev.name, sub: dev.ip_address }}
                        nodes={dev.clients.map(c => ({
                          id: c.id, label: c.name, sub: c.ip_address || c.mac_address,
                          state: c.is_blocked ? 'blocked' : dev.status === 'online' ? 'online' : dev.status
                        }))} />
              <div className="topo-legend mono">
                <span><i className="lg-ok" />povezano</span><span><i className="lg-bad" />blokirano</span><span><i className="lg-warn" />ponovni zagon</span>
              </div>
            </section>
          )}
          <section className="card" style={{ overflow: 'hidden' }}>
            {dev.clients.length === 0 ? (
              <p className="muted" style={{ margin: 0, padding: '32px 22px' }}>Na tej napravi ni zaznanih odjemalcev. Poskusi »Osveži podatke« v zavihku Pregled.</p>
            ) : (
              <div className="table-wrap"><div className="table">
                <div className="tr th"><span>Naprava</span><span>Tip</span><span>IP naslov</span><span>MAC naslov</span><span className="end">Dostop</span></div>
                {dev.clients.map(c => (
                  <div className="tr" key={c.id}>
                    {renaming?.id === c.id ? (
                      <form className="rename" onSubmit={saveRename}>
                        <input aria-label="Novo ime naprave" value={renaming.name} autoFocus maxLength={100}
                               onChange={e => setRenaming({ ...renaming, name: e.target.value })}
                               onKeyDown={e => e.key === 'Escape' && setRenaming(null)} />
                        <button className="btn btn-sm btn-primary" disabled={busy || !renaming.name.trim()}>Shrani</button>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => setRenaming(null)}>Prekliči</button>
                      </form>
                    ) : (
                      <span className="client-name">
                        <span style={{ fontWeight: 500 }}>{c.name}</span>
                        <button className="link-btn small" onClick={() => setRenaming({ id: c.id, name: c.name })} aria-label={'Preimenuj ' + c.name}>Preimenuj</button>
                      </span>
                    )}
                    <span className="muted">{c.type || '–'}</span>
                    <span className="mono" style={{ fontSize: 14 }}>{c.ip_address || '–'}</span>
                    <span className="mono muted" style={{ fontSize: 14 }}>{c.mac_address}</span>
                    <span className="end">
                      {c.is_blocked ? (
                        <button className="btn btn-sm btn-blocked" disabled={busy || !caps.block} aria-label={'Odblokiraj ' + c.name}
                                onClick={() => run(() => api.unblock(dev.id, c.id), c.name + ' ima spet dostop.')}>Blokirano · Odblokiraj</button>
                      ) : (
                        <button className="btn btn-sm btn-secondary" disabled={busy || !caps.block} aria-label={'Blokiraj ' + c.name}
                                onClick={() => setConfirm({
                                  title: 'Blokiram ' + c.name + '?', danger: true, cta: 'Blokiraj',
                                  body: 'Naprava ' + c.name + ' (' + (c.ip_address || c.mac_address) + ') ne bo več imela dostopa do interneta, dokler je ne odblokiraš.',
                                  action: () => run(() => api.block(dev.id, c.id), 'Naprava je blokirana.')
                                })}>Blokiraj</button>
                      )}
                    </span>
                  </div>
                ))}
              </div></div>
            )}
          </section>
        </>
      )}

      {tab === 'ports' && isRouter && (
        <Ports dev={dev} caps={caps} busy={busy} run={run} setConfirm={setConfirm} startOpen={openRuleForm} />
      )}

      {tab === 'log' && <DeviceLog deviceId={dev.id} refreshKey={logKey} />}

      {editing && <EditDialog dev={dev} busy={busy} onCancel={() => setEditing(false)}
                              onSave={async changes => { if (await run(() => api.editDevice(dev.id, changes), 'Podatki naprave shranjeni.')) setEditing(false); }} />}

      {confirm && <ConfirmDialog {...confirm} busy={busy} onConfirm={confirm.action} onCancel={() => setConfirm(null)} />}
    </main>
  );
}

function Ports({ dev, caps, busy, run, setConfirm, startOpen }) {
  const [open, setOpen] = useState(startOpen);
  const [f, setF] = useState({ name: '', port: '', target_ip: '', protocol: 'TCP' });
  const [err, setErr] = useState('');
  const set = k => e => { setF({ ...f, [k]: e.target.value }); setErr(''); };

  async function save(e) {
    e.preventDefault();
    const port = Number(f.port);
    if (!f.name.trim()) return setErr('Vpiši ime storitve.');
    if (!Number.isInteger(port) || port < 1 || port > 65535) return setErr('Vrata morajo biti število med 1 in 65535.');
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(f.target_ip.trim())) return setErr('Vpiši ciljni IP naslov, npr. 192.168.1.20.');
    await run(() => api.addRule(dev.id, { name: f.name.trim(), port, protocol: f.protocol, target_ip: f.target_ip.trim() }),
              'Pravilo »' + f.name.trim() + '« je dodano.');
    setOpen(false);
    setF({ name: '', port: '', target_ip: '', protocol: 'TCP' });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!caps.port_forwarding && <div className="notice notice-info">Preusmeritev vrat za ta model še ni podprta. Pri mobilnih (SIM) routerjih operater pogosto uporablja CGNAT, zato vrata od zunaj niso dosegljiva.</div>}
      <div className="row wrap">
        <p className="muted grow" style={{ margin: 0, flexBasis: 300 }}>Preusmeritev vrat odpre dostop od zunaj do naprave v tvojem omrežju (npr. strežnik za igro).</p>
        {!open && <button className="btn btn-primary" disabled={!caps.port_forwarding} onClick={() => setOpen(true)}>Dodaj pravilo</button>}
      </div>
      {open && (
        <form className="card pad" onSubmit={save} noValidate style={{ borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2>Novo pravilo</h2>
          <div className="grid-2">
            <Field label="Ime storitve" value={f.name} onChange={set('name')} placeholder="Minecraft strežnik" />
            <Field label="Vrata (1–65535)" className="mono" inputMode="numeric" value={f.port} onChange={set('port')} placeholder="25565" />
            <Field label="Ciljni IP naslov" className="mono" value={f.target_ip} onChange={set('target_ip')} placeholder="192.168.1.20" />
          </div>
          <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
            <legend className="field" style={{ marginBottom: 8, padding: 0 }}>Protokol</legend>
            <div className="pills">
              {['TCP', 'UDP'].map(p => <button type="button" key={p} className="pill" aria-pressed={f.protocol === p} onClick={() => setF({ ...f, protocol: p })}>{p}</button>)}
            </div>
          </fieldset>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="row wrap">
            <button className="btn btn-primary" type="submit" disabled={busy}>Shrani pravilo</button>
            <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>Prekliči</button>
          </div>
        </form>
      )}
      <section className="card">
        {dev.port_rules.length === 0 && <p className="muted" style={{ margin: 0, padding: '32px 22px' }}>Ni pravil za preusmeritev vrat.</p>}
        {dev.port_rules.map(r => (
          <div className="rule" key={r.id}>
            <div className="grow" style={{ flexBasis: 220 }}>
              <div style={{ fontWeight: 600 }}>{r.name}</div>
              <div className="mono muted" style={{ fontSize: 14 }}>{r.protocol} {r.port} → {r.target_ip}</div>
            </div>
            <span className={'badge ' + (r.enabled ? 'badge-online' : 'badge-offline')}>{r.enabled ? 'Vklopljeno' : 'Izklopljeno'}</span>
            <button className="btn btn-sm btn-secondary" disabled={busy}
                    onClick={() => run(() => api.toggleRule(dev.id, r.id, !r.enabled), 'Pravilo »' + r.name + '« ' + (r.enabled ? 'izklopljeno.' : 'vklopljeno.'))}>
              {r.enabled ? 'Izklopi' : 'Vklopi'}
            </button>
            <button className="btn btn-sm btn-danger-outline" disabled={busy} aria-label={'Izbriši pravilo ' + r.name}
                    onClick={() => setConfirm({
                      title: 'Izbrišem pravilo?', danger: true, cta: 'Izbriši',
                      body: 'Pravilo »' + r.name + '« (' + r.protocol + ' ' + r.port + ') bo odstranjeno z routerja.',
                      action: () => run(() => api.deleteRule(dev.id, r.id), 'Pravilo izbrisano.')
                    })}>Izbriši</button>
          </div>
        ))}
      </section>
    </div>
  );
}

function EditDialog({ dev, busy, onSave, onCancel }) {
  const [name, setName] = useState(dev.name);
  const [location, setLocation] = useState(dev.location || '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setErr('Ime naprave ne sme biti prazno.');
    const changes = { name: name.trim(), location: location.trim() };
    if (password) changes.password = password;
    onSave(changes);
  }

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="edit-title" onSubmit={submit} noValidate>
        <h2 id="edit-title" style={{ fontSize: 20 }}>Uredi napravo</h2>
        <Field label="Ime naprave" value={name} onChange={e => { setName(e.target.value); setErr(''); }} autoFocus />
        <Field label="Lokacija" value={location} onChange={e => setLocation(e.target.value)} placeholder="npr. Dnevna soba" />
        {dev.driver === 'zte' && (
          <Field label="Novo geslo naprave (neobvezno)" type="password" value={password} autoComplete="off"
                 onChange={e => setPassword(e.target.value)} hint="Če ga vpišeš, ga RouterFace najprej preizkusi na napravi." />
        )}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>Prekliči</button>
          <button className="btn btn-primary" disabled={busy}>Shrani</button>
        </div>
      </form>
    </div>
  );
}
