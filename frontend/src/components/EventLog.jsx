import { useEffect, useState } from 'react';
import { api } from '../api';
import { Spinner } from './Icons';

// Barva pike glede na vrsto dogodka.
const TONE = {
  block: 'bad', device_removed: 'bad', offline: 'bad', rule_deleted: 'bad',
  reboot: 'warn', new_client: 'warn',
  unblock: 'ok', device_added: 'ok', rule_added: 'ok', account: 'ok'
};

export function timeAgo(iso) {
  const d = new Date(iso);
  const s = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
  if (s < 60) return 'pravkar';
  if (s < 3600) return `pred ${Math.round(s / 60)} min`;
  if (s < 86400) return `pred ${Math.round(s / 3600)} h`;
  return d.toLocaleString('sl-SI', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function EventList({ events, showDevice = true, empty = 'Še ni dogodkov.' }) {
  if (!events.length) return <p className="muted" style={{ margin: 0, padding: '24px 22px' }}>{empty}</p>;
  return (
    <ul className="events">
      {events.map(e => (
        <li key={e.id} className="event">
          <span className={'event-dot tone-' + (TONE[e.kind] || 'info')} aria-hidden="true" />
          <div className="grow">
            <div>{showDevice && e.device_name && <strong>{e.device_name}: </strong>}{e.message}</div>
            <time className="muted" dateTime={e.created_at} title={new Date(e.created_at).toLocaleString('sl-SI')}>{timeAgo(e.created_at)}</time>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Dnevnik ene naprave (zavihek »Dnevnik«).
export default function DeviceLog({ deviceId, refreshKey }) {
  const [events, setEvents] = useState(null);
  useEffect(() => { api.events(deviceId, 100).then(setEvents).catch(() => setEvents([])); }, [deviceId, refreshKey]);
  if (!events) return <div className="loading"><Spinner size={24} /></div>;
  return (
    <section className="card">
      <EventList events={events} showDevice={false} empty="Za to napravo še ni dogodkov." />
    </section>
  );
}
