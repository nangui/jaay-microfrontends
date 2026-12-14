// The back-office's own styles, prefixed ja-. The host provides tokens and base classes.
const CSS = `
.ja { display: grid; gap: var(--s4); }
.ja-banner { display: flex; gap: var(--s2); align-items: center; padding: var(--s3) var(--s4); border-radius: var(--r-md); background: var(--danger-soft); color: var(--danger); font-weight: 600; }
.ja-tabs { display: flex; gap: var(--s1); padding: var(--s1); border-radius: var(--r-pill); background: var(--chip); justify-self: start; }
.ja-tabs [role="tab"] { min-height: var(--target); padding: 0 var(--s4); border-radius: var(--r-pill); color: var(--muted); font-weight: 600; }
.ja-tabs [aria-selected="true"] { background: var(--card); color: var(--ink); box-shadow: var(--shadow-1); }
.ja-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(260px, 1fr) auto; gap: var(--s4); align-items: start; }
.ja h2 { font-size: var(--t-lg); }
.ja table { width: 100%; border-collapse: collapse; }
.ja th, .ja td { text-align: left; padding: var(--s2) var(--s2); border-bottom: 1px solid var(--rule); font-size: var(--t-md); }
.ja thead th { font-size: var(--t-xs); color: var(--muted); font-weight: 600; }
.ja tbody tr[aria-selected="true"] { background: var(--accent-wash); }
.ja-shop { min-height: var(--target); font-weight: 600; text-align: left; }
.ja-pill { display: inline-block; margin: 2px var(--s1) 2px 0; padding: 2px var(--s2); border-radius: var(--r-pill); font-size: var(--t-xs); font-weight: 600; background: var(--accent-soft); color: var(--accent-deep); }
.ja-pill[data-active="false"] { background: var(--chip); color: var(--muted); text-decoration: line-through; }
.ja-panel { display: grid; gap: var(--s3); }
.ja-mod { display: grid; grid-template-columns: 40px 1fr auto; gap: var(--s3); align-items: center; }
.ja-switch { display: grid; place-items: center; min-width: var(--target); min-height: var(--target); }
.ja-switch[disabled] { cursor: not-allowed; opacity: .5; }
.ja-sw { width: 50px; height: 30px; border-radius: var(--r-pill); background: var(--rule); position: relative; box-shadow: inset 0 1px 2px rgb(0 0 0 / .2); transition: background .2s; }
.ja-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: var(--card); box-shadow: 0 2px 4px rgb(0 0 0 / .25); transition: left .2s var(--ease-pop); }
.ja-switch[aria-checked="true"] .ja-sw { background: var(--accent); }
.ja-switch[aria-checked="true"] .ja-sw::after { left: 23px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.ja-grid > .ja-panel, .ja-grid > .jk-preview { position: sticky; top: var(--s4); }
.ja td.num, .ja th:last-child { text-align: right; }
.ja-mod.fresh { border-radius: var(--r-sm); box-shadow: var(--shadow-glow); background: linear-gradient(160deg, var(--card), var(--accent-wash)); animation: ja-pop .9s var(--ease-pop) both; }
.ja-saved { min-height: 1.4em; font-size: var(--t-md); font-weight: 600; color: var(--accent); }
.ja-head { display: flex; gap: var(--s3); align-items: baseline; flex-wrap: wrap; }
/* Two classes: beats .ja-sale's position: absolute wherever it sits in this sheet. */
.ja-sale.ja-cols { position: static; color: var(--muted); font-size: var(--t-xs); font-weight: 600; }
.ja-amount { text-align: right; } .ja-amount small { font-size: var(--t-xs); color: var(--muted); }
@keyframes ja-pop { 0% { transform: scale(.97); } 60% { transform: scale(1.01); } 100% { transform: scale(1); } }
.ja-note { font-family: var(--font-body); font-size: var(--t-sm); font-weight: 400; letter-spacing: 0; color: var(--muted); }
.ja-scroller { height: 560px; overflow-y: auto; position: relative; contain: strict; }
.ja-rows { list-style: none; position: relative; }
.ja-sale { position: absolute; left: 0; right: 0; height: 44px; display: grid; grid-template-columns: 170px 1fr auto; gap: var(--s3); align-items: center; padding: 0 var(--s3); border-bottom: 1px solid var(--rule); }
.ja-users { list-style: none; display: grid; }
.ja-users li { display: grid; grid-template-columns: 1fr 1fr auto; gap: var(--s3); padding: var(--s2) 0; border-bottom: 1px solid var(--rule); }
@media (max-width: 1100px) { .ja-grid { grid-template-columns: 1fr; } }
@media (max-width: 700px) { .ja-sale { grid-template-columns: 1fr auto; } .ja-sale .ja-when { display: none; } .ja-users li { grid-template-columns: 1fr auto; } }
`;

export function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('jaay-admin-styles')) return;
  const style = document.createElement('style');
  style.id = 'jaay-admin-styles';
  style.textContent = CSS;
  document.head.append(style);
}
