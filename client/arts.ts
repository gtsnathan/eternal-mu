// Artes do Canva (pintadas): personagens, monstros, armas e cenários.
// Ficam em public/art/ e trocam o visual do jogo quando o modo "Visual: Artes" está ligado.
// Quem não tem arte continua com o modelo 3D / pixel art gerado por código.

export const ART_CLASSES = ['dark_warrior', 'arcane_wizard', 'mystic_archer', 'spell_knight', 'shadow_summoner'];
export const ART_MOBS = ['slime', 'wolf', 'spider', 'skeleton', 'boss', 'aracnia', 'ignarok', 'vorgath'];
export const ART_WEAPONS = ['w_sword_44', 'w_gsword_70', 'w_axe_26', 'w_mace_26', 'w_spear_56', 'w_staff_26', 'w_scepter_56', 'w_bow_56', 'w_crossbow_44'];
export const ART_MAPS = ['valoria', 'frostvale', 'eldergrove', 'infernal', 'ashen', 'celestial', 'solmira', 'dunas'];

const imgs = new Map<string, HTMLImageElement>();
/** Sobe toda vez que uma arte termina de carregar ou o modo muda: quem guarda desenho em cache refaz. */
export let artVer = 0;
const listeners: (() => void)[] = [];
export function onArts(f: () => void) { listeners.push(f); }
const bump = () => { artVer++; for (const f of listeners) f(); };

let on = true;
try { on = localStorage.getItem('em_arts') !== '0'; } catch { /* */ }
export const artsOn = () => on;
export function setArts(v: boolean) { on = v; try { localStorage.setItem('em_arts', v ? '1' : '0'); } catch { /* */ } bump(); }

function load(path: string) {
  const im = new Image(); im.decoding = 'async';
  im.onload = () => { imgs.set(path, im); bump(); };
  im.src = `/art/${path}`;
}
for (const k of ART_CLASSES) load(`classes/${k}.png`);
for (const k of ART_MOBS) load(`mobs/${k}.png`);
for (const k of ART_WEAPONS) load(`weapons/${k}.png`);
for (const k of ART_MAPS) load(`maps/${k}.jpg`);

/** Arte já carregada (ou null). Personagens e monstros só aparecem com o modo ligado; mapas e armas também. */
export const classArt = (cls: string) => (on && imgs.get(`classes/${cls}.png`)) || null;
export const mobArt = (key: string) => (on && imgs.get(`mobs/${key}.png`)) || null;
export const weaponArt = (key: string) => (on && imgs.get(`weapons/${key}.png`)) || null;
export const mapArt = (id: string) => (on && imgs.get(`maps/${id}.jpg`)) || null;
