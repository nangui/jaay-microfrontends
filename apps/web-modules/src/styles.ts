// The remote's own styles, prefixed jm- so they cannot clash with the host's. The host provides
// the tokens and the base classes (card, btn, field, eyebrow, num, ico).
const CSS = `
.jm { display: grid; gap: var(--s4); }
.jm-tabs { display: flex; gap: var(--s1); padding: var(--s1); border-radius: var(--r-pill); background: var(--chip); justify-self: start; }
.jm-tabs [role="tab"] { min-height: var(--target); padding: 0 var(--s4); border-radius: var(--r-pill); color: var(--muted); font-weight: 600; }
.jm-tabs [aria-selected="true"] { background: var(--card); color: var(--ink); box-shadow: var(--shadow-1); }
.jm-studio { display: grid; grid-template-columns: 1fr auto; gap: var(--s5); align-items: start; }
.jm-stack { display: grid; gap: var(--s4); align-content: start; }
.jm-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s3); }
.jm-kpi small { font-size: var(--t-xs); color: var(--muted); }
.jm-kpi .num { font-size: var(--t-xl); margin-top: var(--s1); }
.jm-kpi .num small { font-family: var(--font-body); font-weight: 400; margin-left: var(--s1); }
.jm h2 { font-size: var(--t-lg); }
.jm-note { font-family: var(--font-body); font-size: var(--t-sm); font-weight: 400; color: var(--muted); letter-spacing: 0; margin-left: var(--s2); }
.jm-list { list-style: none; display: grid; gap: var(--s2); }
.jm-row { display: grid; grid-template-columns: 20px 40px 1fr auto auto; gap: var(--s3); align-items: center; }
.jm-row.ro { grid-template-columns: 40px 1fr auto; }
.jm-row small, .jm-offer small { display: block; font-size: var(--t-xs); color: var(--muted); font-weight: 400; }
.jm-row [data-name] { font-weight: 600; }
.jm-row.new { box-shadow: var(--shadow-glow); background: linear-gradient(160deg, var(--card), var(--accent-wash)); }
.jm-row.dragging { opacity: .6; box-shadow: var(--shadow-2), var(--shadow-glow); }
.jm-row.over { outline: 2px dashed var(--accent); outline-offset: 2px; }
.jm-grip { color: var(--muted); cursor: grab; display: grid; place-items: center; }
.jm-moves { display: flex; }
.jm-iconbtn { display: grid; place-items: center; min-width: var(--target); min-height: var(--target); border-radius: var(--r-sm); color: var(--muted); }
.jm-iconbtn:hover:not([disabled]) { background: var(--chip); color: var(--ink); }
.jm-iconbtn[disabled] { opacity: .35; cursor: default; }
.jm-state { font-size: var(--t-sm); font-weight: 600; color: var(--accent); display: inline-flex; gap: var(--s1); align-items: center; }
.jm-status { min-height: 1.5em; display: flex; gap: var(--s2); align-items: center; font-weight: 600; color: var(--accent); }
.jm-status:empty { min-height: 0; margin-top: calc(-1 * var(--s4)); }
.jm-status:not(:empty)::before, .jm-dot { content: ''; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--accent-2); box-shadow: 0 0 0 4px rgb(47 143 105 / .2); }
.jm-offers { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--s3); }
.jm-offer { display: grid; gap: var(--s2); align-content: start; padding: var(--s4); }
.jm-offer header { display: flex; gap: var(--s3); align-items: center; }
.jm-offer h3 { font-size: var(--t-lg); }
.jm-price { font-size: var(--t-lg); font-weight: 600; }
.jm-price small { display: inline; }
.jm-pending { display: flex; gap: var(--s2); align-items: center; font-weight: 600; color: var(--accent); }
.jm-panel { display: grid; gap: var(--s4); max-width: 560px; }
.jm-users { list-style: none; display: grid; gap: var(--s2); }
.jm-users li { display: flex; justify-content: space-between; gap: var(--s3); }
@media (max-width: 1100px) { .jm-studio { grid-template-columns: 1fr; } }
@media (max-width: 700px) { .jm-kpis { gap: var(--s2); } .jm-kpi { padding: var(--s2) var(--s3); } .jm-kpi .num { font-size: var(--t-lg); } .jm-row { grid-template-columns: 40px 1fr auto; } .jm-grip { display: none; } .jm-row .jm-state { display: none; } }
`;

export function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('jaay-modules-styles')) return;
  const style = document.createElement('style');
  style.id = 'jaay-modules-styles';
  style.textContent = CSS;
  document.head.append(style);
}
