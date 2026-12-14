// The preview's own styles, prefixed jk-. The host provides tokens and base classes. Radii nest
// (docs/design/tokens.md « Rayons imbriqués »): screen = 48 frame - s2, tab bar = 40 screen - s3,
// tile icon = r-lg - s3 (written out: these styles ship in each remote's tight bundle).
const CSS = `
.jk-preview { margin: 0; display: grid; gap: var(--s2); justify-items: center; }
.jk-preview figcaption { font-size: var(--t-sm); color: var(--muted); max-width: 250px; text-align: center; }
.jk-phone { width: 250px; height: 520px; border-radius: 48px; padding: var(--s2); background: linear-gradient(145deg, #3a362f, #191713); box-shadow: 0 30px 60px -20px rgb(29 27 22 / .45); }
.jk-screen { position: relative; height: 100%; border-radius: 40px; overflow: hidden;
  background: radial-gradient(120% 60% at 100% 0%, var(--accent-wash) 0%, transparent 60%), radial-gradient(90% 50% at 0% 100%, var(--warm-wash) 0%, transparent 60%), var(--paper); }
.jk-bar { display: flex; justify-content: space-between; padding: var(--s3) var(--s5) 0; font-size: var(--t-xs); font-weight: 600; }
.jk-content { padding: var(--s4) var(--s3); display: grid; gap: var(--s3); }
.jk-content .display { font-size: var(--t-xl); line-height: 1.05; }
.jk-tiles { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: var(--s2); }
.jk-tile { background: var(--card); border-radius: var(--r-lg); padding: var(--s3); min-height: 84px; box-shadow: var(--shadow-1); display: flex; flex-direction: column; justify-content: space-between; gap: var(--s2); font-weight: 600; font-size: var(--t-sm); }
.jk-tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
.jk-tile .ico { border-radius: 14px; }
.jk-tile small { display: block; font-weight: 400; font-size: var(--t-xs); color: var(--muted); }
.jk-tile.new { background: linear-gradient(160deg, var(--card), var(--accent-soft)); box-shadow: var(--shadow-glow); animation: jk-pop .9s var(--ease-pop) both; }
.jk-tabbar { position: absolute; left: var(--s3); right: var(--s3); bottom: var(--s3); height: 56px; padding: var(--s1); border-radius: 28px; display: flex; }
.jk-tabbar span { flex: 1; display: grid; place-content: center; justify-items: center; gap: 2px; border-radius: var(--r-pill); font-size: 11px; font-weight: 600; color: var(--muted); }
.jk-tabbar span.on { color: var(--ink); background: var(--chip); }
@keyframes jk-pop { 0% { transform: scale(.85); opacity: 0; } 60% { opacity: 1; } 100% { transform: scale(1); } }
`;

export function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('jaay-kit-preview')) return;
  const style = document.createElement('style');
  style.id = 'jaay-kit-preview';
  style.textContent = CSS;
  document.head.append(style);
}
