// Renderizador 3D do Eternal MU (Three.js). O servidor, a rede e o HUD continuam iguais:
// aqui só se desenha o mundo — chão, paredes, objetos, personagens, monstros, itens e efeitos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { T, trapUp, type GameMap, type Npc } from '../shared/world';
import { ITEMS, SETS, MOBS, RARITY, glowTier } from '../shared/data';
import { tile, icon, mobSprites, petSprites, mobSize, glowSprite, type Look, type Cv } from './art';
import { classArt, mobArt, artVer } from './arts';

/** Inclinação da câmera (rad). Com ~54°, um corpo de altura h aparece ~0,73·h acima dos pés no chão,
 *  o mesmo deslocamento que o jogo 2D usava para clicar em monstros e jogadores. */
export const PITCH = 0.9;
/** Câmera isométrica: olha o mapa na diagonal (45°), como no MU. */
export const YAW = Math.PI / 4;

let R: THREE.WebGLRenderer | null = null;
const S = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 300);
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x50483a, 1.6);
const sun = new THREE.DirectionalLight(0xffe6c0, 2.2);
const youLight = new THREE.PointLight(0xffdca0, 0, 9, 1.4);
const pLights = Array.from({ length: 4 }, () => new THREE.PointLight(0xff9a4a, 0, 8, 1.6));
S.add(hemi, sun, sun.target, youLight, ...pLights);
for (const l of [hemi, sun, youLight, ...pLights]) l.layers.enableAll();
const mapG = new THREE.Group(), entG = new THREE.Group(), fxG = new THREE.Group();
S.add(mapG, entG, fxG);
let cssW = 1, cssH = 1, shadowsOn = false, zoom = 1, curMap: GameMap | null = null, qual = 2, composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null;
export let glCanvas: HTMLCanvasElement | null = null;

export function initGL(over: HTMLCanvasElement): boolean {
  if (R) return true;
  try { R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
  glCanvas = R.domElement; glCanvas.id = 'gl';
  Object.assign(glCanvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block', zIndex: '0' });
  over.parentElement!.insertBefore(glCanvas, over);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 120 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.camera.layers.enable(1);
  return true;
}
/** Qualidade: 0 Baixa, 1 Média, 2 Alta, 3 Ultra. */
export function glSize(w: number, h: number, pr: number, quality: number) {
  if (!R) return; cssW = w; cssH = h; R.setPixelRatio(pr); R.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix(); shadowsOn = quality >= 2; sun.castShadow = shadowsOn;
  const ms = quality >= 3 ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; }
  R.shadowMap.type = quality >= 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  pMat.uniforms.scale.value = h * pr / (2 * Math.tan(cam.fov * Math.PI / 360));
  qual = quality; for (const g of glowSprites) g.s.visible = quality >= 1;
  if (quality >= 3) {
    if (!composer) { composer = new EffectComposer(R); composer.addPass(new LayeredPass()); bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .38, .4, .94); composer.addPass(bloom); composer.addPass(new OutputPass()); }
    composer.setPixelRatio(pr); composer.setSize(w, h);
  } else if (composer) { composer.dispose(); composer = null; bloom = null; }
}
export const quality = () => qual;
/** Diagnóstico (console: EMU3D()): chamadas de desenho, triângulos, modelos. */
export function stats() { return R ? { calls: R.info.render.calls, tris: R.info.render.triangles, geos: R.info.memory.geometries, tex: R.info.memory.textures, models: mdls.size, quality: qual, bloom: !!composer } : null; }
/** Desenha as 4 camadas (mundo, sua silhueta, você, efeitos) dentro do pós-processamento. */
class LayeredPass extends Pass { constructor() { super(); this.needsSwap = false; } render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) { r.setRenderTarget(this.renderToScreen ? null : read); drawLayers(); } }
export const setZoom = (z: number) => { zoom = Math.max(0.55, Math.min(1.7, z)); };
export const getZoom = () => zoom;

/** Posiciona a câmera seguindo o ponto (cx, cz) do mapa; devolve o centro já limitado às bordas. */
export function placeCam(cx: number, cz: number, sx = 0, sy = 0): [number, number] {
  const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
  const D = Math.max(10.5 / Math.tan(hf / 2), 6.4 * Math.sin(PITCH) / Math.tan(vf / 2)) * zoom;
  if (curMap) { const m = 5; cx = Math.max(m, Math.min(curMap.w - m, cx)); cz = Math.max(m, Math.min(curMap.h - m, cz)); }
  const ox = Math.sin(YAW) * Math.cos(PITCH) * D, oz = Math.cos(YAW) * Math.cos(PITCH) * D;
  cam.position.set(cx + ox + sx, D * Math.sin(PITCH) + sy, cz + oz - sx); cam.lookAt(cx + sx * 0.5, 0, cz - sx * .5);
  sun.position.set(cx - 22, 36, cz - 6); sun.target.position.set(cx, 0, cz);
  camT.x = cx; camT.z = cz; lastD = D; return [cx, cz];
}
const camT = { x: 0, z: 0 }; let lastD = 25;
const V = new THREE.Vector3(), RC = new THREE.Raycaster(), PL = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ND = new THREE.Vector2();
/** Ponto do mundo (x, altura, z) → pixels CSS da tela. */
export function project(x: number, h: number, z: number): [number, number, boolean] {
  V.set(x, h, z).project(cam); return [(V.x + 1) / 2 * cssW, (1 - V.y) / 2 * cssH, V.z > -1 && V.z < 1];
}
/** Quantos pixels da tela mede 1 tile de altura naquele ponto (para clicar em monstros pela tela). */
export function pxScale(x: number, z: number) { const a = project(x, 0, z), b = project(x, 1, z); return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); }
/** Pixels CSS da tela → ponto no chão do mapa. */
export function groundAt(px: number, py: number) {
  ND.set(px / cssW * 2 - 1, -(py / cssH) * 2 + 1); RC.setFromCamera(ND, cam);
  const p = RC.ray.intersectPlane(PL, new THREE.Vector3()); return p ? { x: p.x, y: p.z } : { x: 0, y: 0 };
}

// ---------- utilidades de geometria ----------
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 8), CYL12 = new THREE.CylinderGeometry(1, 1, 1, 14);
const CONE = new THREE.ConeGeometry(1, 1, 7), SPH = new THREE.IcosahedronGeometry(1, 1), SPH0 = new THREE.IcosahedronGeometry(1, 0);
const DOD = new THREE.DodecahedronGeometry(1, 0), PRISM = new THREE.CylinderGeometry(1, 1, 1, 3), FRUST = new THREE.CylinderGeometry(0.55, 1, 1, 8);
const TOR = new THREE.TorusGeometry(1, 0.13, 6, 22), HALF = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const sharedGeo = new Set<THREE.BufferGeometry>([BOX, CYL, CYL12, CONE, SPH, SPH0, DOD, PRISM, FRUST, TOR, HALF]);
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color();
type GL = THREE.BufferGeometry[];
/** Copia uma forma já posicionada e colorida (cor por vértice) para juntar tudo num só desenho. */
function put(list: GL, geo: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
  M4.compose(P3.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S3.set(sx, sy, sz)); g.applyMatrix4(M4);
  C.set(col); const n = g.attributes.position.count, a = new Float32Array(n * 3), py = g.attributes.position;
  for (let i = 0; i < n; i++) { const k = .62 + .38 * Math.min(1, Math.max(0, py.getY(i)) / 2.2); a[i * 3] = C.r * k; a[i * 3 + 1] = C.g * k; a[i * 3 + 2] = C.b * k; } // sombra de contato: mais escuro perto do chão
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
}
const hash = (x: number, y: number) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0);
function shade(col: string, amt: number) { C.set(col); const hsl = { h: 0, s: 0, l: 0 }; C.getHSL(hsl); C.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt / 255))); return '#' + C.getHexString(); }
const PROP = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const GLOWM = new THREE.MeshBasicMaterial({ vertexColors: true });
const texCache = new Map<Cv, THREE.CanvasTexture>();
function tex(c: Cv, keep = true) {
  let t = keep ? texCache.get(c) : undefined; if (t) return t;
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  if (keep) texCache.set(c, t); return t;
}

// ---------- paleta de cada mundo ----------
interface Pal { leaf: [string, string]; trunk: string; rock: string; stone: string; roof: [string, string]; wall: string; snow: boolean; marble: string; spire: string; tip: string | null }
function pal(id: string): Pal {
  const p: Pal = { leaf: ['#3f8a3a', '#5ea84c'], trunk: '#6b4a2b', rock: '#8c867a', stone: '#b4ab98', roof: ['#b5452f', '#3f5f9a'], wall: '#e6d8bb', snow: false, marble: '#e6e2ec', spire: '#5a5560', tip: null };
  if (/frost|cume/.test(id)) Object.assign(p, { leaf: ['#2d6a55', '#3a7a62'], rock: '#9fb0c4', snow: true, spire: '#9fd8ff', tip: '#d8f4ff', stone: '#c8d4e2' });
  if (/infernal|vulcao|caos|forja/.test(id)) Object.assign(p, { leaf: ['#4a2a22', '#5a3020'], trunk: '#2a1a14', rock: '#4a3a3a', spire: '#2e2226', tip: '#ff6a2b', stone: '#5a4a48' });
  if (/elder|sombria/.test(id)) Object.assign(p, { leaf: ['#2a6b4a', '#1f5a3a'], trunk: '#4a3626' });
  if (/pantano/.test(id)) Object.assign(p, { leaf: ['#4a6a2a', '#3a5a28'], trunk: '#3a2f22', rock: '#5a6a4a' });
  if (/dunas|solmira/.test(id)) Object.assign(p, { leaf: ['#5a9a3a', '#7ab04a'], rock: '#c9a46a', stone: '#d8c08a', wall: '#ecd9a8', roof: ['#c0703a', '#8a5a3a'] });
  if (/celestial|jardim|criador/.test(id)) Object.assign(p, { leaf: ['#d8b85a', '#eccf80'], stone: '#e8e2d0', marble: '#f2eee4', spire: '#f0e0a0', tip: '#fff2b0' });
  if (/ashen/.test(id)) Object.assign(p, { leaf: ['#4a4458', '#3a3548'], rock: '#5f596c', trunk: '#2a2630', spire: '#3a3548', tip: '#8a6aff' });
  if (/necropole|rubra/.test(id)) Object.assign(p, { stone: '#6a5f6a', marble: '#7a6f7a', rock: '#5a5058', spire: '#4a3a48', tip: /rubra/.test(id) ? '#ff3a4a' : '#8affd8' });
  if (/abismo|estrelas|vazio/.test(id)) Object.assign(p, { rock: '#4a5a8a', stone: '#6a7aa8', marble: '#c8d0f0', spire: '#7aa8ff', tip: '#c8f0ff' });
  return p;
}

// ---------- mapa ----------
interface LightSrc { x: number; y: number; z: number; c: string; r: number; night: boolean }
let lights: LightSrc[] = [], glowSprites: { s: THREE.Sprite; base: number; night: boolean; ph: number }[] = [];
let waterMats: { m: THREE.Material & { map: THREE.Texture | null }; frames: THREE.Texture[] }[] = [];
let portalFx: { disc: THREE.Mesh; ring: THREE.Mesh }[] = [], trapSpikes: THREE.InstancedMesh | null = null, trapUpNow = false;
let npcM: { m: Mdl; n: Npc }[] = [];
const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
export const mapId = () => curMap?.id ?? '';

export function buildMap(m: GameMap, bake: (cx: number, cy: number) => Cv, npcLook: (n: Npc) => Look) {
  // limpa o mapa anterior
  for (const d of disposables) d.dispose(); disposables.length = 0;
  for (const n of npcM) disposeMdl(n.m); npcM = [];
  mapG.clear(); lights = []; glowSprites = []; waterMats = []; portalFx = []; trapSpikes = null; curMap = m;
  const CH = 12, P = pal(m.id);
  // chão: a pixel art do jogo 2D vira a textura de cada bloco 12×12
  for (let cy = 0; cy * CH < m.h; cy++) for (let cx = 0; cx * CH < m.w; cx++) {
    const t = tex(bake(cx, cy), false); t.minFilter = THREE.LinearMipmapLinearFilter; disposables.push(t);
    const mat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5 }); disposables.push(mat);
    const geo = new THREE.PlaneGeometry(CH, CH); geo.rotateX(-Math.PI / 2); disposables.push(geo);
    const pl = new THREE.Mesh(geo, mat); pl.position.set(cx * CH + CH / 2, 0, cy * CH + CH / 2); pl.receiveShadow = true; mapG.add(pl);
  }
  { const g = new THREE.PlaneGeometry(m.w + 300, m.h + 300); g.rotateX(-Math.PI / 2); const mt = new THREE.MeshBasicMaterial({ color: 0x07060c }); disposables.push(g, mt); const v = new THREE.Mesh(g, mt); v.position.set(m.w / 2, -0.35, m.h / 2); mapG.add(v); }
  // água, lava e nuvem: quadrados um pouco abaixo do chão, com a animação de 4 quadros do jogo
  for (const tt of [T.WATER, T.LAVA, T.CLOUD]) {
    const pos: number[] = [], uv: number[] = [], y = tt === T.CLOUD ? -0.02 : -0.06;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.tiles[j * m.w + i] === tt) { pos.push(i, y, j, i, y, j + 1, i + 1, y, j + 1, i, y, j, i + 1, y, j + 1, i + 1, y, j); uv.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const frames = [0, 1, 2, 3].map(f => tex(tile(tt, 0, f)));
    const mt = tt === T.LAVA ? new THREE.MeshBasicMaterial({ map: frames[0] }) : new THREE.MeshLambertMaterial({ map: frames[0] });
    disposables.push(g, mt); waterMats.push({ m: mt as any, frames });
    const me = new THREE.Mesh(g, mt); me.receiveShadow = true; mapG.add(me);
    if (tt === T.LAVA) for (let j = 0; j < m.h; j += 4) for (let i = 0; i < m.w; i += 4) if (m.tiles[j * m.w + i] === T.LAVA) lights.push({ x: i + .5, y: .4, z: j + .5, c: '#ff5a1c', r: 3.6, night: false });
  }
  // paredes de masmorra em blocos
  { const WH = 1.7, top: number[] = [], tuv: number[] = [], side: number[] = [], suv: number[] = [];
    const wall = (i: number, j: number) => i >= 0 && j >= 0 && i < m.w && j < m.h && m.tiles[j * m.w + i] === T.DWALL;
    const quad = (arr: number[], uvs: number[], a: number[], b: number[], c: number[], d: number[]) => { arr.push(...a, ...b, ...c, ...a, ...c, ...d); uvs.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); };
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (wall(i, j)) {
      quad(top, tuv, [i, WH, j], [i, WH, j + 1], [i + 1, WH, j + 1], [i + 1, WH, j]);
      if (!wall(i, j + 1)) quad(side, suv, [i, WH, j + 1], [i, 0, j + 1], [i + 1, 0, j + 1], [i + 1, WH, j + 1]);
      if (!wall(i, j - 1)) quad(side, suv, [i + 1, WH, j], [i + 1, 0, j], [i, 0, j], [i, WH, j]);
      if (!wall(i - 1, j)) quad(side, suv, [i, WH, j], [i, 0, j], [i, 0, j + 1], [i, WH, j + 1]);
      if (!wall(i + 1, j)) quad(side, suv, [i + 1, WH, j + 1], [i + 1, 0, j + 1], [i + 1, 0, j], [i + 1, WH, j]);
    }
    for (const [arr, uvs, tx] of [[top, tuv, tile(T.DWALL, 0, 0)], [side, suv, tile(T.DWALL, 7, 0)]] as [number[], number[], Cv][]) {
      if (!arr.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
      const mt = new THREE.MeshLambertMaterial({ map: tex(tx) }); disposables.push(g, mt); const me = new THREE.Mesh(g, mt); me.castShadow = me.receiveShadow = true; mapG.add(me);
    }
  }
  // objetos do mapa, todos juntos por região (poucas chamadas de desenho)
  const regions = new Map<string, { s: GL; g: GL }>();
  for (const o of m.objs) {
    const k = `${Math.floor(o.x / 16)},${Math.floor(o.y / 16)}`; let r = regions.get(k); if (!r) regions.set(k, r = { s: [], g: [] });
    prop(o, P, r.s, r.g, m.id);
  }
  for (const p of m.portals) { const k = `${Math.floor(p.x / 16)},${Math.floor(p.y / 16)}`; let r = regions.get(k); if (!r) regions.set(k, r = { s: [], g: [] }); portal(p.x, p.y, P, r.s, r.g); }
  for (const r of regions.values()) {
    if (r.s.length) { const g = mergeGeometries(r.s); r.s.forEach(x => x.dispose()); disposables.push(g); const me = new THREE.Mesh(g, PROP); me.castShadow = me.receiveShadow = true; mapG.add(me); }
    if (r.g.length) { const g = mergeGeometries(r.g); r.g.forEach(x => x.dispose()); disposables.push(g); mapG.add(new THREE.Mesh(g, GLOWM)); }
  }
  // brilhos das fontes de luz
  for (const l of lights) { const s = glow(l.c, l.r * 1.2); s.position.set(l.x, l.y, l.z); mapG.add(s); glowSprites.push({ s, base: l.night ? 0.55 : 0.7, night: l.night, ph: Math.random() * 6 }); }
  // armadilhas de espinhos
  if (m.traps?.size) {
    const n = m.traps.size * 9, im = new THREE.InstancedMesh(CONE, new THREE.MeshLambertMaterial({ color: 0xd8dee8, flatShading: true }), n); let k = 0;
    const plates: GL = [];
    for (const idx of m.traps) { const i = idx % m.w, j = Math.floor(idx / m.w); put(plates, BOX, '#1a1722', i + .5, .02, j + .5, .86, .04, .86); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { M4.compose(P3.set(i + .22 + a * .28, 0, j + .22 + b * .28), Q.identity(), S3.set(.06, .45, .06)); im.setMatrixAt(k++, M4); } }
    const pg = mergeGeometries(plates); plates.forEach(x => x.dispose()); disposables.push(pg, im.material as THREE.Material); mapG.add(new THREE.Mesh(pg, PROP));
    im.castShadow = true; mapG.add(im); trapSpikes = im;
  }
  // NPCs
  for (const n of m.npcs) {
    let md: Mdl;
    if (n.id === 'prensa') md = press(); else if (n.id === 'bau') md = chestM();
    else { md = hero(npcLook(n)); if (n.id === 'artifice') addWings(md, 'wing_arcane_wizard_1'); }
    bakeModel(md);
    md.g.position.set(n.x, 0, n.y); mapG.add(md.g); npcM.push({ m: md, n });
    md.shadow.position.set(n.x, 0.02, n.y); mapG.add(md.shadow);
  }
}
function glow(col: string, r: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(glowSprite(col)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7, fog: false }));
  s.scale.set(r, r, 1); disposables.push(s.material); return s;
}
function prop(o: GameMap['objs'][number], P: Pal, s: GL, g: GL, id: string) {
  const h = hash(o.x, o.y), rr = (n: number) => ((h >> n) & 255) / 255, cx = o.x + o.w / 2, cz = o.y + o.h / 2, v = o.v;
  switch (o.k) {
    case 'tree': { const k = .9 + rr(3) * .3; put(s, CYL, P.trunk, cx, .55 * k, cz, .12 * k, 1.1 * k, .12 * k); const L = P.leaf[v % 2];
      put(s, SPH, L, cx, 1.55 * k, cz, .72 * k, .66 * k, .72 * k); put(s, SPH, shade(L, 14), cx + .28 * k, 1.95 * k, cz + .1, .5 * k, .48 * k, .5 * k); put(s, SPH, shade(L, -10), cx - .3 * k, 1.8 * k, cz - .15, .48 * k, .45 * k, .48 * k);
      if (P.snow) put(s, SPH, '#f4f9ff', cx, 2.05 * k, cz, .42 * k, .2 * k, .42 * k); break; }
    case 'oak': { const k = 1.15 + rr(3) * .3; put(s, CYL, P.trunk, cx, .7 * k, cz, .2 * k, 1.4 * k, .2 * k); const L = P.leaf[v % 2];
      for (const [a, b, c, r2] of [[0, 2.1, 0, 1.05], [.6, 1.85, .2, .7], [-.6, 1.9, -.1, .72], [0, 2.6, -.2, .7], [.1, 1.8, .55, .6]]) put(s, SPH, shade(L, (a + c) * 12), cx + a * k, b * k, cz + c * k, r2 * k, r2 * .85 * k, r2 * k);
      break; }
    case 'pine': { const k = .9 + rr(3) * .35; put(s, CYL, P.trunk, cx, .3 * k, cz, .1 * k, .6 * k, .1 * k); const L = P.leaf[v % 2];
      [[.82, 1.1, 1.0], [.64, .95, 1.62], [.44, .8, 2.15]].forEach(([r2, hh, y], i) => { put(s, CONE, shade(L, i * 8), cx, y * k, cz, r2 * k, hh * k, r2 * k, 0, rr(i) * 3); if (P.snow) put(s, CONE, '#f2f8ff', cx, (y + hh * .28) * k, cz, r2 * .62 * k, hh * .45 * k, r2 * .62 * k, 0, rr(i) * 3); });
      break; }
    case 'palm': { let x = cx, y = 0; const lean = (v ? 1 : -1) * .12; for (let i = 0; i < 6; i++) { put(s, CYL, shade(P.trunk, i % 2 ? 16 : 0), x, y + .22, cz, .11 - i * .008, .44, .11 - i * .008, 0, 0, -lean * i * .5); x += lean * (i * .25); y += .42; }
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + rr(2); put(s, BOX, P.leaf[i % 2], x + Math.cos(a) * .55, y - .12, cz + Math.sin(a) * .55, 1.2, .05, .3, 0, -a, -.45); }
      put(s, SPH0, '#7a5a2a', x, y - .15, cz, .12, .12, .12); break; }
    case 'deadtree': { const k = .9 + rr(3) * .4; put(s, CONE, P.trunk, cx, 1.05 * k, cz, .2 * k, 2.1 * k, .2 * k);
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + rr(i); put(s, BOX, shade(P.trunk, 8), cx + Math.cos(a) * .3 * k, (1.1 + i * .35) * k, cz + Math.sin(a) * .3 * k, .7 * k, .08 * k, .08 * k, 0, -a, .55); } break; }
    case 'rock': {
      if ((o.x + o.y) % 5 === 0) { const c = v % 2 ? '#7fe3ff' : '#c58bff'; for (let i = 0; i < 4; i++) { const a = i * 1.7 + rr(i); put(g, CONE, i ? c : '#ffffff', cx + Math.cos(a) * .2 * (i ? 1 : 0), .45 + (i ? 0 : .1), cz + Math.sin(a) * .2 * (i ? 1 : 0), .14, i ? .8 : 1.05, .14, Math.cos(a) * .3 * (i ? 1 : 0), 0, Math.sin(a) * .3 * (i ? 1 : 0)); }
        put(s, DOD, P.rock, cx, .1, cz, .4, .18, .4); lights.push({ x: cx, y: .7, z: cz, c, r: 2.4, night: false }); break; }
      const k = .8 + rr(4) * .5; put(s, DOD, P.rock, cx, .3 * k, cz, .55 * k, .42 * k, .5 * k, rr(1) * 3, rr(2) * 3, 0); put(s, DOD, shade(P.rock, -14), cx + .35, .14, cz + .2, .26, .2, .24, rr(3), rr(5), 0);
      if (P.snow) put(s, SPH, '#f4f9ff', cx, .55 * k, cz, .4 * k, .12, .36 * k); break; }
    case 'house': { const w = o.w, d = o.h, H = 1.8, roof = P.roof[v % 2];
      put(s, BOX, P.wall, cx, H / 2, cz, w - .2, H, d - .2); put(s, BOX, shade(P.wall, -40), cx, .12, cz, w - .1, .24, d - .1);
      for (const sx of [-1, 1]) put(s, BOX, shade(P.trunk, 10), cx + sx * (w / 2 - .14), H / 2, cz + d / 2 - .1, .12, H, .06);
      const r = d / 2 + .25; put(s, PRISM, roof, cx, H + r * .42, cz, r, w + .3, r * .85, -Math.PI / 2, 0, Math.PI / 2);
      put(s, BOX, shade(roof, -45), cx, H + r * 1.27, cz, w + .4, .12, .16); put(s, BOX, shade(roof, -30), cx, H + .02, cz + d / 2 + .12, w + .34, .08, .1);
      put(s, BOX, '#4a3020', cx, .5, cz + d / 2 - .08, .55, 1, .06);
      for (const wx of [-w / 2 + .6, w / 2 - .6]) { put(g, BOX, '#ffcf7a', cx + wx, 1.15, cz + d / 2 - .09, .38, .36, .04); lights.push({ x: cx + wx, y: 1.15, z: cz + d / 2 + .1, c: '#ffc66a', r: 1.6, night: true }); }
      put(s, BOX, '#7a6a5a', cx + w / 2 - .6, H + r * .9, cz - .2, .32, .8, .32); if (P.snow) put(s, PRISM, '#f4f9ff', cx, H + r * .62, cz, r * .7, w + .32, r * .5, -Math.PI / 2, 0, Math.PI / 2);
      break; }
    case 'wall': put(s, BOX, P.stone, cx, .65, cz, 1, 1.3, .9); put(s, BOX, shade(P.stone, -24), cx, 1.36, cz, 1.04, .14, .96); break;
    case 'fountain': { const R0 = Math.min(o.w, o.h) / 2; put(s, CYL12, P.stone, cx, .28, cz, R0 * .92, .56, R0 * .92); put(g, CYL12, '#5ab0e8', cx, .5, cz, R0 * .78, .06, R0 * .78);
      put(s, CYL, shade(P.stone, -10), cx, .9, cz, .18, 1.1, .18); put(s, CYL12, P.stone, cx, 1.45, cz, .5, .16, .5); put(g, CYL12, '#9ad8ff', cx, 1.55, cz, .4, .05, .4); break; }
    case 'lamp': put(s, CYL, '#3a3640', cx, 1.1, cz, .06, 2.2, .06); put(s, BOX, '#3a3640', cx, 2.25, cz, .32, .08, .32); put(g, BOX, '#ffe0a0', cx, 2.05, cz, .22, .3, .22);
      lights.push({ x: cx, y: 2.05, z: cz, c: '#ffb45a', r: 3.2, night: true }); break;
    case 'stall': { const w = o.w, d = o.h, c1 = v ? '#3f6fb5' : '#c8402f';
      put(s, BOX, '#8a5a32', cx, .45, cz + .1, w - .4, .9, d - .7); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(s, CYL, '#6b4a2b', cx + a * (w / 2 - .2), 1, cz + b * (d / 2 - .2), .05, 2, .05);
      for (let i = 0; i < w * 2; i++) put(s, BOX, i % 2 ? c1 : '#f2eee4', cx - w / 2 + .25 + i * .5, 2, cz, .5, .06, d + .1, -.12, 0, 0);
      for (let i = 0; i < 4; i++) put(s, SPH0, ['#e0a030', '#c8402f', '#7ab04a', '#e8d070'][i], cx - .6 + i * .4, .98, cz + .1, .14, .12, .14); break; }
    case 'barrel': put(s, CYL12, v ? '#8a5a32' : '#7a4e2a', cx, .4, cz, .32, .8, .32); for (const y of [.15, .65]) put(s, CYL12, '#3a3036', cx, y, cz, .335, .05, .335); break;
    case 'spire': { const k = .8 + rr(3) * .5; put(s, CONE, P.spire, cx, 1.3 * k, cz, .42 * k, 2.6 * k, .42 * k, rr(1) * .2 - .1, rr(2) * 3, rr(4) * .2 - .1); put(s, DOD, shade(P.spire, -12), cx, .15, cz, .55, .3, .55);
      if (P.tip && (o.x + o.y) % 4 === 0) { put(g, CONE, P.tip, cx, 2.4 * k, cz, .14 * k, .5 * k, .14 * k); lights.push({ x: cx, y: 2.2 * k, z: cz, c: P.tip, r: 1.8, night: false }); } break; }
    case 'shroom': { const c = v ? '#3fd6c0' : '#b06bff'; put(s, CYL, '#d8d0c0', cx, .32, cz, .1, .64, .1); put(g, HALF, c, cx, .6, cz, .45, .32, .45); put(g, HALF, shade(c, 40), cx + .25, .38, cz + .2, .18, .14, .18);
      lights.push({ x: cx, y: .7, z: cz, c, r: 2.2, night: false }); break; }
    case 'torch': put(s, CYL, '#5a3a22', cx, .7, cz, .06, 1.4, .06); put(s, CYL, '#3a3036', cx, 1.42, cz, .14, .14, .14); put(g, CONE, '#ff7a1a', cx, 1.68, cz, .15, .4, .15); put(g, CONE, '#ffe08a', cx, 1.62, cz, .08, .24, .08);
      lights.push({ x: cx, y: 1.7, z: cz, c: '#ff9a4a', r: 3.8, night: false }); break;
    case 'pillar': { const c = /dungeon|necropole|rubra|abismo/.test(id) ? P.stone : P.marble; put(s, BOX, shade(c, -16), cx, .14, cz, .8, .28, .8); put(s, CYL12, c, cx, 1.5, cz, .27, 2.6, .27); put(s, BOX, shade(c, -16), cx, 2.88, cz, .74, .24, .74); break; }
    case 'statue': { const c = /jardim|criador|celestial/.test(id) ? '#d9b24a' : P.marble; put(s, BOX, shade(P.stone, -20), cx, .35, cz, .9, .7, .9);
      put(s, BOX, c, cx - .1, .98, cz, .12, .56, .14); put(s, BOX, c, cx + .1, .98, cz, .12, .56, .14); put(s, BOX, c, cx, 1.5, cz, .44, .55, .26); put(s, BOX, c, cx, 1.92, cz, .24, .26, .24);
      put(s, BOX, c, cx - .3, 1.5, cz, .1, .5, .12); put(s, BOX, c, cx + .3, 1.82, cz, .1, .5, .12, 0, 0, .3); put(s, BOX, shade(c, 30), cx + .42, 2.3, cz, .05, .9, .03); break; }
  }
}
function portal(x: number, y: number, P: Pal, s: GL, g: GL) {
  const c = P.marble === '#e6e2ec' ? '#9a92a8' : P.marble;
  for (const sx of [-1, 1]) { put(s, BOX, shade(c, -18), x + sx * 1.3, .15, y, .55, .3, .55); put(s, BOX, c, x + sx * 1.3, 1.35, y, .36, 2.4, .36); }
  put(s, TOR, c, x, 1.55, y, 1.25, 1.25, 1.6); put(s, BOX, shade(c, -10), x, 2.8, y, 3.2, .3, .5);
  put(g, CYL12, '#6a3fd0', x, .02, y, 1.5, .03, .7);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 28), new THREE.MeshBasicMaterial({ map: tex(glowSprite('#9a6bff')), color: 0xb38cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.6, 1.06, 28, 1, 0, 4.2), new THREE.MeshBasicMaterial({ color: 0xe4d3ff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.set(x, 1.55, y); ring.position.set(x, 1.55, y + .01); mapG.add(disc, ring); portalFx.push({ disc, ring }); disposables.push(disc.geometry, disc.material as THREE.Material, ring.geometry, ring.material as THREE.Material);
  lights.push({ x, y: 1.5, z: y, c: '#8a55ff', r: 4.2, night: false });
}

// ---------- modelos de personagens e monstros ----------
interface Mdl {
  g: THREE.Group; body: THREE.Object3D; legs: THREE.Object3D[]; arms: THREE.Object3D[]; head: THREE.Object3D | null; wings: THREE.Object3D[];
  mats: THREE.MeshLambertMaterial[]; geos: THREE.BufferGeometry[]; shadow: THREE.Mesh; h: number; hover: number; quad?: boolean; float?: boolean;
  art?: THREE.Sprite; artG?: THREE.Sprite; artGh?: THREE.Sprite; artT?: [THREE.Texture, THREE.Texture]; artW?: number; artS?: number; face?: number; sig?: string; yaw?: number; lx?: number; lz?: number; die?: number; k?: string; pet?: Mdl; px?: number; pz?: number; spr?: THREE.Sprite; beam?: THREE.Mesh; glowC?: string | null; arch?: string; wb?: boolean; fly?: boolean; ghost?: boolean;
}
const SHADOW_T = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const SHADOW_M = new THREE.MeshBasicMaterial({ map: SHADOW_T, transparent: true, depthWrite: false });
const SHADOW_G = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function newMdl(): Mdl {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shadow = new THREE.Mesh(SHADOW_G, SHADOW_M); shadow.renderOrder = 1;
  return { g, body, legs: [], arms: [], head: null, wings: [], mats: [], geos: [], shadow, h: 1.7, hover: 0 };
}
function lam(md: Mdl, col: string, glowy = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: col, flatShading: true }); if (glowy) { m.emissive.set(col); m.emissiveIntensity = .9; (m as any).userData.glow = 1; } md.mats.push(m); return m;
}
function mesh(md: Mdl, geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o;
}
const SKIN = '#e2b48c';
/** Herói (jogadores e NPCs): corpo montado com as cores do equipamento, sets, cabelo e arma. */
function hero(look: Look): Mdl {
  const md = newMdl(), cls = look.cls ?? 'dark_warrior', aSet = look.armorSet ? SETS[look.armorSet] : null, hSet = look.helmSet ? SETS[look.helmSet] : null;
  const armorC = look.armor ?? '#4d5873', pantsC = look.pants ?? shade(armorC, -24), bootC = look.boots ?? shade(pantsC, -22), trim = aSet?.trim ?? shade(armorC, 34);
  const robe = !!look.robe || cls === 'arcane_wizard' || cls === 'shadow_summoner', bulk = cls === 'dark_warrior' ? 1.12 : cls === 'spell_knight' ? 1.06 : cls === 'mystic_archer' ? .93 : 1;
  const body = md.body;
  md.legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .12, .86, 0); body.add(p); mesh(md, BOX, lam(md, pantsC), p, 0, -.32, 0, .19, .62, .21); mesh(md, BOX, lam(md, bootC), p, 0, -.74, .03, .21, .24, .28); return p; });
  const torso = new THREE.Group(); torso.position.y = .86; body.add(torso);
  const armM = lam(md, armorC); mesh(md, BOX, armM, torso, 0, .34, 0, .56 * bulk, .62, .33);
  mesh(md, BOX, lam(md, trim), torso, 0, .04, 0, .58 * bulk, .1, .35);
  if (aSet) mesh(md, BOX, lam(md, trim), torso, 0, .42, .17, .2, .3, .02);
  if (robe) mesh(md, FRUST, lam(md, look.robe ?? armorC), body, 0, .48, 0, .26 * bulk, .78, .24);
  if (aSet || cls === 'dark_warrior' || cls === 'spell_knight') for (const s of [-1, 1]) mesh(md, SPH, lam(md, aSet ? trim : shade(armorC, 20)), torso, s * .34 * bulk, .62, 0, .17, .12, .2);
  if (aSet) { const cp = mesh(md, BOX, lam(md, aSet.cape), torso, 0, .12, -.2, .52, .95, .03, .12); cp.castShadow = true; }
  md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .37 * bulk, .6, 0); torso.add(p); mesh(md, BOX, armM, p, 0, -.24, 0, .15, .5, .17); mesh(md, SPH0, lam(md, look.armorSet ? trim : SKIN), p, 0, -.54, 0, .08, .08, .08); return p; });
  const head = new THREE.Group(); head.position.y = .64; torso.add(head); md.head = head;
  mesh(md, BOX, lam(md, SKIN), head, 0, .16, 0, .27, .29, .27);
  const eyeM = lam(md, '#1a1426'); for (const s of [-1, 1]) mesh(md, BOX, eyeM, head, s * .065, .17, .136, .04, .05, .01);
  if (look.helm) {
    const hm = lam(md, look.helm); mesh(md, BOX, hm, head, 0, .3, -.01, .32, .16, .32); for (const s of [-1, 1]) mesh(md, BOX, hm, head, s * .15, .14, -.02, .04, .22, .28);
    if (hSet) { const tr = lam(md, hSet.trim); for (const s of [-1, 1]) mesh(md, CONE, tr, head, s * .19, .44, -.02, .05, .26, .05, 0, 0, -s * .55); mesh(md, BOX, tr, head, 0, .39, 0, .04, .1, .3); }
  } else {
    const hc = lam(md, look.hc); mesh(md, BOX, hc, head, 0, .32, -.02, .3, .1, .31); mesh(md, BOX, hc, head, 0, .2, -.14, .3, .26, .06);
    if (look.hs === 1) for (let i = 0; i < 5; i++) mesh(md, CONE, hc, head, -.12 + i * .06, .4, -.04 + (i % 2) * .06, .05, .16, .05, -.3, 0, (i - 2) * .25);
    if (look.hs === 2) mesh(md, BOX, hc, head, 0, .04, -.14, .3, .5, .07);
  }
  // arma
  const wk = look.weapon, wd = wk ? ITEMS[wk] : null, wt = wd?.wtype ?? (cls === 'mystic_archer' ? 'bow' : robe ? 'staff' : 'sword');
  const bladeC = wd?.blade ?? '#cfd8e3', glowW = (wd?.lvl ?? 0) >= 26 || wt === 'staff' || wt === 'scepter';
  const W = new THREE.Group(), hand = md.arms[wt === 'bow' ? 0 : 1]; W.position.set(0, -.55, 0); hand.add(W);
  const bm = glowW ? lam(md, bladeC, true) : lam(md, bladeC), dark = lam(md, '#3a2a1e'), gold = lam(md, '#c9a44c');
  if (wt === 'sword' || wt === 'gsword') { const L = wt === 'gsword' ? 1.15 : .78, Wd = wt === 'gsword' ? .1 : .065; W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .06, 0, .045, .2, .045); mesh(md, BOX, gold, W, 0, .17, 0, .24, .045, .07); mesh(md, BOX, bm, W, 0, .2 + L / 2, 0, Wd, L, .025); }
  else if (wt === 'axe') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .3, 0, .05, .85, .05); mesh(md, BOX, bm, W, .12, .62, 0, .22, .26, .04); }
  else if (wt === 'mace') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .25, 0, .05, .6, .05); mesh(md, SPH0, bm, W, 0, .6, 0, .13, .13, .13); }
  else if (wt === 'spear') { W.rotation.x = Math.PI / 2; mesh(md, CYL, dark, W, 0, .3, 0, .03, 1.7, .03); mesh(md, CONE, bm, W, 0, 1.25, 0, .07, .3, .07); }
  else if (wt === 'staff' || wt === 'scepter') { const L = wt === 'staff' ? 1.5 : .8; mesh(md, CYL, dark, W, 0, L / 2 - .3, 0, .03, L, .03); mesh(md, SPH0, bm, W, 0, L - .25, 0, .1, .1, .1); mesh(md, TOR, gold, W, 0, L - .25, 0, .1, .1, .1, Math.PI / 2); }
  else if (wt === 'bow') { const b = new THREE.Mesh(new THREE.TorusGeometry(.45, .025, 4, 14, Math.PI * .9), bm); md.geos.push(b.geometry); b.rotation.set(0, Math.PI / 2, Math.PI / 2 + .15); b.position.set(0, 0, .05); W.add(b); }
  else if (wt === 'crossbow') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .25, 0, .06, .6, .08); mesh(md, BOX, bm, W, 0, .5, 0, .6, .04, .04); }
  md.h = 1.85; md.shadow.scale.set(1.1, 1, .8); return md;
}
function wingShape(bat: boolean) {
  const s = new THREE.Shape(); const p = bat ? [[0, 0], [.25, .45], [.65, .82], [1.15, .98], [1.05, .62], [.9, .52], [.82, .3], [.66, .22], [.56, .02], [.38, -.06], [.24, -.28]] : [[0, 0], [.3, .55], [.75, .95], [1.3, 1.1], [1.22, .75], [1.08, .5], [.94, .26], [.76, .04], [.55, -.18], [.32, -.32], [.12, -.18]];
  s.moveTo(0, 0); for (const [x, y] of p) s.lineTo(x, y); s.lineTo(0, 0); return s;
}
function addWings(md: Mdl, key: string) {
  const d = ITEMS[key]; if (!d) return; const tier = d.wtier ?? 0, bat = d.cls === 'dark_warrior' || d.cls === 'shadow_summoner', k = .75 + tier * .17;
  const geo = new THREE.ShapeGeometry(wingShape(bat)); md.geos.push(geo);
  const m = new THREE.MeshLambertMaterial({ color: d.tint ?? '#ffffff', side: THREE.DoubleSide, flatShading: true, emissive: new THREE.Color(d.blade ?? '#ffffff'), emissiveIntensity: .12 + tier * .1 }); (m as any).userData.glow = 1; md.mats.push(m);
  const root = new THREE.Group(); root.position.set(0, 1.42, -.2); md.body.add(root);
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, m); w.scale.set(s * k, k, k); w.castShadow = true; p.add(w);
    if (tier >= 2) { const a = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: d.blade, transparent: true, opacity: .28, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); md.mats.push(a.material as any); a.scale.set(s * k * 1.08, k * 1.08, k); a.position.z = -.01; p.add(a); }
    md.wings.push(p);
  }
}
function press(): Mdl { const md = newMdl(); const b = md.body; mesh(md, BOX, lam(md, '#5a4a3a'), b, 0, .4, 0, 1.2, .8, .9); mesh(md, BOX, lam(md, '#8a8e9a'), b, 0, 1.2, 0, .2, 1, .2); mesh(md, BOX, lam(md, '#3a3640'), b, 0, 1.75, 0, 1.1, .16, .3); mesh(md, TOR, lam(md, '#c9a44c'), b, .7, 1.1, 0, .35, .35, .35, 0, Math.PI / 2); mesh(md, SPH0, lam(md, '#7fe3ff', true), b, 0, .95, .3, .14, .14, .14); md.h = 2; md.shadow.scale.set(1.8, 1, 1.3); return md; }
function chestM(): Mdl { const md = newMdl(); const b = md.body; mesh(md, BOX, lam(md, '#7a4e2a'), b, 0, .3, 0, 1, .6, .66); mesh(md, HALF, lam(md, '#8a5a32'), b, 0, .6, 0, .5, .25, .33, 0, 0, 0); mesh(md, BOX, lam(md, '#d9b24a'), b, 0, .4, .34, .16, .2, .04); for (const x of [-.4, .4]) mesh(md, BOX, lam(md, '#3a3036'), b, x, .45, 0, .06, .9, .7); md.h = 1.1; md.shadow.scale.set(1.5, 1, 1.1); return md; }

/** Cores de um monstro tiradas da própria pixel art dele: principal, secundária e destaque. */
const colCache = new Map<string, [string, string, string]>();
function sampleCols(key: string, c: Cv): [string, string, string] {
  let r = colCache.get(key); if (r) return r;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, H = new Map<number, number[]>();
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 160) continue; const R0 = d[i], G0 = d[i + 1], B0 = d[i + 2]; if ((R0 * .3 + G0 * .59 + B0 * .11) < 34) continue; const k = (R0 >> 5) << 6 | (G0 >> 5) << 3 | (B0 >> 5); const e = H.get(k) ?? [0, 0, 0, 0]; e[0]++; e[1] += R0; e[2] += G0; e[3] += B0; H.set(k, e); }
  const L = [...H.values()].sort((a, b) => b[0] - a[0]).map(e => [e[1] / e[0], e[2] / e[0], e[3] / e[0], e[0]]);
  const hex = (e: number[]) => '#' + e.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  if (!L.length) return ['#888888', '#666666', '#ffffff'];
  const c1 = L[0], c2 = L.find(e => Math.abs(e[0] - c1[0]) + Math.abs(e[1] - c1[1]) + Math.abs(e[2] - c1[2]) > 70) ?? L[Math.min(1, L.length - 1)];
  const sat = (e: number[]) => { const mx = Math.max(e[0], e[1], e[2]), mn = Math.min(e[0], e[1], e[2]); return (mx - mn) / 255 + mx / 512; };
  const c3 = L.slice(0, 14).filter(e => e[3] >= 3).sort((a, b) => sat(b) - sat(a))[0] ?? c2;
  r = [hex(c1), hex(c2), hex(c3)]; colCache.set(key, r); return r;
}
const ARCH: Record<string, string> = {
  spider: 'spider', aracnia: 'spider', venomspider: 'spider', sandscarab: 'scarab', khepri: 'scarab',
  sprite: 'wisp', voidsprite: 'wisp', wraith: 'ghost', sanddjinn: 'ghost', wisp: 'wisp', shade: 'ghost',
  seraph: 'angel', archon: 'angel', fallenangel: 'angel', azrael: 'angel', frostseraph: 'angel', voidseraph: 'angel', boss: 'angel', eternalarchon: 'angel', cosmara: 'angel', origem: 'angel',
  treant: 'treant', darktreant: 'treant', sylvara: 'treant',
  wolf: 'beast', hound: 'beast', crimsonbeast: 'beast', cometbeast: 'beast', flamehound: 'beast', nightwolf: 'beast', chaoshound: 'beast', starbeast: 'beast', ogriffin: 'griffin',
  magma: 'golem', golem: 'golem', goldgolem: 'golem', frostgolem: 'golem', lavagolem: 'golem', crystalgolem: 'golem', glacius: 'golem', vulkan: 'golem',
  wyrm: 'dragon', ignarok: 'dragon', skyserpent: 'dragon', magmawyrm: 'dragon', genesisdragon: 'dragon', icewyrm: 'dragon', bonedragon: 'dragon', hydraqueen: 'dragon', aethon: 'dragon', xalathar: 'dragon',
  slime: 'slime', bogtoad: 'toad',
  pet_angel: 'angel', pet_imp: 'biped', pet_unicorn: 'beast', pet_fenrir: 'beast', pet_dragon: 'dragon',
};
/** Monta um monstro pelo tipo de corpo, com altura h (em tiles) e as cores da arte original. */
function creature(key: string, cols: [string, string, string], h: number, emiss: string | null = null): Mdl {
  const md = newMdl(), a = ARCH[key] ?? 'biped', [c1, c2, c3] = cols, b = md.body; md.arch = a;
  const M1 = lam(md, c1), M2 = lam(md, c2), EYE = lam(md, c3 === c1 ? '#ffe08a' : c3, true);
  const horns = /imp|demon|chaos|kaorth|pyros|ember|vorgath|nihilus|sanguis|voidking/.test(key), robe = /mage|witch|hag|pyromancer|morthul|djinn|primordial/.test(key), armored = /knight|sentinel|titan|archon|vorgath|rubyknight/.test(key);
  const legs = (pts: number[][], len: number, w: number) => pts.map(([x, z, y]) => { const p = new THREE.Group(); p.position.set(x, y ?? len, z); b.add(p); mesh(md, BOX, M2, p, 0, -len / 2, 0, w, len, w); return p; });
  switch (a) {
    case 'biped': case 'angel': {
      md.legs = legs([[-.09, 0], [.09, 0]], .44, .13);
      mesh(md, BOX, M1, b, 0, .64, 0, .36, .4, .22); if (armored) for (const s of [-1, 1]) mesh(md, SPH, M2, b, s * .22, .82, 0, .12, .08, .13);
      if (robe) mesh(md, FRUST, M1, b, 0, .3, 0, .2, .6, .18);
      md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .25, .8, 0); b.add(p); mesh(md, BOX, M2, p, 0, -.18, 0, .1, .36, .11); return p; });
      const hd = new THREE.Group(); hd.position.y = .9; b.add(hd); md.head = hd; mesh(md, BOX, M1, hd, 0, .1, 0, .21, .21, .21); for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .05, .12, .106, .04, .03, .01);
      if (horns) for (const s of [-1, 1]) mesh(md, CONE, lam(md, c3), hd, s * .1, .26, -.02, .035, .16, .035, 0, 0, -s * .5);
      if (/elf|archer/.test(key)) { const bw = new THREE.Mesh(new THREE.TorusGeometry(.3, .02, 4, 12, Math.PI * .9), M2); md.geos.push(bw.geometry); bw.rotation.set(0, Math.PI / 2, Math.PI / 2); bw.position.y = -.36; md.arms[0].add(bw); }
      else if (armored || /skeleton|deathknight/.test(key)) { const w = mesh(md, BOX, lam(md, '#cfd8e3'), md.arms[1], 0, -.36, .25, .04, .04, .55); w.rotation.x = 0; }
      else if (robe) mesh(md, CYL, M2, md.arms[1], 0, -.3, .05, .02, .9, .02);
      if (a === 'angel') { const geo = new THREE.ShapeGeometry(wingShape(false)); md.geos.push(geo); const wm = new THREE.MeshLambertMaterial({ color: c3, side: THREE.DoubleSide, flatShading: true, emissive: new THREE.Color(c3), emissiveIntensity: .25 }); (wm as any).userData.glow = 1; md.mats.push(wm);
        const root = new THREE.Group(); root.position.set(0, .8, -.12); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .5, .5, .5); p.add(w); md.wings.push(p); } md.float = true; md.hover = .12; }
      break; }
    case 'beast': case 'griffin': {
      md.quad = true; mesh(md, BOX, M1, b, 0, .48, 0, .32, .3, .72); const hd = new THREE.Group(); hd.position.set(0, .58, .4); b.add(hd); md.head = hd;
      mesh(md, BOX, M1, hd, 0, .04, .06, .24, .22, .26); mesh(md, BOX, M2, hd, 0, -.02, .22, .14, .12, .16); for (const s of [-1, 1]) { mesh(md, CONE, M2, hd, s * .08, .2, 0, .05, .12, .04); mesh(md, BOX, EYE, hd, s * .07, .08, .19, .04, .03, .01); }
      if (key === 'pet_unicorn') mesh(md, CONE, lam(md, '#ffe08a', true), hd, 0, .22, .16, .03, .22, .03, .6);
      mesh(md, BOX, M2, b, 0, .55, -.45, .07, .07, .32, .5);
      md.legs = legs([[-.11, .25], [.11, .25], [-.11, -.25], [.11, -.25]], .36, .09);
      if (a === 'griffin') { const geo = new THREE.ShapeGeometry(wingShape(false)); md.geos.push(geo); const wm = lam(md, c2); wm.side = THREE.DoubleSide; const root = new THREE.Group(); root.position.set(0, .62, .05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .55, .55, .55); p.add(w); md.wings.push(p); } }
      break; }
    case 'spider': case 'scarab': {
      md.quad = true; const sc = a === 'scarab'; mesh(md, SPH, M1, b, 0, .32, -.2, sc ? .3 : .26, sc ? .2 : .22, sc ? .34 : .3); mesh(md, SPH, M2, b, 0, .28, .12, .16, .13, .16);
      const hd = new THREE.Group(); hd.position.set(0, .28, .26); b.add(hd); md.head = hd; for (const s of [-1, 1]) mesh(md, SPH0, EYE, hd, s * .05, .04, .06, .03, .03, .03);
      if (sc) mesh(md, CONE, M2, hd, 0, .12, .05, .04, .2, .04, .7);
      for (let i = 0; i < (sc ? 6 : 8); i++) { const s = i % 2 ? 1 : -1, row = Math.floor(i / 2), p = new THREE.Group(); p.position.set(s * .12, .3, .14 - row * (sc ? .16 : .11)); b.add(p); mesh(md, BOX, M2, p, s * .16, .04, 0, .3, .035, .035, 0, 0, s * .5); mesh(md, BOX, M2, p, s * .3, -.12, 0, .035, .3, .035, 0, 0, -s * .25); md.legs.push(p); }
      break; }
    case 'slime': case 'toad': {
      const sl = a === 'slime', m = sl ? new THREE.MeshLambertMaterial({ color: c1, transparent: true, opacity: .82, flatShading: true }) : M1; if (sl) md.mats.push(m);
      mesh(md, SPH, m, b, 0, .32, 0, .42, .32, .42); md.head = b; for (const s of [-1, 1]) mesh(md, SPH0, EYE, b, s * .13, sl ? .42 : .55, .3, .05, .05, .05);
      if (!sl) { for (const s of [-1, 1]) { mesh(md, SPH0, M2, b, s * .14, .55, .22, .1, .1, .1); mesh(md, BOX, M2, b, s * .32, .1, .1, .14, .1, .3); } }
      break; }
    case 'wisp': case 'ghost': {
      md.float = true; md.hover = .45;
      if (a === 'wisp') { mesh(md, SPH, lam(md, c1, true), b, 0, .5, 0, .18, .18, .18); mesh(md, CONE, lam(md, c2, true), b, 0, .3, -.06, .08, .3, .08, Math.PI); const geo = new THREE.ShapeGeometry(wingShape(false)); md.geos.push(geo); const wm = new THREE.MeshBasicMaterial({ color: c3, transparent: true, opacity: .6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }); md.mats.push(wm as any); const root = new THREE.Group(); root.position.set(0, .55, -.05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .3, .3, .3); p.add(w); md.wings.push(p); } }
      else { const rm = new THREE.MeshLambertMaterial({ color: c1, transparent: true, opacity: .8, flatShading: true }); md.mats.push(rm); mesh(md, CONE, rm, b, 0, .45, 0, .3, .8, .3, Math.PI); const hd = new THREE.Group(); hd.position.y = .82; b.add(hd); md.head = hd; mesh(md, SPH, lam(md, c2), hd, 0, .05, 0, .17, .19, .17); for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .06, .06, .15, .04, .03, .01);
        md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .2, .68, 0); b.add(p); mesh(md, BOX, rm, p, 0, -.16, .04, .08, .34, .08); return p; }); }
      break; }
    case 'golem': {
      md.legs = legs([[-.14, 0], [.14, 0]], .32, .19); mesh(md, BOX, M1, b, 0, .6, 0, .6, .5, .4); mesh(md, BOX, M2, b, 0, .38, 0, .44, .14, .3);
      for (const [x, y] of [[-.12, .68], [.14, .55], [0, .78]]) mesh(md, BOX, EYE, b, x, y, .2, .1, .04, .02);
      const hd = new THREE.Group(); hd.position.y = .86; b.add(hd); md.head = hd; mesh(md, BOX, M1, hd, 0, .08, .04, .24, .2, .22); for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .06, .1, .155, .05, .03, .01);
      md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .4, .78, 0); b.add(p); mesh(md, BOX, M1, p, 0, -.28, 0, .2, .55, .22); mesh(md, BOX, M2, p, 0, -.6, .02, .24, .18, .26); return p; });
      break; }
    case 'dragon': {
      md.quad = true; mesh(md, BOX, M1, b, 0, .45, 0, .34, .3, .7); mesh(md, BOX, M2, b, 0, .38, 0, .3, .16, .6);
      const nk = new THREE.Group(); nk.position.set(0, .55, .32); b.add(nk); mesh(md, BOX, M1, nk, 0, .12, .06, .14, .32, .14, .5);
      const hd = new THREE.Group(); hd.position.set(0, .3, .2); nk.add(hd); md.head = hd; mesh(md, BOX, M1, hd, 0, .02, .08, .18, .14, .28); mesh(md, BOX, M2, hd, 0, -.06, .1, .16, .05, .24);
      for (const s of [-1, 1]) { mesh(md, BOX, EYE, hd, s * .07, .06, .18, .04, .03, .02); mesh(md, CONE, lam(md, c3), hd, s * .06, .14, -.06, .03, .16, .03, -.8); }
      if (key === 'hydraqueen') for (const s of [-1, 1]) { const n2 = mesh(md, BOX, M1, b, s * .2, .75, .3, .1, .4, .1, .5, 0, -s * .4); mesh(md, BOX, M1, n2, 0, .55, .1, 1.6, .5, 1.6); }
      for (let i = 0; i < 4; i++) mesh(md, BOX, M1, b, 0, .44 - i * .04, -.42 - i * .2, .2 - i * .04, .14 - i * .02, .24, .15);
      md.legs = legs([[-.14, .22], [.14, .22], [-.14, -.22], [.14, -.22]], .3, .09);
      if (!/skyserpent|icewyrm/.test(key)) { const geo = new THREE.ShapeGeometry(wingShape(true)); md.geos.push(geo); const wm = new THREE.MeshLambertMaterial({ color: c2, side: THREE.DoubleSide, flatShading: true }); md.mats.push(wm); const root = new THREE.Group(); root.position.set(0, .62, .05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .75, .75, .75); w.castShadow = true; p.add(w); md.wings.push(p); } }
      break; }
    case 'treant': {
      md.legs = legs([[-.12, 0], [.12, 0]], .3, .14); mesh(md, CYL, M1, b, 0, .62, 0, .22, .7, .2); mesh(md, SPH, lam(md, c2), b, 0, 1.1, 0, .42, .36, .4); mesh(md, SPH, lam(md, shade(c2, 14)), b, .22, 1.2, .1, .26, .22, .26);
      const hd = new THREE.Group(); hd.position.set(0, .8, .2); b.add(hd); md.head = hd; for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .07, 0, 0, .05, .04, .02);
      md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .22, .85, 0); b.add(p); mesh(md, BOX, M1, p, s * .1, -.2, 0, .08, .45, .08, 0, 0, s * .4); mesh(md, BOX, M1, p, s * .25, -.38, .05, .05, .2, .05, 0, 0, s * .9); return p; });
      break; }
  }
  const hh = md.quad ? h * .95 : h; b.scale.setScalar(a === 'golem' ? hh / 1.05 : a === 'treant' ? hh / 1.3 : md.quad ? hh * 1.25 : hh);
  if (emiss) for (const m of md.mats) if (m.emissive && !(m as any).userData.glow) { m.emissive.set(emiss); m.emissiveIntensity = .35; }
  md.h = (md.float ? h + md.hover : h); const sw = md.quad ? h * 1.1 : h * .7; md.shadow.scale.set(sw, 1, sw * (md.quad ? 1.2 : .8)); md.hover *= h; return md;
}
/** Junta as peças de cada parte do corpo (pernas, braços, tronco...) num só desenho com cor por vértice:
 *  de ~30 para ~8 chamadas de desenho por personagem, o que mais pesa no celular. */
function bakeModel(md: Mdl) {
  md.g.updateMatrixWorld(true);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), groups = new Map<THREE.Object3D, THREE.Mesh[]>();
  md.g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.parent) return; const mt = m.material as THREE.MeshLambertMaterial;
    if (!mt || mt.type !== 'MeshLambertMaterial' || mt.transparent || mt.side === THREE.DoubleSide || (mt as any).userData.glow || m.children.length || (m.geometry as any).type === 'ShapeGeometry') return;
    let l = groups.get(m.parent); if (!l) groups.set(m.parent, l = []); l.push(m); });
  const used = new Set<THREE.Material>(); let any = false;
  for (const [parent, list] of groups) {
    if (list.length < 2) continue;
    const parts = list.map(m => { const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); if (g.attributes.uv) g.deleteAttribute('uv'); m.updateMatrix(); g.applyMatrix4(m.matrix);
      const c = (m.material as THREE.MeshLambertMaterial).color, n = g.attributes.position.count, a = new Float32Array(n * 3), wy = new THREE.Vector3();
      for (let i = 0; i < n; i++) { wy.fromBufferAttribute(g.attributes.position, i).applyMatrix4(parent.matrixWorld); const k = .7 + .3 * Math.min(1, Math.max(0, wy.y / Math.max(.6, md.h))); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.normal === undefined) g.computeVertexNormals(); return g; });
    const merged = mergeGeometries(parts); parts.forEach(g => g.dispose()); if (!merged) continue;
    for (const m of list) { m.removeFromParent(); used.add(m.material as THREE.Material); }
    const mm = new THREE.Mesh(merged, mat); mm.castShadow = true; parent.add(mm); md.geos.push(merged); any = true;
  }
  if (!any) { mat.dispose(); return; }
  const still = new Set<THREE.Material>(); md.g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) still.add(m.material as THREE.Material); });
  md.mats = md.mats.filter(m => { if (used.has(m) && !still.has(m)) { m.dispose(); return false; } return true; }); md.mats.push(mat);
}
function disposeMdl(md: Mdl) {
  md.g.removeFromParent(); md.shadow.removeFromParent();
  for (const m of md.mats) m.dispose(); for (const g of md.geos) if (!sharedGeo.has(g)) g.dispose();
  if (md.spr) (md.spr.material as THREE.Material).dispose(); if (md.artG) md.artG.material.dispose(); if (md.artGh) md.artGh.material.dispose(); if (md.beam) (md.beam.material as THREE.Material).dispose();
  if (md.pet) disposeMdl(md.pet);
}

// ---------- artes pintadas (Canva) como sprites ----------
const artCache = new Map<HTMLImageElement, [THREE.Texture, THREE.Texture]>();
/** Textura da arte e a mesma espelhada (o sprite sempre olha para a câmera; para virar de lado, troca a textura). */
function artTex(im: HTMLImageElement): [THREE.Texture, THREE.Texture] {
  let t = artCache.get(im); if (t) return t;
  const a = new THREE.Texture(im); a.colorSpace = THREE.SRGBColorSpace; a.anisotropy = 4; a.needsUpdate = true;
  const b = a.clone(); b.wrapS = THREE.RepeatWrapping; b.repeat.x = -1; b.offset.x = 1; b.needsUpdate = true;
  artCache.set(im, t = [a, b]); return t;
}
/** Personagem ou monstro desenhado com a arte do Canva, de frente para a câmera.
 *  s = altura do desenho na tela (em tiles); md.h fica na altura equivalente de um corpo em pé, para nome e barra de vida. */
function artModel(im: HTMLImageElement, s: number, tint: string | null): Mdl {
  const md = newMdl(), t = artTex(im), w = s * im.width / im.height;
  const sm = new THREE.SpriteMaterial({ map: t[0], color: tint ?? '#ffffff', alphaTest: .4 }), spr = new THREE.Sprite(sm); spr.center.set(.5, 0); spr.scale.set(w, s, 1); md.body.add(spr);
  const gm = new THREE.SpriteMaterial({ map: t[0], color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), gs = new THREE.Sprite(gm); gs.center.set(.5, 0); gs.scale.set(w, s, 1); gs.renderOrder = 3; md.body.add(gs);
  md.art = spr; md.artG = gs; md.artT = t; md.artW = w; md.artS = s; md.face = 1; md.mats.push(sm as unknown as THREE.MeshLambertMaterial);
  md.h = s / .73; const sw = Math.max(.7, w * .7); md.shadow.scale.set(sw, 1, Math.max(.45, sw * .55)); return md;
}
/** Altura na tela de um monstro com arte: retrato pela altura do corpo, paisagem (bichos de quatro patas, dragões) pela largura. */
function mobArtSize(im: HTMLImageElement, h: number) { const vis = h * .73; return im.width > im.height * 1.05 ? vis * 1.55 * im.height / im.width : vis * 1.05; }
const camRight = new THREE.Vector3();

// ---------- entidades ----------
const mdls = new Map<number, Mdl>();
const DIR_YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const angD = (a: number, b: number) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const tRing = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, depthWrite: false }));
tRing.renderOrder = 2; entG.add(tRing);
const beamGeo = new THREE.PlaneGeometry(.22, 1).translate(0, .5, 0);
interface EntLike { id: number; k: string; info: any; x: number; y: number; hp: number; dir: number; moving: boolean; anim: number; atkUntil: number; flash?: number }
export interface SyncOpts { you: number; target: number; ts: number; dt: number; lookOf: (e: EntLike) => Look }
function sigOf(e: EntLike, look: Look | null) {
  if (e.k === 'p') return artVer + '|' + JSON.stringify(look) + '|' + (e.info.wings ?? '') + '|' + (e.info.pet ?? '');
  if (e.k === 'm') return `${artVer}|${e.info.mob}|${e.info.g ? 1 : 0}|${e.info.wb ? 1 : 0}|${e.info.h ? 1 : 0}`;
  if (e.k === 'd') return `${e.info.key}|${e.info.rarity}|${e.info.pl}`;
  return e.k + (e.info.mob ?? '');
}
function petModel(key: string): Mdl {
  const sp = petSprites(key)[0][0], cols = sampleCols(key, sp), md = creature(key, cols, .55);
  md.fly = key === 'pet_angel' || key === 'pet_imp' || key === 'pet_dragon'; bakeModel(md); return md;
}
function build(e: EntLike, look: Look | null): Mdl {
  if (e.k === 'p') { const ca = classArt(look!.cls ?? 'dark_warrior'), md = ca ? artModel(ca, 1.32, null) : hero(look!); if (e.info.wings) addWings(md, e.info.wings); bakeModel(md); if (e.info.pet) { md.pet = petModel(e.info.pet); entG.add(md.pet.g); entG.add(md.pet.shadow); } return md; }
  if (e.k === 'm') {
    const key = e.info.mob, sz = mobSize(key) / 32;
    const cols: [string, string, string] = e.info.g ? ['#d9a62a', '#a8761a', '#fff2a0'] : sampleCols(key, mobSprites(key)[0][0]);
    const h = 1.75 * Math.pow(sz / 1.75, .6) * (e.info.wb ? 1.4 : e.info.h ? 1.1 : 1), ma = mobArt(key);
    const md = ma ? artModel(ma, mobArtSize(ma, h), e.info.g ? '#ffd76a' : e.info.wb ? '#ff8a8a' : e.info.h ? '#c9a4ff' : null)
      : creature(key, cols, h, e.info.g ? '#a07010' : e.info.wb ? '#801010' : e.info.h ? '#40106a' : null);
    md.wb = !!e.info.wb; bakeModel(md); return md;
  }
  if (e.k === 's') { const c = e.info.mob === 'wisp' ? '#6dff9c' : '#a04dff'; return creature(e.info.mob === 'wisp' ? 'wisp' : 'shade', [c, shade(c, -40), '#ffffff'], .9, null); }
  // item caído: ícone de frente para a câmera e, se raro, um feixe de luz
  const md = newMdl(); const sm = new THREE.SpriteMaterial({ map: tex(icon(e.info.key ?? null)), transparent: true, alphaTest: .3 }); const spr = new THREE.Sprite(sm); spr.scale.set(.85, .85, 1); md.body.add(spr); md.spr = spr;
  const d = e.info.key ? ITEMS[e.info.key] : null;
  if (e.info.rarity || d?.set || d?.kind === 'box' || (e.info.pl ?? 0) >= 9) {
    const col = e.info.rarity ? RARITY[e.info.rarity].color : d?.kind === 'box' ? d.blade! : (e.info.pl ?? 0) >= 9 ? '#ff9de6' : '#ffd76a';
    const bm = new THREE.MeshBasicMaterial({ color: col, map: tex(glowSprite(col)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: .8 });
    const beam = new THREE.Mesh(beamGeo, bm); beam.scale.set(e.info.rarity === 4 ? 2.4 : 1.6, e.info.rarity === 4 ? 4.4 : 2.8, 1); md.g.add(beam); md.beam = beam;
  }
  md.h = 1; md.shadow.scale.set(.6, 1, .4); return md;
}
/** Atualiza os modelos 3D a partir das entidades que o servidor mandou. */
export function syncEnts(ents: Map<number, EntLike>, o: SyncOpts) {
  const { ts, dt } = o; camRight.setFromMatrixColumn(cam.matrixWorld, 0);
  for (const e of ents.values()) {
    const look = e.k === 'p' ? o.lookOf(e) : null, sig = sigOf(e, look);
    let md = mdls.get(e.id);
    if (md && md.die) { disposeMdl(md); md = undefined; }
    if (!md || md.sig !== sig) { const old = md; md = build(e, look); md.sig = sig; md.k = e.k; md.yaw = old?.yaw ?? (e.k === 'm' ? 0 : DIR_YAW[e.dir] ?? 0); if (old) { md.px = old.pet ? old.px : undefined; md.pz = old.pz; disposeMdl(old); } entG.add(md.g); entG.add(md.shadow); mdls.set(e.id, md); md.lx = e.x; md.lz = e.y; }
    if (e.id === o.you && !md.ghost) addGhost(md);
    animate(md, e, o);
  }
  for (const [id, md] of mdls) if (!ents.has(id)) {
    if (md.k === 'm' && !md.die) { md.die = ts; continue; }
    if (md.die && ts - md.die < 650) { const u = (ts - md.die) / 650; md.g.position.y = -u * .6 * md.h; md.g.rotation.z = u * .4; for (const m of md.mats) { m.transparent = true; m.opacity = 1 - u; } continue; }
    disposeMdl(md); mdls.delete(id);
  }
  const t = ents.get(o.target);
  if (t && t.k !== 'd') { const md = mdls.get(t.id); const r = md ? Math.max(.55, md.shadow.scale.x * .62) : .6; tRing.visible = true; tRing.position.set(t.x, .04, t.y); tRing.scale.setScalar(r); (tRing.material as THREE.MeshBasicMaterial).color.set(t.k === 'p' ? '#ffd24a' : '#ff5a5a'); }
  else tRing.visible = false;
  void dt;
}
function animate(md: Mdl, e: EntLike, o: SyncOpts) {
  const ts = o.ts, dt = o.dt, vx = e.x - (md.lx ?? e.x), vz = e.y - (md.lz ?? e.y); md.lx = e.x; md.lz = e.y;
  if (e.k === 'd') { md.g.position.set(e.x, 0, e.y); md.body.position.y = .55 + Math.sin(ts / 220 + e.id) * .07; md.shadow.position.set(e.x, .02, e.y); if (md.beam) { md.beam.quaternion.copy(cam.quaternion); md.beam.rotation.set(0, Math.atan2(cam.position.x - e.x, cam.position.z - e.y), 0); (md.beam.material as THREE.MeshBasicMaterial).opacity = .55 + Math.sin(ts / 180) * .2; } return; }
  const moving = Math.hypot(vx, vz) > .002;
  let want = md.yaw ?? 0;
  if (moving) want = Math.atan2(vx, vz); else if (ts < e.atkUntil) want = DIR_YAW[e.dir] ?? want;
  md.yaw = (md.yaw ?? 0) + angD(md.yaw ?? 0, want) * Math.min(1, dt * 14);
  const dead = e.k === 'p' && e.hp <= 0, hov = md.float ? md.hover + Math.sin(ts / 380 + e.id) * .08 * md.h : 0;
  md.g.position.set(e.x, hov, e.y); md.g.rotation.set(dead ? -Math.PI / 2 : 0, md.yaw, 0); if (dead) md.g.position.y = .15;
  md.shadow.position.set(e.x, .03, e.y);
  const ph = e.anim * Math.PI / 2, sw = moving ? Math.sin(ph) * .65 : 0, atk = ts < e.atkUntil ? 1 - (e.atkUntil - ts) / 240 : -1;
  if (md.quad) { md.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(ts / 90 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * .6 : 0; }); if (md.head) md.head.rotation.x = atk >= 0 ? -Math.sin(atk * Math.PI) * .5 : 0; md.body.position.z = atk >= 0 ? Math.sin(atk * Math.PI) * .25 : 0; }
  else {
    md.legs.forEach((l, i) => { l.rotation.x = i ? -sw : sw; });
    md.arms.forEach((a, i) => { a.rotation.x = i ? sw * .8 : -sw * .8; });
    if (atk >= 0 && md.arms[1]) md.arms[1].rotation.x = -2.6 + atk * 2.4;
    md.body.position.y = moving ? Math.abs(Math.sin(ph)) * .05 : Math.sin(ts / 420 + e.id) * .012;
  }
  if (md.arch === 'slime' || md.arch === 'toad') { const s = 1 + Math.sin(ts / 160 + e.id) * .06; md.body.scale.y = md.body.scale.x * s; }
  if (md.wings.length) { const f = Math.sin(ts / (moving ? 80 : 160) + e.id) * (md.float ? .5 : .28); md.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (.55 + f); }); }
  // brilho: acerto (branco), melhoria +7 a +15 e monstros dourados/despertos
  const flash = ts < (e.flash ?? 0), tier = e.k === 'p' ? glowTier(e.info.plus ?? 0) : null, base = e.info?.g ? '#a07010' : md.wb ? '#801010' : e.info?.h ? '#40106a' : null;
  const key = flash ? 'f' : tier ? 't' : base ?? '-';
  if (key !== md.glowC || tier) { md.glowC = key; for (const m of md.mats) { if (!m.emissive || (m as any).userData.glow) continue;
    if (flash) { m.emissive.set('#ffffff'); m.emissiveIntensity = .7; } else if (tier) { m.emissive.set(tier); m.emissiveIntensity = .16 + Math.sin(ts / 260) * .1; } else if (base) { m.emissive.set(base); m.emissiveIntensity = .35; } else { m.emissive.set('#000000'); m.emissiveIntensity = 0; } } }
  if (md.art) animArt(md, e, ts, moving, atk, dead, flash, tier, base);
  // pet: acompanha ao lado, com atraso
  if (md.pet) { const p = md.pet, side = Math.cos(md.yaw ?? 0) >= 0 ? 1 : -1, tx = e.x + side * 1.3, tz = e.y + .2;
    if (md.px === undefined || Math.hypot(tx - md.px, tz - (md.pz ?? 0)) > 6) { md.px = tx; md.pz = tz; } else { md.px += (tx - md.px) * Math.min(1, dt * 4.5); md.pz! += (tz - md.pz!) * Math.min(1, dt * 4.5); }
    const pv = Math.hypot(tx - md.px, tz - md.pz!), fl = p.fly ? .9 + Math.sin(ts / 300 + e.id) * .12 : 0; p.g.position.set(md.px, fl, md.pz!); p.shadow.position.set(md.px, .03, md.pz!);
    const pw = pv > .08 ? Math.atan2(tx - md.px, tz - md.pz!) : (md.yaw ?? 0); p.yaw = (p.yaw ?? 0) + angD(p.yaw ?? 0, pw) * Math.min(1, dt * 8); p.g.rotation.y = p.yaw;
    p.legs.forEach((l, i) => { l.rotation.x = pv > .08 && !p.fly ? Math.sin(ts / 80 + i * Math.PI) * .6 : 0; }); if (p.wings.length) p.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (.55 + Math.sin(ts / 90) * .5); }); }
}
/** Arte pintada: vira para o lado em que anda (espelhando a textura), balança ao andar, avança no golpe e deita ao morrer. */
function animArt(md: Mdl, e: EntLike, ts: number, moving: boolean, atk: number, dead: boolean, flash: boolean, tier: string | null, base: string | null) {
  const spr = md.art!, gs = md.artG!, sm = spr.material, gm = gs.material, w = md.artW!, s = md.artS!;
  const d = Math.sin(md.yaw ?? 0) * camRight.x + Math.cos(md.yaw ?? 0) * camRight.z; if (Math.abs(d) > .2) md.face = d < 0 ? -1 : 1;
  const map = md.artT![md.face === -1 ? 1 : 0]; if (sm.map !== map) { sm.map = map; gm.map = map; if (md.artGh) md.artGh.material.map = map; }
  const walk = moving ? Math.sin(e.anim * Math.PI) * .04 : Math.sin(ts / 520 + e.id) * .012, hit = atk >= 0 ? Math.sin(atk * Math.PI) : 0;
  const sy = s * (1 + walk + hit * .05), sx = w * (1 - walk * .5 + hit * .06);
  for (const o of [spr, gs, md.artGh]) if (o) o.scale.set(sx, sy, 1);
  const rot = dead ? (md.face ?? 1) * Math.PI / 2 : -(md.face ?? 1) * hit * .16; sm.rotation = rot; gm.rotation = rot; if (md.artGh) md.artGh.material.rotation = rot;
  if (dead) md.g.rotation.set(0, md.yaw ?? 0, 0);
  if (flash) { gm.color.set('#ffffff'); gm.opacity = .75; } else if (tier) { gm.color.set(tier); gm.opacity = .22 + Math.sin(ts / 260) * .12; } else if (base) { gm.color.set(base); gm.opacity = .3 + Math.sin(ts / 300) * .1; } else gm.opacity = 0;
  gs.visible = gm.opacity > .01;
}
/** Silhueta do seu personagem: aparece só onde ele está escondido atrás de casas, árvores e paredes. */
const GHOST = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: .4, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false });
function addGhost(md: Mdl) {
  md.ghost = true; const list: THREE.Mesh[] = []; md.g.traverse(o => { o.layers.set(1); if ((o as THREE.Mesh).isMesh && !(o as any).isSprite) list.push(o as THREE.Mesh); });
  for (const m of list) { const gm = new THREE.Mesh(m.geometry, GHOST); gm.castShadow = false; gm.layers.set(2); m.add(gm); }
  if (md.art) { const gh = new THREE.Sprite(new THREE.SpriteMaterial({ map: md.art.material.map, color: 0xcfe8ff, transparent: true, opacity: .4, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false }));
    gh.center.set(.5, 0); gh.scale.copy(md.art.scale); gh.layers.set(2); md.body.add(gh); md.artGh = gh; }
  if (md.pet) md.pet.g.traverse(o => o.layers.set(1));
}
/** Altura da cabeça (para nomes e barras de vida). */
export function headH(id: number) { const md = mdls.get(id); return md ? md.h + (md.float ? .1 : 0) : 1.8; }
export function clearEnts() { for (const md of mdls.values()) disposeMdl(md); mdls.clear(); }

// ---------- efeitos ----------
const PMAX = 520, pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX), pAlpha = new Float32Array(PMAX);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('palpha', new THREE.BufferAttribute(pAlpha, 1));
const pMat = new THREE.ShaderMaterial({
  uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute vec3 pcol; attribute float psize; attribute float palpha; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=pcol; vA=palpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=max(1.0, psize*scale/-mv.z); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=dot(d,d); if(r>0.25) discard; float a=vA*(1.0-r*3.2); gl_FragColor=vec4(vC*a*1.25, a); }',
});
const pts = new THREE.Points(pGeo, pMat); pts.frustumCulled = false; pts.renderOrder = 5; pts.layers.set(3); fxG.add(pts);
const hexCache = new Map<string, [number, number, number]>();
const rgb = (c: string): [number, number, number] => { let v = hexCache.get(c); if (v) return v; const s = c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1, 7); const n = parseInt(s, 16) || 0xffffff; v = [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; hexCache.set(c, v); return v; };
const ringGeo = new THREE.RingGeometry(.86, 1, 48).rotateX(-Math.PI / 2), discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const arcGeo = new THREE.RingGeometry(.72, 1.22, 18, 1, 0, 1.55).rotateX(Math.PI / 2);
const pool: Record<string, THREE.Mesh[]> = { ring: [], disc: [], arc: [], bolt: [] }, boltHeads: THREE.Sprite[] = [];
function poolGet(k: string, i: number, geo: THREE.BufferGeometry) {
  let m = pool[k][i]; if (!m) { m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 4; m.layers.set(3); fxG.add(m); pool[k][i] = m; }
  m.visible = true; return m;
}
const markM = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, depthWrite: false })); markM.renderOrder = 3; markM.layers.set(3); fxG.add(markM);
export interface FxState { rings: { x: number; y: number; r: number; t: number; max: number; c: string; tele?: boolean }[]; slashes: { x: number; y: number; a: number; t: number }[]; bolts: { x: number; y: number; tx: number; ty: number; t: number; c: string }[]; parts: { x: number; y: number; life: number; max: number; c: string; s: number }[]; marker: { x: number; y: number; t: number } | null }
export function syncFx(f: FxState) {
  let ri = 0, di = 0;
  for (const r of f.rings) { const u = r.t / r.max, k = r.tele ? u : .3 + u * .7;
    const m = poolGet('ring', ri++, ringGeo), mt = m.material as THREE.MeshBasicMaterial; mt.color.set(r.c); mt.opacity = r.tele ? .9 : 1 - u; m.position.set(r.x, .06, r.y); m.scale.setScalar(Math.max(.01, k * r.r));
    const d = poolGet('disc', di++, discGeo), dm = d.material as THREE.MeshBasicMaterial; dm.color.set(r.c); dm.opacity = r.tele ? .22 : (1 - u) * .2; d.position.set(r.x, .05, r.y); d.scale.setScalar(Math.max(.01, (r.tele ? 1 : k) * r.r)); }
  for (let i = ri; i < pool.ring.length; i++) pool.ring[i].visible = false; for (let i = di; i < pool.disc.length; i++) pool.disc[i].visible = false;
  let ai = 0; for (const s of f.slashes) { const u = s.t / .18, st = s.a - 1.15 + s.t * 7, m = poolGet('arc', ai++, arcGeo), mt = m.material as THREE.MeshBasicMaterial; mt.color.set('#7cc4ff'); mt.opacity = (1 - u) * .95; m.position.set(s.x, .95, s.y); m.rotation.set(0, -st, 0); }
  for (let i = ai; i < pool.arc.length; i++) pool.arc[i].visible = false;
  let bi = 0; for (const b of f.bolts) { const u = b.t / .16, v = Math.max(0, u - .4), hx = b.x + (b.tx - b.x) * u, hz = b.y + (b.ty - b.y) * u, tx = b.x + (b.tx - b.x) * v, tz = b.y + (b.ty - b.y) * v, L = Math.max(.05, Math.hypot(hx - tx, hz - tz));
    const m = poolGet('bolt', bi, BOX), mt = m.material as THREE.MeshBasicMaterial; mt.color.set(b.c); mt.opacity = .95; m.position.set((hx + tx) / 2, 1, (hz + tz) / 2); m.scale.set(.09, .09, L); m.rotation.set(0, Math.atan2(hx - tx, hz - tz), 0);
    let h = boltHeads[bi]; if (!h) { h = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.set(1.1, 1.1, 1); h.layers.set(3); fxG.add(h); boltHeads[bi] = h; } h.visible = true; (h.material as THREE.SpriteMaterial).map = tex(glowSprite(b.c.length === 7 ? b.c : '#ffffff')); h.position.set(hx, 1, hz); bi++; }
  for (let i = bi; i < pool.bolt.length; i++) { pool.bolt[i].visible = false; if (boltHeads[i]) boltHeads[i].visible = false; }
  let n = 0; for (const p of f.parts as (FxState['parts'][number] & { by?: number })[]) { if (n >= PMAX) break; if (p.by === undefined) p.by = p.y + .55; const c = rgb(p.c), i = n * 3; pPos[i] = p.x; pPos[i + 1] = Math.max(.06, p.by - p.y); pPos[i + 2] = p.by; pCol[i] = c[0]; pCol[i + 1] = c[1]; pCol[i + 2] = c[2]; pSize[n] = p.s / 32 * 1.9; pAlpha[n] = 1 - p.life / p.max; n++; }
  pGeo.setDrawRange(0, n); for (const k of ['position', 'pcol', 'psize', 'palpha']) (pGeo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  if (f.marker) { const u = f.marker.t / .5; markM.visible = true; markM.position.set(f.marker.x, .05, f.marker.y); markM.scale.setScalar(1.6 - u * .9); (markM.material as THREE.MeshBasicMaterial).opacity = 1 - u; } else markM.visible = false;
}

// ---------- luz, clima e desenho ----------
const DAY_SKY = new THREE.Color('#fff4e0'), C2 = new THREE.Color(), C3 = new THREE.Color();
export function setAmbience(night: number, nightRGB: [number, number, number], fog: string | null, bright = 1, fogK = 1) {
  C2.setRGB(nightRGB[0] / 255, nightRGB[1] / 255, nightRGB[2] / 255, THREE.SRGBColorSpace);
  hemi.color.copy(DAY_SKY).lerp(C2, night); hemi.groundColor.set('#4a4232').lerp(C3.set('#151325'), night);
  hemi.intensity = (1.75 - night * .75) * bright; sun.intensity = (2.3 - night * 1.45) * bright; sun.color.set('#ffe6c0').lerp(C3.set('#7a8ad0'), night);
  const fc = fog ? new THREE.Color(fog).lerp(C3.set('#0a0814'), .3 + night * .3) : new THREE.Color('#0a0814');
  if (!S.fog) S.fog = new THREE.Fog(fc, 30, 90); (S.fog as THREE.Fog).color.copy(fc); S.background = fc.clone().multiplyScalar(.5);
  (S.fog as THREE.Fog).near = lastD * (fogK < 1 ? .55 : 1.15) ; (S.fog as THREE.Fog).far = lastD * (fog ? 2.4 : 3.2) * fogK;
  for (const g of glowSprites) (g.s.material as THREE.SpriteMaterial).opacity = g.night ? g.base * Math.min(1, .15 + night * 1.2) : g.base * (.8 + night * .4);
  curNight = night;
}
let curNight = 0, lightAt = 0;
export function render(ts: number, youPos: { x: number; y: number } | null) {
  if (!R) return;
  const f = Math.floor(ts / 260) % 4; for (const w of waterMats) if (w.m.map !== w.frames[f]) w.m.map = w.frames[f];
  for (const p of portalFx) { p.disc.rotation.z = ts / 900; p.ring.rotation.z = -ts / 420; (p.disc.material as THREE.MeshBasicMaterial).opacity = .75 + Math.sin(ts / 300) * .2; }
  for (const g of glowSprites) { const k = (g.s.userData.base ??= g.s.scale.x) * (1 + Math.sin(ts / 260 + g.ph) * .06); g.s.scale.set(k, k, 1); }
  if (trapSpikes) { const up = trapUp(Date.now()); if (up !== trapUpNow) { trapUpNow = up; trapSpikes.position.y = up ? .2 : -.24; } }
  for (const { m, n } of npcM) { m.body.position.y = Math.sin(ts / 420 + n.x) * .012; if (m.wings.length) m.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (.55 + Math.sin(ts / 160) * .25); }); }
  // luzes de verdade só para as fontes mais próximas da câmera
  if (ts > lightAt) { lightAt = ts + 400; const cx = camT.x, cz = camT.z;
    const near = lights.filter(l => !l.night || curNight > .15).map(l => ({ l, d: Math.hypot(l.x - cx, l.z - cz) })).filter(q => q.d < 22).sort((a, b) => a.d - b.d).slice(0, [0, 2, 4, 4][qual]);
    pLights.forEach((pl, i) => { const q = near[i]; if (q) { pl.position.set(q.l.x, q.l.y + .3, q.l.z); pl.color.set(q.l.c); pl.intensity = (q.l.night ? 6 : 5) * (.5 + curNight * .8); pl.distance = q.l.r * 2.4; } else pl.intensity = 0; }); }
  if (youPos && curNight > .05) { youLight.position.set(youPos.x, 1.6, youPos.y); youLight.intensity = curNight * 9; } else youLight.intensity = 0;
  R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true;
  R.info.autoReset = false; R.info.reset();
  if (composer) composer.render(); else drawLayers();
}
/** 1) mundo  2) sua silhueta onde algo te cobre  3) você  4) efeitos por cima */
function drawLayers() {
  const r = R!; r.autoClear = true; cam.layers.set(0); r.render(S, cam); r.autoClear = false; const bg = S.background; S.background = null;
  r.shadowMap.needsUpdate = false;
  cam.layers.set(2); r.render(S, cam); cam.layers.set(1); r.render(S, cam); cam.layers.set(3); r.render(S, cam);
  r.autoClear = true; S.background = bg; cam.layers.set(0);
}
