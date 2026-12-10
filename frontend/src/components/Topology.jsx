// Živ zemljevid omrežja (SVG). Središče je router ali internet, okoli njega so
// naprave. Po povezavah "teče" promet (animirane črtice), blokirane naprave so
// prekinjene, naprave med ponovnim zagonom pa utripajo.

const W = 520, H = 400, CX = W / 2, CY = H / 2;

function layout(n, r) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1) + (n === 2 ? Math.PI / 2 : 0);
    return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
  });
}

function short(s, n = 16) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

/**
 * nodes: [{ id, label, sub, state: 'online'|'offline'|'rebooting'|'blocked', onClick? }]
 */
export default function Topology({ center, nodes, emptyText }) {
  const r = nodes.length <= 4 ? 135 : 150;
  const pos = layout(nodes.length, r);
  return (
    <figure className="topo" aria-label={`Zemljevid omrežja: ${center.label} in ${nodes.length} povezanih naprav`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img">
        <title>{`${center.label}: ${nodes.map(n => n.label + ' (' + stateLabel(n.state) + ')').join(', ') || 'brez naprav'}`}</title>
        {/* obroči v ozadju */}
        <g className="topo-rings" aria-hidden="true">
          {[60, 110, 160, 190].map(rr => <circle key={rr} cx={CX} cy={CY} r={rr} />)}
        </g>
        <g className="topo-orbit" aria-hidden="true"><circle cx={CX} cy={CY} r={r} /></g>

        {/* povezave */}
        {nodes.map((n, i) => {
          const p = pos[i];
          return (
            <g key={'l' + n.id} className={'topo-link is-' + n.state}>
              <line x1={CX} y1={CY} x2={p.x} y2={p.y} className="base" />
              {(n.state === 'online' || n.state === 'rebooting') && (
                <line x1={CX} y1={CY} x2={p.x} y2={p.y} className="flow" style={{ animationDelay: `${-i * 0.37}s` }} />
              )}
              {n.state === 'blocked' && (
                <g className="cut" transform={`translate(${(CX + p.x) / 2} ${(CY + p.y) / 2})`}>
                  <circle r="9" /><path d="M-4 -4 L4 4 M4 -4 L-4 4" />
                </g>
              )}
            </g>
          );
        })}

        {/* središče */}
        <g className="topo-center">
          <circle className="halo" cx={CX} cy={CY} r="44" />
          <circle cx={CX} cy={CY} r="34" />
          <g transform={`translate(${CX - 12} ${CY - 14})`} className="glyph">
            <rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 16.5h.01M11 16.5h.01M8 9a5.5 5.5 0 0 1 8 0M5.5 6.5a9 9 0 0 1 13 0" />
          </g>
          <text x={CX} y={CY + 56} className="lbl strong">{short(center.label, 22)}</text>
          {center.sub && <text x={CX} y={CY + 72} className="lbl mono">{center.sub}</text>}
        </g>

        {/* naprave */}
        {nodes.map((n, i) => {
          const p = pos[i];
          const below = p.y >= CY - 5;
          const clickable = !!n.onClick;
          return (
            <g key={'n' + n.id} transform={`translate(${p.x} ${p.y})`}>
            {/* zunanja skupina drži položaj, notranja se animira (CSS transform bi povozil položaj) */}
            <g className={'topo-node is-' + n.state + (clickable ? ' clickable' : '')}
               style={{ animationDelay: `${0.15 + i * 0.06}s` }}
               {...(clickable ? {
                 role: 'button', tabIndex: 0, 'aria-label': `${n.label}, ${stateLabel(n.state)}`,
                 onClick: n.onClick, onKeyDown: e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), n.onClick())
               } : {})}>
              {clickable && <rect className="hit" x="-56" y={below ? -26 : -56} width="112" height="82" rx="10" />}
              {n.state === 'rebooting' && <circle className="pulse" r="20" />}
              <circle className="dot" r="14" />
              <circle className="core" r="5" />
              <text y={below ? 33 : -38} className="lbl strong">{short(n.label)}</text>
              {n.sub && <text y={below ? 48 : -23} className="lbl mono">{short(n.sub, 18)}</text>}
            </g>
            </g>
          );
        })}
        {nodes.length === 0 && <text x={CX} y={CY - 60} className="lbl">{emptyText}</text>}
      </svg>
    </figure>
  );
}

export function stateLabel(s) {
  return { online: 'povezano', offline: 'nepovezano', rebooting: 'ponovni zagon', blocked: 'blokirano' }[s] || s;
}
