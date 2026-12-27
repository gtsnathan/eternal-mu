// Ícones pintados das habilidades (0.53): desenhados em vetor, com brilho e moldura dourada, no estilo das artes novas.
// Cada tipo de habilidade tem um símbolo próprio; a cor vem da habilidade (fogo, gelo, raio, sombra...).
type C2 = CanvasRenderingContext2D;
const cache = new Map<string, HTMLCanvasElement>();

function hex(c: string) { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
function mix(a: string, b: string, t: number) { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; }
const rgba = (c: string, a: number) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };

/** Pinta o símbolo de um tipo de habilidade, centrado em (0,0), numa área de raio ~1 (o chamador escala). */
function symbol(g: C2, kind: string, a: string, px: number) {
  const hi = mix(a, '#ffffff', .65), lo = mix(a, '#000000', .35);
  const glow = (blur: number, col = a) => { g.shadowColor = col; g.shadowBlur = blur * px; };
  const grad = (y0: number, y1: number) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, hi); gr.addColorStop(.55, a); gr.addColorStop(1, lo); return gr; };
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (kind) {
    case 'buff': { // escudo com setas para cima
      glow(.25); g.fillStyle = grad(-.8, .8); g.beginPath(); g.moveTo(0, -.78); g.quadraticCurveTo(.62, -.7, .66, -.42); g.quadraticCurveTo(.6, .4, 0, .82); g.quadraticCurveTo(-.6, .4, -.66, -.42); g.quadraticCurveTo(-.62, -.7, 0, -.78); g.fill();
      g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = .1; for (const y of [.25, -.1]) { g.beginPath(); g.moveTo(-.3, y + .15); g.lineTo(0, y - .15); g.lineTo(.3, y + .15); g.stroke(); } break; }
    case 'heal': { glow(.35); g.fillStyle = grad(-.7, .7); const w = .24, l = .66; g.beginPath(); g.roundRect(-w, -l, w * 2, l * 2, .1); g.roundRect(-l, -w, l * 2, w * 2, .1); g.fill();
      g.fillStyle = '#ffffff'; for (const [x, y, r] of [[.55, -.55, .07], [-.6, .5, .05], [.5, .6, .04]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } break; }
    case 'drain': { glow(.3); g.fillStyle = grad(-.6, .7); g.beginPath(); g.moveTo(-.1, .62); g.bezierCurveTo(-.95, .05, -.55, -.75, -.1, -.3); g.bezierCurveTo(.3, -.75, .75, .05, -.1, .62); g.fill();
      g.fillStyle = hi; for (const [x, y, r] of [[.45, -.15, .1], [.62, .15, .08], [.72, .45, .06]]) { g.beginPath(); g.moveTo(x, y - r * 1.8); g.quadraticCurveTo(x + r, y, x, y + r); g.quadraticCurveTo(x - r, y, x, y - r * 1.8); g.fill(); } break; }
    case 'spin': { glow(.3); for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI * 2 / 3); g.fillStyle = i ? a : hi; g.beginPath(); g.arc(0, 0, .72, -.2, 1.5); g.arc(.1, .06, .5, 1.5, -.2, true); g.fill(); g.restore(); }
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, .14, 0, 7); g.fill(); break; }
    case 'dash': { glow(.25); g.strokeStyle = rgba(a, .7); g.lineWidth = .07; for (const y of [-.35, 0, .35]) { g.beginPath(); g.moveTo(-.85, y); g.lineTo(-.25 + Math.abs(y) * .4, y); g.stroke(); }
      g.fillStyle = grad(-.4, .4); g.beginPath(); g.moveTo(-.25, -.16); g.lineTo(.35, -.16); g.lineTo(.35, -.38); g.lineTo(.85, 0); g.lineTo(.35, .38); g.lineTo(.35, .16); g.lineTo(-.25, .16); g.closePath(); g.fill(); break; }
    case 'splash': { glow(.45); g.fillStyle = a; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? .38 : .82, t = i / 16 * Math.PI * 2 - .2; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.fill();
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, .45); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, rgba(a, 0)); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, .45, 0, 7); g.fill(); break; }
    case 'multi': { glow(.25); for (const ang of [-.45, 0, .45]) { g.save(); g.rotate(ang); g.strokeStyle = lo; g.lineWidth = .07; g.beginPath(); g.moveTo(0, .75); g.lineTo(0, -.45); g.stroke();
      g.fillStyle = ang ? a : hi; g.beginPath(); g.moveTo(0, -.85); g.lineTo(.15, -.5); g.lineTo(-.15, -.5); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(-.1, .55, .2, .12); g.restore(); } break; }
    case 'spirits': { glow(.4); for (let i = 0; i < 3; i++) { const t = i * 2.094 - 1.57, x = Math.cos(t) * .45, y = Math.sin(t) * .45; g.fillStyle = i ? a : hi; g.beginPath(); g.arc(x, y, .2, Math.PI, 0); g.lineTo(x + .2, y + .3); g.quadraticCurveTo(x, y + .18, x - .2, y + .3); g.fill();
      g.fillStyle = '#1a1030'; g.fillRect(x - .09, y - .04, .05, .07); g.fillRect(x + .04, y - .04, .05, .07); } break; }
    case 'cone': { glow(.35); const gr = g.createRadialGradient(-.7, .7, .05, -.7, .7, 1.5); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.3, hi); gr.addColorStop(1, rgba(a, .1)); g.fillStyle = gr;
      g.beginPath(); g.moveTo(-.7, .7); g.arc(-.7, .7, 1.45, -1.45, -.12); g.closePath(); g.fill(); break; }
    case 'chain': { glow(.45, hi); g.fillStyle = grad(-.85, .85); g.beginPath(); g.moveTo(.15, -.88); g.lineTo(-.45, .08); g.lineTo(-.02, .08); g.lineTo(-.2, .88); g.lineTo(.48, -.16); g.lineTo(.05, -.16); g.lineTo(.3, -.88); g.closePath(); g.fill(); break; }
    case 'meteor': { glow(.4); const tr = g.createLinearGradient(.8, -.8, -.2, .2); tr.addColorStop(0, rgba(a, 0)); tr.addColorStop(1, rgba(a, .9)); g.fillStyle = tr; g.beginPath(); g.moveTo(.85, -.6); g.lineTo(-.05, .05); g.lineTo(.12, .3); g.lineTo(.6, -.85); g.fill();
      const rg = g.createRadialGradient(-.25, .3, .02, -.2, .25, .45); rg.addColorStop(0, '#ffffff'); rg.addColorStop(.4, hi); rg.addColorStop(1, a); g.fillStyle = rg; g.beginPath(); g.arc(-.2, .25, .42, 0, 7); g.fill(); break; }
    case 'nova': { glow(.45); for (const [r, w, c] of [[.78, .07, a], [.55, .1, hi]] as [number, number, string][]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? .12 : .4, t = i / 8 * Math.PI * 2; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.fill(); break; }
    case 'twister': { glow(.3); for (let i = 0; i < 6; i++) { const y = .7 - i * .28, w = .14 + i * .12; g.strokeStyle = i % 2 ? a : hi; g.lineWidth = .11; g.beginPath(); g.ellipse(Math.sin(i * 1.3) * .08, y, w, .08, 0, 0, 7); g.stroke(); } break; }
    case 'teleport': { glow(.4); const rg = g.createRadialGradient(0, 0, .05, 0, 0, .75); rg.addColorStop(0, '#ffffff'); rg.addColorStop(.35, hi); rg.addColorStop(1, rgba(a, 0)); g.fillStyle = rg; g.beginPath(); g.ellipse(0, .05, .45, .75, 0, 0, 7); g.fill();
      g.strokeStyle = a; g.lineWidth = .08; g.beginPath(); g.ellipse(0, .05, .5, .8, 0, 0, 7); g.stroke(); g.fillStyle = '#ffffff'; for (const [x, y] of [[.7, -.5], [-.7, .4], [.65, .6]]) { g.beginPath(); g.arc(x, y, .05, 0, 7); g.fill(); } break; }
    case 'wave': { glow(.4); g.fillStyle = grad(-.8, .8); g.beginPath(); g.moveTo(-.8, .7); g.quadraticCurveTo(.2, .4, .75, -.8); g.quadraticCurveTo(.05, .05, -.8, .7); g.fill();
      g.strokeStyle = rgba('#ffffff', .8); g.lineWidth = .05; g.beginPath(); g.moveTo(-.55, .5); g.quadraticCurveTo(.15, .25, .55, -.55); g.stroke(); break; }
    case 'summon': { glow(.4); g.strokeStyle = a; g.lineWidth = .06; g.beginPath(); g.arc(0, 0, .8, 0, 7); g.stroke(); g.beginPath(); for (let i = 0; i < 6; i++) { const t = i / 5 * Math.PI * 2 * 2 - 1.57; g.lineTo(Math.cos(t) * .8, Math.sin(t) * .8); } g.stroke();
      g.fillStyle = grad(-.5, .5); g.beginPath(); g.arc(0, -.05, .36, Math.PI, 0); g.lineTo(.3, .35); g.lineTo(-.3, .35); g.fill(); g.fillStyle = '#ffffff'; g.shadowColor = '#ffffff'; g.fillRect(-.18, -.12, .1, .12); g.fillRect(.08, -.12, .1, .12); break; }
    default: { glow(.4); g.fillStyle = grad(-.5, .5); g.beginPath(); g.ellipse(0, 0, .8, .45, 0, 0, 7); g.fill(); g.fillStyle = '#16081f'; g.beginPath(); g.arc(0, 0, .3, 0, 7); g.fill(); g.fillStyle = hi; g.beginPath(); g.ellipse(0, 0, .08, .26, 0, 0, 7); g.fill(); }
  }
  g.shadowBlur = 0;
}

/** Ícone de habilidade em alta resolução (96 px por padrão): fundo com brilho na cor da magia, símbolo e moldura dourada. */
export function skillIconHD(kind: string, col: string, size = 96): HTMLCanvasElement {
  const k = `${kind}|${col}|${size}`, hit = cache.get(k); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, S = size, a = col || '#ffd76a';
  const R = S * .14; g.save(); g.beginPath(); g.roundRect(0, 0, S, S, R); g.clip();
  const bg = g.createRadialGradient(S * .5, S * .42, S * .05, S * .5, S * .5, S * .75); bg.addColorStop(0, mix(a, "#000000", .3)); bg.addColorStop(.6, mix(a, "#0a0814", .72)); bg.addColorStop(1, '#07050c'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
  g.globalAlpha = .18; g.strokeStyle = a; g.lineWidth = S * .01; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(S / 2, S / 2, S * (.22 + i * .12), 0, 7); g.stroke(); } g.globalAlpha = 1;
  g.save(); g.translate(S / 2, S / 2); g.scale(S * .4, S * .4); symbol(g, kind, a, S * .4); g.restore();
  const sh = g.createLinearGradient(0, 0, 0, S); sh.addColorStop(0, 'rgba(255,255,255,.22)'); sh.addColorStop(.45, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.beginPath(); g.ellipse(S / 2, S * .12, S * .55, S * .3, 0, 0, 7); g.fill();
  g.restore();
  // moldura dourada em dois tons
  const fr = g.createLinearGradient(0, 0, 0, S); fr.addColorStop(0, '#fff0c2'); fr.addColorStop(.35, '#e7c06a'); fr.addColorStop(.7, '#9a6c26'); fr.addColorStop(1, '#e7c06a');
  g.strokeStyle = fr; g.lineWidth = S * .055; g.beginPath(); g.roundRect(S * .03, S * .03, S * .94, S * .94, R * .85); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = S * .015; g.beginPath(); g.roundRect(S * .065, S * .065, S * .87, S * .87, R * .6); g.stroke();
  cache.set(k, c); return c;
}
/** Cópia do ícone para pôr na tela (o mesmo elemento não pode ficar em dois lugares). */
export function skillIconEl(kind: string, col: string, size = 96): HTMLCanvasElement {
  const src = skillIconHD(kind, col, size), c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d')!.drawImage(src, 0, 0); c.className = 'skico'; return c;
}
