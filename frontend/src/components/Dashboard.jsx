import { useEffect, useState } from 'react';
import { EventList } from './EventLog';
import { DeviceIcon, Plus, RouterIcon } from './Icons';
import Topology from './Topology';
import { StatusBadge } from './ui';

// Vrstica "V živo": pulzirajoča pika in čas od zadnjega osveževanja, ki teče sproti.
function LiveStrip({ updatedAt, stats }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  const secs = updatedAt ? Math.max(0, Math.round((Date.now() - updatedAt) / 1000)) : null;
  return (
    <div className="live-strip mono" aria-live="off">
      <span className="live-pill"><span className="live-dot" />V ŽIVO</span>
      <span>osveženo {secs === null ? '…' : secs < 2 ? 'zdaj' : `pred ${secs} s`}</span>
      <span className="sep">·</span><span><b>{stats.total}</b> naprav</span>
      <span className="sep">·</span><span><b>{stats.online}</b> povezanih</span>
      <span className="sep">·</span><span><b>{stats.clients}</b> odjemalcev</span>
      <span className="sep">·</span><span className={stats.blocked ? 'bad' : ''}><b>{stats.blocked}</b> blokiranih</span>
    </div>
  );
}

export default function Dashboard({ devices, stats, events = [], updatedAt, onOpen, onAdd }) {
  const nodes = devices.map(d => ({
    id: d.id, label: d.name, sub: `${d.ip_address} · ${d.client_count}`,
    state: d.status, onClick: () => onOpen(d.id)
  }));

  return (
    <main className="page">
      <section className="hero">
        <div className="hero-text">
          <h1 className="hero-title"><span>Tvoje omrežje.</span></h1>
          <p className="hero-sub">Router · Switch · Wi-Fi</p>
          <p className="hero-lead">Vse naprave na enem mestu. Ponovni zagon, blokiranje in vrata – brez iskanja po menijih.</p>
          <button className="btn btn-primary btn-cta" onClick={onAdd}>
            Dodaj napravo<span className="cta-chip" aria-hidden="true"><Plus size={16} /></span>
          </button>
        </div>
        <div className="hero-art">
          <Topology center={{ label: 'Internet', sub: 'RouterFace' }} nodes={nodes} emptyText="Dodaj prvo napravo" />
          <p className="topo-hint muted">Klikni napravo na zemljevidu, da jo odpreš.</p>
        </div>
      </section>

      <LiveStrip updatedAt={updatedAt} stats={stats} />

      <h2 className="section-title">Naprave. <span>Upravljaj posamezno.</span></h2>
      {devices.length === 0 ? (
        <div className="empty">
          <div className="dev-icon" style={{ width: 56, height: 56 }}><RouterIcon size={28} /></div>
          <strong style={{ fontSize: 19 }}>Še nimaš dodanih naprav</strong>
          <span className="muted" style={{ maxWidth: 420 }}>Dodaj svoj router, switch ali dostopno točko, da jih lahko upravljaš iz RouterFace.</span>
          <button className="btn btn-primary" onClick={onAdd}>Dodaj prvo napravo</button>
        </div>
      ) : (
        <div className="devices">
          {devices.map((d, i) => (
            <button key={d.id} className="card device-card" style={{ animationDelay: `${0.05 * i}s` }}
                    onClick={() => onOpen(d.id)} aria-label={'Odpri ' + d.name}>
              <div className="row">
                <div className="dev-icon"><DeviceIcon type={d.type} size={22} /></div>
                <div className="grow">
                  <span className="dev-name">{d.name}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{d.type} · {d.model || 'neznan model'}</span>
                </div>
                <span className="open-arrow" aria-hidden="true">↗</span>
              </div>
              <div className="row wrap">
                <StatusBadge status={d.status} />
                <span className="mono" style={{ fontSize: 13 }}>{d.ip_address}</span>
                <span className="grow" />
                <span className="mono muted" style={{ fontSize: 13 }}>{d.client_count} odj.</span>
              </div>
              <span className="muted" style={{ fontSize: 13 }}>{d.location || 'Lokacija ni določena'}</span>
            </button>
          ))}
        </div>
      )}

      <h2 className="section-title">Dnevnik. <span>Zadnji dogodki.</span></h2>
      <section className="card">
        <EventList events={events} empty="Ko boš dodal napravo ali kaj spremenil, se bo to pokazalo tukaj." />
      </section>
    </main>
  );
}
