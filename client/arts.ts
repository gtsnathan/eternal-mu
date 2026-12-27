// Artes do Canva (pintadas): retratos das classes, ícones de armas e cenários.
// Ficam em public/art/. Os modelos 3D de personagens, monstros e armas seguem o visual dessas artes (ver r3d.ts).

export const ART_CLASSES = ['dark_warrior', 'arcane_wizard', 'mystic_archer', 'spell_knight', 'shadow_summoner'];
export const ART_WEAPONS = ['w_sword_44', 'w_gsword_70', 'w_axe_26', 'w_mace_26', 'w_spear_56', 'w_staff_26', 'w_scepter_56', 'w_bow_56', 'w_crossbow_44'];
export const ART_MAPS = ['valoria', 'frostvale', 'eldergrove', 'infernal', 'ashen', 'celestial', 'solmira', 'dunas', 'pantano', 'cume', 'vulcao', 'necropole', 'sombria', 'abismo', 'caos', 'vazio', 'rubra', 'jardim', 'forja', 'estrelas', 'criador'];

const imgs = new Map<string, HTMLImageElement>();
const listeners: (() => void)[] = [];
/** Avisa quando uma arte termina de carregar (para refazer retrato e bolsa). */
export function onArts(f: () => void) { listeners.push(f); }

function load(path: string) {
  if (typeof Image === 'undefined') return;
  const im = new Image(); im.decoding = 'async';
  im.onload = () => { imgs.set(path, im); for (const f of listeners) f(); };
  im.src = `/art/${path}`;
}
for (const k of ART_CLASSES) load(`classes/${k}.png`);
for (const k of ART_WEAPONS) load(`weapons/${k}.png`);
for (const k of ART_MAPS) load(`maps/${k}.jpg`);

export const classArt = (cls: string) => imgs.get(`classes/${cls}.png`) ?? null;
export const weaponArt = (key: string) => imgs.get(`weapons/${key}.png`) ?? null;
export const mapArt = (id: string) => imgs.get(`maps/${id}.jpg`) ?? null;
