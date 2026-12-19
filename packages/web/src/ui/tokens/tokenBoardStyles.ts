/**
 * Look of the token board: the wood and parchment colors of the lab, square pixels. The four token
 * kinds use a color order checked for color blindness on this background, always next to a label.
 */
export const TOKEN_BOARD_CSS = `
body{--ao-tokens-w:0px;box-sizing:border-box;padding-right:var(--ao-tokens-w)}
body.ao-tokens-open{--ao-tokens-w:clamp(300px,21vw,400px)}
.ao-tokens{position:fixed;top:0;right:0;bottom:0;width:var(--ao-tokens-w);z-index:30;
  box-sizing:border-box;display:flex;flex-direction:column;background:#17120c;color:#f7ead2;
  border-left:4px solid #6b4520;box-shadow:inset 2px 0 0 #ffb13d;
  font:13px/1.4 system-ui,sans-serif;
  --input:#338ced;--output:#e76624;--cacheRead:#00a888;--cacheCreation:#d28e05;
  --low:#0aac23;--mid:#d28e05;--high:#eb6263;--muted:#c2ad8b;--line:#3a2b18}
.ao-tokens[hidden],.ao-tokens [hidden]{display:none !important}
.ao-tokens header{display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:10px 14px;border-bottom:2px solid var(--line);background:#2a2015}
.ao-tokens h2{margin:0;font:700 15px monospace;color:#ffb13d;letter-spacing:.03em}
.ao-tokens h3{margin:0 0 6px;font:700 13px monospace;color:#ffcf85}
.ao-tokens p{margin:6px 0}
.ao-tokens button{font:12px monospace;color:#f7ead2;background:#2a2015;border:2px solid #6b4520;
  padding:4px 7px;cursor:pointer}
.ao-tokens button:hover{background:#3d2d1a}
.ao-tokens button[aria-pressed=true]{background:#ffb13d;border-color:#ffb13d;color:#17120c;
  font-weight:700}
.ao-tokens button:focus-visible,.ao-tokens summary:focus-visible,
.ao-tokens-toggle:focus-visible{outline:2px solid #9ad1ff;outline-offset:1px}
.ao-tokens .sample{padding:5px 14px;background:#ffb13d;color:#17120c;font:700 12px monospace;
  text-align:center}
.ao-tokens .filters{display:flex;flex-wrap:wrap;gap:5px;padding:10px 14px;
  border-bottom:2px solid var(--line)}
.ao-tokens .body{flex:1;min-height:0;overflow-y:auto;padding:12px 14px}
.ao-tokens section{padding:12px 0;border-top:2px solid var(--line)}
.ao-tokens .muted{color:var(--muted);font-size:12px}
.ao-tokens .clip,.ao-tokens .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ao-tokens .line{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.ao-tokens .line>.name{min-width:0}
.ao-tokens .notice{padding:7px 9px;border:2px solid #d28e05;background:#2b200c}
.ao-tokens .partial{display:inline-block;padding:0 5px;border:1px solid #d28e05;color:#ffcf85;
  font-size:11px}
.ao-tokens .warn{font-size:11px;font-weight:700}
.ao-tokens .warn.mid,.ao-tokens .energy-note.mid{color:#f0b643}
.ao-tokens .warn.high,.ao-tokens .energy-note.high{color:#ff8f8f}
.ao-tokens .energy-note.low{color:#5fd672}
.ao-tokens .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.ao-tokens .tile{display:flex;flex-direction:column;gap:1px;min-width:0;padding:7px;
  background:#221a10;border:2px solid var(--line)}
.ao-tokens .tile b{font:700 16px monospace}
.ao-tokens .tile .partial{align-self:flex-start}
.ao-tokens .big{display:flex;align-items:baseline;gap:7px}
.ao-tokens .big b{font:700 25px monospace}
.ao-tokens ul{list-style:none;margin:6px 0 0;padding:0}
.ao-tokens .bars li{margin:0 0 8px}
.ao-tokens .with-portrait{display:flex;align-items:center;gap:8px}
.ao-tokens .grow{flex:1;min-width:0}
.ao-tokens .track{height:8px;margin-top:2px;background:#2a2015}
.ao-tokens .fill{display:block;height:100%;min-width:2px;background:
  repeating-linear-gradient(90deg,#338ced 0 6px,#17120c 6px 7px)}
.ao-tokens .stack{display:flex;gap:2px;height:14px;margin-top:8px;background:#17120c}
.ao-tokens .stack i{min-width:2px;flex-basis:0}
.ao-tokens .kind-input{background:var(--input)}
.ao-tokens .kind-output{background:var(--output)}
.ao-tokens .kind-cacheRead{background:var(--cacheRead)}
.ao-tokens .kind-cacheCreation{background:var(--cacheCreation)}
.ao-tokens .legend li{display:flex;align-items:center;gap:7px;padding:1px 0}
.ao-tokens .legend i{width:10px;height:10px;flex:none}
.ao-tokens .legend b{margin-left:auto;font-family:monospace}
.ao-tokens .days{display:flex;align-items:flex-end;gap:2px;height:72px;margin:6px 0 3px;
  border-bottom:2px solid #6b4520}
.ao-tokens .day{flex:1;height:100%;display:flex;align-items:flex-end}
.ao-tokens .day:hover{background:#2a2015}
.ao-tokens .day i{width:100%}
.ao-tokens .day i.on{min-height:2px;background:#338ced}
.ao-tokens .day.today i.on{background:#ffb13d}
.ao-tokens table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}
.ao-tokens th{font-weight:600;color:var(--muted);text-align:right;vertical-align:bottom;
  padding:2px 0 4px 6px}
.ao-tokens td{padding:3px 0;border-top:1px solid var(--line)}
.ao-tokens .num{text-align:right;padding-left:6px;font-variant-numeric:tabular-nums;
  white-space:nowrap}
.ao-tokens tr.total td{font-weight:700;color:#ffcf85;border-top:2px solid #6b4520}
.ao-tokens tr.this td{background:#2a2015}
.ao-tokens .members td:first-child{display:flex;align-items:center;gap:7px}
.ao-tokens .members .total td:first-child{display:table-cell}
.ao-tokens summary{cursor:pointer;color:var(--muted);font-size:12px}
.ao-tokens dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:10px 0 12px}
.ao-tokens dt{color:var(--muted)}
.ao-tokens dd{margin:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;
  -webkit-box-orient:vertical;overflow:hidden}
.ao-tokens .who{display:flex;align-items:center;gap:10px;font-size:15px}
.ao-tokens .energy{display:flex;gap:2px;height:14px;padding:2px;margin:3px 0;
  border:2px solid #6b4520;background:#0f0b07}
.ao-tokens .energy i{flex:1;background:#2a2015}
.ao-tokens .energy.low .on{background:var(--low)}
.ao-tokens .energy.mid .on{background:var(--mid)}
.ao-tokens .energy.high .on{background:var(--high)}
.ao-tokens .energy-note{font-size:12px}
.ao-tokens .energy-none{color:var(--muted);font-size:12px}
.ao-tokens footer{border-top:2px solid var(--line);font-size:11px}
/* Frames of the sheets: a person facing the viewer is the fifth one, a creature the first. */
.ao-tokens .portrait{width:32px;height:32px;flex:none;background:#2a2015 no-repeat;
  image-rendering:pixelated;box-shadow:0 0 0 2px #6b4520}
.ao-tokens .portrait.human{background-position:-272px -14px}
.ao-tokens .portrait.creature{background-position:0 0}
.ao-tokens-toggle{position:fixed;top:50%;right:var(--ao-tokens-w);z-index:31;width:22px;height:52px;
  margin-top:-26px;padding:0;font:12px monospace;color:#ffb13d;background:#2a2015;
  border:2px solid #6b4520;border-right:0;cursor:pointer}
.ao-tokens-toggle:hover{background:#3d2d1a}
`;
