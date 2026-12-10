import { useEffect } from 'react';

const STATUS = {
  online: ['Povezano', 'badge-online'],
  rebooting: ['Ponovni zagon …', 'badge-rebooting'],
  offline: ['Nepovezano', 'badge-offline']
};

export function StatusBadge({ status }) {
  const [label, cls] = STATUS[status] || STATUS.offline;
  return <span className={'badge ' + cls}><span className="dot" />{label}</span>;
}

export function Field({ label, hint, ...input }) {
  return (
    <label className="field">{label}
      <input {...input} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function ConfirmDialog({ title, body, cta, danger, onConfirm, onCancel, busy }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <h2 id="dlg-title" style={{ fontSize: 20 }}>{title}</h2>
        <p>{body}</p>
        <div className="actions">
          <button className="btn btn-secondary" onClick={onCancel} disabled={busy}>Prekliči</button>
          <button className={'btn ' + (danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} disabled={busy} autoFocus>{cta}</button>
        </div>
      </div>
    </div>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return <div className={'toast' + (toast.error ? ' err' : '')} role="status">{toast.text}</div>;
}
