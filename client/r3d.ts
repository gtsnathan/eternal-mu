// Renderizador 3D do Eternal MU (Three.js). O servidor, a rede e o HUD continuam iguais:
// aqui só se desenha o mundo — chão, paredes, objetos, personagens, monstros, itens e efeitos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { T, trapUp, type GameMap, type Npc } from '../shared/world';
import { ITEMS, SETS, WING_THEME, MOBS, RARITY, glowTier } from '../shared/data';
import { tile, icon, mobSprites, petSprites, mobSize, glowSprite, setIconArt, type Look, type Cv } from './art';
import * as MD from './models';
import * as GX from './gfx';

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
let grade: GX.GradePass | null = null, ao: GX.SoftAO | null = null, envK = 0, curPr = 1, builtQ = -1;
let beams: GX.Beam[] = [], mirror: GX.Mirror | null = null, field: THREE.Points | null = null, fieldReq: { amb: GX.Amb; cols: string[]; n: number } | null = null;
let lastBuild: { m: GameMap; bake: (cx: number, cy: number) => Cv; npcLook: (n: Npc) => Look } | null = null;
const prevT = new THREE.Vector3(), blurV = new THREE.Vector2(); let prevOk = false;
// 0.67: clima. Chuva em ciclos de 12 min (igual para todos, pelo relógio), neblina rente ao chão, poças espelhadas.
const RAIN_MAPS = new Set(['valoria', 'eldergrove', 'pantano', 'sombria', 'necropole', 'jardim']);
const FOG_MAPS: Record<string, number> = { pantano: 1, sombria: .9, necropole: 1, ashen: .7, abismo: .8, eldergrove: .55 };
let rainFx: ReturnType<typeof GX.rainField> | null = null, fogFx: ReturnType<typeof GX.fogLayers> | null = null, puddle: ReturnType<typeof GX.puddleMirror> | null = null;
let rainAmt = 0, lastTs = 0, windK = .7, forceRain: number | null = null;
/** Quanto está chovendo agora (0..1) no mapa: sorteio por bloco de 12 minutos, com começo e fim suaves. */
function rainTarget(id: string, now: number) {
  if (forceRain !== null) return forceRain; if (!RAIN_MAPS.has(id)) return 0;
  const L = 12 * 60000, slot = Math.floor(now / L), t = (now % L) / L; let h = slot * 2654435761 >>> 0; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  if (h % 100 >= 38) return 0; const sm = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return sm(0, .07, t) * (1 - sm(.9, 1, t));
}
/** Para testar: força a chuva (0..1) ou volta ao ciclo normal (null). */
export function setRain(v: number | null) { forceRain = v; }
export const raining = () => rainAmt;
// 5. janelas e lampiões: escuras de dia, acesas à noite (mapa emissivo)
const WINM = new THREE.MeshBasicMaterial({ vertexColors: true }); let winOut: GL | null = null;
export let glCanvas: HTMLCanvasElement | null = null;

export function initGL(over: HTMLCanvasElement): boolean { MD.loadModels();
  if (R) return true;
  try { R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
  glCanvas = R.domElement; glCanvas.id = 'gl';
  Object.assign(glCanvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block', zIndex: '0' });
  over.parentElement!.insertBefore(glCanvas, over);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 120 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.camera.layers.enable(1);
  iconQ = Object.keys(ITEMS).filter(k2 => ICON_KINDS.has(ITEMS[k2].kind)); return true;
}
/** Qualidade: 0 Baixa, 1 Média, 2 Alta, 3 Ultra.
 *  Média: ruído no chão e partículas 3D. Alta: + normais, rugosidade, céu HDRI, sombras suaves, dispersão de luz, fachos de luz e cor de filme.
 *  Ultra: + oclusão de ambiente, reflexo da água, brilho (bloom) e desfoque de movimento. */
export function glSize(w: number, h: number, pr: number, quality: number) {
  if (!R) return; cssW = w; cssH = h; curPr = pr; R.setPixelRatio(pr); R.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix(); shadowsOn = quality >= 2; sun.castShadow = shadowsOn;
  const ms = quality >= 3 ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; }
  // 6. sombras suaves: PCF com raio (borda macia) na Alta e mais larga no Ultra
  R.shadowMap.type = THREE.PCFShadowMap; sun.shadow.radius = quality >= 3 ? 3.5 : 2.2;
  pMat.uniforms.scale.value = h * pr / (2 * Math.tan(cam.fov * Math.PI / 360)); GX.pScale.value = pMat.uniforms.scale.value;
  const tierChanged = qual !== quality; qual = quality; for (const g of glowSprites) g.s.visible = quality >= 1;
  MD.setPbr(quality >= 2);
  if (quality >= 2) {
    if (!composer || tierChanged) {
      composer?.dispose(); ao = null; bloom = null;
      const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: quality >= 3 ? 4 : 2 });
      composer = new EffectComposer(R, rt); composer.addPass(new LayeredPass());
      if (quality >= 3) { ao = new GX.SoftAO(S, cam, w * pr, h * pr); composer.addPass(ao); bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .38, .4, .94); composer.addPass(bloom); }
      composer.addPass(new OutputPass()); grade = new GX.GradePass(); if (curMap) grade.setMap(curMap.id); composer.addPass(grade);
    }
    composer.setPixelRatio(pr); composer.setSize(w, h);
  } else if (composer) { composer.dispose(); composer = null; bloom = null; ao = null; grade = null; }
  if (tierChanged && lastBuild && builtQ !== quality) needRebuild = true;
}
let needRebuild = false;
/** O jogo diz qual clima tem o mapa: vira partículas 3D a partir da Média. */
export function setAmbientFx(amb: GX.Amb | null, cols: string[] = [], n = 1) { fieldReq = amb ? { amb, cols, n } : null; makeField(); }
function makeField() {
  if (field) { field.removeFromParent(); field.geometry.dispose(); (field.material as THREE.Material).dispose(); field = null; }
  if (!fieldReq || qual < 1) return; const cnt = Math.round([0, 450, 1000, 1700][qual] * Math.min(1.4, fieldReq.n));
  field = GX.ambientField(fieldReq.amb, fieldReq.amb === 'snow' ? ['#ffffff', '#c4d4ea', '#dfe8f4'] : fieldReq.cols, cnt); S.add(field); // neve meio azulada: aparece também sobre o chão branco
}
/** Ver se o clima já é desenhado em 3D (aí a camada 2D não repete). */
export const ambient3D = () => !!field;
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
  if (curMap) { const m = Math.max(0, Math.min(5, 6.4 * zoom - 2.4)); cx = Math.max(m, Math.min(curMap.w - m, cx)); cz = Math.max(m, Math.min(curMap.h - m, cz)); } // 0.59: com zoom perto, a borda do mapa não empurra mais o personagem para fora da tela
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
const OCT = new THREE.OctahedronGeometry(1, 0), COIN = new THREE.CylinderGeometry(1, 1, 1, 18);
const DOD = new THREE.DodecahedronGeometry(1, 0), PRISM = new THREE.CylinderGeometry(1, 1, 1, 3), FRUST = new THREE.CylinderGeometry(0.55, 1, 1, 8);
/** Versões arredondadas e mais lisas, usadas nos personagens e monstros (o cenário continua com as simples, mais leves). */
const RBOX = new RoundedBoxGeometry(1, 1, 1, 2, .24), RCYL = new THREE.CylinderGeometry(1, 1, 1, 14), RCONE = new THREE.ConeGeometry(1, 1, 12), RSPH = new THREE.IcosahedronGeometry(1, 3), RSPH0 = new THREE.IcosahedronGeometry(1, 2), RFRUST = new THREE.CylinderGeometry(0.55, 1, 1, 14);
const ROUND = new Map<THREE.BufferGeometry, THREE.BufferGeometry>([[BOX, RBOX], [CYL, RCYL], [CONE, RCONE], [SPH, RSPH], [FRUST, RFRUST]]);
/** Ligado enquanto um personagem é montado: troca as peças pelas arredondadas e usa sombreado liso. */
let roundOn = false;
/** Bichos (lobos, aranhas, dragões, golens): caixas bem arredondadas, quase cápsulas, para o corpo parecer orgânico. */
const SBOX = new RoundedBoxGeometry(1, 1, 1, 2, .42), SOFT = new Map<THREE.BufferGeometry, THREE.BufferGeometry>([[BOX, SBOX]]); let softOn = false;
const TOR = new THREE.TorusGeometry(1, 0.13, 6, 22), HALF = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const sharedGeo = new Set<THREE.BufferGeometry>([OCT, COIN, BOX, CYL, CYL12, CONE, SPH, SPH0, DOD, PRISM, FRUST, TOR, HALF, RBOX, RCYL, RCONE, RSPH, RSPH0, RFRUST, SBOX]);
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
// sombreado liso: copas, troncos e cones ficam redondos; pedras e caixas continuam com faces (as normais delas já são por face)
const PROP = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
const GLOWM = new THREE.MeshBasicMaterial({ vertexColors: true });
const texCache = new Map<Cv, THREE.CanvasTexture>();
function tex(c: Cv, keep = true) {
  let t = keep ? texCache.get(c) : undefined; if (t) return t;
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  if (keep) texCache.set(c, t); return t;
}

// ---------- detalhes do chão (0.53): tufos de grama, flores, pedrinhas, cristais e brasas, em poucas chamadas de desenho ----------
const TUFT = (() => { const parts: THREE.BufferGeometry[] = []; for (let i = 0; i < 4; i++) { const g = new THREE.ConeGeometry(.04, .36, 4, 1, true); g.translate(0, .16, 0); g.rotateZ((i - 1.5) * .28); g.rotateY(i * 1.7); g.translate(Math.cos(i * 1.7) * .05, 0, Math.sin(i * 1.7) * .05); parts.push(g.index ? g.toNonIndexed() : g); } const m = mergeGeometries(parts); parts.forEach(g => g.dispose()); return m; })();
const MUSH = (() => { const st = new THREE.CylinderGeometry(.025, .035, .14, 6).translate(0, .07, 0), cap = new THREE.SphereGeometry(.09, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .7, 1).translate(0, .13, 0); const m = mergeGeometries([st.toNonIndexed(), cap.toNonIndexed()]); st.dispose(); cap.dispose(); return m; })();
const BONE = (() => { const sh = new THREE.CylinderGeometry(.018, .018, .3, 5).rotateZ(Math.PI / 2).translate(0, .03, 0), a = new THREE.SphereGeometry(.035, 6, 4).translate(-.15, .03, 0), b = new THREE.SphereGeometry(.035, 6, 4).translate(.15, .03, 0); const m = mergeGeometries([sh.toNonIndexed(), a.toNonIndexed(), b.toNonIndexed()]); [sh, a, b].forEach(g => g.dispose()); return m; })();
const SKULL = (() => { const cr = new THREE.SphereGeometry(.11, 10, 8).scale(1, .92, 1.08).translate(0, .11, 0), face = new THREE.BoxGeometry(.13, .07, .08).translate(0, .05, .06), jaw = new THREE.BoxGeometry(.1, .03, .07).translate(0, .015, .06);
  const m = mergeGeometries([cr.toNonIndexed(), face.toNonIndexed(), jaw.toNonIndexed()]); [cr, face, jaw].forEach(g => g.dispose()); return m; })();
const SKULL_EYES = (() => { const a = new THREE.SphereGeometry(.026, 6, 4).translate(-.038, .1, .1), b = new THREE.SphereGeometry(.026, 6, 4).translate(.038, .1, .1), n = new THREE.ConeGeometry(.014, .03, 3).rotateX(Math.PI).translate(0, .065, .115); const m = mergeGeometries([a.toNonIndexed(), b.toNonIndexed(), n.toNonIndexed()]); [a, b, n].forEach(g => g.dispose()); return m; })();
const BUSH = (() => { const parts = [[0, .22, 0, .26], [.18, .16, .06, .19], [-.16, .15, -.05, .2], [.04, .14, -.18, .17], [-.06, .34, .04, .16]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)); const m = mergeGeometries(parts); parts.forEach(g => g.dispose()); return m; })();
const TALL = (() => { const parts: THREE.BufferGeometry[] = []; for (let i = 0; i < 7; i++) { const h = .4 + (i % 3) * .14, g = new THREE.ConeGeometry(.03, h, 3, 1, true); g.translate(0, h / 2, 0); g.rotateZ((i - 3) * .16); g.rotateY(i * 2.4); g.translate(Math.cos(i * 2.4) * .06, 0, Math.sin(i * 2.4) * .06); parts.push(g.index ? g.toNonIndexed() : g); } const m = mergeGeometries(parts); parts.forEach(g => g.dispose()); return m; })();
const PEBBLE = new THREE.DodecahedronGeometry(.09, 0), CRYST = new THREE.ConeGeometry(.07, .4, 5).translate(0, .2, 0), FLOWER = new THREE.IcosahedronGeometry(.05, 0), MOUND = new THREE.SphereGeometry(.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
/** Onde há caveiras e ossos no chão, quantos e a cor do brilho nos olhos. */
const BONEYARD: Record<string, { skull: number; bone: number; eye: string[] }> = { infernal: { skull: .05, bone: .04, eye: ['#ff5a1c', '#ffb03a'] }, ashen: { skull: .045, bone: .06, eye: ['#7fe3ff', '#b07aff'] }, necropole: { skull: .025, bone: .03, eye: ['#9fffe0'] }, rubra: { skull: .02, bone: .02, eye: ['#ff3a4a'] } };
type ThemeItem = [THREE.BufferGeometry, number, string[], boolean];
/** O que brota no chão de cada região: cogumelos no pântano, ossos na necrópole, brasas no vulcão, cristais no abismo. */
const THEME: Record<string, { n: number; items: ThemeItem[] }> = {
  pantano: { n: .06, items: [[MUSH, 1.1, ['#b6f06a', '#7dd65a'], true], [MUSH, 1.4, ['#6a4a3a', '#8a5a40'], false], [TUFT, 1.3, ['#3a5a2a'], false]] },
  eldergrove: { n: .03, items: [[MUSH, 1, ['#ff5a4a', '#ffd76a'], false], [MUSH, .9, ['#9fe8ff'], true]] },
  sombria: { n: .05, items: [[MUSH, 1.2, ['#7dffd0', '#8ad0ff'], true], [BONE, 1, ['#cfc6b0'], false]] },
  necropole: { n: .06, items: [[BONE, 1.2, ['#d8d0bc', '#bfb6a0'], false], [PEBBLE, 1.6, ['#5a5a62'], false], [FLOWER, 1.4, ['#9fffe0'], true]] },
  frostvale: { n: .03, items: [[CRYST, 1.3, ['#bfeaff', '#e8f6ff'], true]] }, cume: { n: .05, items: [[CRYST, 1.6, ['#bfeaff', '#ffffff'], true], [MOUND, .8, ['#f2f8ff'], false]] },
  infernal: { n: .05, items: [[PEBBLE, 1.5, ['#ff6a1c', '#ffb13d'], true], [CRYST, 1, ['#3a2020'], false]] },
  vulcao: { n: .07, items: [[PEBBLE, 1.6, ['#ff6a1c', '#ff3a1a'], true], [PEBBLE, 2, ['#2a2024'], false], [CRYST, 1.2, ['#3a2a28'], false]] },
  forja: { n: .05, items: [[PEBBLE, 1.4, ['#ff8a2a', '#ffd76a'], true], [CRYST, 1, ['#4a3a30'], false]] },
  caos: { n: .06, items: [[CRYST, 1.4, ['#ff3a5a', '#ff8a2a'], true], [PEBBLE, 1.6, ['#2a1a22'], false]] },
  rubra: { n: .06, items: [[CRYST, 1.3, ['#ff3a4a', '#a01a2a'], true], [BONE, 1, ['#cfb6a8'], false]] },
  abismo: { n: .06, items: [[CRYST, 1.6, ['#8ae8ff', '#a08aff'], true], [MUSH, 1.1, ['#8ae8ff'], true]] },
  estrelas: { n: .05, items: [[CRYST, 1.8, ['#b07aff', '#8ad0ff', '#ffffff'], true], [FLOWER, 1.4, ['#ffffff'], true]] },
  vazio: { n: .05, items: [[CRYST, 1.7, ['#c58bff', '#8ad0ff'], true], [PEBBLE, 1.4, ['#2a2040'], false]] },
  celestial: { n: .05, items: [[FLOWER, 1.4, ['#fff1a8', '#ffffff'], true], [CRYST, 1.2, ['#fff6d8'], true]] },
  jardim: { n: .07, items: [[FLOWER, 1.3, ['#ff8ab0', '#fff1a8', '#ffffff', '#b58cff'], false], [MUSH, .9, ['#ffffff'], true]] },
  criador: { n: .05, items: [[CRYST, 1.5, ['#ffd76a', '#ffffff'], true], [FLOWER, 1.3, ['#fff8e0'], true]] },
  dunas: { n: .04, items: [[BONE, 1.1, ['#e8dcc0'], false], [PEBBLE, 1.8, ['#b08a5a'], false]] },
  ashen: { n: .05, items: [[BONE, 1, ['#9a9090'], false], [PEBBLE, 1.5, ['#ff7a2b'], true]] },
};
function decorate(m: GameMap, P: Pal) {
  let seed = 0; for (const ch of m.id) seed = seed * 31 + ch.charCodeAt(0) | 0; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const dens = qual >= 2 ? 1 : .5, sets = new Map<THREE.BufferGeometry, { glow: boolean; items: number[] }>(); // x, y, z, escala, giro, r, g, b
  const add = (geo: THREE.BufferGeometry, x: number, z: number, sc: number, col: string, glow = false, y = 0, rot = rnd() * 6.3) => { let st = sets.get(geo); if (!st) sets.set(geo, st = { glow, items: [] }); C.set(col); st.items.push(x, y, z, sc, rot, C.r, C.g, C.b); };
  const leaf = shade(P.leaf[1], 18), leafD = shade(P.leaf[0], 6);
  const halo: number[] = []; // brilho suave em volta do que brilha
  for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
    const id = j * m.w + i; if (m.solid[id]) continue; const t = m.tiles[id], x = i + .15 + rnd() * .7, z = j + .15 + rnd() * .7, q = rnd() / dens;
    if (t === T.GRASS) { if (q < .5) add(TUFT, x, z, 1 + rnd() * .7, rnd() < .5 ? leaf : leafD); else if (q < .57) add(FLOWER, x, z, 1, ['#ff6a8a', '#ffd76a', '#b58cff', '#ffffff'][rnd() * 4 | 0], false, .12); else if (q < .66) add(TALL, x, z, .9 + rnd() * .6, rnd() < .5 ? leaf : shade(leaf, -14)); else if (q < .695 && !m.safe) add(BUSH, x, z, .9 + rnd() * .8, rnd() < .5 ? leafD : shade(leafD, 10)); }
    else if (t === T.MOSS) { if (q >= .5 && q < .56) add(TALL, x, z, .8 + rnd() * .5, shade(P.leaf[0], -6)); else if (q >= .56 && q < .58) add(BUSH, x, z, .8 + rnd() * .6, shade(P.leaf[0], -16)); if (q < .42) add(TUFT, x, z, .9 + rnd() * .6, shade(P.leaf[0], -10)); else if (q < .46) add(FLOWER, x, z, 1.2, '#7dffb0', true, .1); }
    else if (t === T.SNOW) { if (q < .09) add(MOUND, x, z, .6 + rnd() * .8, '#f2f8ff'); else if (q < .13) add(CRYST, x, z, .6 + rnd() * .6, '#bfeaff', true); }
    else if (t === T.ICE) { if (q < .1) add(CRYST, x, z, .7 + rnd() * .8, '#8fe0ff', true); }
    else if (t === T.ASH) { if (q < .16) add(PEBBLE, x, z, .8 + rnd(), '#3a3236'); else if (q < .22) add(FLOWER, x, z, 1, '#ff7a2b', true, .04); }
    else if (t === T.SAND) { if (q < .1) add(PEBBLE, x, z, .7 + rnd() * .6, shade(P.rock, 10)); else if (q < .18) add(TUFT, x, z, .6, '#c9b060'); }
    else if (t === T.STONE || t === T.DIRT || t === T.DUNGEON || t === T.MARBLE) { if (q < .14) add(PEBBLE, x, z, .6 + rnd() * .8, t === T.MARBLE ? P.marble : P.rock); }
    // caveiras e ossos em destaque (0.57): crânio claro com os olhos brilhando, ossos cruzados e montinhos de ossos
    const bones = BONEYARD[m.id]; if (bones && !m.safe && t !== T.WATER && t !== T.LAVA && t !== T.CLOUD) { const qq = rnd() / dens;
      if (qq < bones.skull) { const rot = rnd() * 6.3, sc = 2.2 + rnd() * 1.2, c = bones.eye[rnd() * bones.eye.length | 0]; add(SKULL, x, z, sc, '#efe6cc', false, 0, rot); add(SKULL_EYES, x, z, sc, c, true, 0, rot); if (halo.length < 1800) { C.set(c); halo.push(x, .12 * sc, z, C.r, C.g, C.b); } }
      else if (qq < bones.skull + bones.bone) { const rot = rnd() * 6.3; add(BONE, x, z, 2 + rnd() * .6, '#e6dcc0', false, 0, rot); add(BONE, x + .05, z + .03, 1.8 + rnd() * .5, '#d8ccb0', false, .05, rot + 1.4); if (rnd() < .4) add(SKULL, x + .2, z - .1, 1.8, '#e0d6bc', false, 0, rot + 2); } }
    // detalhes próprios de cada região (0.55)
    const th = THEME[m.id]; if (th && !m.safe && t !== T.WATER && t !== T.LAVA && t !== T.CLOUD && q >= .14 && q < .14 + th.n * 2.4) { const k = th.items[rnd() * th.items.length | 0]; const col = k[2][rnd() * k[2].length | 0]; add(k[0], x, z, k[1] * 1.5 * (.7 + rnd() * .6), col, k[3]); if (k[3] && halo.length < 1800) { C.set(col); halo.push(x, .18, z, C.r, C.g, C.b); } }
  }
  for (const [geo, st] of sets) {
    const n = st.items.length / 8; if (!n) continue;
    const mat = st.glow ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : new THREE.MeshLambertMaterial({ color: 0xffffff }); disposables.push(mat);
    const im = new THREE.InstancedMesh(geo, mat, n); const a = st.items;
    for (let k = 0; k < n; k++) { const o = k * 8; M4.compose(P3.set(a[o], a[o + 1], a[o + 2]), Q.setFromEuler(E.set(0, a[o + 4], 0)), S3.setScalar(a[o + 3])); im.setMatrixAt(k, M4); im.setColorAt(k, C.setRGB(a[o + 5], a[o + 6], a[o + 7])); }
    im.receiveShadow = true; mapG.add(im); disposables.push(im);
  }
  if (halo.length) { const n = halo.length / 6, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); for (let k = 0; k < n; k++) { pos.set(halo.slice(k * 6, k * 6 + 3), k * 3); col.set(halo.slice(k * 6 + 3, k * 6 + 6), k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mt = new THREE.PointsMaterial({ size: .9, map: tex(glowSprite('#ffffff')), vertexColors: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    const pts = new THREE.Points(g, mt); pts.renderOrder = 2; mapG.add(pts); disposables.push(g, mt); }
}

// ---------- paleta de cada mundo ----------
interface Pal { leaf: [string, string]; trunk: string; rock: string; stone: string; roof: [string, string]; wall: string; snow: boolean; marble: string; spire: string; tip: string | null }
function pal(id: string): Pal {
  const p: Pal = { leaf: ['#3f8a3a', '#5ea84c'], trunk: '#6b4a2b', rock: '#8c867a', stone: '#b4ab98', roof: ['#b5452f', '#3f5f9a'], wall: '#e6d8bb', snow: false, marble: '#e6e2ec', spire: '#5a5560', tip: null };
  if (id === 'valoria') Object.assign(p, { roof: ['#565c6c', '#6a4632'] }); // telhados de ardósia, como na arte do Canva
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
/** Lava lisa e sem emenda: fundo vermelho-escuro, poças e veios brilhando e placas de crosta escura com rachaduras acesas. */
function lavaTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!; let sd = 1234567; const r = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const wrap = (f: (dx: number, dy: number) => void) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) f(dx, dy); };
  g.fillStyle = '#a8280a'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 40; i++) { const x = r() * N, y = r() * N, rad = 16 + r() * 40, col = ['#ff6a12', '#ff8a1e', '#ffb43a', '#e8400c'][r() * 4 | 0];
    wrap((dx, dy) => { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(168,40,10,0)'); g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2); }); }
  for (let i = 0; i < 11; i++) { const x = r() * N, y = r() * N, rad = 16 + r() * 22, n = 6 + (r() * 3 | 0), pts: number[][] = [];
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, rr = rad * (.65 + r() * .4); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    wrap((dx, dy) => { g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(x + dx + px, y + dy + py) : g.moveTo(x + dx + px, y + dy + py)); g.closePath(); g.fillStyle = 'rgba(46,14,8,.85)'; g.fill(); g.strokeStyle = 'rgba(255,190,70,.8)'; g.lineWidth = 2.5; g.stroke(); }); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
let lavaTex: THREE.Texture | null = null;
let cloudTex: THREE.Texture | null = null, cloudPuffs: THREE.InstancedMesh | null = null;
let portalFx: { disc: THREE.Mesh; ring: THREE.Mesh; ring2?: THREE.Mesh }[] = [], trapSpikes: THREE.InstancedMesh | null = null, trapUpNow = false;
let npcM: { m: Mdl; n: Npc }[] = [];
let npcBuilt: { m: GameMap; npcLook: (n: Npc) => Look; ver: number } | null = null, npcTs = 0;
const disposables: { dispose(): void }[] = [];
export const mapId = () => curMap?.id ?? '';

export function buildMap(m: GameMap, bake: (cx: number, cy: number) => Cv, npcLook: (n: Npc) => Look) {
  // limpa o mapa anterior
  for (const d of disposables) d.dispose(); disposables.length = 0;
  for (const n of npcM) disposeMdl(n.m); npcM = []; npcBuilt = { m, npcLook, ver: MD.modelsVer };
  mapG.clear(); lights = []; glowSprites = []; waterMats = []; lavaTex = null; cloudTex = null; cloudPuffs = null; portalFx = []; trapSpikes = null; curMap = m;
  lastBuild = { m, bake, npcLook }; builtQ = qual; needRebuild = false; beams = []; mirror = null; prevOk = false;
  const CH = 12, P = pal(m.id), GL0 = GX.groundLook(m.id), nTex = qual >= 2 ? GX.normalTex(/dunas|solmira/.test(m.id) ? 'ripple' : 'rough') : null;
  // 5. céu HDRI da região (luz e reflexo do ambiente) e 12. cor de filme
  envK = R ? GX.skyEnv(R, S, m.id, qual >= 2) : 0; grade?.setMap(m.id);
  // chão: a pixel art do jogo 2D vira a textura de cada bloco 12×12
  for (let cy = 0; cy * CH < m.h; cy++) for (let cx = 0; cx * CH < m.w; cx++) {
    const t = tex(bake(cx, cy), false); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; disposables.push(t); // chão suavizado: sem os quadradinhos da pixel art de perto
    const mat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5 }); disposables.push(mat);
    // 1. ruído procedural (Média+), 2. mapa de normais e 8. dispersão de luz na neve (Alta+)
    if (nTex) { mat.normalMap = nTex; mat.normalScale.set(/dunas|solmira/.test(m.id) ? .9 : .55, /dunas|solmira/.test(m.id) ? .9 : .55); }
    if (qual >= 1) GX.patchGround(mat, GL0, qual >= 2);
    const geo = new THREE.PlaneGeometry(CH, CH); geo.rotateX(-Math.PI / 2); disposables.push(geo);
    const pl = new THREE.Mesh(geo, mat); pl.position.set(cx * CH + CH / 2, 0, cy * CH + CH / 2); pl.receiveShadow = true; mapG.add(pl);
  }
  { const g = new THREE.PlaneGeometry(m.w + 300, m.h + 300); g.rotateX(-Math.PI / 2); const mt = new THREE.MeshBasicMaterial({ color: 0x07060c }); disposables.push(g, mt); const v = new THREE.Mesh(g, mt); v.position.set(m.w / 2, -0.35, m.h / 2); mapG.add(v); }
  if (qual > 0) decorate(m, P);
  // água, lava e nuvem: quadrados um pouco abaixo do chão, com a animação de 4 quadros do jogo
  // céu de nuvens (0.57): textura macia e contínua que desliza devagar, com tufos de nuvem em 3D por cima
  { const pos: number[] = [], uv: number[] = [], y = -0.04, cl: number[] = []; let sd = 911;
    const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.tiles[j * m.w + i] === T.CLOUD) { pos.push(i, y, j, i, y, j + 1, i + 1, y, j + 1, i, y, j, i + 1, y, j + 1, i + 1, y, j); uv.push(i / 10, 1 - j / 10, i / 10, 1 - (j + 1) / 10, (i + 1) / 10, 1 - (j + 1) / 10, i / 10, 1 - j / 10, (i + 1) / 10, 1 - (j + 1) / 10, (i + 1) / 10, 1 - j / 10); if (qual > 0 && rr() < .07) cl.push(i + .5, j + .5); }
    if (pos.length) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g2 = c.getContext('2d')!; const gr = g2.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#5e8ad0'); gr.addColorStop(.5, '#7aa4e0'); gr.addColorStop(1, '#5e8ad0'); g2.fillStyle = gr; g2.fillRect(0, 0, 256, 256);
      const blob = (x: number, y2: number, r: number, a: number) => { for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { const rg = g2.createRadialGradient(x + dx, y2 + dy, 0, x + dx, y2 + dy, r); rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(.55, `rgba(236,244,255,${a * .55})`); rg.addColorStop(1, 'rgba(230,240,255,0)'); g2.fillStyle = rg; g2.fillRect(x + dx - r, y2 + dy - r, r * 2, r * 2); } };
      for (let k = 0; k < 26; k++) blob(rr() * 256, rr() * 256, 30 + rr() * 50, .55); for (let k = 0; k < 40; k++) blob(rr() * 256, rr() * 256, 10 + rr() * 22, .5);
      const t2 = new THREE.CanvasTexture(c); t2.colorSpace = THREE.SRGBColorSpace; t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.magFilter = THREE.LinearFilter; cloudTex = t2;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      const mt = new THREE.MeshBasicMaterial({ map: t2, fog: false }); disposables.push(g, mt, t2); mapG.add(new THREE.Mesh(g, mt));
      if (cl.length) { const n = Math.min(1600, cl.length / 2 * 5), pm = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: new THREE.Color('#9fb8e0'), emissiveIntensity: .45, transparent: true, opacity: .92 }), im = new THREE.InstancedMesh(RSPH0, pm, n); let k = 0;
        for (let q = 0; q < cl.length && k < n; q += 2) for (let p2 = 0; p2 < 5 && k < n; p2++, k++) { const r = .35 + rr() * .5; M4.compose(P3.set(cl[q] + (rr() - .5) * 1.4, -.12 + r * .25, cl[q + 1] + (rr() - .5) * .9), Q.identity(), S3.set(r * 1.4, r * .7, r)); im.setMatrixAt(k, M4); }
        im.count = k; mapG.add(im); disposables.push(pm, im); cloudPuffs = im; }
    } }
  for (const tt of [T.WATER, T.LAVA]) {
    const pos: number[] = [], uv: number[] = [], quads: number[] = [], y = tt === T.CLOUD ? -0.02 : -0.06;
    const L = tt === T.LAVA, U = .25; // lava (0.58.2): textura lisa que cobre 4x4 quadrados, sem repetir o desenho em cada quadrado
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.tiles[j * m.w + i] === tt) { quads.push(i, j); pos.push(i, y, j, i, y, j + 1, i + 1, y, j + 1, i, y, j, i + 1, y, j + 1, i + 1, y, j); if (L) uv.push(i * U, j * U, i * U, (j + 1) * U, (i + 1) * U, (j + 1) * U, i * U, j * U, (i + 1) * U, (j + 1) * U, (i + 1) * U, j * U); else uv.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    if (L) { const lt = lavaTexture(); lavaTex = lt; const mt = new THREE.MeshBasicMaterial({ map: lt }); disposables.push(g, mt, lt); const me = new THREE.Mesh(g, mt); mapG.add(me);
      for (let j = 0; j < m.h; j += 4) for (let i = 0; i < m.w; i += 4) if (m.tiles[j * m.w + i] === T.LAVA) lights.push({ x: i + .5, y: .4, z: j + .5, c: '#ff5a1c', r: 3.6, night: false }); continue; }
    const frames = [0, 1, 2, 3].map(f => tex(tile(tt, 0, f))); for (const f of frames) if (f.magFilter !== THREE.LinearFilter) { f.magFilter = THREE.LinearFilter; f.needsUpdate = true; }
    // 7. reflexo planar: no Ultra a água vira espelho de verdade (meia resolução)
    if (qual >= 3 && tt === T.WATER) { const mr = GX.waterMirror(quads, y, cssW * curPr * .5, cssH * curPr * .5); mr.u.tWater.value = frames[0]; mirror = mr; mapG.add(mr.mesh);
      disposables.push(g, mr.mesh.geometry, { dispose: () => mr.mesh.dispose() }); waterMats.push({ m: { set map(t: THREE.Texture | null) { mr.u.tWater.value = t; }, get map() { return mr.u.tWater.value; } } as any, frames }); continue; }
    const mt = new THREE.MeshLambertMaterial({ map: frames[0] });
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
  const regions = new Map<string, { s: GL; g: GL; w: GL }>();
  for (const o of m.objs) {
    const k = `${Math.floor(o.x / 16)},${Math.floor(o.y / 16)}`; let r = regions.get(k); if (!r) regions.set(k, r = { s: [], g: [], w: [] });
    winOut = r.w; prop(o, P, r.s, r.g, m.id); winOut = null;
  }
  for (const p of m.portals) { const k = `${Math.floor(p.x / 16)},${Math.floor(p.y / 16)}`; let r = regions.get(k); if (!r) regions.set(k, r = { s: [], g: [], w: [] }); portal(p.x, p.y, P, r.s, r.g, p.to); }
  for (const r of regions.values()) {
    if (r.s.length) { const g = mergeGeometries(r.s); r.s.forEach(x => x.dispose()); disposables.push(g); const me = new THREE.Mesh(g, PROP); me.castShadow = me.receiveShadow = true; mapG.add(me); }
    if (r.g.length) { const g = mergeGeometries(r.g); r.g.forEach(x => x.dispose()); disposables.push(g); mapG.add(new THREE.Mesh(g, GLOWM)); }
    if (r.w.length) { const g = mergeGeometries(r.w); r.w.forEach(x => x.dispose()); disposables.push(g); mapG.add(new THREE.Mesh(g, WINM)); }
  }
  // 7. chuva (Média+), 6. neblina volumétrica (Alta+), 8. poças espelhadas (Ultra)
  rainFx = fogFx = puddle = null; windK = /frost|cume|dunas|solmira/.test(m.id) ? 1.3 : .7;
  if (qual >= 1 && RAIN_MAPS.has(m.id)) { rainFx = GX.rainField([0, 900, 1800, 2800][qual]); mapG.add(rainFx.lines, rainFx.splash); disposables.push(rainFx.lines.geometry, rainFx.lines.material as THREE.Material, rainFx.splash.geometry, rainFx.splash.material as THREE.Material); }
  if (qual >= 2 && (FOG_MAPS[m.id] || RAIN_MAPS.has(m.id))) { fogFx = GX.fogLayers('#b8c4d0'); mapG.add(fogFx.g); fogFx.g.children.forEach(c => disposables.push((c as THREE.Mesh).material as THREE.Material)); disposables.push((fogFx.g.children[0] as THREE.Mesh).geometry); }
  if (qual >= 3 && RAIN_MAPS.has(m.id)) { const pd = GX.puddleMirror(cssW * curPr * .5, cssH * curPr * .5); puddle = pd; mapG.add(pd.mesh); disposables.push(pd.mesh.geometry, { dispose: () => pd.mesh.dispose() }); }
  // 10. luz volumétrica: facho subindo dos portais e cone de luz descendo dos postes e tochas (Alta+)
  if (qual >= 2) {
    for (const p of m.portals) { const b = GX.volBeam(PORTAL_COL[portalTheme(p.to)][0], .55, 1.15, 6.5, .42); b.m.position.set(p.x, .05, p.y); mapG.add(b.m); beams.push(b); disposables.push(b.m.geometry, b.m.material as THREE.Material); }
    let nb = 0; for (const l of lights) { if (nb >= 36 || l.y < 1.6 || l.r < 1.5 || l.c === '#ff5a1c') continue; nb++;
      const b = GX.volBeam(l.c, .1, l.r * .55, l.y, .26, true); b.night = l.night; b.m.position.set(l.x, 0, l.z); mapG.add(b.m); beams.push(b); disposables.push(b.m.geometry, b.m.material as THREE.Material); }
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
    else { md = puppetHero(npcLook(n)) || hero(npcLook(n)); if (n.id === 'artifice') addWings(md, 'wing_arcane_wizard_1'); }
    bakeModel(md); md.yaw = Math.PI * .25;
    md.g.position.set(n.x, 0, n.y); mapG.add(md.g); npcM.push({ m: md, n });
    md.shadow.position.set(n.x, 0.02, n.y); mapG.add(md.shadow);
  }
  makeField();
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
    case 'house': { const w = o.w, d = o.h, H = 1.8, roof = P.roof[v % 2], fz = cz + d / 2 - .1;
      if (/dunas|solmira/.test(id)) { // casa de adobe do deserto: paredes arredondadas, terraço com mureta, cúpula, porta em arco e toldo
        const wall = P.wall, wd = shade(wall, -26); put(s, RBOX, wall, cx, H / 2, cz, w - .2, H, d - .2); put(s, RBOX, wd, cx, .14, cz, w - .05, .28, d - .05);
        put(s, BOX, shade(wall, 10), cx, H + .04, cz, w - .1, .1, d - .1); for (const [ox, oz, lx, lz] of [[0, d / 2 - .1, w - .1, .12], [0, -d / 2 + .1, w - .1, .12], [w / 2 - .1, 0, .12, d - .1], [-w / 2 + .1, 0, .12, d - .1]]) put(s, BOX, wall, cx + ox, H + .22, cz + oz, lx, .3, lz);
        if (w >= 4) { put(s, CYL12, wall, cx - w / 4, H + .3, cz - .2, .62, .5, .62); put(s, HALF, roof, cx - w / 4, H + .55, cz - .2, .64, .6, .64); put(s, CONE, '#d9a640', cx - w / 4, H + 1.25, cz - .2, .05, .3, .05); }
        put(s, BOX, '#4a3020', cx, .55, fz + .02, .6, 1.1, .06); put(s, HALF, '#4a3020', cx, 1.1, fz + .02, .3, .25, .03, Math.PI / 2); put(s, RBOX, wd, cx, 1.2, fz + .05, .9, 1.35, .05);
        put(s, BOX, roof, cx, 1.62, fz + .45, 1.3, .05, .8, .35); for (const sx of [-1, 1]) put(s, CYL, '#6a4a2a', cx + sx * .6, .85, fz + .8, .03, 1.6, .03);
        for (const wx of [-w / 2 + .55, w / 2 - .55]) { put(winOut ?? g, BOX, '#ffcf7a', cx + wx, 1.2, fz + .01, .3, .34, .04); put(s, HALF, wd, cx + wx, 1.37, fz + .02, .17, .12, .03, Math.PI / 2); lights.push({ x: cx + wx, y: 1.2, z: fz + .2, c: '#ffc66a', r: 1.6, night: true }); }
        for (const sx of [-1, 1]) { put(s, SPH, '#b5643a', cx + sx * (w / 2 - .25), .25, fz + .35, .17, .2, .17); put(s, TUFT, '#5a9a3a', cx + sx * (w / 2 - .25), .4, fz + .35, 1.2, 1.2, 1.2); }
        break; }
      // casa de enxaimel: base de pedra, vigas de madeira, telhado com telhas em fileiras, janelas com floreira, chaminé
      put(s, BOX, P.wall, cx, H / 2, cz, w - .2, H, d - .2); put(s, RBOX, shade(P.stone, -10), cx, .22, cz, w - .05, .44, d - .05);
      const tb = shade(P.trunk, 4); for (const sx of [-1, 1]) for (const zz of [fz, cz - d / 2 + .1]) put(s, BOX, tb, cx + sx * (w / 2 - .12), H / 2 + .2, zz, .14, H - .2, .1);
      put(s, BOX, tb, cx, H - .05, fz + .01, w - .2, .12, .1); put(s, BOX, tb, cx, .95, fz + .01, w - .2, .1, .1);
      for (const sx of [-1, 1]) put(s, BOX, tb, cx + sx * (w / 4 + .1), 1.35, fz + .015, .08, .95, .06, 0, 0, sx * .55);
      const r = d / 2 + .35; put(s, PRISM, roof, cx, H + r * .42, cz, r, w + .5, r * .85, -Math.PI / 2, 0, Math.PI / 2);
      for (let k = 1; k <= 4; k++) for (const sz of [-1, 1]) { const t = k / 5, y = H + r * 1.27 * (1 - t) + .03, z = cz + sz * (r * .74 * t); put(s, BOX, shade(roof, k % 2 ? -14 : 6), cx, y, z, w + .52, .05, .14, sz * -.92); }
      put(s, CYL, shade(roof, -45), cx, H + r * 1.27, cz, .09, w + .55, .09, 0, 0, Math.PI / 2);
      put(s, BOX, '#4a3020', cx, .55, fz + .02, .6, 1.1, .06); put(s, BOX, tb, cx, 1.14, fz + .04, .75, .1, .08); put(s, RBOX, shade(P.stone, -20), cx, .05, fz + .3, .9, .1, .4); put(s, SPH0, '#d9b24a', cx + .2, .55, fz + .07, .03, .03, .03);
      for (const wx of [-w / 2 + .6, w / 2 - .6]) {
        put(winOut ?? g, BOX, '#ffcf7a', cx + wx, 1.3, fz + .01, .38, .36, .04); put(s, BOX, tb, cx + wx, 1.3, fz + .03, .46, .05, .05); put(s, BOX, tb, cx + wx, 1.3, fz + .03, .05, .44, .05);
        for (const sx of [-1, 1]) put(s, BOX, shade(roof, 10), cx + wx + sx * .29, 1.3, fz + .04, .13, .44, .03);
        put(s, BOX, '#6a4a2a', cx + wx, 1.06, fz + .12, .5, .1, .16); for (let f = 0; f < 4; f++) put(s, FLOWER, ['#e0425a', '#f4e36b', '#f2a0c0', '#ffffff'][f], cx + wx - .18 + f * .12, 1.15, fz + .14, 1.2, 1.2, 1.2);
        lights.push({ x: cx + wx, y: 1.3, z: fz + .2, c: '#ffc66a', r: 1.6, night: true });
      }
      // 1. geometria procedural: casa maior ganha água-furtada com janela e sacada com grade; laterais ganham janelas
      const W = winOut ?? g;
      for (const sx of [-1, 1]) { put(s, BOX, tb, cx + sx * (w / 2 - .08), 1.3, cz, .05, .44, .46); put(W, BOX, '#ffcf7a', cx + sx * (w / 2 - .07), 1.3, cz, .04, .34, .36); put(s, BOX, tb, cx + sx * (w / 2 - .06), 1.3, cz, .05, .05, .44); }
      if (w >= 3.5) { const zf = cz + r * .6, dw = Math.min(1.05, w * .26), dxs = w >= 5 ? [-w / 4, w / 4] : [-w / 4];
        for (const dx of dxs) { const x0 = cx + dx;
          put(s, BOX, P.wall, x0, H + .62, cz + r * .38, dw, .7, r * .46); put(s, BOX, tb, x0, H + .98, zf + .01, dw + .06, .07, .08); for (const e of [-1, 1]) put(s, BOX, tb, x0 + e * dw / 2, H + .62, zf + .01, .07, .7, .08);
          put(s, PRISM, shade(roof, -6), x0, H + 1.12, cz + r * .38, dw * .62, r * .5, .32, -Math.PI / 2, Math.PI / 2, Math.PI / 2);
          put(W, BOX, '#ffcf7a', x0, H + .62, zf + .02, dw * .42, .34, .03); put(s, BOX, tb, x0, H + .62, zf + .04, .05, .38, .04);
          put(s, BOX, shade(P.stone, -6), x0, H + .27, zf + .2, dw + .1, .06, .42); // sacada
          for (let b = 0; b <= 5; b++) put(s, CYL, tb, x0 - dw / 2 + b * dw / 5, H + .42, zf + .39, .018, .26, .018);
          put(s, BOX, tb, x0, H + .56, zf + .39, dw + .08, .04, .05); for (const e of [-1, 1]) put(s, BOX, tb, x0 + e * dw / 2, H + .56, zf + .2, .04, .04, .4);
          if (P.snow) put(s, PRISM, '#f4f9ff', x0, H + 1.2, cz + r * .38, dw * .5, r * .52, .18, -Math.PI / 2, Math.PI / 2, Math.PI / 2);
          lights.push({ x: x0, y: H + .62, z: zf + .25, c: '#ffc66a', r: 1.4, night: true }); } }
      put(s, RBOX, '#7a6a5a', cx + w / 2 - .6, H + r * .9, cz - .2, .34, .9, .34); put(s, BOX, '#4a4040', cx + w / 2 - .6, H + r * .9 + .48, cz - .2, .42, .08, .42);
      if (P.snow) { put(s, PRISM, '#f4f9ff', cx, H + r * .66, cz, r * .72, w + .54, r * .5, -Math.PI / 2, 0, Math.PI / 2); put(s, BOX, '#f4f9ff', cx + w / 2 - .6, H + r * .9 + .55, cz - .2, .42, .08, .42); }
      break; }
    case 'wall': put(s, BOX, P.stone, cx, .65, cz, 1, 1.3, .9); put(s, BOX, shade(P.stone, -24), cx, 1.36, cz, 1.04, .14, .96); break;
    case 'fountain': { const R0 = Math.min(o.w, o.h) / 2; put(s, CYL12, P.stone, cx, .28, cz, R0 * .92, .56, R0 * .92); put(g, CYL12, '#5ab0e8', cx, .5, cz, R0 * .78, .06, R0 * .78);
      put(s, CYL, shade(P.stone, -10), cx, .9, cz, .18, 1.1, .18); put(s, CYL12, P.stone, cx, 1.45, cz, .5, .16, .5); put(g, CYL12, '#9ad8ff', cx, 1.55, cz, .4, .05, .4); break; }
    case 'lamp': put(s, CYL, '#3a3640', cx, 1.1, cz, .06, 2.2, .06); put(s, BOX, '#3a3640', cx, 2.25, cz, .32, .08, .32); put(winOut ?? g, BOX, '#ffe0a0', cx, 2.05, cz, .22, .3, .22);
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
    case 'pillar': { const c = /dungeon|necropole|rubra|abismo/.test(id) ? P.stone : P.marble; put(s, RBOX, shade(c, -16), cx, .14, cz, .8, .28, .8); put(s, TOR, shade(c, -8), cx, .32, cz, .3, .3, .3, Math.PI / 2); put(s, CYL12, c, cx, 1.5, cz, .27, 2.6, .27); put(s, TOR, shade(c, -8), cx, 2.72, cz, .3, .3, .3, Math.PI / 2); put(s, RBOX, shade(c, -16), cx, 2.88, cz, .74, .24, .74); break; }
    case 'statue': { const c = /jardim|criador|celestial/.test(id) ? '#d9b24a' : P.marble, st = shade(P.stone, -20), hi = shade(c, 25); // estátua de anjo arredondada (0.57)
      put(s, RCYL, st, cx, .14, cz, .62, .28, .62); put(s, RCYL, shade(st, 12), cx, .38, cz, .5, .2, .5); put(s, TOR, shade(c, -15), cx, .48, cz, .44, .44, .3, Math.PI / 2);
      put(s, RFRUST, c, cx, .95, cz, .26, .8, .24); put(s, RSPH0, c, cx, 1.42, cz, .22, .24, .17); put(s, RSPH0, hi, cx, 1.78, cz, .13, .15, .13); put(s, RCYL, c, cx, 1.62, cz, .06, .1, .06);
      put(s, TOR, '#ffd76a', cx, 1.98, cz, .1, .1, .1, Math.PI / 2);
      put(s, RCYL, c, cx - .24, 1.36, cz + .04, .05, .34, .05, .3, 0, .35); put(s, RCYL, c, cx + .24, 1.42, cz + .08, .05, .34, .05, -.6, 0, -.3); put(s, RSPH0, hi, cx + .3, 1.6, cz + .2, .06, .06, .06);
      put(s, RCYL, shade(c, -20), cx + .32, 1.55, cz + .22, .025, 1.3, .025); put(s, RCONE, hi, cx + .32, 2.25, cz + .22, .05, .18, .05);
      for (const sx of [-1, 1]) for (let f = 0; f < 4; f++) put(s, RSPH0, hi, cx + sx * (.2 + f * .1), 1.55 + f * .1 - (f > 2 ? .1 : 0), cz - .16, .07, .22 - f * .02, .03, 0, 0, sx * (-.6 + f * .25));
      lights.push({ x: cx, y: 2, z: cz, c: '#ffe8a0', r: 2, night: true }); break; }
  }
}
/** 0.64: cada portal no tema do destino: arco de pedra com runas (cidades), gelo com cristais, obsidiana com lava, ouro com asas,
 *  raízes (floresta e pântano), ossos (mapas sombrios) e arenito com sol (deserto). */
export type PortalTheme = 'city' | 'ice' | 'lava' | 'gold' | 'root' | 'bone' | 'sand';
export function portalTheme(to: string): PortalTheme {
  if (/frostvale|cume|abismo/.test(to)) return 'ice'; if (/infernal|vulcao|forja|caos/.test(to)) return 'lava'; if (/celestial|jardim|criador|estrelas/.test(to)) return 'gold';
  if (/eldergrove|pantano/.test(to)) return 'root'; if (/ashen|necropole|sombria|vazio|rubra/.test(to)) return 'bone'; if (/dunas/.test(to)) return 'sand'; return 'city';
}
export const PORTAL_COL: Record<PortalTheme, [string, string]> = { city: ['#6aa8ff', '#d8ecff'], ice: ['#7fe3ff', '#f0fcff'], lava: ['#ff6a1c', '#ffe08a'], gold: ['#ffd76a', '#fffbe8'], root: ['#7dff8a', '#e8ffd0'], bone: ['#b06bff', '#9dff6b'], sand: ['#ffb84a', '#fff0c8'] };
function portal(x: number, y: number, P: Pal, s: GL, g: GL, to = '') {
  const th = portalTheme(to), [gc, gc2] = PORTAL_COL[th], c = th === 'city' ? (P.marble === '#e6e2ec' ? '#8a8494' : P.marble) : th === 'ice' ? '#a8d8f0' : th === 'lava' ? '#2a2026' : th === 'gold' ? '#f0e6cc' : th === 'root' ? '#5a3a22' : th === 'bone' ? '#d8d0b8' : '#c8a070';
  const dk = shade(c, -22);
  if (th === 'root') { // arco de raízes torcidas com folhas
    for (const sx of [-1, 1]) { for (let k = 0; k < 3; k++) put(s, CYL, k % 2 ? dk : c, x + sx * (1.25 + Math.sin(k * 2) * .1), .7 + k * .05, y + (k - 1) * .14, .12 - k * .02, 1.6 + k * .3, .12 - k * .02, (k - 1) * .12, 0, sx * (k - 1) * .1);
      for (let k = 0; k < 4; k++) put(s, CYL, dk, x + sx * (1.3 + k * .18), .08, y + (k - 1.5) * .25, .07, .5, .07, 0, 0, sx * (1.1 + k * .1)); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8, r = 1.32; put(s, CYL, i % 2 ? c : dk, x - Math.cos(a) * r, 1.6 + Math.sin(a) * r, y, .13, .62, .13, 0, 0, -a); if (i % 2 === 0) put(s, RSPH0, i % 4 ? '#3f8a34' : '#5aa844', x - Math.cos(a) * r * 1.05, 1.62 + Math.sin(a) * r * 1.1, y + .1, .28, .2, .22); }
    for (const sx of [-1, 1]) put(g, RSPH0, '#c8ff8a', x + sx * .9, 2.6, y + .15, .05, .05, .05); }
  else if (th === 'bone') { // arco de ossos com caveiras e costelas
    for (const sx of [-1, 1]) { put(s, BOX, '#2a2430', x + sx * 1.3, .15, y, .6, .3, .6); for (let k = 0; k < 5; k++) put(s, RSPH0, k % 2 ? c : shade(c, -10), x + sx * 1.3, .4 + k * .5, y, .2, .26, .2); put(s, RSPH0, c, x + sx * 1.3, 2.75, y + .05, .26, .24, .26); for (const ex of [-.08, .08]) put(g, RSPH0, gc2, x + sx * 1.3 + ex, 2.78, y + .27, .045, .045, .02); }
    for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8, r = 1.3; put(s, RCONE, c, x - Math.cos(a) * r, 1.6 + Math.sin(a) * r, y, .07, .5, .07, 0, 0, a + Math.PI / 2); }
    put(s, RSPH0, c, x, 3.05, y + .05, .34, .3, .32); for (const ex of [-.12, .12]) put(g, RSPH0, gc, x + ex, 3.08, y + .34, .07, .06, .02); put(s, BOX, '#1a141c', x, 2.92, y + .3, .14, .04, .04); }
  else { // colunas e arco (pedra, gelo, obsidiana, ouro, arenito)
    for (const sx of [-1, 1]) { put(s, BOX, dk, x + sx * 1.3, .15, y, .62, .3, .62); put(s, th === 'ice' ? PRISM : BOX, c, x + sx * 1.3, 1.35, y, .4, 2.4, .4); put(s, BOX, dk, x + sx * 1.3, 2.55, y, .5, .14, .5);
      if (th === 'city') for (let k = 0; k < 4; k++) put(g, BOX, gc, x + sx * 1.3, .6 + k * .5, y + .205, .14, .1, .01);
      if (th === 'lava') { for (let k = 0; k < 3; k++) put(g, BOX, '#ff7a1c', x + sx * (1.3 + (k - 1) * .08), .7 + k * .6, y + .205, .04, .34, .01, 0, 0, (k - 1) * .4); put(s, RCONE, '#1a1418', x + sx * 1.3, 2.95, y, .14, .6, .14); }
      if (th === 'ice') for (let k = 0; k < 4; k++) put(s, OCT, k % 2 ? '#d8f6ff' : '#9ae0ff', x + sx * (1.55 + k * .12), .3 + k * .35, y + (k % 2 ? .2 : -.2), .14, .4 - k * .05, .14, 0, 0, sx * (.3 + k * .2));
      if (th === 'gold') { for (let f = 0; f < 4; f++) put(s, RCONE, '#ffffff', x + sx * (1.55 + f * .14), 2.55 + f * .1, y - .05, .07, .5 - f * .04, .03, 0, 0, sx * (-1.1 + f * .18)); put(g, RSPH0, '#fff4c0', x + sx * 1.3, 2.78, y, .12, .12, .12); }
      if (th === 'sand') put(s, BOX, shade(c, 12), x + sx * 1.3, 1.35, y + .21, .3, 1.9, .02); }
    put(s, TOR, c, x, 1.55, y, 1.25, 1.25, 1.6); put(s, BOX, dk, x, 2.8, y, 3.2, .3, .5);
    if (th === 'city') { put(g, BOX, gc, x, 2.8, y + .26, 1.2, .06, .01); put(s, RSPH0, shade(c, 15), x, 3.05, y, .2, .2, .2); }
    if (th === 'lava') for (let i = 0; i < 5; i++) put(s, RCONE, '#1a1418', x + (i - 2) * .6, 3.15 - Math.abs(i - 2) * .1, y, .1, .5 - Math.abs(i - 2) * .08, .1);
    if (th === 'ice') for (let i = 0; i < 5; i++) put(s, OCT, i % 2 ? '#e8faff' : '#a8e8ff', x + (i - 2) * .55, 3.2 - Math.abs(i - 2) * .12, y, .12, .4 - Math.abs(i - 2) * .06, .12);
    if (th === 'gold') { put(g, TOR, '#fff0b0', x, 3.35, y, .3, .3, .5, Math.PI / 2); put(s, RSPH0, '#ffe08a', x, 3.05, y, .18, .18, .18); }
    if (th === 'sand') { put(g, CYL12, '#ffcf6a', x, 3.25, y, .38, .06, .38, Math.PI / 2); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; put(g, BOX, '#ffcf6a', x + Math.cos(a) * .55, 3.25 + Math.sin(a) * .55, y, .2, .05, .02, 0, 0, a); } } }
  put(g, CYL12, gc, x, .02, y, 1.5, .03, .7);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 28), new THREE.MeshBasicMaterial({ map: tex(glowSprite(gc)), color: new THREE.Color(gc2).lerp(new THREE.Color(gc), .5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.6, 1.06, 28, 1, 0, 4.2), new THREE.MeshBasicMaterial({ color: gc2, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(.25, .55, 24, 1, 0, 3.6), new THREE.MeshBasicMaterial({ color: gc, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.set(x, 1.55, y); ring.position.set(x, 1.55, y + .01); ring2.position.set(x, 1.55, y + .02); mapG.add(disc, ring, ring2); portalFx.push({ disc, ring, ring2 });
  disposables.push(disc.geometry, disc.material as THREE.Material, ring.geometry, ring.material as THREE.Material, ring2.geometry, ring2.material as THREE.Material);
  lights.push({ x, y: 1.5, z: y, c: gc, r: 4.2, night: false });
}

// ---------- modelos de personagens e monstros ----------
interface Mdl {
  g: THREE.Group; body: THREE.Object3D; legs: THREE.Object3D[]; arms: THREE.Object3D[]; head: THREE.Object3D | null; wings: THREE.Object3D[];
  mats: THREE.MeshLambertMaterial[]; geos: THREE.BufferGeometry[]; shadow: THREE.Mesh; h: number; hover: number; quad?: boolean; float?: boolean;
  smooth?: boolean; beastV2?: boolean; crawl?: boolean; mount?: Mdl; saddle?: number; segs?: THREE.Object3D[]; spin?: boolean; gold?: boolean; ring?: THREE.Mesh; sparks?: THREE.Sprite[]; pup?: MD.Puppet; cloth?: GX.Cloth; atkT?: number; atkClip?: string; sig?: string; yaw?: number; lx?: number; lz?: number; die?: number; k?: string; pet?: Mdl; px?: number; pz?: number; spr?: THREE.Sprite; beam?: THREE.Mesh; glowC?: string | null; arch?: string; wb?: boolean; fly?: boolean; ghost?: boolean;
}
const SHADOW_T = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const SHADOW_M = new THREE.MeshBasicMaterial({ map: SHADOW_T, transparent: true, depthWrite: false });
const SHADOW_G = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function newMdl(): Mdl {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shadow = new THREE.Mesh(SHADOW_G, SHADOW_M); shadow.renderOrder = 1;
  return { g, body, legs: [], arms: [], head: null, wings: [], mats: [], geos: [], shadow, h: 1.7, hover: 0, smooth: roundOn };
}
function lam(md: Mdl, col: string, glowy = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: col, flatShading: !roundOn }); if (glowy) { m.emissive.set(col); m.emissiveIntensity = .9; (m as any).userData.glow = 1; } md.mats.push(m); return m;
}
/** Material com brilho de luz (ouro, vidro, pedras): reflexo branco por cima da cor. */
let matteOn = false; // 0.61: bichos foscos, sem brilho de plástico (ligado enquanto monta um monstro, pet ou montaria)
function shiny(md: Mdl, col: string, glow = 0, opacity = 1): THREE.MeshPhongMaterial {
  const mat = matteOn && glow < .3 && opacity >= 1, m = new THREE.MeshPhongMaterial({ color: col, shininess: mat ? 6 : 90, specular: new THREE.Color(mat ? '#1c1a1e' : '#ffffff'), flatShading: false, transparent: opacity < 1, opacity }); if (glow) { m.emissive.set(col); m.emissiveIntensity = glow; } md.mats.push(m as any); return m;
}
/** Olhos grandes e expressivos, no estilo da gelatina: branco, íris colorida, pupila e reflexo. */
/** Olhos de monstro (desde a 0.57, mais sombrios): órbita escura, íris amendoada brilhando, pupila em fenda e sobrancelha pesada. */
function cuteEyes(md: Mdl, parent: THREE.Object3D, x: number, y: number, z: number, r0: number, iris: string, _glow = false, angry = false): THREE.Group[] {
  const eyes: THREE.Group[] = [], r = r0 * .8, so = shiny(md, '#120a0e'), ir = shiny(md, iris, 1), pu = shiny(md, '#050306'), hi = shiny(md, '#ffffff', 1), br = shiny(md, '#120c10');
  for (const sx of [-1, 1]) { const e = new THREE.Group(); e.position.set(sx * x, y, z); e.rotation.y = sx * .3; e.rotation.z = sx * -.28; parent.add(e); eyes.push(e);
    mesh(md, RSPH0, so, e, 0, 0, 0, r * 1.05, r * .75, r * .6); mesh(md, RSPH0, ir, e, 0, 0, r * .4, r * .85, r * .48, r * .3); mesh(md, RSPH0, pu, e, 0, 0, r * .6, r * .14, r * .42, r * .15); mesh(md, RSPH0, hi, e, -r * .3, r * .18, r * .66, r * .08, r * .08, r * .05);
    mesh(md, RBOX, br, e, 0, r * .62, r * .25, r * 1.8, r * .32, r * .5, 0, 0, sx * (angry ? -.35 : -.15)); }
  return eyes;
}
/** Pelagem de verdade (0.61): milhares de fios finos saindo da superfície dos corpos redondos, penteados para trás e para baixo,
 *  escuros na raiz e claros na ponta. Tudo vira um desenho só por parte do corpo (uma chamada de desenho), e no gráfico baixo há menos fios. */
function furOn(md: Mdl, list: THREE.Mesh[], dens: number, len: number, root: string, tip: string, comb: [number, number, number] = [0, -.45, -.55]) {
  const n0 = Math.round(dens * (qual >= 2 ? 1 : qual >= 1 ? .55 : .3)); if (n0 <= 0) return;
  const byParent = new Map<THREE.Object3D, THREE.Mesh[]>(); for (const m of list) { if (!m || !m.parent) continue; let l = byParent.get(m.parent); if (!l) byParent.set(m.parent, l = []); l.push(m); }
  const cR = new THREE.Color(root), cT = new THREE.Color(tip), q = new THREE.Quaternion(), d = new THREE.Vector3(), nrm = new THREE.Vector3(), base = new THREE.Vector3(), tp = new THREE.Vector3(), side = new THREE.Vector3(), cb = new THREE.Vector3(...comb).normalize();
  let sd = 4242; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const [parent, ms] of byParent) {
    const pos: number[] = [], col: number[] = [];
    for (const m of ms) { m.updateMatrix(); q.setFromRotationMatrix(new THREE.Matrix4().extractRotation(m.matrix)); const s = m.scale, area = s.x * s.y + s.y * s.z + s.x * s.z, n = Math.round(n0 * area / .12);
      for (let i = 0; i < n; i++) { const u = rr() * 2 - 1, a = rr() * Math.PI * 2, r0 = Math.sqrt(1 - u * u); d.set(r0 * Math.cos(a), u, r0 * Math.sin(a)); if (d.y < -.55 && rr() < .7) continue;
        base.set(d.x * s.x, d.y * s.y, d.z * s.z).applyQuaternion(q).add(m.position); nrm.set(d.x / s.x, d.y / s.y, d.z / s.z).applyQuaternion(q).normalize();
        const L = len * (.6 + rr() * .7); tp.copy(nrm).multiplyScalar(L * .55).addScaledVector(cb, L * .95).add(base); side.crossVectors(nrm, cb).normalize().multiplyScalar(L * .11 + .004);
        const t2 = rr() * .5, c0 = cR.clone().lerp(cT, t2 * .4), c1 = cR.clone().lerp(cT, .55 + t2);
        pos.push(base.x - side.x, base.y - side.y, base.z - side.z, base.x + side.x, base.y + side.y, base.z + side.z, tp.x, tp.y, tp.z); col.push(c0.r, c0.g, c0.b, c0.r, c0.g, c0.b, c1.r, c1.g, c1.b); } }
    if (!pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); md.geos.push(g);
    const mt = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); (mt as any).userData.glow = 1; md.mats.push(mt); const o = new THREE.Mesh(g, mt); o.castShadow = true; o.userData.fur = true; parent.add(o); }
}
function furBody(md: Mdl, root: THREE.Object3D, mats: THREE.Material[], dens: number, len: number, rootC: string, tipC: string, deep = false) {
  const set = new Set(mats), list: THREE.Mesh[] = []; const ok = (o: THREE.Object3D) => { const m = o as THREE.Mesh; if (m.isMesh && set.has(m.material as THREE.Material) && (m.geometry as any).type !== 'ConeGeometry' && Math.min(m.scale.x, m.scale.y, m.scale.z) > .02) list.push(m); };
  if (deep) root.traverse(ok); else root.children.forEach(ok);
  furOn(md, list, dens, len, rootC, tipC);
}
/** 0.62: acabamento natural na superfície de verdade das peças (sorteia pontos nos triângulos, pelo tamanho de cada um).
 *  'scale' escamas sobrepostas viradas para trás; 'wart' verrugas de sapo; 'rock' lascas de pedra; 'plate' placas largas de carapaça.
 *  Sem cores, usa a cor da própria peça, mais escura e mais clara. Menos peças no gráfico baixo. */
function skinOn(md: Mdl, list: THREE.Mesh[], kind: 'scale' | 'wart' | 'rock' | 'plate', dens: number, size: number, colA?: string, colB?: string, comb: [number, number, number] = [0, -.25, -1]) {
  const qf = qual >= 2 ? 1 : qual >= 1 ? .55 : .3; let sd = 7177; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const byParent = new Map<THREE.Object3D, THREE.Mesh[]>(); for (const m of list) { if (!m || !m.parent) continue; let l = byParent.get(m.parent); if (!l) byParent.set(m.parent, l = []); l.push(m); }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), bt = new THREE.Vector3(), cb = new THREE.Vector3(...comb).normalize();
  const P: THREE.Vector3[] = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  for (const [parent, ms] of byParent) {
    const pos: number[] = [], col: number[] = []; const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cbb: THREE.Color, cc: THREE.Color) => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); col.push(ca.r, ca.g, ca.b, cbb.r, cbb.g, cbb.b, cc.r, cc.g, cc.b); };
    for (const m of ms) { m.updateMatrix(); const g = m.geometry, pa = g.getAttribute('position'), ix = g.getIndex(), nt = ix ? ix.count / 3 : pa.count / 3; if (!pa || nt < 1) continue;
      const mc = (m.material as any).color as THREE.Color | undefined, cD = colA ? new THREE.Color(colA) : (mc ? mc.clone().multiplyScalar(.7) : new THREE.Color('#333')), cL = colB ? new THREE.Color(colB) : (mc ? mc.clone().multiplyScalar(1.04) : new THREE.Color('#888'));
      const cum: number[] = []; let tot = 0; const vtx = (k: number, v: THREE.Vector3) => v.fromBufferAttribute(pa, ix ? ix.getX(k) : k).applyMatrix4(m.matrix);
      for (let i = 0; i < nt; i++) { vtx(i * 3, A); vtx(i * 3 + 1, B); vtx(i * 3 + 2, C); tot += e1.subVectors(B, A).cross(e2.subVectors(C, A)).length() * .5; cum.push(tot); }
      const cnt = Math.round(dens * tot * qf);
      for (let k = 0; k < cnt; k++) { const w = rr() * tot; let lo = 0, hi = nt - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < w) lo = mid + 1; else hi = mid; }
        vtx(lo * 3, A); vtx(lo * 3 + 1, B); vtx(lo * 3 + 2, C); let u = rr(), v = rr(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        p.copy(A).addScaledVector(e1.subVectors(B, A), u).addScaledVector(e2.subVectors(C, A), v); n.crossVectors(e1, e2).normalize(); if (n.y < -.6 && rr() < .75) continue;
        t.copy(cb).addScaledVector(n, -n.dot(cb)); if (t.lengthSq() < 1e-4) t.set(1, 0, 0).addScaledVector(n, -n.x); t.normalize(); bt.crossVectors(n, t);
        const s = size * (.75 + rr() * .5), j = rr(), c0 = cD.clone().lerp(cL, j * .5), c1 = cD.clone().lerp(cL, .5 + j * .5);
        if (kind === 'scale' || kind === 'plate') { const wd = kind === 'plate' ? .7 : .48, lift = kind === 'plate' ? .12 : .3;
          P[0].copy(p).addScaledVector(t, -s * .5).addScaledVector(n, -s * .05); P[1].copy(p).addScaledVector(bt, s * wd).addScaledVector(n, s * .08); P[2].copy(p).addScaledVector(t, s * .6).addScaledVector(n, s * lift); P[3].copy(p).addScaledVector(bt, -s * wd).addScaledVector(n, s * .08);
          tri(P[0], P[1], P[2], c0, c1, c1); tri(P[0], P[2], P[3], c0, c1, c1); }
        else { const sides = kind === 'wart' ? 3 : 4, r = s * (kind === 'wart' ? .5 : .55), h = s * (kind === 'wart' ? .45 : .32), a0 = rr() * 6.28;
          for (let q = 0; q < sides; q++) { const an = a0 + q / sides * 6.28 + (kind === 'rock' ? (rr() - .5) * .8 : 0), rq = r * (kind === 'rock' ? .7 + rr() * .5 : 1); P[q].copy(p).addScaledVector(t, Math.cos(an) * rq).addScaledVector(bt, Math.sin(an) * rq).addScaledVector(n, -s * .08); }
          P[5].copy(p).addScaledVector(n, h).addScaledVector(t, kind === 'rock' ? (rr() - .5) * r * .6 : 0);
          for (let q = 0; q < sides; q++) tri(P[q], P[(q + 1) % sides], P[5], c0, c0, c1); } } }
    if (!pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); md.geos.push(g);
    const mt = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }); (mt as any).userData.glow = 1; md.mats.push(mt); const o = new THREE.Mesh(g, mt); o.castShadow = true; o.userData.fur = true; parent.add(o); }
}
function skinBody(md: Mdl, root: THREE.Object3D, mats: THREE.Material[], kind: 'scale' | 'wart' | 'rock' | 'plate', dens: number, size: number, deep = true, colA?: string, colB?: string) {
  const set = new Set(mats), list: THREE.Mesh[] = []; const ok = (o: THREE.Object3D) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.fur && set.has(m.material as THREE.Material) && (m.geometry as any).type !== 'ConeGeometry' && Math.min(m.scale.x, m.scale.y, m.scale.z) > .025) list.push(m); };
  if (deep) root.traverse(ok); else root.children.forEach(ok);
  skinOn(md, list, kind, dens, size, colA, colB);
}
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
/** Membro em segmentos (perna de aranha, de inseto): cilindros ligando os pontos, com uma bolinha em cada junta. */
function limb(md: Mdl, parent: THREE.Object3D, pts: number[][], r: number, mat: THREE.Material, joint: THREE.Material = mat) {
  for (let i = 0; i + 1 < pts.length; i++) { V0.fromArray(pts[i]); V1.fromArray(pts[i + 1]); const d = V1.clone().sub(V0), L = d.length(), rr = r * (1 - i * .22);
    const o = new THREE.Mesh(RCYL, mat); o.scale.set(rr, L, rr); o.position.copy(V0).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(UPV, d.normalize()); o.castShadow = true; parent.add(o);
    if (i) { const j = new THREE.Mesh(RSPH0, joint); j.scale.setScalar(rr * 1.35); j.position.copy(V0); parent.add(j); } }
}
function mesh(md: Mdl, geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
  if (roundOn) geo = (softOn && SOFT.get(geo)) || (ROUND.get(geo) ?? geo);
  const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o;
}
const SKIN = '#e2b48c';
// ---------- visual das classes e armas, a partir das artes do Canva ----------
/** Classes cuja arte cobre o cabelo (elmo com chifres, elmo aberto, capuz). */
const HOODED = new Set(['dark_warrior', 'spell_knight', 'shadow_summoner']);
const glowM = (md: Mdl, c: string) => lam(md, c, true);
/** Detalhes de cada classe: elmo com chifres e capa rasgada (Dark Warrior), túnica bordada e orbe (Arcane Wizard),
 *  trança, aljava e espírito (Mystic Archer), elmo aberto, runas e bola de fogo (Spell Knight), capuz com olhos brilhando (Shadow Summoner). */
function classLook(md: Mdl, cls: string, look: Look, torso: THREE.Object3D, head: THREE.Object3D, armorC: string, pantsC: string, hasSet: boolean, bulk: number) {
  const [l, r] = md.arms;
  if (cls === 'dark_warrior') {
    if (!look.helm) { const hm = lam(md, shade(armorC, 10)); mesh(md, BOX, hm, head, 0, .19, 0, .34, .4, .34); mesh(md, BOX, lam(md, shade(armorC, -30)), head, 0, .12, .172, .22, .14, .01);
      mesh(md, BOX, glowM(md, '#9fd8ff'), head, 0, .2, .173, .22, .025, .01); mesh(md, BOX, hm, head, 0, .2, .17, .03, .2, .02); }
    const horn = lam(md, '#d9cdb0'); for (const s of [-1, 1]) { mesh(md, CONE, horn, head, s * .22, .38, 0, .05, .2, .05, 0, 0, -s * 1.05); mesh(md, CONE, horn, head, s * .3, .5, 0, .032, .16, .032, 0, 0, -s * .25); }
    if (!hasSet) { const cp = lam(md, shade(pantsC, -12)); mesh(md, BOX, cp, torso, 0, .02, -.21, .6 * bulk, 1.3, .03, .1); for (let i = 0; i < 5; i++) mesh(md, BOX, cp, torso, (-.24 + i * .12) * bulk, -.68 - (i % 2) * .07, -.27, .09, .14, .03, .1); }
    mesh(md, BOX, lam(md, '#3a2a1e'), torso, 0, .02, .18, .2, .07, .02); mesh(md, BOX, lam(md, '#8a7a5a'), torso, 0, .02, .19, .07, .07, .02);
  } else if (cls === 'arcane_wizard') {
    const silver = lam(md, '#c9ccd6');
    mesh(md, CYL12, silver, md.body, 0, .1, 0, .275 * bulk, .05, .255); mesh(md, BOX, silver, md.body, 0, .5, .205, .05, .62, .02, .05);
    mesh(md, BOX, lam(md, shade(armorC, -12)), torso, 0, .66, -.08, .38, .22, .05, -.2);
    if (!look.helm) mesh(md, BOX, lam(md, '#a2a2aa'), head, 0, .02, .14, .22, .16, .05);
    mesh(md, SPH0, glowM(md, '#8fe8ff'), l, 0, -.64, .08, .075, .075, .075); mesh(md, TOR, glowM(md, '#4fb8ff'), l, 0, -.64, .08, .09, .09, .09, Math.PI / 2);
  } else if (cls === 'mystic_archer') {
    if (!look.helm) { const hc = lam(md, look.hc); for (let i = 0; i < 4; i++) mesh(md, BOX, hc, head, 0, .12 - i * .13, -.17 - i * .015, .075 - i * .01, .12, .075); }
    const lea = lam(md, '#6b4a2b'); const q = mesh(md, CYL, lea, torso, .12, .42, -.22, .07, .48, .07, 0, 0, -.35); void q;
    for (let i = 0; i < 3; i++) { mesh(md, BOX, lam(md, '#d9d0b8'), torso, .2 + i * .025, .72 + i * .015, -.2 - i * .02, .014, .18, .014, 0, 0, -.35); mesh(md, CONE, lam(md, '#e8f0e0'), torso, .23 + i * .025, .82 + i * .015, -.2 - i * .02, .025, .06, .01, 0, 0, -.35); }
    for (const a of md.arms) mesh(md, BOX, lam(md, '#5a3d22'), a, 0, -.42, 0, .17, .12, .19);
    mesh(md, BOX, lea, torso, 0, .02, .16, .5 * bulk, .07, .05);
    mesh(md, SPH, glowM(md, '#b8ffd8'), torso, -.48, .9, .06, .07, .07, .07); mesh(md, CONE, glowM(md, '#6dff9c'), torso, -.48, .8, .06, .035, .14, .035, Math.PI);
  } else if (cls === 'spell_knight') {
    if (!look.helm) { const hm = lam(md, shade(armorC, 12)); mesh(md, CYL12, hm, head, 0, .32, 0, .25, .03, .25); mesh(md, HALF, hm, head, 0, .32, 0, .17, .15, .17); mesh(md, BOX, lam(md, '#2a1a20'), head, 0, .3, .17, .18, .02, .02); }
    const rune = glowM(md, '#c77dff'); mesh(md, BOX, rune, torso, 0, .36, .168, .03, .42, .01); for (const s of [-1, 1]) mesh(md, BOX, rune, torso, s * .1, .44, .168, .13, .02, .01, 0, 0, s * .6);
    for (const lg of md.legs) mesh(md, BOX, rune, lg, 0, -.3, .108, .02, .3, .01);
    mesh(md, SPH, glowM(md, '#ff7a2c'), l, 0, -.64, .1, .1, .1, .1); mesh(md, SPH0, glowM(md, '#ffd27a'), l, 0, -.64, .1, .06, .06, .06);
  } else if (cls === 'shadow_summoner') {
    const hood = lam(md, shade(armorC, -6));
    if (!look.helm) { mesh(md, SPH, hood, head, 0, .2, -.03, .21, .23, .21); mesh(md, CONE, hood, head, 0, .36, -.14, .08, .2, .08, -.9); mesh(md, BOX, lam(md, '#0b0910'), head, 0, .15, .125, .18, .2, .04);
      for (const s of [-1, 1]) mesh(md, BOX, glowM(md, '#d08cff'), head, s * .05, .17, .147, .045, .02, .01); }
    mesh(md, SPH, hood, torso, 0, .6, 0, .36 * bulk, .12, .22);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; mesh(md, BOX, hood, md.body, Math.sin(a) * .25, .06 - (i % 2) * .04, Math.cos(a) * .23, .1, .14, .02, 0, a); }
    mesh(md, SPH0, glowM(md, '#9a5cff'), l, 0, -.62, .06, .06, .06, .06);
  }
}
/** Cajados e cetros: haste, garras de prata e cristal flutuando com brilho. */
function staffModel(md: Mdl, W: THREE.Group, wt: string, gem: string, shaft: string) {
  const L = wt === 'staff' ? 1.55 : .85, top = L - .28, sm = lam(md, shaft), silver = lam(md, wt === 'staff' ? '#c9ccd6' : '#b08a4a');
  mesh(md, CYL, sm, W, 0, L / 2 - .3, 0, .032, L, .032);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; mesh(md, CONE, silver, W, Math.sin(a) * .05, top - .02, Math.cos(a) * .05, .022, .2, .022, Math.cos(a) * .5, 0, -Math.sin(a) * .5); }
  mesh(md, CYL, silver, W, 0, top - .12, 0, .05, .05, .05);
  if (wt === 'staff') mesh(md, SPH0, glowM(md, gem), W, 0, top + .1, 0, .07, .14, .07); else mesh(md, SPH, glowM(md, gem), W, 0, top + .05, 0, .085, .085, .085);
}
/** As 9 armas que ganharam arte no Canva têm forma própria. Devolve false para as outras. */
function artWeapon(md: Mdl, W: THREE.Group, key: string): boolean {
  const dark = lam(md, '#2a2228'), gold = lam(md, '#c9a44c');
  switch (key) {
    case 'w_sword_44': { W.rotation.x = Math.PI / 2; const st = lam(md, '#3a3c4a'), vi = glowM(md, '#b06bff'); mesh(md, BOX, dark, W, 0, .06, 0, .045, .2, .045); mesh(md, SPH0, vi, W, 0, -.06, 0, .04, .05, .04);
      for (const s of [-1, 1]) mesh(md, CONE, st, W, s * .1, .2, 0, .03, .16, .03, 0, 0, s * 1.9); mesh(md, BOX, st, W, 0, .19, 0, .08, .05, .06);
      mesh(md, BOX, st, W, 0, .62, 0, .07, .84, .025); mesh(md, BOX, vi, W, 0, .64, .014, .02, .76, .005); mesh(md, CONE, st, W, 0, 1.1, 0, .035, .1, .0125); return true; }
    case 'w_gsword_70': { W.rotation.x = Math.PI / 2; const bl = lam(md, '#241a18'), fire = glowM(md, '#ff7a2b'); mesh(md, BOX, lam(md, '#6a1a14'), W, 0, .04, 0, .05, .28, .05);
      for (const s of [-1, 1]) mesh(md, CONE, lam(md, '#4a3a30'), W, s * .13, .22, 0, .035, .2, .035, 0, 0, s * 2.2); mesh(md, BOX, bl, W, 0, .2, 0, .18, .06, .07);
      mesh(md, BOX, bl, W, 0, .78, 0, .13, 1.1, .03); mesh(md, BOX, fire, W, 0, .8, .017, .05, 1.0, .005); mesh(md, BOX, fire, W, 0, .8, -.017, .05, 1.0, .005); mesh(md, CONE, bl, W, 0, 1.38, 0, .065, .14, .015); return true; }
    case 'w_axe_26': { W.rotation.x = Math.PI / 2; const st = lam(md, '#7a8494'), rn = glowM(md, '#7fc8ff'); mesh(md, CYL, lam(md, '#4a3428'), W, 0, .32, 0, .03, .9, .03);
      for (const y of [.15, .5]) mesh(md, CYL, dark, W, 0, y, 0, .036, .04, .036);
      mesh(md, CYL12, st, W, .13, .66, 0, .17, .025, .17, Math.PI / 2); mesh(md, BOX, rn, W, .2, .66, .015, .04, .2, .005); mesh(md, CONE, st, W, -.1, .66, 0, .035, .14, .035, 0, 0, Math.PI / 2); return true; }
    case 'w_mace_26': { W.rotation.x = Math.PI / 2; mesh(md, CYL, lam(md, '#4a3428'), W, 0, .25, 0, .03, .6, .03); mesh(md, CYL, gold, W, 0, .52, 0, .045, .08, .045); mesh(md, DOD, lam(md, '#5a5048'), W, 0, .64, 0, .1, .1, .1);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, e = i % 2 ? .6 : -.6; mesh(md, CONE, gold, W, Math.sin(a) * .1, .64 + Math.sin(e) * .06, Math.cos(a) * .1, .035, .12, .035, Math.cos(a) * 1.57, 0, -Math.sin(a) * 1.57); }
      mesh(md, CONE, gold, W, 0, .78, 0, .03, .12, .03); mesh(md, SPH0, glowM(md, '#ffd76a'), W, 0, .64, .1, .04, .04, .02); return true; }
    case 'w_spear_56': { W.rotation.x = Math.PI / 2; const sh = lam(md, '#3a4442'), tl = glowM(md, '#5ad6c8'); mesh(md, CYL, sh, W, 0, .3, 0, .03, 1.7, .03); mesh(md, SPH, lam(md, '#5a6a64'), W, 0, 1.1, 0, .06, .06, .06);
      mesh(md, CONE, tl, W, 0, 1.34, 0, .04, .3, .04); for (const s of [-1, 1]) { mesh(md, BOX, sh, W, s * .08, 1.16, 0, .14, .03, .03); mesh(md, CONE, tl, W, s * .14, 1.28, 0, .03, .22, .03); } return true; }
    case 'w_staff_26': staffModel(md, W, 'staff', '#6a6aff', '#22202c'); return true;
    case 'w_scepter_56': staffModel(md, W, 'scepter', '#7dff4a', '#6a5030'); return true;
    case 'w_bow_56': { const iv = lam(md, '#e8e0cc'), str = glowM(md, '#ffe08a'); const b = new THREE.Mesh(new THREE.TorusGeometry(.45, .028, 4, 16, Math.PI * .9), iv); md.geos.push(b.geometry); b.rotation.set(0, Math.PI / 2, Math.PI / 2 + .15); b.position.set(0, 0, .05); W.add(b);
      mesh(md, BOX, str, W, 0, .07, -.03, .008, .88, .008, .15); for (const s of [-1, 1]) mesh(md, CONE, gold, W, 0, s * .45, .12, .05, .18, .015, s > 0 ? -.6 : Math.PI + .6); mesh(md, BOX, gold, W, 0, 0, .08, .04, .1, .04); return true; }
    case 'w_crossbow_44': { W.rotation.x = Math.PI / 2; const ice = glowM(md, '#9fe8ff'); mesh(md, BOX, lam(md, '#3a4250'), W, 0, .25, 0, .07, .62, .09); mesh(md, BOX, lam(md, '#8a96a8'), W, 0, .05, 0, .06, .18, .1);
      for (const s of [-1, 1]) mesh(md, BOX, ice, W, s * .17, .52, 0, .32, .05, .05, 0, 0, s * .22); mesh(md, BOX, lam(md, '#e8f4ff'), W, 0, .45, .05, .62, .008, .008); mesh(md, CONE, ice, W, 0, .66, .05, .025, .1, .025); return true; }
  }
  return false;
}
/** Tipo da arma que o herói segura (a do equipamento ou a padrão da classe). */
function weaponType(look: Look, cls: string) { const wd = look.weapon ? ITEMS[look.weapon] : null; return wd?.wtype ?? (cls === 'mystic_archer' ? 'bow' : cls === 'arcane_wizard' || cls === 'shadow_summoner' ? 'staff' : 'sword'); }
/** Monta a arma dentro do grupo W (a lâmina cresce para +y antes do giro de cada tipo). */
/** 0.65: armas com forma própria por tipo e por faixa de nível. 0 ferro simples · 1 cavaleiro (guarda dourada, gema) · 2 elemental (lâmina ondulada, cristais, runas)
 *  · 3 demoníaca (serrilhada, espinhos, caveira) · 4 celestial (asas, anel de luz, fragmentos flutuando). Valem na mão, no chão e no ícone. */
const W_TIERS = [12, 26, 44, 56, 70, 90, 110, 120, 150, 180, 210, 240, 270, 300, 340];
function weaponTheme(lvl: number) { let i = -1; for (let k = 0; k < W_TIERS.length; k++) if (lvl >= W_TIERS[k]) i = k; return { i: Math.max(0, i), th: i < 2 ? 0 : i < 5 ? 1 : i < 8 ? 2 : i < 11 ? 3 : 4 }; }
function weaponV2(md: Mdl, W: THREE.Group, wt: string, lvl: number, col: string): boolean {
  const { i, th } = weaponTheme(lvl), k = 1 + i * .02, metal = lam(md, th === 3 ? '#3a3440' : th === 4 ? '#eef0f6' : th === 2 ? shade(col, 30) : '#c4ccd8'), bl = th >= 2 ? glowM(md, col) : lam(md, th === 1 ? shade(col, 10) : col);
  const leather = lam(md, th === 3 ? '#2a1418' : th === 4 ? '#f2e6c8' : '#4a2e1c'), gold = lam(md, th === 3 ? '#8a2a2a' : th === 4 ? '#ffd76a' : '#c9a44c'), gem = glowM(md, th === 3 ? '#ff3a4a' : th === 4 ? '#ffffff' : col), dark = lam(md, '#1a1418');
  const ring = (y: number, r: number, m: THREE.Material) => mesh(md, TOR, m, W, 0, y, 0, r, r, r * 1.4, Math.PI / 2);
  const grip = (y0: number, len: number, r = .03) => { mesh(md, CYL, leather, W, 0, y0 + len / 2, 0, r, len, r); for (let q = 1; q < 4; q++) ring(y0 + len * q / 4, r * 1.15, gold); mesh(md, th >= 2 ? OCT : SPH0, th >= 1 ? gem : metal, W, 0, y0 - .03, 0, r * 1.6, r * (th >= 2 ? 2.6 : 1.6), r * 1.6); };
  const guard = (y: number, w: number) => { if (th === 0) { mesh(md, BOX, metal, W, 0, y, 0, w, .045, .06); return; }
    mesh(md, BOX, gold, W, 0, y, 0, w * .55, .06, .07); mesh(md, SPH0, gem, W, 0, y, .03, .035, .035, .02);
    for (const sx of [-1, 1]) { if (th === 1) mesh(md, CONE, gold, W, sx * w * .38, y - .03, 0, .03, .14, .03, 0, 0, sx * 2.2);
      else if (th === 2) { mesh(md, OCT, gem, W, sx * w * .35, y + .02, 0, .04, .1, .03, 0, 0, sx * .6); mesh(md, OCT, metal, W, sx * w * .5, y - .02, 0, .025, .07, .02, 0, 0, sx * 1.2); }
      else if (th === 3) { for (let q = 0; q < 3; q++) mesh(md, CONE, dark, W, sx * (w * .3 + q * .06), y + .02 - q * .02, 0, .02, .14 - q * .02, .02, 0, 0, sx * (1.2 + q * .35)); mesh(md, SPH0, lam(md, '#d8d0b8'), W, 0, y - .06, .03, .05, .05, .04); }
      else for (let q = 0; q < 4; q++) mesh(md, CONE, q % 2 ? gold : metal, W, sx * (w * .25 + q * .05), y + .04 + q * .03, -.01, .03, .2 - q * .025, .012, 0, 0, sx * (1.0 + q * .22)); }
    if (th === 4) mesh(md, TOR, gem, W, 0, y + .02, 0, .1, .1, .1, Math.PI / 2); };
  const blade = (y0: number, L: number, w: number) => {
    if (th === 2) { const n = 4; for (let q = 0; q < n; q++) mesh(md, BOX, bl, W, (q % 2 ? 1 : -1) * w * .08, y0 + L * (q + .5) / n, 0, w * (1 - q * .12), L / n * 1.08, .025, 0, 0, (q % 2 ? -1 : 1) * .12); mesh(md, CONE, bl, W, 0, y0 + L + .06, 0, w * .3, .14, .0125); for (let q = 0; q < 3; q++) mesh(md, OCT, metal, W, 0, y0 + L * (q + 1) / 4, .016, .015, .03, .004); return; }
    mesh(md, BOX, th === 3 ? metal : bl, W, 0, y0 + L / 2, 0, w, L, .025); mesh(md, CONE, th === 3 ? metal : bl, W, 0, y0 + L + w * .55, 0, w * .5, w * 1.1, .0125);
    if (th === 1) mesh(md, BOX, lam(md, shade(col, -30)), W, 0, y0 + L * .45, .014, w * .25, L * .75, .004);
    if (th === 3) { mesh(md, BOX, bl, W, 0, y0 + L / 2, .014, w * .2, L * .9, .004); for (let q = 0; q < 6; q++) for (const sx of [-1, 1]) mesh(md, CONE, metal, W, sx * w * .55, y0 + L * (q + .5) / 6, 0, .018, .06, .01, 0, 0, sx * -2.1); }
    if (th === 4) { mesh(md, BOX, gem, W, 0, y0 + L / 2, .014, w * .3, L * .92, .004); for (const sx of [-1, 1]) for (let q = 0; q < 2; q++) mesh(md, OCT, bl, W, sx * w * 1.4, y0 + L * (.35 + q * .35), 0, .025, .07, .02); } };
  switch (wt) {
    case 'sword': case 'gsword': { const g = wt === 'gsword', L = (g ? 1.1 : .76) * k, w = (g ? .11 : .07) * (th === 0 ? 1 : 1.1); W.rotation.x = Math.PI / 2; grip(-.02, g ? .26 : .17); guard(g ? .26 : .17, g ? .36 : .26); blade(g ? .29 : .2, L, w); return true; }
    case 'axe': { W.rotation.x = Math.PI / 2; const H = .85 * k; grip(0, H * .55, .03); mesh(md, CYL, th === 4 ? metal : leather, W, 0, H * .78, 0, .032, H * .5, .032);
      const head = (sx: number, big: number) => { mesh(md, BOX, th === 3 ? metal : bl, W, sx * .1 * big, H * .9, 0, .16 * big, .14 * big, .03); mesh(md, OCT, th >= 2 ? bl : metal, W, sx * .2 * big, H * .9, 0, .06 * big, .2 * big, .022); for (const sy of [-1, 1]) mesh(md, OCT, th >= 2 ? bl : metal, W, sx * .2 * big, H * .9 + sy * .13 * big, 0, .035 * big, .07 * big, .02, 0, 0, sx * sy * -.6); };
      head(1, 1 + th * .08); if (th >= 1) head(-1, th === 1 ? .55 : 1 + th * .08); mesh(md, BOX, gold, W, 0, H * .9, 0, .07, .12, .06);
      if (th === 3) { mesh(md, CONE, dark, W, 0, H * 1.08, 0, .04, .2, .04); mesh(md, SPH0, lam(md, '#d8d0b8'), W, 0, H * .9, .04, .05, .05, .04); } if (th === 4) { mesh(md, TOR, gem, W, 0, H * .9, 0, .14, .14, .2, Math.PI / 2); for (const sx of [-1, 1]) mesh(md, CONE, metal, W, sx * .1, H * 1.02, 0, .03, .2, .012, 0, 0, sx * .5); }
      if (th === 2) mesh(md, OCT, gem, W, 0, H * 1.05, 0, .04, .12, .04); return true; }
    case 'mace': { W.rotation.x = Math.PI / 2; const H = .62 * k; grip(0, H * .5, .03); mesh(md, CYL, metal, W, 0, H * .75, 0, .03, H * .5, .03); const hm = th >= 2 ? bl : metal;
      mesh(md, th === 2 ? OCT : th === 4 ? SPH0 : DOD, hm, W, 0, H, 0, .12, .13, .12); const n = 4 + th * 2;
      for (let q = 0; q < n; q++) { const a = q / n * Math.PI * 2; if (th <= 1) mesh(md, BOX, metal, W, Math.cos(a) * .12, H, Math.sin(a) * .12, .05, .16, .02, 0, -a, 0); else mesh(md, CONE, th === 4 ? gold : metal, W, Math.cos(a) * .13, H + (q % 2 ? .04 : -.04), Math.sin(a) * .13, .025, .1, .025, Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57); }
      mesh(md, CONE, metal, W, 0, H + .17, 0, .03, .1, .03); if (th === 4) mesh(md, TOR, gem, W, 0, H, 0, .2, .2, .2); return true; }
    case 'spear': { W.rotation.x = Math.PI / 2; const H = 1.6 * k; mesh(md, CYL, th === 4 ? metal : leather, W, 0, H / 2 - .3, 0, .026, H, .026); for (let q = 0; q < 3; q++) ring(-.1 + q * .08, .03, gold);
      const top = H - .3; mesh(md, CONE, th === 3 ? metal : bl, W, 0, top + .18, 0, .06 + th * .008, .34 + th * .04, .02); mesh(md, BOX, gold, W, 0, top, 0, .1, .04, .05);
      if (th >= 1) for (const sx of [-1, 1]) mesh(md, CONE, th === 3 ? dark : bl, W, sx * .07, top + .04, 0, .025, .14 + th * .02, .012, 0, 0, sx * (th === 4 ? -.8 : -1.1));
      if (th === 2) mesh(md, OCT, gem, W, 0, top - .05, 0, .035, .08, .035); if (th === 3) for (let q = 0; q < 4; q++) mesh(md, CONE, dark, W, 0, top - .08 - q * .06, 0, .03, .08, .03, Math.PI);
      if (th === 4) { mesh(md, TOR, gem, W, 0, top + .1, 0, .12, .12, .12, Math.PI / 2); for (const sx of [-1, 1]) for (let q = 0; q < 3; q++) mesh(md, CONE, q % 2 ? gold : metal, W, sx * (.08 + q * .04), top - .02 + q * .03, 0, .025, .16 - q * .03, .01, 0, 0, sx * (1 + q * .25)); }
      if (th <= 1) for (let q = 0; q < 3; q++) mesh(md, CONE, lam(md, '#b8302a'), W, (q - 1) * .02, top - .1, 0, .015, .12, .015, Math.PI); return true; }
    case 'staff': case 'scepter': { const st = wt === 'staff', L = (st ? 1.55 : .85) * k, top = L - .28; mesh(md, CYL, th === 3 ? dark : th === 4 ? lam(md, '#f2ead8') : leather, W, 0, L / 2 - .3, 0, st ? .032 : .028, L, st ? .032 : .028); for (let q = 0; q < (st ? 4 : 2); q++) ring(-.05 + q * .25, .035, gold); const HG = new THREE.Group(); HG.position.y = top; HG.scale.setScalar(st ? 1.8 : 1.6); W.add(HG);
      if (th === 0) { mesh(md, DOD, leather, HG, 0, .04, 0, .08, .09, .08); mesh(md, SPH0, gem, HG, 0, .08, .05, .035, .035, .035); }
      else if (th === 1) { for (let q = 0; q < 4; q++) { const a = q / 4 * Math.PI * 2; mesh(md, CONE, gold, HG, Math.sin(a) * .06, .02, Math.cos(a) * .06, .02, .22, .02, Math.cos(a) * .45, 0, -Math.sin(a) * .45); } mesh(md, SPH, gem, HG, 0, .1, 0, .08, .08, .08); }
      else if (th === 2) { mesh(md, OCT, gem, HG, 0, .14, 0, .07, .2, .07); for (let q = 0; q < 5; q++) { const a = q / 5 * Math.PI * 2; mesh(md, OCT, q % 2 ? metal : bl, HG, Math.sin(a) * .08, .04, Math.cos(a) * .08, .03, .12, .03, Math.cos(a) * .5, 0, -Math.sin(a) * .5); } }
      else if (th === 3) { mesh(md, SPH0, lam(md, '#d8d0b8'), HG, 0, .06, 0, .09, .09, .09); for (const sx of [-1, 1]) { mesh(md, CONE, dark, HG, sx * .08, .16, 0, .03, .2, .03, 0, 0, sx * -.6); mesh(md, SPH0, gem, HG, sx * .035, .07, .08, .02, .02, .01); } mesh(md, OCT, gem, HG, 0, .26, 0, .04, .09, .04); }
      else { mesh(md, SPH, gem, HG, 0, .14, 0, .07, .07, .07); mesh(md, TOR, gold, HG, 0, .14, 0, .14, .14, .14, Math.PI / 2); mesh(md, TOR, bl, HG, 0, .14, 0, .18, .18, .1, .6, 0, .5); for (const sx of [-1, 1]) for (let q = 0; q < 3; q++) mesh(md, CONE, q % 2 ? gold : metal, HG, sx * (.08 + q * .05), .06 + q * .04, 0, .03, .22 - q * .03, .012, 0, 0, sx * (1 + q * .22)); }
      if (!st) mesh(md, TOR, gold, HG, 0, -.06, 0, .07, .07, .1, Math.PI / 2); return true; }
    case 'bow': { const R = .45 * (1 + th * .04), A = Math.PI * .9, B = new THREE.Group(); B.rotation.set(0, Math.PI / 2, Math.PI / 2 + .15); B.position.set(0, 0, .05); W.add(B);
      const bw = new THREE.Mesh(new THREE.TorusGeometry(R, .025 + th * .004, 5, 16, A), th >= 2 ? bl : leather); md.geos.push(bw.geometry); B.add(bw);
      const at = (t: number, r = R) => [Math.cos(t) * r, Math.sin(t) * r], [ax, ay] = at(0), [bx, by] = at(A), sl = Math.hypot(bx - ax, by - ay);
      mesh(md, BOX, gem, B, (ax + bx) / 2, (ay + by) / 2, 0, sl, .006, .006, 0, 0, Math.atan2(by - ay, bx - ax));
      const [gx, gy] = at(A / 2); mesh(md, CYL, leather, B, gx, gy, 0, .036, .16, .036, 0, 0, A / 2); if (th >= 1) mesh(md, SPH0, gem, B, gx * 1.08, gy * 1.08, 0, .03, .03, .03);
      for (const t of [0, A]) { const [x, y] = at(t), tang = t + Math.PI / 2, out = t === 0 ? -1 : 1;
        if (th >= 1) mesh(md, CONE, th === 3 ? dark : gold, B, x, y, 0, .025, .12 + th * .03, .025, 0, 0, tang + (t === 0 ? Math.PI : 0) + out * .3);
        if (th === 3) { const [x2, y2] = at(t + (t ? -.5 : .5), R * 1.08); mesh(md, CONE, dark, B, x2, y2, 0, .02, .12, .02, 0, 0, t + (t ? .3 : -.3)); }
        if (th === 4) for (let q = 0; q < 3; q++) { const [x2, y2] = at(t + (t ? -.25 - q * .12 : .25 + q * .12), R * 1.06); mesh(md, CONE, q % 2 ? gold : metal, B, x2, y2, 0, .025, .2 - q * .03, .01, 0, 0, t + (t ? -1.2 : 1.2) - Math.PI / 2 + (t ? 0 : Math.PI)); } }
      if (th === 4) mesh(md, TOR, gem, B, gx * 1.12, gy * 1.12, 0, .07, .07, .07); return true; }
    case 'crossbow': { W.rotation.x = Math.PI / 2; mesh(md, BOX, leather, W, 0, .25, 0, .06, .6, .08); mesh(md, BOX, metal, W, 0, .5, .02, .02, .5, .02); const wl = .32 + th * .03;
      for (const sx of [-1, 1]) { mesh(md, BOX, th >= 2 ? bl : metal, W, sx * wl / 2, .52, 0, wl, .035, .04, 0, 0, sx * -.18); if (th >= 1) mesh(md, CONE, th === 3 ? dark : gold, W, sx * wl, .48, 0, .025, .1, .025, 0, 0, sx * 2.3); if (th === 4) mesh(md, CONE, metal, W, sx * wl * .7, .58, 0, .03, .2, .012, 0, 0, sx * -1.2); }
      mesh(md, BOX, gem, W, 0, .46, .03, wl * 2, .005, .005); if (th >= 2) mesh(md, OCT, gem, W, 0, .62, 0, .03, .07, .03); if (th === 3) mesh(md, SPH0, lam(md, '#d8d0b8'), W, 0, .55, .05, .04, .04, .03); return true; }
  }
  return false;
}
function heroWeapon(md: Mdl, look: Look, cls: string, W: THREE.Group) {
  const robe = cls === 'arcane_wizard' || cls === 'shadow_summoner' || !!look.robe;
  const wk = look.weapon, wd = wk ? ITEMS[wk] : null, wt = wd?.wtype ?? (cls === 'mystic_archer' ? 'bow' : robe ? 'staff' : 'sword');
  const bladeC = wd?.blade ?? '#cfd8e3', glowW = (wd?.lvl ?? 0) >= 26 || wt === 'staff' || wt === 'scepter';
  const bm = glowW ? lam(md, bladeC, true) : lam(md, bladeC), dark = lam(md, '#3a2a1e'), gold = lam(md, '#c9a44c');
  if (wk && artWeapon(md, W, wk)) { /* arma com modelo próprio, feito a partir da arte */ }
  else if (weaponV2(md, W, wt, wd?.lvl ?? 1, bladeC)) { /* 0.65: forma própria por tipo e nível */ }
  else if (wt === 'staff' || wt === 'scepter') staffModel(md, W, wt, bladeC, wt === 'staff' ? '#2a2430' : '#6a5030');
  else if (wt === 'sword' || wt === 'gsword') { const L = wt === 'gsword' ? 1.15 : .78, Wd = wt === 'gsword' ? .1 : .065; W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .06, 0, .045, .2, .045); mesh(md, BOX, gold, W, 0, .17, 0, .24, .045, .07); mesh(md, BOX, bm, W, 0, .2 + L / 2, 0, Wd, L, .025); }
  else if (wt === 'axe') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .3, 0, .05, .85, .05); mesh(md, BOX, bm, W, .12, .62, 0, .22, .26, .04); }
  else if (wt === 'mace') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .25, 0, .05, .6, .05); mesh(md, SPH0, bm, W, 0, .6, 0, .13, .13, .13); }
  else if (wt === 'spear') { W.rotation.x = Math.PI / 2; mesh(md, CYL, dark, W, 0, .3, 0, .03, 1.7, .03); mesh(md, CONE, bm, W, 0, 1.25, 0, .07, .3, .07); }
  else if (wt === 'bow') { const b = new THREE.Mesh(new THREE.TorusGeometry(.45, .025, 4, 14, Math.PI * .9), bm); md.geos.push(b.geometry); b.rotation.set(0, Math.PI / 2, Math.PI / 2 + .15); b.position.set(0, 0, .05); W.add(b); }
  else if (wt === 'crossbow') { W.rotation.x = Math.PI / 2; mesh(md, BOX, dark, W, 0, .25, 0, .06, .6, .08); mesh(md, BOX, bm, W, 0, .5, 0, .6, .04, .04); }
}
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
  } else if (!HOODED.has(cls)) {
    const hc = lam(md, look.hc); mesh(md, BOX, hc, head, 0, .32, -.02, .3, .1, .31); mesh(md, BOX, hc, head, 0, .2, -.14, .3, .26, .06);
    if (look.hs === 1) for (let i = 0; i < 5; i++) mesh(md, CONE, hc, head, -.12 + i * .06, .4, -.04 + (i % 2) * .06, .05, .16, .05, -.3, 0, (i - 2) * .25);
    if (look.hs === 2) mesh(md, BOX, hc, head, 0, .04, -.14, .3, .5, .07);
  }
  classLook(md, cls, look, torso, head, armorC, pantsC, !!aSet, bulk);
  // arma
  { const wt0 = weaponType(look, cls), W = new THREE.Group(); W.position.set(0, -.55, 0); md.arms[wt0 === 'bow' ? 0 : 1].add(W); heroWeapon(md, look, cls, W); }
  md.h = 1.85; md.shadow.scale.set(1.1, 1, .8); return md;
}
function wingShape(bat: boolean, smooth = false) {
  const s = new THREE.Shape(); const p = bat ? [[0, 0], [.25, .45], [.65, .82], [1.15, .98], [1.05, .62], [.9, .52], [.82, .3], [.66, .22], [.56, .02], [.38, -.06], [.24, -.28]] : [[0, 0], [.3, .55], [.75, .95], [1.3, 1.1], [1.22, .75], [1.08, .5], [.94, .26], [.76, .04], [.55, -.18], [.32, -.32], [.12, -.18]];
  s.moveTo(0, 0);
  if (!smooth) { for (const [x, y] of p) s.lineTo(x, y); s.lineTo(0, 0); return s; }
  // borda de cima em curva até a ponta; embaixo, cada pena (ou cada dedo da asa de morcego) com uma curva para dentro
  s.splineThru([new THREE.Vector2(p[1][0], p[1][1]), new THREE.Vector2(p[2][0], p[2][1]), new THREE.Vector2(p[3][0], p[3][1])]);
  const tips = [...p.slice(4), [0, 0]]; let [px, py] = p[3];
  for (const [x, y] of tips) { const mx = (px + x) / 2, my = (py + y) / 2, k = bat ? .3 : .16; s.quadraticCurveTo(mx * (1 - k) + .3 * k, my * (1 - k) + .25 * k, x, y); px = x; py = y; }
  return s;
}
/** Pena: folha alongada com a ponta fina (comprimento 1 no eixo Y), usada em todas as asas de pena. */
const FEATHER = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.16, .32, .05, 1); sh.quadraticCurveTo(-.08, .55, -.05, .1); sh.lineTo(0, 0); return new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .008, bevelSegments: 1, curveSegments: 5 }); })(); sharedGeo.add(FEATHER);
/** Asa de morcego com braço, dedos e membrana; asa de pena com braço e fileiras de penas (rêmiges, secundárias e coberteiras). */
function smoothWing(md: Mdl, p: THREE.Group, s: number, k: number, bat: boolean, tint: string, glow: THREE.Material, tier: number) {
  const bone = lam(md, bat ? shade(tint, -60) : shade(tint, -25)), seg = (x0: number, y0: number, x1: number, y1: number, w: number, mt: THREE.Material, z = 0) => { const len = Math.hypot(x1 - x0, y1 - y0); mesh(md, CYL, mt, p, s * (x0 + x1) / 2 * k, (y0 + y1) / 2 * k, z, w * k, len * k, w * k, 0, 0, s * (Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2)); };
  if (bat) {
    const geo = new THREE.ExtrudeGeometry(wingShape(true, true), { depth: .01, bevelEnabled: false, curveSegments: 6 }); md.geos.push(geo);
    const mem = new THREE.Mesh(geo, glow); mem.scale.set(s * k, k, k); mem.position.z = -.005; mem.castShadow = true; p.add(mem);
    const el: [number, number] = [.3, .5], wr: [number, number] = [.62, .8];
    seg(0, 0, el[0], el[1], .05, bone); seg(el[0], el[1], wr[0], wr[1], .045, bone);
    for (const [tx, ty] of [[1.15, .98], [1.05, .62], [.82, .3], [.56, .02]]) { seg(wr[0], wr[1], (wr[0] + tx) / 2 + .03, (wr[1] + ty) / 2 + .04, .03, bone); seg((wr[0] + tx) / 2 + .03, (wr[1] + ty) / 2 + .04, tx, ty, .022, bone); }
    for (const [x, y] of [el, wr]) mesh(md, SPH, bone, p, s * x * k, y * k, 0, .05 * k, .05 * k, .05 * k);
    mesh(md, CONE, lam(md, '#e8e0d0'), p, s * (wr[0] - .02) * k, (wr[1] + .1) * k, 0, .03 * k, .14 * k, .03 * k, 0, 0, s * .5);
    return;
  }
  // braço da asa: ombro, cotovelo, pulso
  const sh: [number, number] = [0, 0], el: [number, number] = [.42, .42], wr: [number, number] = [.86, .6];
  seg(sh[0], sh[1], el[0], el[1], .06, bone, -.004); seg(el[0], el[1], wr[0], wr[1], .05, bone, -.004);
  const light = lam(md, shade(tint, 26)), mid = lam(md, tint), dark = lam(md, shade(tint, -18));
  let fi = 0; const F = (x: number, y: number, ang: number, len: number, w: number, mt: THREE.Material, z: number) => mesh(md, FEATHER, mt, p, s * x * k, y * k, z, s * w * k, len * k, k, Math.sin(fi++ * 1.7) * .12, s * (.18 + Math.sin(fi * .9) * .08), s * (ang - Math.PI / 2)); // leve torção em cada pena dá volume
  const np = 7 + Math.min(3, tier); // rêmiges primárias saem do pulso em leque
  for (let i = 0; i < np; i++) { const t = i / (np - 1), ang = .55 - t * 1.25; F(wr[0] - t * .06, wr[1] - t * .05, ang, .62 + (1 - Math.abs(t - .25)) * .28, 1.5, i % 2 ? glow : mid, -.01 - i * .002); }
  for (let i = 0; i < 6; i++) { const t = i / 5, x = wr[0] + (el[0] - wr[0]) * t, y = wr[1] + (el[1] - wr[1]) * t; F(x, y, -.75 - t * .45, .62 - t * .08, 1.7, i % 2 ? mid : glow, -.004); } // secundárias
  for (let i = 0; i < 4; i++) { const t = i / 3, x = el[0] * (1 - t), y = el[1] * (1 - t); F(x, y, -1.3 - t * .2, .5 - t * .1, 1.7, dark, -.002); } // terciárias
  for (let i = 0; i < 9; i++) { const t = i / 8, x = wr[0] * (1 - t) + .02, y = wr[1] * (1 - t) + .02; F(x, y, -.6 - t * .7, .32, 1.8, light, .012); } // coberteiras
  for (let i = 0; i < 6; i++) { const t = i / 5, x = (wr[0] + .04) * (1 - t * .9), y = (wr[1] + .05) * (1 - t * .9); F(x, y, -.4 - t * .8, .2, 1.8, light, .02); }
}
/** Junta as penas e ossos de uma asa num desenho só, com cor por vértice e luz própria: a asa fica igual em qualquer mapa
 *  (antes as penas dependiam da luz e da névoa de cada lugar e ficavam escuras ou listradas fora de Valoria). */
function mergeWing(md: Mdl, p: THREE.Group, tint: string, glowCol: string, tier: number) {
  const parts: THREE.BufferGeometry[] = [], old: THREE.Mesh[] = [], cols: THREE.Color[] = []; let maxR = .01;
  for (const o of p.children) { const me = o as THREE.Mesh; if (!me.isMesh) continue; const g = me.geometry.index ? me.geometry.toNonIndexed() : me.geometry.clone(); if (g.attributes.uv) g.deleteAttribute('uv'); me.updateMatrix(); g.applyMatrix4(me.matrix);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) maxR = Math.max(maxR, Math.hypot(P.getX(i), P.getY(i)));
    cols.push(((me.material as THREE.MeshLambertMaterial).color ?? new THREE.Color('#ffffff')).clone()); if (!g.attributes.normal) g.computeVertexNormals(); parts.push(g); old.push(me); }
  const tip = new THREE.Color(glowCol).lerp(new THREE.Color('#ffffff'), .45), grad = parts.length < 24 ? .12 : .75; // asa de morcego quase sem degradê
  parts.forEach((g, pi) => { const c = cols[pi], P = g.attributes.position, n = P.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const d = Math.hypot(P.getX(i), P.getY(i)) / maxR, t = Math.pow(Math.max(0, d - .4) / .6, 1.3) * grad; a[i * 3] = c.r + (tip.r - c.r) * t; a[i * 3 + 1] = c.g + (tip.g - c.g) * t; a[i * 3 + 2] = c.b + (tip.b - c.b) * t; } // pontas mais claras, puxando para a cor do brilho
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); });
  if (parts.length < 2) { parts.forEach(g => g.dispose()); return; }
  const merged = mergeGeometries(parts); parts.forEach(g => g.dispose()); if (!merged) return;
  for (const me of old) me.removeFromParent(); md.geos.push(merged);
  const mt = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(tint).lerp(new THREE.Color(glowCol), .25), emissiveIntensity: .42 + tier * .05 }); (mt as any).userData.glow = 1; md.mats.push(mt);
  const w = new THREE.Mesh(merged, mt); w.castShadow = true; p.add(w);
}
// ---------- asas com formato próprio por classe e nível (0.58.1) ----------
/** Membrana entre pontos (x, y) com recortes curvos entre as pontas. */
function membrane(md: Mdl, p: THREE.Group, s: number, k: number, pts: number[][], scal: number, mt: THREE.Material, z = -.005, jag = false) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { const [x, y] = pts[i], [px, py] = pts[i - 1]; if (i <= 2) { sh.lineTo(x, y); continue; }
    const mx = (px + x) / 2, my = (py + y) / 2; if (jag) { sh.lineTo(mx * (1 - scal) + .3 * scal + .03, my * (1 - scal) + .3 * scal - .05); sh.lineTo(mx * (1 - scal * .6) + .3 * scal * .6, my * (1 - scal * .6) + .3 * scal * .6); sh.lineTo(x, y); } else sh.quadraticCurveTo(mx * (1 - scal) + .3 * scal, my * (1 - scal) + .3 * scal, x, y); }
  sh.lineTo(pts[0][0], pts[0][1]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .01, bevelEnabled: false, curveSegments: 6 }); md.geos.push(geo); const m = new THREE.Mesh(geo, mt); m.scale.set(s * k, k, k); m.position.z = z; m.castShadow = true; p.add(m);
}
function wingSeg(md: Mdl, p: THREE.Group, s: number, k: number) { return (x0: number, y0: number, x1: number, y1: number, w: number, mt: THREE.Material, z = 0) => { const len = Math.hypot(x1 - x0, y1 - y0); mesh(md, CYL, mt, p, s * (x0 + x1) / 2 * k, (y0 + y1) / 2 * k, z, w * k, len * k, w * k, 0, 0, s * (Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2)); }; }
const spike = (md: Mdl, p: THREE.Group, s: number, k: number, x: number, y: number, ang: number, len: number, w: number, mt: THREE.Material, z = 0) => mesh(md, CONE, mt, p, s * x * k, y * k, z, w * k, len * k, w * k, 0, 0, s * (ang - Math.PI / 2));
/** Asa de dragão (Spell Knight): braço grosso com escamas, garra no pulso, 4 dedos longos com garras e membrana recortada; nos níveis altos, veias de energia. */
function dragonWing(md: Mdl, p: THREE.Group, s: number, k: number, tint: string, glowC: string, mem: THREE.Material, tier: number) {
  const seg = wingSeg(md, p, s, k), arm = lam(md, shade(tint, -35)), scl = lam(md, shade(tint, -10)), claw = lam(md, '#efe3c8'), vein = lam(md, glowC);
  const el = [.36, .52], wr = [.72, .78], tips = [[1.38, .86], [1.3, .42], [1.08, .06], [.78, -.16]];
  membrane(md, p, s, k, [[0, -.08], [el[0], el[1]], [wr[0], wr[1]], ...tips, [.4, -.2]], .34, mem);
  seg(0, 0, el[0], el[1], .085, arm); seg(el[0], el[1], wr[0], wr[1], .07, arm); for (const [x, y] of [el, wr]) mesh(md, SPH, arm, p, s * x * k, y * k, 0, .08 * k, .08 * k, .08 * k);
  for (let i = 0; i < 6; i++) { const t = i / 5, x = el[0] * t + (wr[0] - el[0]) * Math.max(0, t - .5) * 0, y = el[1] * t; spike(md, p, s, k, x * 1.9 > wr[0] ? wr[0] : x * 1.9, Math.min(wr[1], y * 1.5) + .05, 1.9, .12, .03, scl); }
  tips.forEach(([tx, ty], i) => { const mx = (wr[0] + tx) / 2 + .04, my = (wr[1] + ty) / 2 + .05; seg(wr[0], wr[1], mx, my, .045 - i * .004, arm); seg(mx, my, tx, ty, .034 - i * .003, arm); mesh(md, SPH, arm, p, s * mx * k, my * k, 0, .045 * k, .045 * k, .045 * k); spike(md, p, s, k, tx + (tx - mx) * .12, ty + (ty - my) * .12, Math.atan2(ty - my, tx - mx), .14, .028, claw);
    if (tier >= 2) { seg(wr[0], wr[1], tx, ty, .012, vein, .012); } });
  spike(md, p, s, k, wr[0] + .02, wr[1] + .14, 1.4, .22, .04, claw); spike(md, p, s, k, el[0] - .02, el[1] + .1, 1.9, .16, .035, claw);
  if (tier >= 3) for (let i = 0; i < 3; i++) mesh(md, OCT, vein, p, s * (wr[0] + .25 + i * .18) * k, (wr[1] - .1 - i * .18) * k, .015, .05 * k, .08 * k, .02 * k);
}
/** Asa do Abismo (Shadow Summoner): ossos de esqueleto com dedos compridos e tiras de membrana rasgada; nos níveis altos, fogo-fátuo nas pontas. */
function boneWing(md: Mdl, p: THREE.Group, s: number, k: number, tint: string, glowC: string, mem: THREE.Material, tier: number) {
  const seg = wingSeg(md, p, s, k), bn = lam(md, '#e4dcc4'), dk = lam(md, '#9a927c'), wisp = lam(md, glowC);
  const el = [.34, .5], wr = [.68, .76], tips = [[1.3, .98], [1.32, .58], [1.18, .2], [.96, -.08], [.66, -.22]];
  seg(0, 0, el[0], el[1], .055, bn); seg(el[0], el[1], wr[0], wr[1], .048, bn); seg(.02, -.02, el[0] + .02, el[1] - .03, .025, dk, -.01); seg(el[0] + .02, el[1] - .03, wr[0], wr[1] - .04, .022, dk, -.01);
  for (const [x, y] of [[0, 0], el, wr]) mesh(md, SPH, bn, p, s * x * k, y * k, 0, .07 * k, .07 * k, .07 * k);
  tips.forEach(([tx, ty], i) => { const pts = [[wr[0], wr[1]], [wr[0] + (tx - wr[0]) * .35, wr[1] + (ty - wr[1]) * .35 + .03], [wr[0] + (tx - wr[0]) * .7, wr[1] + (ty - wr[1]) * .7 + .02], [tx, ty]];
    for (let j = 0; j < 3; j++) { seg(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], .03 - j * .006, bn); mesh(md, SPH, bn, p, s * pts[j + 1][0] * k, pts[j + 1][1] * k, 0, (.04 - j * .007) * k, (.04 - j * .007) * k, (.04 - j * .007) * k); }
    spike(md, p, s, k, tx + .03, ty, Math.atan2(ty - wr[1], tx - wr[0]), .1, .022, bn);
    if (tier >= 3) mesh(md, SPH, wisp, p, s * (tx + .04) * k, (ty + .02) * k, .02, .05 * k, .07 * k, .05 * k);
    if (i < tips.length - 1) { const [nx, ny] = tips[i + 1]; membrane(md, p, s, k, [[wr[0], wr[1]], [tx * .96, ty * .96], [tx * .92, ty * .92], [(tx + nx) / 2 * .8 + wr[0] * .2, (ty + ny) / 2 * .8 + wr[1] * .2], [nx * .92, ny * .92]], .2, mem, -.006, true); } });
  for (let i = 0; i < 4; i++) mesh(md, SPH, dk, p, s * (.1 + i * .07) * k, (.14 + i * .1) * k, .02, .02 * k, .02 * k, .02 * k);
  membrane(md, p, s, k, [[0, -.04], [el[0], el[1]], [wr[0], wr[1]], [.66, -.22], [.36, -.26]], .3, mem, -.007, true);
}
/** Asa de falcão (Mystic Archer): mais larga e curta, penas listradas e "dedos" separados na ponta; nos níveis altos, penas de folha brilhando. */
function hawkWing(md: Mdl, p: THREE.Group, s: number, k: number, tint: string, glowC: string, tier: number) {
  const seg = wingSeg(md, p, s, k), brown = lam(md, '#7a5a34'), cream = lam(md, '#e8d8b0'), dark = lam(md, '#3a2a18'), mid = lam(md, tint), leaf = lam(md, glowC);
  const el = [.36, .36], wr = [.74, .5]; seg(0, 0, el[0], el[1], .06, brown, -.004); seg(el[0], el[1], wr[0], wr[1], .05, brown, -.004);
  let fi = 0; const F = (x: number, y: number, ang: number, len: number, w: number, mt: THREE.Material, z: number, tw = .1) => mesh(md, FEATHER, mt, p, s * x * k, y * k, z, s * w * k, len * k, k, Math.sin(fi++ * 2.1) * tw, s * .22, s * (ang - Math.PI / 2));
  for (let i = 0; i < 5; i++) { const t = i / 4, ang = .45 - t * .85; F(wr[0] - t * .05, wr[1] - t * .04, ang, .7 - Math.abs(t - .3) * .2, 1.25, i % 2 ? dark : brown, -.01 - i * .002, .25); F(wr[0] - t * .05, wr[1] - t * .04, ang, .32, 1.35, cream, -.005 - i * .002, .25); }
  for (let i = 0; i < 7; i++) { const t = i / 6, x = wr[0] + (el[0] - wr[0]) * t * 1.6, y = wr[1] + (el[1] - wr[1]) * t * 1.6; F(Math.max(0, x), Math.max(0, y), -.55 - t * .7, .6 - t * .12, 1.9, i % 2 ? mid : brown, -.004); F(Math.max(0, x), Math.max(0, y), -.55 - t * .7, .3, 2, i % 2 ? cream : dark, .002); }
  for (let i = 0; i < 8; i++) { const t = i / 7; F(wr[0] * (1 - t) + .02, wr[1] * (1 - t) + .02, -.5 - t * .6, .24, 1.9, i % 2 ? cream : mid, .012); }
  if (tier >= 2) for (let i = 0; i < 4; i++) { const t = i / 3; F(wr[0] - t * .05, wr[1] + .02, .6 - t * .5, .82, 1.1, leaf, -.016); }
  if (tier >= 4) for (let i = 0; i < 3; i++) mesh(md, OCT, leaf, p, s * (wr[0] + .3 + i * .1) * k, (wr[1] + .25 - i * .25) * k, .02, .035 * k, .06 * k, .02 * k);
}
/** Enfeites por nível nas asas que já existiam: morcego vira asa de demônio com espinhos e borda em brasa; anjo ganha cristais. */
function wingExtras(md: Mdl, p: THREE.Group, s: number, k: number, style: string, glowC: string, tier: number) {
  const g = lam(md, glowC), cl = lam(md, '#efe3c8');
  if (style === 'bat') { if (tier >= 1) for (const [x, y] of [[.3, .5], [.62, .8]]) spike(md, p, s, k, x, y + .06, 1.7, .16, .035, cl);
    if (tier >= 2) for (const [x, y] of [[1.15, .98], [1.05, .62], [.82, .3], [.56, .02]]) spike(md, p, s, k, x + .03, y + .02, Math.atan2(y - .8, x - .62), .14, .03, cl);
    if (tier >= 3) { const seg = wingSeg(md, p, s, k); const pts = [[1.15, .98], [1.05, .62], [.9, .52], [.82, .3], [.66, .22], [.56, .02], [.38, -.06], [.24, -.28]]; for (let i = 0; i + 1 < pts.length; i++) seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], .016, g, .01); } }
  if (style === 'angel' && tier >= 2) for (let i = 0; i < 3 + tier; i++) { const t = i / (2 + tier); mesh(md, OCT, g, p, s * (.95 + t * .3) * k, (.95 - t * .9) * k, .02, .04 * k, (.1 + (tier > 3 ? .04 : 0)) * k, .02 * k, 0, 0, s * (.6 - t * 1.4)); }
}
function addWings(md: Mdl, key: string) {
  const d = ITEMS[key]; if (!d) return; const tier = d.wtier ?? 0, bat = d.cls === 'dark_warrior' || d.cls === 'shadow_summoner', k = .75 + tier * .17;
  const sm = roundOn, geo = sm ? null : new THREE.ShapeGeometry(wingShape(bat)); if (geo) md.geos.push(geo);
  const m = new THREE.MeshLambertMaterial({ color: d.tint ?? '#ffffff', side: THREE.DoubleSide, flatShading: !sm, emissive: new THREE.Color(d.blade ?? '#ffffff'), emissiveIntensity: .12 + tier * .1 }); (m as any).userData.glow = 1; md.mats.push(m);
  const root = new THREE.Group(); root.position.set(0, 1.42, -.2); md.body.add(root);
  const style = d.cls ? WING_THEME[d.cls]?.style ?? 'angel' : 'angel', tint = d.tint ?? '#ffffff', gc = d.blade ?? tint;
  for (const pair of tier >= 4 && sm ? [0, 1] : [0]) for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.userData.s = s; if (pair) { p.position.set(0, -.42, .04); p.scale.setScalar(.62); p.rotation.z = s * .5; } root.add(p);
    if (sm) { if (style === 'dragon') dragonWing(md, p, s, k, tint, gc, m, tier); else if (style === 'bone') boneWing(md, p, s, k, tint, gc, m, tier); else if (style === 'hawk') hawkWing(md, p, s, k, tint, gc, tier); else smoothWing(md, p, s, k, bat, tint, m, tier);
      wingExtras(md, p, s, k, style, gc, tier); mergeWing(md, p, tint, gc, tier); }
    else { const w = new THREE.Mesh(geo!, m); w.scale.set(s * k, k, k); w.castShadow = true; p.add(w); }
    if (tier >= 2 && !pair && (!sm || style === 'bat')) { const ag = sm ? new THREE.ShapeGeometry(wingShape(bat, true)) : geo!; if (sm) md.geos.push(ag); const a = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: d.blade, transparent: true, opacity: sm ? .14 + tier * .03 : .28, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); md.mats.push(a.material as any); a.scale.set(s * k * 1.1, k * 1.1, k); a.position.z = -.03; p.add(a); }
    md.wings.push(p);
  }
}
/** Enfeites temáticos no peitoral caído e no ícone (0.60): os mesmos temas das ombreiras do boneco. */
function dropArmorTheme(md: Mdl, G: THREE.Group, sk: string, mt: THREE.Material, tr: THREE.Material, gm: THREE.Material) {
  const st = HELM_STYLE[sk], wh = shiny(md, '#f2ead6', .08), dk = shiny(md, shade(SETS[sk].color, -35), .03);
  if (st === 'nemes' || st === 'turban' || st === 'wrap') { for (let i = 0; i < 3; i++) mesh(md, TOR, i % 2 ? tr : mt, G, 0, .26, .02, .2 + i * .045, .2 + i * .045, .5, Math.PI / 2 - .55); }
  else if (st === 'beast') { for (let i = 0; i < 12; i++) { const a = (i - 5.5) * .26; mesh(md, RCONE, i % 2 ? wh : tr, G, Math.sin(a) * .26, .26 + Math.cos(a) * .02, Math.cos(a) * .1, .05, .14, .035, Math.PI - .4, 0, a); } }
  else if (st === 'horns' || st === 'reptile') { for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(md, RCONE, st === 'horns' ? dk : tr, G, sx * .3, .32, (i - 1) * .07, .035, .18 - Math.abs(i - 1) * .04, .035, (i - 1) * .4, 0, -sx * .5); }
  else if (st === 'bird' || st === 'celest') { for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) mesh(md, RCONE, i % 2 ? tr : shiny(md, '#ffffff', .2), G, sx * .36, .22 - i * .02, -.05 + i * .04, .04, .24, .015, .2, 0, -sx * (1.2 + i * .15)); }
  else if (st === 'spirit') { mesh(md, RSPH, wh, G, 0, .06, .15, .09, .08, .05); for (const t of [-1, 1]) mesh(md, RSPH0, gm, G, t * .032, .07, .19, .018, .018, .01); }
  else if (st === 'antler') for (const sx of [-1, 1]) mesh(md, RCONE, tr, G, sx * .3, .36, 0, .03, .16, .03, 0, 0, -sx * .4);
}
/** Item caído em 3D (gira devagar no chão): arma de verdade, peças de armadura, asas, anel, amuleto, poção, joia e baú. Material, pacote e pet continuam com o ícone. */
function dropModel(md: Mdl, d: (typeof ITEMS)[string]): boolean {
  const set = d.set ? SETS[d.set] : null, c1 = set?.color ?? d.tint ?? '#8a92a8', c2 = set?.trim ?? shade(c1, 40), G = new THREE.Group(); md.body.add(G); md.spin = true; if (/helm|armor|pants|boots/.test(d.kind)) G.scale.setScalar(.95);
  const M1 = lam(md, c1), M2 = lam(md, c2), gem = (c: string) => glowM(md, c);
  switch (d.kind) {
    case 'weapon': { const W = new THREE.Group(); heroWeapon(md, { hc: '#000', hs: 0, weapon: d.key } as Look, d.cls ?? 'dark_warrior', W); W.rotation.set(0, 0, 0); const o = new THREE.Group(); o.add(W); o.rotation.set(0, 0, Math.PI * .5); o.position.y = .05; o.scale.setScalar(.85); G.add(o); break; }
    case 'helm': { const cl = set?.cls ?? '', mt = shiny(md, c1, .05), tr = shiny(md, c2, .15), gm = gem(set?.trim ?? '#7fe3ff'); // elmo arredondado com viseira, aro e enfeite da classe
      if (set && HELM_STYLE[set.key]) { const hd = new THREE.Group(); hd.scale.setScalar(.46); hd.position.y = -.3; G.add(hd); themeHelm(md, hd, set.key, mt, tr, gm); break; } // 0.60: o elmo caído e o ícone usam o mesmo desenho temático do boneco
      mesh(md, RSPH, mt, G, 0, .05, 0, .26, .26, .28); mesh(md, TOR, tr, G, 0, -.06, 0, .27, .27, .2, Math.PI / 2); mesh(md, RBOX, tr, G, 0, -.02, .22, .2, .14, .06); mesh(md, RBOX, gm, G, 0, .0, .26, .14, .02, .02);
      for (const sx of [-1, 1]) mesh(md, RBOX, mt, G, sx * .2, -.1, .1, .05, .16, .14, 0, 0, sx * .15); mesh(md, RBOX, tr, G, 0, .28, 0, .04, .06, .44);
      if (cl === 'dark_warrior') for (const sx of [-1, 1]) mesh(md, RCONE, shiny(md, '#efe6d2'), G, sx * .26, .2, 0, .05, .3, .05, 0, 0, -sx * 1);
      else if (cl === 'spell_knight') for (let i = 0; i < 5; i++) mesh(md, RSPH0, gem(set?.trim ?? '#ff4a5a'), G, 0, .34 + Math.sin(i) * .03, .12 - i * .08, .04, .06, .05);
      else if (cl === 'arcane_wizard') { mesh(md, RCONE, mt, G, 0, .42, -.03, .16, .4, .16, -.2); mesh(md, RSPH0, gm, G, 0, .62, -.08, .04, .04, .04); }
      else if (cl === 'mystic_archer') for (const sx of [-1, 1]) mesh(md, RCONE, shiny(md, '#6ad66a', .2), G, sx * .2, .22, -.05, .03, .22, .015, -.4, 0, -sx * .9);
      else for (let i = 0; i < 5; i++) { const a = (i - 2) * .4; mesh(md, RCONE, tr, G, Math.sin(a) * .22, .3, Math.cos(a) * .05, .03, .14, .03, 0, 0, -a * .5); }
      break; }
    case 'armor': { const mt = shiny(md, c1, .05), tr = shiny(md, c2, .15), gm = gem(set?.trim ?? '#7fe3ff'); // peitoral com ombreiras, cinto e pedra no peito
      if (set && HELM_STYLE[set.key]) dropArmorTheme(md, G, set.key, mt, tr, gm);
      mesh(md, RBOX, mt, G, 0, 0, 0, .44, .5, .24); for (const sx of [-1, 1]) mesh(md, RSPH, mt, G, sx * .1, .1, .1, .12, .1, .05); mesh(md, RFRUST, mt, G, 0, -.18, 0, .2, .14, .12, Math.PI); mesh(md, RBOX, tr, G, 0, -.24, 0, .46, .06, .27); mesh(md, RBOX, tr, G, 0, .26, 0, .34, .04, .2); mesh(md, RBOX, tr, G, 0, -.06, .13, .03, .26, .02); mesh(md, RSPH0, gm, G, 0, .1, .16, .05, .05, .03);
      for (const sx of [-1, 1]) { mesh(md, RSPH, mt, G, sx * .3, .2, 0, .14, .1, .15, 0, 0, sx * -.3); mesh(md, TOR, tr, G, sx * .3, .16, 0, .13, .13, .1, Math.PI / 2, 0, sx * -.3); mesh(md, RSPH0, tr, G, sx * .3, .3, 0, .03, .03, .03); }
      for (let i = 0; i < 3; i++) mesh(md, RBOX, mt, G, (i - 1) * .14, -.33, .03, .12, .12, .04, 0, 0, (i - 1) * .1);
      break; }
    case 'pants': { const mt = shiny(md, c1, .05), tr = shiny(md, c2, .15); // calça com cinto, placas e joelheiras
      mesh(md, RBOX, tr, G, 0, .22, 0, .42, .08, .24); mesh(md, RSPH0, gem(set?.trim ?? '#ffd76a'), G, 0, .22, .13, .04, .04, .02);
      for (const sx of [-1, 1]) { mesh(md, RCYL, mt, G, sx * .11, -.04, 0, .1, .44, .11); mesh(md, RSPH, tr, G, sx * .11, -.06, .08, .075, .07, .05); mesh(md, RBOX, tr, G, sx * .12, .1, .1, .16, .14, .04, 0, 0, sx * .1); }
      break; }
    case 'boots': { const mt = shiny(md, c1, .05), tr = shiny(md, c2, .15); // botas arredondadas com bico, cano e fivela
      for (const sx of [-1, 1]) mesh(md, RBOX, lam(md, '#2a1c14'), G, sx * .13, -.19, .05, .17, .035, .32); // sola reta (0.60)
      for (const sx of [-1, 1]) { mesh(md, RCYL, mt, G, sx * .13, .02, 0, .08, .3, .09); mesh(md, RSPH, mt, G, sx * .13, -.12, .07, .09, .07, .16); mesh(md, RSPH0, tr, G, sx * .13, -.12, .2, .06, .05, .05); mesh(md, TOR, tr, G, sx * .13, .17, 0, .09, .09, .12, Math.PI / 2); mesh(md, RBOX, gem(set?.trim ?? '#ffd76a'), G, sx * .13, .0, .09, .05, .04, .02); }
      break; }
    case 'wings': { const tmp = newMdl(); addWings(tmp, d.key); for (const w of tmp.wings) w.scale.setScalar(.45); const r = tmp.body.children[0]; if (r) { r.position.set(0, 0, 0); G.add(r); } md.mats.push(...tmp.mats); md.geos.push(...tmp.geos); break; }
    case 'ring': case 'amulet': { // 0.65: anéis e amuletos com forma por faixa de nível: simples, cravejado, cristal, sombrio e celestial
      const { th } = weaponTheme(d.lvl ?? 1), gc = d.blade ?? '#7fe3ff', band = shiny(md, th === 3 ? '#4a3a44' : th === 4 ? '#f4f0e6' : th >= 1 ? '#e0b44a' : '#b8a06a', .05), gm = gem(gc), au = shiny(md, th === 3 ? '#a02a3a' : '#ffd76a', .1), Rg = new THREE.Group(); G.add(Rg);
      if (d.kind === 'ring') { Rg.rotation.set(.25, 0, 0); mesh(md, TOR, band, Rg, 0, 0, 0, .2, .2, th >= 1 ? .3 : .22); if (th >= 1) mesh(md, TOR, au, Rg, 0, 0, .02, .205, .205, .1); const top = .22;
        if (th <= 1) { mesh(md, CYL, au, Rg, 0, top - .02, 0, .05, .04, .05); mesh(md, OCT, gm, Rg, 0, top + .04, 0, .06 + th * .015, .07 + th * .02, .06 + th * .015); for (let q = 0; q < 4; q++) { const a = q / 4 * Math.PI * 2 + .78; mesh(md, CONE, au, Rg, Math.cos(a) * .05, top + .03, Math.sin(a) * .05, .012, .06, .012, Math.sin(a) * .5, 0, -Math.cos(a) * .5); } }
        else if (th === 2) { for (let q = 0; q < 3; q++) mesh(md, OCT, gm, Rg, (q - 1) * .05, top + .04 + (q === 1 ? .04 : 0), 0, .035, .09 + (q === 1 ? .04 : 0), .035, 0, 0, (q - 1) * -.4); }
        else if (th === 3) { mesh(md, SPH0, shiny(md, '#d8d0b8'), Rg, 0, top + .03, 0, .06, .06, .055); for (const sx of [-1, 1]) { mesh(md, CONE, band, Rg, sx * .06, top + .07, 0, .015, .08, .015, 0, 0, sx * -.7); mesh(md, SPH0, gm, Rg, sx * .022, top + .035, .05, .012, .012, .008); } }
        else { mesh(md, SPH, gm, Rg, 0, top + .05, 0, .06, .06, .06); mesh(md, TOR, au, Rg, 0, top + .05, 0, .09, .09, .06, Math.PI / 2); for (const sx of [-1, 1]) for (let q = 0; q < 3; q++) mesh(md, CONE, q % 2 ? au : shiny(md, '#ffffff'), Rg, sx * (.06 + q * .035), top + .02 + q * .025, 0, .02, .12 - q * .02, .008, 0, 0, sx * (1 + q * .25)); } }
      else { mesh(md, TOR, au, Rg, 0, .2, 0, .2, .2, .25); for (let q = 0; q < 8; q++) { const a = Math.PI * (.15 + q * .1); mesh(md, SPH0, au, Rg, Math.cos(a) * .2, .2 + Math.sin(a) * .2 - .4 * (Math.sin(a) < 0 ? 1 : 0), 0, .012, .012, .012); } const py = -.08;
        if (th === 0) { mesh(md, CYL, band, Rg, 0, py, 0, .1, .025, .1, Math.PI / 2); mesh(md, SPH0, gm, Rg, 0, py, .02, .05, .05, .03); }
        else if (th === 1) { mesh(md, CYL, band, Rg, 0, py, 0, .12, .03, .12, Math.PI / 2); for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2; mesh(md, CONE, au, Rg, Math.cos(a) * .13, py + Math.sin(a) * .13, 0, .015, .05, .01, 0, 0, a - Math.PI / 2); } mesh(md, OCT, gm, Rg, 0, py, .025, .055, .07, .03); }
        else if (th === 2) { mesh(md, OCT, gm, Rg, 0, py - .03, 0, .07, .16, .05); for (const sx of [-1, 1]) mesh(md, OCT, gem(shade(gc, 30)), Rg, sx * .07, py, 0, .03, .08, .025, 0, 0, sx * .5); mesh(md, CYL, au, Rg, 0, py + .1, 0, .03, .03, .03); }
        else if (th === 3) { mesh(md, SPH0, shiny(md, '#d8d0b8'), Rg, 0, py, 0, .09, .09, .07); for (const sx of [-1, 1]) { mesh(md, CONE, band, Rg, sx * .09, py + .08, 0, .02, .12, .02, 0, 0, sx * -.6); mesh(md, SPH0, gm, Rg, sx * .035, py + .01, .07, .02, .02, .01); } mesh(md, BOX, shiny(md, '#1a141c'), Rg, 0, py - .05, .065, .05, .015, .01); }
        else { mesh(md, SPH, gm, Rg, 0, py, 0, .06, .06, .06); for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2; mesh(md, CONE, au, Rg, Math.cos(a) * .1, py + Math.sin(a) * .1, 0, .018, .08, .008, 0, 0, a - Math.PI / 2); } for (const sx of [-1, 1]) for (let q = 0; q < 3; q++) mesh(md, CONE, q % 2 ? au : shiny(md, '#ffffff'), Rg, sx * (.14 + q * .04), py + .03 + q * .03, 0, .025, .16 - q * .03, .01, 0, 0, sx * (1.1 + q * .22)); } }
      break; }
    case 'potion': { // frasco de vidro com líquido brilhando, rolha e reflexo; os maiores são mais altos e têm aro dourado
      const c = d.mana ? '#3a7aff' : '#ff2a3a', tier = d.key.endsWith('3') ? 3 : d.key.endsWith('2') ? 2 : 1, h = .9 + tier * .12;
      mesh(md, RSPH, shiny(md, c, .55), G, 0, -.06, 0, .17, .17 * h, .17); mesh(md, RSPH, shiny(md, '#e8f4ff', 0, .32), G, 0, -.05, 0, .21, .21 * h, .21);
      mesh(md, RCYL, shiny(md, '#e8f4ff', 0, .45), G, 0, .2 * h, 0, .07, .16, .07); mesh(md, RCYL, lam(md, '#9a6a3a'), G, 0, .3 * h, 0, .075, .07, .075);
      mesh(md, RSPH, shiny(md, '#ffffff', .8), G, -.08, .02, .14, .035, .06, .02);
      if (tier > 1) mesh(md, TOR, shiny(md, '#ffd76a', .2), G, 0, .14 * h, 0, .09, .09, .09, Math.PI / 2);
      if (tier > 2) for (const sx of [-1, 1]) mesh(md, OCT, shiny(md, '#ffd76a', .4), G, sx * .2, -.06, 0, .04, .06, .04);
      G.scale.setScalar(1.25); break; }
    case 'jewel': { const c = d.blade ?? '#8affd8'; mesh(md, OCT, shiny(md, c, .55), G, 0, 0, 0, .2, .32, .2); mesh(md, OCT, shiny(md, '#ffffff', 1), G, 0, 0, 0, .08, .13, .08);
      mesh(md, TOR, shiny(md, '#ffd76a', .25), G, 0, 0, 0, .23, .23, .23, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; mesh(md, OCT, shiny(md, c, .6), G, Math.cos(a) * .23, 0, Math.sin(a) * .23, .035, .05, .035); } break; }
    case 'pack': { const c = d.blade ?? '#ffe08a'; mesh(md, RSPH, lam(md, '#7a4a2a'), G, 0, -.05, 0, .26, .22, .24); mesh(md, RCYL, lam(md, '#5a3418'), G, 0, .15, 0, .1, .08, .1); mesh(md, TOR, shiny(md, '#ffd76a', .2), G, 0, .17, 0, .1, .1, .14, Math.PI / 2);
      for (let i = 0; i < 3; i++) mesh(md, OCT, shiny(md, c, .6), G, (i - 1) * .1, .28 + (i === 1 ? .05 : 0), 0, .06, .09, .06); break; }
    case 'material': { const c = d.blade ?? '#bfe8ff';
      if (/plume|feather/.test(d.key)) { for (const [i, r] of [[0, 0], [1, .5], [2, -.45]]) { const f = new THREE.Mesh(FEATHER, shiny(md, i ? shade(c, -20) : c, .35)); f.scale.set(.5, .55, .5); f.rotation.set(-.3, i * 1.2, r); f.position.y = -.2; G.add(f); } }
      else if (/heart/.test(d.key)) { mesh(md, DOD, shiny(md, '#3a1a12', .1), G, 0, 0, 0, .2, .24, .2); for (let i = 0; i < 6; i++) { const a = i * 1.05; mesh(md, OCT, shiny(md, c, 1), G, Math.cos(a) * .17, Math.sin(i * 2.1) * .12, Math.sin(a) * .17, .05, .09, .05, a, 0, .5); } mesh(md, RSPH, shiny(md, '#ffd76a', 1), G, 0, 0, 0, .1, .12, .1); }
      else if (/scale/.test(d.key)) { for (let i = 0; i < 3; i++) mesh(md, RSPH, shiny(md, c, .3), G, (i - 1) * .12, i === 1 ? .05 : 0, (i - 1) * -.03, .14, .18, .04, 0, 0, (i - 1) * .4); }
      else if (/ticket/.test(d.key)) { mesh(md, BOX, lam(md, '#f2e6c4'), G, 0, 0, 0, .42, .26, .02); mesh(md, BOX, shiny(md, c, .5), G, 0, 0, .012, .36, .06, .01); mesh(md, RSPH, shiny(md, '#c9a44c', .3), G, .14, -.07, .015, .05, .05, .015); }
      else { const n = /void/.test(d.key) ? 5 : 3; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; mesh(md, OCT, shiny(md, c, .55), G, i ? Math.cos(a) * .1 : 0, i ? -.06 : .02, i ? Math.sin(a) * .1 : 0, .07, i ? .16 : .24, .07, i ? Math.sin(a) * .4 : 0, 0, i ? -Math.cos(a) * .4 : 0); } }
      G.scale.setScalar(1.5); break; }
    case 'pet': { const c = d.tint ?? '#fff4d8'; mesh(md, RSPH, shiny(md, c, .2), G, 0, 0, 0, .18, .24, .18); mesh(md, RSPH, shiny(md, d.blade ?? '#ffd76a', .6), G, 0, .02, .17, .05, .05, .02); mesh(md, TOR, shiny(md, d.blade ?? '#ffd76a', .4), G, 0, -.08, 0, .2, .2, .2, Math.PI / 2); break; }
    case 'box': { const c = d.blade ?? '#c9a44c'; // baú com faixas, cadeado com pedra e tampa curva
      mesh(md, RBOX, lam(md, '#6a4222'), G, 0, -.05, 0, .5, .3, .34); mesh(md, HALF, lam(md, '#7a4e2a'), G, 0, .1, 0, .25, .14, .17, 0, 0, Math.PI / 2 * 0);
      for (const x of [-.17, .17]) { mesh(md, BOX, shiny(md, c, .15), G, x, -.05, 0, .05, .32, .36); mesh(md, TOR, shiny(md, c, .15), G, x, .1, 0, .17, .17, .2, 0, Math.PI / 2); }
      mesh(md, RBOX, shiny(md, '#ffd76a', .2), G, 0, .03, .18, .1, .12, .04); mesh(md, OCT, shiny(md, c, .7), G, 0, .03, .205, .03, .045, .02);
      { const t = ['box_bronze', 'box_prata', 'box_ouro', 'box_rei', 'box_mitico'].indexOf(d.key); // 0.65: cada baú com forma própria
        if (t >= 1) for (const x of [-.25, .25]) for (const z of [-.17, .17]) mesh(md, SPH0, shiny(md, c, .2), G, x, -.18, z, .03, .03, .03);
        if (t >= 2) for (const x of [-.25, .25]) mesh(md, RBOX, shiny(md, c, .2), G, x, .02, 0, .02, .14, .36);
        if (t === 3) { mesh(md, CYL, shiny(md, '#ffd76a', .3), G, 0, .27, 0, .1, .05, .1); for (let q = 0; q < 5; q++) { const a = q / 5 * Math.PI * 2; mesh(md, CONE, shiny(md, '#ffd76a', .3), G, Math.cos(a) * .08, .33, Math.sin(a) * .08, .02, .07, .02); mesh(md, SPH0, gem(q % 2 ? '#ff4a5a' : '#4ab0ff'), G, Math.cos(a) * .1, .27, Math.sin(a) * .1, .015, .015, .015); } }
        if (t === 4) { for (let q = 0; q < 3; q++) mesh(md, OCT, gem(c), G, (q - 1) * .16, .36 + (q === 1 ? .06 : 0), 0, .04, .08, .04); for (const x of [-.12, .12]) mesh(md, BOX, gem(c), G, x, -.05, .172, .04, .2, .005); mesh(md, TOR, gem(c), G, 0, .02, 0, .32, .32, .1, Math.PI / 2); } }
      break; }
    default: md.body.remove(G); md.spin = false; return false;
  }
  return true;
}
/** Moedas no chão: pilhas e moedas soltas de ouro, mais moedas quanto maior a quantia, com saquinho nas grandes. */
function goldModel(md: Mdl, n: number) {
  const G = new THREE.Group(); md.body.add(G); const au = shiny(md, '#f2c040', .25), rim = shiny(md, '#c9902a', .1), k = n < 100 ? 4 : n < 1000 ? 7 : n < 10000 ? 11 : 16;
  let seed = n * 7 + 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stacks = Math.min(3, 1 + (k / 6 | 0)); let used = 0;
  for (let st = 0; st < stacks; st++) { const a = st * 2.1, x = st ? Math.cos(a) * .16 : 0, z = st ? Math.sin(a) * .16 : 0, h = Math.max(2, Math.round(k / (stacks + 1)) - st);
    for (let i = 0; i < h; i++, used++) { const c = mesh(md, COIN, i % 3 === 2 ? rim : au, G, x + (rnd() - .5) * .02, -.32 + i * .045, z + (rnd() - .5) * .02, .1, .04, .1); c.rotation.y = rnd() * 6; } }
  for (; used < k; used++) { const a = rnd() * 6.3, r = .18 + rnd() * .14; mesh(md, COIN, au, G, Math.cos(a) * r, -.33, Math.sin(a) * r, .1, .04, .1, rnd() * .5 - .25, 0, rnd() * .6 - .3); }
  if (n >= 10000) { mesh(md, RSPH, lam(md, '#8a5a32'), G, -.05, -.18, -.12, .18, .16, .16); mesh(md, RCYL, lam(md, '#6a4222'), G, -.05, -.03, -.12, .07, .06, .07); mesh(md, TOR, shiny(md, '#ffd76a', .2), G, -.05, -.02, -.12, .07, .07, .09, Math.PI / 2); }
  G.scale.setScalar(1.3); G.position.y = .33 * 1.3 + .07; // moedas apoiadas no chão (antes ficavam abaixo dele)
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
  seraph: 'angel', archon: 'angel', fallenangel: 'angel', azrael: 'angel', frostseraph: 'angel', voidseraph: 'angel', boss: 'biped', eternalarchon: 'angel', cosmara: 'angel', origem: 'angel',
  treant: 'treant', darktreant: 'treant', sylvara: 'treant',
  wolf: 'beast', hound: 'beast', crimsonbeast: 'beast', cometbeast: 'beast', flamehound: 'beast', nightwolf: 'beast', chaoshound: 'beast', starbeast: 'beast', ogriffin: 'griffin',
  magma: 'golem', golem: 'golem', goldgolem: 'golem', frostgolem: 'golem', lavagolem: 'golem', crystalgolem: 'golem', glacius: 'golem', vulkan: 'golem',
  wyrm: 'dragon', ignarok: 'dragon', skyserpent: 'dragon', magmawyrm: 'dragon', genesisdragon: 'dragon', icewyrm: 'dragon', bonedragon: 'dragon', hydraqueen: 'dragon', aethon: 'dragon', xalathar: 'dragon',
  slime: 'slime', bogtoad: 'toad',
  pet_angel: 'angel', pet_imp: 'biped', pet_unicorn: 'beast', pet_fenrir: 'beast', pet_dragon: 'dragon',
};
/** Cores dos monstros que ganharam arte no Canva (principal, secundária, brilho dos olhos). */
const MOB_COLS: Record<string, [string, string, string]> = {
  slime: ['#7cc8f4', '#dff6ff', '#0e1420'], wolf: ['#c4ced8', '#8a96a4', '#7fd8ff'], spider: ['#2c2436', '#1a1522', '#7dff6b'],
  skeleton: ['#d6c69c', '#b8a47e', '#6ad6ff'], boss: ['#9cc0ec', '#eef4ff', '#bff4ff'], aracnia: ['#2a2820', '#1a1914', '#9dff6b'],
  ignarok: ['#2a1c18', '#3c2418', '#ff7a2b'], vorgath: ['#2a2630', '#3a3440', '#b06bff'],
};
/** Detalhes tirados das artes: cristais na gelatina, gelo no lobo, presas da aranha, escudo e elmo do esqueleto,
 *  coroa e vestido da Hrímara, marcas e ovos da Aracnia, veias de lava do Ignarok, coroa, capa e espadão do Vorgath. */
function mobLook(md: Mdl, key: string, b: THREE.Object3D, cols: [string, string, string]) {
  const [c1, c2, c3] = cols;
  switch (key) {
    case 'slime': { const ice = lam(md, '#eafcff'); for (const [x, y, z, k] of [[-.1, .3, .05, .07], [.12, .22, -.08, .06], [.02, .4, -.12, .05], [.16, .38, .12, .045]]) mesh(md, SPH0, ice, b, x, y, z, k, k * 1.4, k);
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; mesh(md, CONE, ice, b, Math.sin(a) * .22, .58 + (i % 2) * .03, Math.cos(a) * .22, .04, .1, .04, Math.cos(a) * .5, 0, -Math.sin(a) * .5); }
      for (const sx of [-1, 1]) { mesh(md, SPH, lam(md, '#0e1420'), b, sx * .12, .44, .37, .055, .065, .04); mesh(md, SPH0, glowM(md, '#ffffff'), b, sx * .12 + .02, .46, .405, .015, .015, .01); }
      mesh(md, BOX, lam(md, '#0e1420'), b, 0, .36, .41, .06, .015, .01); break; }
    case 'wolf': { if (md.beastV2) break; const ice = glowM(md, '#cdf4ff'); for (let i = 0; i < 6; i++) mesh(md, CONE, ice, b, (i % 2 ? .08 : -.08), .27, -.24 + i * .1, .03, .14 + (i % 3) * .04, .03, Math.PI);
      mesh(md, SPH, lam(md, shade(c1, 14)), b, 0, .58, .32, .2, .2, .18); if (md.head) for (const s of [-1, 1]) mesh(md, CONE, lam(md, '#f4f0e6'), md.head, s * .04, -.1, .21, .015, .05, .015, Math.PI); break; }
    case 'spider': case 'aracnia': { if (md.crawl) break; const big = key === 'aracnia';
      if (md.head) { const ey = glowM(md, c3); for (const [x, y] of [[-.025, .08], [.025, .08], [-.075, .06], [.075, .06], [-.045, .1], [.045, .1]]) mesh(md, SPH0, ey, md.head, x, y, .055, .018, .018, .018);
        const fang = lam(md, '#d8d0b8'); for (const s of [-1, 1]) mesh(md, CONE, fang, md.head, s * .035, -.04, .09, .02, .09, .02, Math.PI + .3); mesh(md, CONE, glowM(md, '#8dff4a'), md.head, .035, -.1, .1, .01, .05, .01, Math.PI); }
      if (big) { const bone = lam(md, '#d8d0b0'); for (let i = 0; i < 4; i++) mesh(md, BOX, bone, b, 0, .5, -.2 + (i - 1.5) * .09, .32 - Math.abs(i - 1.5) * .08, .02, .03);
        for (let i = 0; i < 7; i++) { const a = (i - 3) * .32; mesh(md, CONE, lam(md, '#3a3628'), b, Math.sin(a) * .2, .52, -.24 + Math.cos(a) * .05, .03, .16, .03, -.2, 0, -a * .8); }
        const egg = lam(md, '#cfd6b8'); for (const [x, z] of [[-.22, -.4], [.2, -.42], [0, -.5], [-.12, -.55], [.14, -.56]]) mesh(md, SPH, egg, b, x, .07, z, .07, .08, .07);
        const mist = glowM(md, '#9dff6b'); for (const [x, z] of [[-.3, -.1], [.3, -.15], [0, .3]]) mesh(md, SPH0, mist, b, x, .04, z, .03, .02, .03); }
      else { const pu = lam(md, '#4a3a5a'); mesh(md, BOX, pu, b, 0, .52, -.2, .04, .02, .2); } break; }
    case 'skeleton': { const rib = lam(md, '#3a3226'); for (let i = 0; i < 3; i++) mesh(md, BOX, rib, b, 0, .56 + i * .08, .112, .3, .025, .01);
      if (md.head) { mesh(md, BOX, lam(md, '#6b5a48'), md.head, 0, .2, 0, .25, .1, .25); mesh(md, BOX, lam(md, '#6b5a48'), md.head, 0, .12, .11, .03, .1, .03); mesh(md, BOX, lam(md, '#14100c'), md.head, 0, .04, .107, .1, .04, .01); }
      if (md.arms[0]) { mesh(md, CYL12, lam(md, '#5a3e2a'), md.arms[0], -.04, -.3, .08, .17, .03, .17, Math.PI / 2, 0, 0); mesh(md, TOR, lam(md, '#6a6a70'), md.arms[0], -.04, -.3, .1, .17, .17, .17); mesh(md, SPH0, lam(md, '#8a8a90'), md.arms[0], -.04, -.3, .11, .04, .04, .03); }
      break; }
    case 'boss': { const gown = lam(md, c1), pale = lam(md, '#e0ecff'), frost = glowM(md, c3);
      mesh(md, FRUST, gown, b, 0, .33, 0, .26, .7, .24); mesh(md, CYL12, lam(md, '#d8ecff'), b, 0, .02, 0, .3, .04, .28);
      if (md.head) { mesh(md, BOX, pale, md.head, 0, .05, -.11, .23, .34, .06); mesh(md, BOX, lam(md, '#f0e8f0'), md.head, 0, .1, .1, .19, .19, .03); for (const sx of [-1, 1]) mesh(md, BOX, frost, md.head, sx * .05, .12, .117, .04, .02, .01); for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; mesh(md, CONE, frost, md.head, Math.sin(a) * .1, .27 + (i % 2 ? .02 : .05), Math.cos(a) * .02 + .02, .02, .1 + (i === 3 ? .06 : 0), .02, 0, 0, -a * .6); } }
      for (const [x, y, z] of [[-.34, .9, .1], [.32, .7, -.05], [-.28, .4, -.12], [.3, 1.05, .08]]) mesh(md, SPH0, frost, b, x, y, z, .025, .04, .025); break; }
    case 'ignarok': { const lava = glowM(md, c3); mesh(md, BOX, lava, b, 0, .3, 0, .06, .02, .56); for (let i = 0; i < 4; i++) mesh(md, BOX, lava, b, (i % 2 ? .17 : -.17), .48, -.24 + i * .16, .01, .1, .04);
      for (let i = 0; i < 4; i++) mesh(md, BOX, lava, b, 0, .5 - i * .04, -.42 - i * .2, .03, .02, .2);
      if (md.head) { const hb = lam(md, '#4a3a30'); for (const s of [-1, 1]) { mesh(md, CONE, hb, md.head, s * .07, .16, -.1, .035, .24, .035, -1.1, 0, -s * .2); mesh(md, CONE, hb, md.head, s * .1, .06, -.04, .02, .12, .02, -1.3, 0, -s * .6); } mesh(md, BOX, lava, md.head, 0, -.06, .2, .1, .015, .04); }
      for (let i = 0; i < 5; i++) mesh(md, CONE, lam(md, '#1a1210'), b, 0, .62, .25 - i * .14, .03, .1, .03); break; }
    case 'vorgath': { const gold = lam(md, '#a8843a'), vi = glowM(md, c3); for (const lg of md.legs) mesh(md, BOX, gold, lg, 0, -.2, .07, .14, .03, .01);
      mesh(md, BOX, lam(md, '#3a1a52'), b, 0, .5, -.13, .4, .82, .02, .08); for (let i = 0; i < 4; i++) mesh(md, BOX, lam(md, '#3a1a52'), b, -.15 + i * .1, .07 - (i % 2) * .04, -.17, .08, .1, .02, .08);
      mesh(md, BOX, gold, b, 0, .48, .112, .3, .03, .01); for (const s of [-1, 1]) mesh(md, BOX, gold, b, s * .22, .86, 0, .1, .02, .14);
      if (md.head) { mesh(md, BOX, lam(md, '#cfc4a8'), md.head, 0, .07, .106, .15, .12, .01); for (const s of [-1, 1]) mesh(md, BOX, vi, md.head, s * .04, .1, .112, .035, .025, .01);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(md, CONE, lam(md, '#3a3640'), md.head, Math.sin(a) * .1, .27, Math.cos(a) * .1, .025, .1, .025); } mesh(md, TOR, lam(md, '#3a3640'), md.head, 0, .22, 0, .11, .11, .11, Math.PI / 2); }
      if (md.arms[1]) { mesh(md, BOX, lam(md, '#1a1620'), md.arms[1], 0, -.36, .3, .05, .03, .62); mesh(md, BOX, vi, md.arms[1], 0, -.33, .34, .012, .012, .5); mesh(md, BOX, gold, md.arms[1], 0, -.36, .02, .16, .04, .05); }
      break; }
  }
  void c1; void c2;
}
/** Monta um monstro pelo tipo de corpo, com altura h (em tiles) e as cores da arte original. */
function creature(key: string, cols: [string, string, string], h: number, emiss: string | null = null): Mdl { softOn = true; const mo = matteOn; matteOn = !/slime/.test(key); try { return creatureRaw(key, cols, h, emiss); } finally { softOn = false; matteOn = mo; } }
function creatureRaw(key: string, cols: [string, string, string], h: number, emiss: string | null = null): Mdl {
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
        const root = new THREE.Group(); root.position.set(0, .8, -.12); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); if (roundOn) { smoothWing(md, p, s, .5, false, c3, wm, 1); mergeWing(md, p, c3, c3, 1); } else { const w = new THREE.Mesh(geo, wm); w.scale.set(s * .5, .5, .5); p.add(w); } md.wings.push(p); } md.float = true; md.hover = .12; }
      break; }
    case 'griffin': if (roundOn) { // grifo de verdade (0.59): frente de águia (cabeça branca, bico curvo dourado, peito de penas, patas de ave com garras) e traseira de leão (corpo, patas com almofadas e cauda com tufo), asas grandes de águia
      md.quad = true; const W = shiny(md, '#f2ede2'), W2 = shiny(md, '#d8cfbc'), GD = shiny(md, '#e6b23a', .1), TN = shiny(md, shade(c1 === '#ffffff' ? '#c08a4a' : '#c08a4a', key === 'ogriffin' ? -10 : 0)), TN2 = shiny(md, '#9a6a34'), CL = shiny(md, '#1a1410'), BR = shiny(md, '#6a4524');
      mesh(md, RSPH, TN, b, 0, .62, -.2, .19, .2, .3); mesh(md, RSPH, TN2, b, 0, .55, -.2, .15, .14, .26);
      mesh(md, RSPH, W, b, 0, .7, .14, .22, .25, .27); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) mesh(md, RCONE, r % 2 ? W2 : W, b, (i - 2) * .07, .76 - r * .09, .36 - r * .02, .05, .13, .025, Math.PI - .5, 0, (i - 2) * .12);
      const nk = new THREE.Group(); nk.position.set(0, .82, .32); b.add(nk); mesh(md, RCYL, W, nk, 0, .08, .03, .11, .26, .12, .5); for (let i = 0; i < 10; i++) { const a2 = i / 10 * Math.PI * 2; mesh(md, RCONE, i % 2 ? W2 : W, nk, Math.sin(a2) * .11, .02, Math.cos(a2) * .1 - .02, .045, .16, .025, -2.4, 0, Math.sin(a2) * .5); }
      const hd = new THREE.Group(); hd.position.set(0, .22, .08); nk.add(hd); md.head = hd;
      mesh(md, RSPH, W, hd, 0, .02, 0, .14, .13, .16); for (const sx of [-1, 1]) mesh(md, RSPH0, W2, hd, sx * .07, .09, .07, .06, .025, .07, 0, 0, sx * .35);
      mesh(md, RCONE, GD, hd, 0, -.01, .2, .06, .16, .05, Math.PI / 2 + .1); mesh(md, RCONE, GD, hd, 0, -.06, .27, .025, .07, .02, Math.PI - .2); mesh(md, RCONE, shiny(md, '#c8902a'), hd, 0, -.06, .16, .04, .1, .03, Math.PI / 2 + .45);
      mesh(md, RSPH0, CL, hd, 0, .02, .23, .015, .01, .01); cuteEyes(md, hd, .07, .045, .1, .034, '#ffb02a', true, key !== 'pet_griffin');
      for (let i = 0; i < 5; i++) mesh(md, RCONE, i % 2 ? W2 : W, hd, (i - 2) * .03, .1, -.12, .03, .16, .02, -1.9, 0, (i - 2) * .25);
      md.legs = [[-.11, .26, 1], [.11, .26, 1], [-.11, -.3, 0], [.11, -.3, 0]].map(([x, z, front]) => { const p = new THREE.Group(); p.position.set(x, .62, z); b.add(p);
        if (front) { mesh(md, RSPH, W, p, 0, -.08, 0, .085, .16, .085); for (let i = 0; i < 4; i++) mesh(md, RCONE, W2, p, Math.sin(i * 1.6) * .05, -.2, Math.cos(i * 1.6) * .05, .035, .12, .02, Math.PI, 0, Math.sin(i * 1.6) * .3); limb(md, p, [[0, -.18, 0], [0, -.38, .03], [0, -.56, .02]], .042, GD); for (const t of [-.4, 0, .4]) { limb(md, p, [[0, -.56, .02], [Math.sin(t) * .06, -.58, .02 + Math.cos(t) * .07]], .014, GD); mesh(md, RCONE, CL, p, Math.sin(t) * .08, -.6, .02 + Math.cos(t) * .09, .012, .05, .012, Math.PI / 2 + .9); } mesh(md, RCONE, CL, p, 0, -.6, -.06, .012, .05, .012, -Math.PI / 2 - .9); }
        else { limb(md, p, [[0, 0, 0], [0, -.22, -.08], [0, -.4, .02], [0, -.56, -.02]], .065, TN, TN2); mesh(md, RSPH, TN2, p, 0, -.58, .03, .055, .035, .075); for (const t of [-1, 0, 1]) mesh(md, RSPH0, TN2, p, t * .03, -.58, .09, .018, .015, .02); }
        return p; });
      const tail = new THREE.Group(); tail.position.set(0, .66, -.48); b.add(tail); limb(md, tail, [[0, 0, 0], [0, -.12, -.12], [0, -.08, -.3], [0, .06, -.42]], .03, TN); mesh(md, RSPH, BR, tail, 0, .1, -.46, .06, .07, .08); for (let i = 0; i < 5; i++) mesh(md, RCONE, BR, tail, (i - 2) * .02, .14, -.48, .025, .12, .02, -.6, 0, (i - 2) * .3);
      { const root = new THREE.Group(); root.position.set(0, .86, .08); b.add(root); for (const sx of [-1, 1]) { const p = new THREE.Group(); p.userData.s = sx; p.rotation.z = sx * .5; root.add(p); hawkWing(md, p, sx, .95, c2, '#ffe08a', 0); mergeWing(md, p, '#8a6a40', '#f2ede2', 0); md.wings.push(p); } }
      furBody(md, b, [TN, TN2], 200, .035, '#7a5228', '#e0b070'); for (const l of md.legs) furBody(md, l, [TN, TN2], 160, .02, '#7a5228', '#e0b070');
      md.beastV2 = true; break;
    } // falls through only when roundOn is false
    case 'beast': if (roundOn && key === 'pet_fenrir') { // Fenrir (0.60): o lobo gigante da mitologia nórdica, enorme e musculoso, pelagem grossa e eriçada, juba, boca aberta com presas, olhos de gelo e restos da corrente quebrada
      md.quad = true; const F1 = shiny(md, '#474d60'), F2 = shiny(md, '#a9b2c4'), FD = shiny(md, '#2c3040'), BL = shiny(md, '#646b80'), TH = shiny(md, '#efe8d6'), CH = shiny(md, '#7c8290', .05), ICE = shiny(md, '#bfeeff', .55);
      mesh(md, RSPH, F1, b, 0, .72, .16, .28, .31, .34); mesh(md, RSPH, F1, b, 0, .68, -.2, .23, .25, .31); mesh(md, RSPH, BL, b, 0, .58, .14, .2, .2, .28); mesh(md, RSPH, F1, b, 0, .8, .02, .24, .2, .3);
      for (let i = 0; i < 26; i++) { const t = i / 25, z = .32 - t * .62, side = (i % 3) - 1; mesh(md, RCONE, i % 4 === 0 ? F2 : i % 2 ? FD : F1, b, side * .14, .94 - Math.abs(side) * .1 - t * .06, z, .07, .2, .05, -.7 - Math.abs(side) * .3, 0, side * .7); }
      for (let i = 0; i < 6; i++) mesh(md, OCT, ICE, b, (i % 2 ? .05 : -.05), 1.02 - Math.abs(i - 2) * .02, .18 - i * .1, .04, .12 + (2.5 - Math.abs(i - 2.5)) * .03, .04, -.3, 0, (i % 2 ? .3 : -.3));
      const nk = new THREE.Group(); nk.position.set(0, .86, .4); b.add(nk); mesh(md, RCYL, F1, nk, 0, .06, .05, .15, .3, .16, .9);
      for (let i = 0; i < 18; i++) { const a2 = i / 18 * Math.PI * 2; mesh(md, RCONE, i % 3 ? F1 : F2, nk, Math.sin(a2) * .17, .05 + Math.cos(a2) * .1, -.06, .07, .3, .05, -2.2 + Math.cos(a2) * .3, 0, Math.sin(a2) * .7); }
      for (let i = 0; i < 9; i++) { const a2 = i / 9 * Math.PI * 2; mesh(md, TOR, CH, nk, Math.sin(a2) * .16, Math.cos(a2) * .12 - .02, .02, .035, .035, .4, 0, a2, 0); }
      limb(md, nk, [[.12, -.1, .02], [.18, -.22, .05], [.17, -.34, .02]], .016, CH); mesh(md, TOR, CH, nk, .17, -.36, .02, .03, .03, .5, 0, .6, 0);
      const hd = new THREE.Group(); hd.position.set(0, .2, .2); nk.add(hd); md.head = hd;
      mesh(md, RSPH, F1, hd, 0, .03, 0, .17, .16, .18); for (const sx of [-1, 1]) mesh(md, RSPH0, FD, hd, sx * .07, .12, .1, .07, .03, .08, 0, 0, sx * .3);
      mesh(md, RBOX, F1, hd, 0, .02, .22, .14, .1, .24); mesh(md, RSPH, F1, hd, 0, .03, .33, .075, .06, .05); mesh(md, RSPH0, shiny(md, '#0c0a0e'), hd, 0, .06, .37, .04, .03, .025);
      for (const sx of [-1, 1]) { for (let k = 0; k < 3; k++) mesh(md, RCONE, TH, hd, sx * .055, -.05, .14 + k * .07, .013, k === 2 ? .07 : .04, .013, Math.PI); mesh(md, RCONE, TH, hd, sx * .06, -.04, .3, .018, .09, .018, Math.PI); }
      const jw = new THREE.Group(); jw.position.set(0, -.05, .05); jw.rotation.x = .32; hd.add(jw); mesh(md, RBOX, F1, jw, 0, -.04, .16, .12, .06, .22); mesh(md, RBOX, shiny(md, '#8a2a3a'), jw, 0, -.01, .14, .07, .015, .16); for (const sx of [-1, 1]) { mesh(md, RCONE, TH, jw, sx * .05, .02, .25, .016, .08, .016); for (let k = 0; k < 2; k++) mesh(md, RCONE, TH, jw, sx * .05, .0, .12 + k * .06, .011, .035, .011); }
      const eyesF = cuteEyes(md, hd, .075, .09, .13, .042, '#6ad0ff', true, true), earsF: THREE.Mesh[] = [];
      for (const sx of [-1, 1]) { const ear = mesh(md, RCONE, F1, hd, sx * .09, .2, -.04, .06, .2, .03, -.2, 0, sx * -.2); mesh(md, RCONE, FD, ear, 0, .02, .3, .5, .7, .3); earsF.push(ear); }
      (md as any).soulF = { eyes: eyesF, ears: earsF, jaw: jw, jaw0: jw.rotation.x };
      for (let i = 0; i < 6; i++) mesh(md, RCONE, i % 2 ? F2 : F1, hd, (i - 2.5) * .05, .1, -.16, .045, .2, .03, -2.1, 0, (i - 2.5) * .2);
      const tail = new THREE.Group(); tail.position.set(0, .78, -.5); b.add(tail); (md as any).soulF.tail = tail; mesh(md, RSPH, F1, tail, 0, -.08, -.14, .1, .1, .22, -1.1); mesh(md, RSPH, F2, tail, 0, -.24, -.26, .09, .09, .16, -1.4); for (let i = 0; i < 6; i++) mesh(md, RCONE, i % 2 ? F1 : F2, tail, (i - 2.5) * .03, -.3, -.34, .04, .16, .03, -2, 0, (i - 2.5) * .3);
      md.legs = [[-.14, .28, 1], [.14, .28, 1], [-.14, -.32, 0], [.14, -.32, 0]].map(([x, z, front]) => { const p = new THREE.Group(); p.position.set(x, .66, z); b.add(p);
        if (front) limb(md, p, [[0, 0, 0], [0, -.3, .03], [0, -.6, .01]], .09, F1, F2); else limb(md, p, [[0, 0, 0], [0, -.24, -.1], [0, -.44, .02], [0, -.62, -.02]], .095, F1, F2);
        mesh(md, RSPH, F1, p, 0, -.06, 0, .12, .16, .13); mesh(md, RSPH, FD, p, 0, -.64, .04, .085, .05, .11); for (const t of [-1, 0, 1]) mesh(md, RCONE, TH, p, t * .04, -.66, .15, .014, .06, .014, Math.PI / 2 + .6);
        if (front) { mesh(md, TOR, CH, p, 0, -.48, .01, .08, .08, .5, Math.PI / 2); mesh(md, TOR, CH, p, .06, -.56, .06, .03, .03, .5, 0, 1, 0); mesh(md, TOR, CH, p, .08, -.6, .1, .03, .03, .5, .6, 0, 0); }
        return p; });
      { const FM = [F1, F2, FD, BL], r0 = '#2a2e3a', t0 = '#c4ccda'; furBody(md, b, FM, 300, .075, r0, t0); furBody(md, nk, FM, 300, .09, r0, t0); furBody(md, hd, FM, 200, .022, r0, t0); furBody(md, tail, FM, 300, .09, r0, t0); for (const l of md.legs) furBody(md, l, FM, 220, .03, r0, t0); }
      md.beastV2 = true; break;
    }
    if (roundOn) { // lobo de verdade (0.57): corpo comprido e esguio, peito fundo, pernas longas, focinho comprido, orelhas pontudas, cauda peluda
      md.quad = true; const furry = a === 'beast', frost = /wolf|fenrir/.test(key) && key !== 'nightwolf', fire = /hound|flame|chaos|crimson/.test(key), star = /star|comet/.test(key);
      const dk = frost || star || key === 'pet_unicorn' || key === 'pet_fenrir' ? 0 : fire ? -8 : -22, F1 = shiny(md, shade(c1, dk), emiss ? .2 : 0), F2 = shiny(md, shade(c2, dk)), belly = shiny(md, shade(c1, dk + 18));
      const horse = key === 'pet_unicorn' || a === 'griffin';
      mesh(md, RSPH, F1, b, 0, .66, .16, .2, .24, .3); mesh(md, RSPH, F1, b, 0, .66, -.18, .17, .18, .3); mesh(md, RSPH, belly, b, 0, .56, .16, .15, .16, .24); // peito fundo e cintura fina
      if (furry) { for (let i = 0; i < 7; i++) mesh(md, RCONE, F1, b, (i % 2 ? .05 : -.05), .58 - (i % 3) * .03, .34 - (i >> 1) * .02, .06, .18, .05, 2.4, 0, (i % 2 ? .3 : -.3)); for (let i = 0; i < 8; i++) mesh(md, RCONE, F2, b, 0, .87 - Math.abs(i - 2) * .012, .28 - i * .08, .045, .12, .035, -.45); }
      const nk = new THREE.Group(); nk.position.set(0, .74, .38); b.add(nk); mesh(md, RCYL, F1, nk, 0, .08, .04, .11, .26, .12, .7);
      const hd = new THREE.Group(); hd.position.set(0, .2, .14); nk.add(hd); md.head = hd;
      mesh(md, RSPH, F1, hd, 0, .02, 0, .14, .13, .15); if (!horse || key === 'pet_unicorn') { mesh(md, RCONE, F1, hd, 0, -.01, .2, .085, .26, .07, Math.PI / 2); mesh(md, RCONE, belly, hd, 0, -.06, .19, .07, .22, .045, Math.PI / 2); mesh(md, RSPH0, shiny(md, '#120c10'), hd, 0, .0, .33, .03, .025, .025); for (let i = 0; i < 4; i++) mesh(md, RCONE, shiny(md, '#efe6d2'), hd, (i % 2 ? .03 : -.03), -.07, .17 + (i >> 1) * .06, .01, .04, .01, Math.PI); }
      if (a !== 'griffin') for (const sx of [-1, 1]) { const ear = mesh(md, RCONE, F1, hd, sx * .07, .17, -.04, .045, .16, .025, -.15, 0, sx * -.18); mesh(md, RCONE, shiny(md, '#2a1c20'), ear, 0, .02, .3, .5, .7, .3); }
      cuteEyes(md, hd, .06, .05, .1, .036, frost ? '#4ac8ff' : fire ? '#ffb02a' : star ? '#c88aff' : c3 === c1 ? '#ffd76a' : c3, true, !/pet_/.test(key));
      if (key === 'pet_unicorn') { mesh(md, RCONE, shiny(md, '#ffe08a', .6), hd, 0, .2, .1, .03, .28, .03, .5); for (let i = 0; i < 6; i++) mesh(md, RSPH, shiny(md, c3), nk, 0, .2 - i * .03, -.05 - i * .02, .06, .08, .05); }
      const tail = new THREE.Group(); tail.position.set(0, .72, -.46); b.add(tail);
      if (furry) { mesh(md, RSPH, F1, tail, 0, -.1, -.1, .07, .07, .2, -1.2); mesh(md, RSPH, F2, tail, 0, -.26, -.18, .06, .06, .14, -1.5); } else for (let i = 0; i < 3; i++) mesh(md, RCYL, F2, tail, 0, -i * .07, -.07 - i * .1, .03 - i * .006, .14, .03 - i * .006, -1.2 + i * .2);
      md.legs = [[-.1, .26, 1], [.1, .26, 1], [-.1, -.3, 0], [.1, -.3, 0]].map(([x, z, front]) => { const p = new THREE.Group(); p.position.set(x, .62, z); b.add(p);
        if (front) limb(md, p, [[0, 0, 0], [0, -.28, .02], [0, -.56, .0]], .055, F1, F2); else limb(md, p, [[0, 0, 0], [0, -.22, -.08], [0, -.4, .02], [0, -.56, -.02]], .06, F1, F2);
        mesh(md, RSPH, F2, p, 0, -.58, .03, .05, .035, .07); return p; });
      if (frost) { const ice = shiny(md, '#bfeeff', .55); for (let i = 0; i < 6; i++) mesh(md, OCT, ice, b, (i % 2 ? .04 : -.04), .9 - Math.abs(i - 2) * .02, .2 - i * .1, .035, .1 + (2.5 - Math.abs(i - 2.5)) * .03, .035, -.3, 0, (i % 2 ? .3 : -.3)); }
      if (fire) { const fl = shiny(md, '#ff8a2a', 1); for (let i = 0; i < 6; i++) mesh(md, RCONE, fl, b, 0, .9 - Math.abs(i - 2.5) * .02, .2 - i * .1, .045, .16, .04, -.4); mesh(md, RCONE, fl, tail, 0, -.3, -.28, .06, .2, .05, -1.4); }
      if (star) for (let i = 0; i < 6; i++) mesh(md, OCT, shiny(md, '#fff4d8', 1), b, Math.cos(i * 1.3) * .22, .66 + Math.sin(i * 2.2) * .14, Math.sin(i * 1.3) * .35, .025, .04, .025);
      if (a === 'griffin') { const root = new THREE.Group(); root.position.set(0, .8, .05); b.add(root); for (const sx of [-1, 1]) { const p = new THREE.Group(); root.add(p); smoothWing(md, p, sx, .6, false, c2, lam(md, c2), 0); mergeWing(md, p, c2, c2, 0); md.wings.push(p); }
        mesh(md, RSPH, shiny(md, '#f6f2ea'), hd, 0, .04, .02, .16, .15, .17); mesh(md, RCONE, shiny(md, '#f2c040'), hd, 0, -.02, .2, .07, .2, .06, Math.PI / 2 + .35); mesh(md, RCONE, shiny(md, '#ffffff'), hd, 0, .16, -.12, .08, .2, .04, -.6); }
      { const FM = [F1, F2, belly], r0 = shade(c1, dk - 30), t0 = shade(c1, dk + 40), k = key === 'pet_unicorn' ? .45 : 1; furBody(md, b, FM, 260, .06 * k, r0, t0); furBody(md, nk, FM, 260, .06 * k, r0, t0); furBody(md, hd, FM, 180, .02 * k, r0, t0); furBody(md, tail, FM, 260, .07 * k, r0, t0); for (const l of md.legs) furBody(md, l, FM, 200, .025 * k, r0, t0); }
      md.beastV2 = true; break;
    } else {
      md.quad = true; mesh(md, BOX, M1, b, 0, .48, 0, .32, .3, .72); const hd = new THREE.Group(); hd.position.set(0, .58, .4); b.add(hd); md.head = hd;
      mesh(md, BOX, M1, hd, 0, .04, .06, .24, .22, .26); mesh(md, BOX, M2, hd, 0, -.02, .22, .14, .12, .16); for (const s of [-1, 1]) { mesh(md, CONE, M2, hd, s * .08, .2, 0, .05, .12, .04); mesh(md, BOX, EYE, hd, s * .07, .08, .19, .04, .03, .01); }
      if (key === 'pet_unicorn') mesh(md, CONE, lam(md, '#ffe08a', true), hd, 0, .22, .16, .03, .22, .03, .6);
      mesh(md, BOX, M2, b, 0, .55, -.45, .07, .07, .32, .5);
      md.legs = legs([[-.11, .25], [.11, .25], [-.11, -.25], [.11, -.25]], .36, .09);
      if (a === 'griffin') { const geo = new THREE.ShapeGeometry(wingShape(false)); md.geos.push(geo); const wm = lam(md, c2); wm.side = THREE.DoubleSide; const root = new THREE.Group(); root.position.set(0, .62, .05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .55, .55, .55); p.add(w); md.wings.push(p); } }
      break; }
    case 'spider': case 'scarab': if (roundOn) { // aranha e escaravelho novos: corpo em duas partes, oito (ou seis) pernas articuladas, olhos brilhando, presas
      md.quad = true; md.crawl = true; const sc = a === 'scarab', big = /aracnia|khepri/.test(key), venom = /venom/.test(key), gold = key === 'khepri';
      const C1 = shiny(md, gold ? '#d8a83a' : shade(c1, 22), gold ? .15 : 0), C2 = shiny(md, gold ? '#8a5a1a' : c2), GL = shiny(md, venom ? '#8dff4a' : c3 === c1 ? '#8dff4a' : c3, 1), hair = lam(md, shade(c1, -15));
      if (!sc) { // cefalotórax, cintura e abdômen grande com desenho brilhando
        mesh(md, RSPH, C1, b, 0, .3, .1, .2, .15, .22); mesh(md, RCYL, C2, b, 0, .32, -.06, .05, .08, .05, Math.PI / 2);
        mesh(md, RSPH, C1, b, 0, .4, -.32, .32, .28, .38, -.25); 
        for (let i = 0; i < 3; i++) mesh(md, RBOX, GL, b, 0, .64 - i * .06, -.18 - i * .13, .24 - i * .05, .03, .05, -.25 - i * .15, 0, 0); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(md, RSPH0, GL, b, sx * (.2 - i * .02), .52 - i * .03, -.22 - i * .14, .03, .02, .03);
        mesh(md, OCT, GL, b, 0, .52, -.55, .06, .1, .04, 1.2);
        for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2; mesh(md, RCONE, hair, b, Math.cos(an) * .28, .45 + Math.sin(an * 2) * .08, -.32 + Math.sin(an) * .3, .015, .08, .015, Math.sin(an) * .8, 0, -Math.cos(an) * .8); }
      } else { // carapaça abaulada com risco no meio, chifre e manchas
        mesh(md, RSPH, C2, b, 0, .26, -.08, .3, .14, .38); mesh(md, RSPH, C1, b, 0, .32, -.1, .32, .22, .4); mesh(md, RBOX, C2, b, 0, .5, -.1, .015, .04, .72);
        for (const sx of [-1, 1]) for (let i = 1; i < 4; i++) mesh(md, RBOX, C2, b, sx * i * .075, .5 - i * i * .012, -.1, .012, .02, .66 - i * .08, 0, 0, sx * i * .2); // estrias da carapaça
        for (const m of [C1, C2]) { m.shininess = 26; m.specular.set('#2a2622'); } // quitina acetinada, sem brilho de plástico
        for (const [x, z] of [[-.15, -.2], [.15, -.2], [-.12, .06], [.12, .06]]) mesh(md, RSPH, GL, b, x, .44, z, .05, .03, .06);
        mesh(md, RSPH, C1, b, 0, .3, .28, .14, .1, .1);
        if (gold) { mesh(md, TOR, shiny(md, '#ffd76a', .6), b, 0, .62, -.1, .22, .22, .22); mesh(md, RSPH, shiny(md, '#ff9a2a', .9), b, 0, .62, -.1, .14, .14, .04); }
      }
      const hd = new THREE.Group(); hd.position.set(0, sc ? .32 : .32, sc ? .36 : .28); b.add(hd); md.head = hd;
      if (!sc) { cuteEyes(md, hd, .045, .06, .04, .045, venom ? '#8dff4a' : c3 === c1 ? '#ff4a4a' : c3, true, true); for (const [x, y] of [[-.09, .02], [.09, .02], [-.06, .11], [.06, .11], [-.025, .13], [.025, .13]]) mesh(md, RSPH0, GL, hd, x, y, .02, .018, .018, .015); }
      else cuteEyes(md, hd, .06, .03, .05, .035, gold ? '#ffd76a' : c3 === c1 ? '#ffd76a' : c3, true, true);
      for (const sx of [-1, 1]) { mesh(md, RSPH, C2, hd, sx * .04, -.05, .07, .035, .05, .04); mesh(md, RCONE, shiny(md, '#f2ead8'), hd, sx * .035, -.11, .1, .018, .08, .018, Math.PI + .5, 0, sx * .2); if (sc) mesh(md, RCONE, C2, hd, sx * .06, -.03, .12, .02, .14, .02, Math.PI / 2 + .3, 0, sx * .6); }
      if (sc) mesh(md, RCONE, C1, hd, 0, .12, .06, .04, .2, .04, .7);
      const rows = sc ? [.2, .02, -.18] : [.2, .12, .04, -.04];
      rows.forEach((z, r) => { for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * .12, .3, z); b.add(p); const yaw = (sc ? [.6, 0, -.6] : [.75, .25, -.25, -.75])[r]; p.rotation.y = -sx * yaw; p.userData.y0 = p.rotation.y;
        const L = sc ? .62 : 1.05; limb(md, p, [[0, 0, 0], [sx * .2 * L, sc ? .1 : .2 * L, 0], [sx * .42 * L, sc ? 0 : .05, 0], [sx * .5 * L, -.3, 0]], sc ? .045 : .03, r % 2 ? C2 : C1, C2);
        mesh(md, RSPH0, C2, p, sx * .5 * L, -.31, 0, .025, .02, .025); md.legs.push(p); } });
      if (venom) for (const sx of [-1, 1]) mesh(md, RSPH, GL, hd, sx * .035, -.17, .12, .012, .02, .012);
      if (!sc) { furBody(md, b, [C1], 300, .055, shade(c1, -35), shade(c1, 25)); for (const lg of md.legs) furBody(md, lg, [C1, C2], 260, .028, shade(c1, -30), shade(c1, 20)); } // aranha peluda (0.62)
      else for (const lg of md.legs) skinBody(md, lg, [C1, C2], 'plate', 300, .03); // patas em gomos
      if (big && !sc) { const bone = shiny(md, '#e0d8c0'); for (let i = 0; i < 7; i++) { const an = (i - 3) * .32; mesh(md, RCONE, bone, b, Math.sin(an) * .22, .66, -.26 + Math.cos(an) * .05, .03, .18, .03, -.2, 0, -an * .8); }
        const egg = shiny(md, '#dfe6c8', .1); for (const [x, z] of [[-.26, -.5], [.24, -.52], [0, -.66], [-.14, -.7], [.16, -.7]]) mesh(md, RSPH, egg, b, x, .08, z, .08, .09, .08); }
      break;
    } else {
      md.quad = true; const sc = a === 'scarab'; mesh(md, SPH, M1, b, 0, .32, -.2, sc ? .3 : .26, sc ? .2 : .22, sc ? .34 : .3); mesh(md, SPH, M2, b, 0, .28, .12, .16, .13, .16);
      const hd = new THREE.Group(); hd.position.set(0, .28, .26); b.add(hd); md.head = hd; for (const s of [-1, 1]) mesh(md, SPH0, EYE, hd, s * .05, .04, .06, .03, .03, .03);
      if (sc) mesh(md, CONE, M2, hd, 0, .12, .05, .04, .2, .04, .7);
      for (let i = 0; i < (sc ? 6 : 8); i++) { const s = i % 2 ? 1 : -1, row = Math.floor(i / 2), p = new THREE.Group(); p.position.set(s * .12, .3, .14 - row * (sc ? .16 : .11)); b.add(p); mesh(md, BOX, M2, p, s * .16, .04, 0, .3, .035, .035, 0, 0, s * .5); mesh(md, BOX, M2, p, s * .3, -.12, 0, .035, .3, .035, 0, 0, -s * .25); md.legs.push(p); }
      break; }
    case 'toad': if (roundOn) { // sapo de verdade (0.57): corpo achatado e largo, olhos saltados no topo, boca larga, pernas de trás compridas e dobradas, pele úmida com manchas
      md.quad = true; const S1 = shiny(md, '#4a6a32'), S2 = shiny(md, '#6a8a44'), SP = shiny(md, '#26361a'), BL = shiny(md, '#b8b08a');
      mesh(md, RSPH, S1, b, 0, .28, -.02, .34, .2, .36, -.15); mesh(md, RSPH, BL, b, 0, .2, .06, .28, .13, .3, -.1);
      const hd = new THREE.Group(); hd.position.set(0, .36, .26); b.add(hd); md.head = hd; mesh(md, RSPH, S1, hd, 0, 0, 0, .3, .14, .2); mesh(md, RBOX, shiny(md, '#1a1410'), hd, 0, -.05, .17, .4, .02, .03); mesh(md, RSPH, BL, hd, 0, -.08, .08, .22, .07, .12);
      for (const sx of [-1, 1]) { mesh(md, RSPH, S2, hd, sx * .15, .12, -.02, .085, .08, .085); const e = new THREE.Group(); e.position.set(sx * .15, .17, .02); hd.add(e); mesh(md, RSPH0, shiny(md, '#e0b020', .6), e, 0, 0, .02, .06, .06, .05); mesh(md, RSPH0, shiny(md, '#0a0806'), e, 0, 0, .06, .05, .018, .02); mesh(md, RSPH0, shiny(md, '#ffffff', 1), e, -.02, .02, .07, .012, .012, .01); }
      for (let i = 0; i < 10; i++) mesh(md, RSPH, SP, b, Math.cos(i * 2.1) * .22, .4 + Math.sin(i * 1.3) * .04, -.05 + Math.sin(i * 2.1) * .22, .05 + (i % 3) * .015, .02, .05 + (i % 2) * .02);
      for (let i = 0; i < 6; i++) mesh(md, RSPH0, S2, b, (i % 2 ? .1 : -.1) + Math.sin(i) * .05, .46, -.2 + i * .06, .025, .02, .025);
      md.legs = [];
      for (const sx of [-1, 1]) { const fl = new THREE.Group(); fl.position.set(sx * .2, .22, .22); b.add(fl); limb(md, fl, [[0, 0, 0], [sx * .08, -.12, .06], [sx * .1, -.2, .14]], .045, S1, S2); for (const t of [-1, 0, 1]) mesh(md, RSPH0, S2, fl, sx * .1 + t * .04, -.21, .19, .025, .012, .04); md.legs.push(fl);
        const bl = new THREE.Group(); bl.position.set(sx * .26, .22, -.2); b.add(bl); limb(md, bl, [[0, 0, 0], [sx * .18, .08, .1], [sx * .2, -.12, -.18], [sx * .28, -.2, .08]], .07, S1, S2); for (const t of [-1, 0, 1]) mesh(md, RSPH0, S2, bl, sx * .3 + t * .05, -.21, .14, .03, .012, .06); md.legs.push(bl); }
      skinBody(md, b, [S1, S2], 'wart', 420, .03); for (const m of [S1, S2, SP, BL]) { m.shininess = 38; m.specular.set('#3a3d30'); } // pele úmida com verrugas (0.62)
      md.h = .6; break;
    }
    // falls through
    case 'slime': {
      const sl = a === 'slime', m = sl ? new THREE.MeshLambertMaterial({ color: c1, transparent: true, opacity: .82, flatShading: true }) : M1; if (sl) md.mats.push(m);
      mesh(md, SPH, m, b, 0, .32, 0, .42, .32, .42); md.head = b; for (const s of [-1, 1]) mesh(md, SPH0, EYE, b, s * .13, sl ? .42 : .55, .3, .05, .05, .05);
      if (!sl) { for (const s of [-1, 1]) { mesh(md, SPH0, M2, b, s * .14, .55, .22, .1, .1, .1); mesh(md, BOX, M2, b, s * .32, .1, .1, .14, .1, .3); } }
      break; }
    case 'wisp': case 'ghost': {
      md.float = true; md.hover = .45;
      if (a === 'wisp' && roundOn) { // fadinha: corpinho de luz com rosto, quatro asas de borboleta transparentes, antenas e pó brilhante
        const core = shiny(md, c1, .9), tint = shiny(md, c2, .6);
        mesh(md, RSPH, core, b, 0, .52, 0, .14, .15, .14); mesh(md, RSPH, tint, b, 0, .34, -.02, .07, .14, .07); mesh(md, RCONE, tint, b, 0, .2, -.02, .06, .14, .06, Math.PI);
        cuteEyes(md, b, .05, .55, .1, .035, c3 === c1 ? '#7a3aff' : c3, false); mesh(md, RSPH, shiny(md, '#ff8ab0', .4), b, 0, .49, .135, .02, .012, .01);
        for (const sx of [-1, 1]) { mesh(md, RCYL, tint, b, sx * .05, .72, .02, .008, .14, .008, -.3, 0, sx * -.4); mesh(md, RSPH, core, b, sx * .085, .79, .045, .025, .025, .025); }
        const ell = (w: number, h: number) => { const sh = new THREE.Shape(); sh.absellipse(0, 0, w, h, 0, Math.PI * 2, false, 0); const g = new THREE.ShapeGeometry(sh, 16); md.geos.push(g); return g; };
        const up = ell(.22, .15), lo = ell(.14, .1), wm = new THREE.MeshBasicMaterial({ color: c3 === c1 ? '#c8a8ff' : c3, transparent: true, opacity: .55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), wr = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }); md.mats.push(wm as any, wr as any);
        const root = new THREE.Group(); root.position.set(0, .5, -.06); b.add(root);
        for (const sx of [-1, 1]) { const p = new THREE.Group(); root.add(p); const u = new THREE.Mesh(up, wm); u.position.set(sx * .2, .1, 0); u.rotation.z = sx * .5; p.add(u); const lw = new THREE.Mesh(lo, wm); lw.position.set(sx * .15, -.1, 0); lw.rotation.z = sx * -.6; p.add(lw);
          const r1 = new THREE.Mesh(up, wr); r1.scale.setScalar(.35); r1.position.set(sx * .24, .12, .002); p.add(r1); md.wings.push(p); }
        for (let i = 0; i < 6; i++) mesh(md, OCT, core, b, Math.cos(i * 1.1) * .2, .2 + i * .06, Math.sin(i * 1.1) * .15, .015, .025, .015);
      }
      else if (a === 'wisp') { mesh(md, SPH, lam(md, c1, true), b, 0, .5, 0, .18, .18, .18); mesh(md, CONE, lam(md, c2, true), b, 0, .3, -.06, .08, .3, .08, Math.PI); const geo = new THREE.ShapeGeometry(wingShape(false)); md.geos.push(geo); const wm = new THREE.MeshBasicMaterial({ color: c3, transparent: true, opacity: .6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }); md.mats.push(wm as any); const root = new THREE.Group(); root.position.set(0, .55, -.05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); const w = new THREE.Mesh(geo, wm); w.scale.set(s * .3, .3, .3); p.add(w); md.wings.push(p); } }
      else { const rm = new THREE.MeshLambertMaterial({ color: c1, transparent: true, opacity: .8, flatShading: true }); md.mats.push(rm); mesh(md, CONE, rm, b, 0, .45, 0, .3, .8, .3, Math.PI); const hd = new THREE.Group(); hd.position.y = .82; b.add(hd); md.head = hd; mesh(md, SPH, lam(md, c2), hd, 0, .05, 0, .17, .19, .17); for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .06, .06, .15, .04, .03, .01);
        md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .2, .68, 0); b.add(p); mesh(md, BOX, rm, p, 0, -.16, .04, .08, .34, .08); return p; }); }
      break; }
    case 'golem': if (roundOn) { // colosso de rochas facetadas: ombros enormes, punhos grandes, núcleo brilhando, cristais (gelo, lava, ouro)
      const frost = /^golem$|frost|glacius|crystal/.test(key), lava = /magma|lava|vulkan/.test(key), au = /gold/.test(key);
      const rk = (c: string) => { const m = new THREE.MeshLambertMaterial({ color: c, flatShading: true }); md.mats.push(m); return m; };
      const R1 = rk(frost ? '#a8c4dc' : lava ? '#54383a' : au ? '#c9a44c' : c1), R2 = rk(frost ? '#7a98b8' : lava ? '#3a2626' : au ? '#9a7a32' : c2);
      const glow = frost ? '#7fe3ff' : lava ? '#ff6a1c' : au ? '#fff1a8' : c3, G1 = shiny(md, glow, 1), ice = shiny(md, frost ? '#d8f6ff' : lava ? '#ffb03a' : '#ffe08a', frost ? .45 : .9);
      md.legs = [-1, 1].map(sx => { const p = new THREE.Group(); p.position.set(sx * .17, .36, 0); b.add(p); mesh(md, DOD, R2, p, 0, -.12, 0, .15, .2, .16); mesh(md, DOD, R1, p, 0, -.3, .04, .17, .1, .2); return p; });
      mesh(md, DOD, R2, b, 0, .44, 0, .26, .16, .2); mesh(md, DOD, R1, b, 0, .7, 0, .38, .3, .3, .2, .3, 0); mesh(md, DOD, R1, b, 0, .88, -.04, .34, .2, .26, 0, .8, 0);
      mesh(md, OCT, G1, b, 0, .7, .26, .07, .1, .05); for (const [x, y, r] of [[-.14, .62, .7], [.16, .78, -.5], [-.05, .5, .2]]) mesh(md, BOX, G1, b, x, y, .27, .012, .14, .01, 0, 0, r);
      const hd = new THREE.Group(); hd.position.set(0, 1.04, .16); b.add(hd); md.head = hd; mesh(md, DOD, R1, hd, 0, .02, 0, .18, .15, .16); mesh(md, BOX, R2, hd, 0, .1, .13, .26, .05, .07);
      for (const sx of [-1, 1]) { mesh(md, RSPH, G1, hd, sx * .07, .03, .15, .04, .03, .02); }
      md.arms = [-1, 1].map(sx => { const p = new THREE.Group(); p.position.set(sx * .44, .88, 0); b.add(p);
        mesh(md, DOD, R1, p, 0, .04, 0, .2, .18, .2); mesh(md, DOD, R2, p, 0, -.22, 0, .13, .18, .13); mesh(md, DOD, R1, p, 0, -.5, .04, .2, .2, .2, .3, .5, 0);
        for (let i = 0; i < 3; i++) mesh(md, OCT, ice, p, sx * (.02 + i * .05), .2 + (i === 1 ? .06 : 0), -.04 + i * .04, .05, .13 + (i === 1 ? .06 : 0), .05, 0, 0, -sx * (.3 + i * .25));
        return p; });
      if (frost) for (let i = 0; i < 4; i++) mesh(md, OCT, ice, b, (i - 1.5) * .12, 1.04, -.18, .05, .14 + (i % 2) * .05, .05, -.4);
      if (lava) for (let i = 0; i < 5; i++) mesh(md, RSPH, G1, b, Math.cos(i * 1.4) * .3, .55 + i * .08, Math.sin(i * 1.4) * .2 + .05, .04, .04, .04);
      skinBody(md, b, [R1, R2], 'rock', 55, .1); // lascas e pedrinhas soltas na rocha (0.62)
      md.h = 1.15; break;
    } else {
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
      md.legs = legs([[-.14, .22], [.14, .22], [-.14, -.22], [.14, -.22]], .3, roundOn ? .14 : .09); if (roundOn) for (const lg of md.legs) mesh(md, RSPH, M2, lg, 0, -.3, .04, .09, .06, .11);
      if (!/skyserpent|icewyrm|hydraqueen/.test(key)) { const geo = new THREE.ShapeGeometry(wingShape(true)); md.geos.push(geo); const wm = new THREE.MeshLambertMaterial({ color: c2, side: THREE.DoubleSide, flatShading: true }); md.mats.push(wm); const root = new THREE.Group(); root.position.set(0, .62, .05); b.add(root); for (const s of [-1, 1]) { const p = new THREE.Group(); root.add(p); if (roundOn) { smoothWing(md, p, s, .75, true, c2, wm, 0); mergeWing(md, p, c2, c2, 0); } else { const w = new THREE.Mesh(geo, wm); w.scale.set(s * .75, .75, .75); w.castShadow = true; p.add(w); } md.wings.push(p); } }
      if (roundOn && !/bone/.test(key)) { skinBody(md, b, [M1], 'scale', 300, .07); skinBody(md, b, [M2], 'plate', 160, .08); } // escamas e placas na barriga (0.62)
      break; }
    case 'treant': {
      md.legs = legs([[-.12, 0], [.12, 0]], .3, .14); mesh(md, CYL, M1, b, 0, .62, 0, .22, .7, .2); mesh(md, SPH, lam(md, c2), b, 0, 1.1, 0, .42, .36, .4); mesh(md, SPH, lam(md, shade(c2, 14)), b, .22, 1.2, .1, .26, .22, .26);
      const hd = new THREE.Group(); hd.position.set(0, .8, .2); b.add(hd); md.head = hd; for (const s of [-1, 1]) mesh(md, BOX, EYE, hd, s * .07, 0, 0, .05, .04, .02);
      md.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * .22, .85, 0); b.add(p); mesh(md, BOX, M1, p, s * .1, -.2, 0, .08, .45, .08, 0, 0, s * .4); mesh(md, BOX, M1, p, s * .25, -.38, .05, .05, .2, .05, 0, 0, s * .9); return p; });
      break; }
  }
  if (roundOn) { // 0.56: rostos com olhos grandes e brilhantes, como a gelatina
    const ey = c3 === c1 ? '#ffd76a' : c3;
    if (a === 'toad' && false) { cuteEyes(md, b, .14, .66, .26, .08, '#ffd23a', false); mesh(md, RSPH, shiny(md, shade(c1, 35)), b, 0, .22, .2, .34, .2, .26); mesh(md, RBOX, shiny(md, '#2a1418'), b, 0, .4, .4, .3, .025, .04); for (let i = 0; i < 6; i++) mesh(md, RSPH, shiny(md, shade(c1, -30)), b, Math.cos(i * 1.7) * .3, .5 + Math.sin(i) * .08, Math.sin(i * 1.7) * .25 - .05, .05, .03, .05); }
    if (a === 'treant' && md.head) { cuteEyes(md, md.head, .085, .02, .06, .075, '#c6ff7a', true, true); mesh(md, RSPH, shiny(md, '#1a1008'), md.head, 0, -.14, .07, .08, .05, .03); for (let i = 0; i < 5; i++) { const an = i / 5 * Math.PI * 2; mesh(md, RCONE, M1, b, Math.cos(an) * .2, .1, Math.sin(an) * .2, .07, .25, .07, Math.sin(an) * .9, 0, -Math.cos(an) * .9); } for (let i = 0; i < 4; i++) mesh(md, RSPH, lam(md, '#6a9a3a'), b, (i - 1.5) * .12, .9 + (i % 2) * .1, .2, .06, .04, .05); }
    if (a === 'ghost' && md.head) cuteEyes(md, md.head, .065, .06, .12, .05, ey, true, true);
    if (a === 'dragon' && md.head) { cuteEyes(md, md.head, .09, .08, .16, .065, ey, true, true); for (let i = 0; i < 5; i++) mesh(md, RBOX, shiny(md, shade(c2, 25)), b, 0, .3, .26 - i * .14, .22, .03, .1); }
  }
  mobLook(md, key, b, cols);
  const hh = md.quad ? h * .95 : h; b.scale.setScalar(a === 'golem' ? hh / 1.05 : a === 'treant' ? hh / 1.3 : md.beastV2 ? hh * .95 : md.quad ? hh * 1.25 : hh);
  if (emiss) for (const m of md.mats) if (m.emissive && !(m as any).userData.glow) { m.emissive.set(emiss); m.emissiveIntensity = .35; }
  md.h = (md.float ? h + md.hover : h); const sw = md.quad ? h * 1.1 : h * .7; md.shadow.scale.set(sw, 1, sw * (md.quad ? 1.2 : .8)); md.hover *= h; return md;
}
/** Junta as peças de cada parte do corpo (pernas, braços, tronco...) num só desenho com cor por vértice:
 *  de ~30 para ~8 chamadas de desenho por personagem, o que mais pesa no celular. */
function bakeModel(md: Mdl) {
  md.g.updateMatrixWorld(true);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !md.smooth }), groups = new Map<THREE.Object3D, THREE.Mesh[]>();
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
  if (md.cloth) { md.cloth.mesh.removeFromParent(); md.cloth.mesh.geometry.dispose(); (md.cloth.mesh.material as THREE.Material).dispose(); }
  for (const m of md.mats) m.dispose(); for (const g of md.geos) if (!sharedGeo.has(g)) g.dispose();
  if (md.spr) (md.spr.material as THREE.Material).dispose(); if (md.beam) (md.beam.material as THREE.Material).dispose();
  if (md.pet) disposeMdl(md.pet); if (md.mount) disposeMdl(md.mount);
  if (md.pup) { md.pup.mixer.stopAllAction(); md.pup.mixer.uncacheRoot(md.pup.mixer.getRoot()); }
}

// ---------- modelos prontos (glTF) para heróis e monstros humanoides ----------
/** Modelo de cada classe e a cor das artes do Canva por cima. */
const CLASS_RIG: Record<string, { m: string; tint: string; mix: number; atk: string; cloth?: [number, number]; to?: string; grey?: string }> = {
  dark_warrior: { m: 'knight', tint: '#7c88b0', mix: .5, atk: '2H_Melee_Attack_Slice' },
  spell_knight: { m: 'barbarian', tint: '#ffffff', mix: 0, atk: '1H_Melee_Attack_Slice_Diagonal', cloth: [185, 222], to: '#b8343a' },
  arcane_wizard: { m: 'mage', tint: '#ffffff', mix: 0, atk: 'Spellcast_Shoot', cloth: [225, 265], to: '#3e5ad8', grey: '#3c5cc8' },
  mystic_archer: { m: 'rogue', tint: '#ffffff', mix: 0, grey: '#3c7a3a', atk: '2H_Ranged_Shoot', cloth: [130, 195] },
  shadow_summoner: { m: 'rogue_hooded', tint: '#ffffff', mix: 0, grey: '#3a2460', atk: 'Spellcast_Shoot', cloth: [130, 195], to: '#6a3cb0' },
};
/** Monstros humanoides que usam os mesmos modelos (esqueletos, cavaleiros, magos, elfos), com cor e arma próprias. */
const MOB_RIG: Record<string, { m: string; tint?: string; w?: string; wings?: string; mix?: number; noHat?: boolean; swap?: MD.Swap }> = {
  skeleton: { m: 'skel_warrior', w: 'w_sword_12' }, bonearcher: { m: 'skel_rogue', w: 'w_bow_26' }, cryptknight: { m: 'skel_warrior', tint: '#8a94b8', w: 'w_gsword_44' },
  vorgath: { m: 'skel_warrior', tint: '#6a5a84', w: 'w_gsword_56', mix: .7 }, deathknight: { m: 'skel_warrior', tint: '#5a5a78', w: 'w_gsword_210' }, wraith: { m: 'skel_rogue', tint: '#8fa8ff', w: 'w_scepter_210' },
  morthul: { m: 'skel_mage', tint: '#9affc8', w: 'w_staff_240' }, dunemummy: { m: 'skel_minion', tint: '#e0c890', w: 'w_mace_90' },
  elf: { m: 'rogue', tint: '#a8e070', w: 'w_bow_12' }, shadowelf: { m: 'rogue_hooded', tint: '#5a4a90', w: 'w_bow_240' },
  sentinel: { m: 'knight', tint: '#eeeef4', w: 'w_spear_56', mix: .4 }, abyssknight: { m: 'knight', tint: '#4ac8c0', w: 'w_gsword_270' }, chaoslord: { m: 'knight', tint: '#e04a5a', w: 'w_axe_300' },
  rubyknight: { m: 'knight', tint: '#ff3a4a', w: 'w_sword_340' }, astralknight: { m: 'knight', tint: '#9ab4ff', w: 'w_spear_340' }, titansmith: { m: 'barbarian', tint: '#ff9a5a', w: 'w_mace_340' }, emberlord: { m: 'barbarian', tint: '#ff6a2c', w: 'w_axe_340' },
  pyros: { m: 'barbarian', tint: '#ff7a3c', w: 'w_gsword_210' }, kaorth: { m: 'barbarian', tint: '#c02a3a', w: 'w_axe_340', mix: .7 }, sanguis: { m: 'barbarian', tint: '#a01a2a', w: 'w_gsword_340', mix: .7 },
  archon: { m: 'knight', tint: '#ffd76a', w: 'w_spear_90', wings: 'wing_arcane_wizard_2' }, eternalarchon: { m: 'knight', tint: '#fff2b0', w: 'w_spear_340', wings: 'wing_arcane_wizard_2' },
  seraph: { m: 'mage', tint: '#fff4d8', w: 'w_staff_56', wings: 'wing_arcane_wizard_1' }, frostseraph: { m: 'mage', tint: '#cfeeff', w: 'w_staff_150', wings: 'wing_arcane_wizard_1' }, voidseraph: { m: 'mage', tint: '#9a88ff', w: 'w_staff_340', wings: 'wing_arcane_wizard_2' },
  fallenangel: { m: 'mage', tint: '#c8c0d8', w: 'w_staff_340', wings: 'wing_shadow_summoner_2' }, azrael: { m: 'mage', tint: '#8a8aa0', w: 'w_scepter_340', wings: 'wing_shadow_summoner_2' },
  boss: { m: 'mage', tint: '#bfe0ff', w: 'w_staff_26', mix: .5 }, pyromancer: { m: 'mage', tint: '#ff7a4a', w: 'w_staff_180' }, swamphag: { m: 'mage', tint: '#8ab850', w: 'w_scepter_120' },
  bloodmage: { m: 'mage', tint: '#ff4a5a', w: 'w_staff_340' }, nebulawitch: { m: 'mage', tint: '#c8a0ff', w: 'w_scepter_340' }, cosmara: { m: 'mage', tint: '#f0d8ff', w: 'w_staff_340', wings: 'wing_arcane_wizard_2' },
  imp: { m: 'rogue_hooded', tint: '#b04030', w: 'w_sword_12', wings: 'wing_shadow_summoner_1', mix: .8, swap: { h0: 80, h1: 200, to: '#8a2a1a' } }, chaosimp: { m: 'rogue_hooded', tint: '#e0304a', w: 'w_sword_44', wings: 'wing_shadow_summoner_2', mix: .8, swap: { h0: 80, h1: 200, to: '#a01a3a' } },
  ashdemon: { m: 'barbarian', tint: '#6a5a5a', w: 'w_axe_44', mix: .75, noHat: true, swap: { h0: 0, h1: 360, to: '#5a4a4a', grey: '#7a6a6a' } },
  nihilus: { m: 'rogue_hooded', tint: '#3a3448', w: 'w_scepter_340', mix: .8 }, voidking: { m: 'rogue_hooded', tint: '#e8e8ff', w: 'w_scepter_340' },
};
/** Golpe de cada tipo de arma. */
const ATK_OF: Record<string, string> = { sword: '1H_Melee_Attack_Slice_Diagonal', gsword: '2H_Melee_Attack_Slice', axe: '1H_Melee_Attack_Chop', mace: '1H_Melee_Attack_Chop', spear: '2H_Melee_Attack_Chop', staff: 'Spellcast_Shoot', scepter: 'Spellcast_Shoot', bow: '2H_Ranged_Shoot', crossbow: '2H_Ranged_Shoot' };
/** Prende a arma montada por código na mão do modelo (a lâmina aponta para +y do osso da mão). */
function puppetWeapon(md: Mdl, p: MD.Puppet, look: Look, cls: string) {
  const wt = weaponType(look, cls), hand = MD.attach(p, wt === 'bow' ? p.handL : p.handR); if (!hand) return wt;
  const outer = new THREE.Group(); outer.rotation.set(0, Math.PI, 0); hand.add(outer); const W = new THREE.Group(); outer.add(W); heroWeapon(md, look, cls, W);
  const keepRot = wt === 'bow'; if (!keepRot) W.rotation.set(0, 0, 0); if (wt === 'bow' || wt === 'crossbow') outer.scale.setScalar(1.45); if (wt === 'staff' || wt === 'scepter') W.position.y = -.25;
  return wt;
}
/** Detalhes das artes presos aos ossos: chifres do Dark Warrior, olhos no capuz do Shadow Summoner, orbe do mago, bola de fogo do Spell Knight, espírito da arqueira. */
function puppetExtras(md: Mdl, p: MD.Puppet, cls: string, helm = false) {
  const hd = MD.attach(p, p.head), hl = MD.attach(p, p.handL), ch = MD.attach(p, p.chest);
  if (cls === 'spell_knight' && hd && !helm) { const st = lam(md, '#9aa4b8'), gd = lam(md, '#d9a640'); mesh(md, HALF, st, hd, 0, .52, -.04, .49, .44, .51); mesh(md, TOR, gd, hd, 0, .53, -.04, .49, .51, .5, Math.PI / 2); mesh(md, RBOX, lam(md, '#b8343a'), hd, 0, .95, -.08, .08, .14, .55); mesh(md, RBOX, gd, hd, 0, .7, .44, .06, .18, .05); }
  if (cls === 'dark_warrior' && hd) { const horn = lam(md, '#d9cdb0'); for (const s of [-1, 1]) { mesh(md, CONE, horn, hd, s * .44, .6, 0, .07, .26, .07, 0, 0, -s * 1.05); mesh(md, CONE, horn, hd, s * .6, .76, 0, .045, .18, .045, 0, 0, -s * .35); } }
  if (cls === 'arcane_wizard' && hl) { mesh(md, SPH0, glowM(md, '#8fe8ff'), hl, 0, .06, 0, .08, .08, .08); mesh(md, TOR, glowM(md, '#4fb8ff'), hl, 0, .06, 0, .1, .1, .1, Math.PI / 2); }
  if (cls === 'spell_knight' && hl) { mesh(md, SPH, glowM(md, '#ff7a2c'), hl, 0, .08, 0, .11, .11, .11); mesh(md, SPH0, glowM(md, '#ffd27a'), hl, 0, .08, 0, .065, .065, .065); }
  if (cls === 'mystic_archer' && ch) { mesh(md, SPH, glowM(md, '#b8ffd8'), ch, -.55, .5, .1, .08, .08, .08); mesh(md, CONE, glowM(md, '#6dff9c'), ch, -.55, .38, .1, .04, .16, .04, Math.PI); }
}
/** Equipamento vestido aparece no boneco (0.58): elmo no lugar do chapéu, ombreiras e pedra no peito, joelheiras e botas com bico. */
// ---------- elmos e armaduras com o tema de cada set (0.58.1) ----------
// cada set tem o seu desenho: nemes de faraó na Esfinge, orelhas e presas nos bichos, chifres, bicos e penas nas aves, capuz nos espectros...
const HELM_STYLE: Record<string, string> = {
  sphinx: 'nemes', oracle: 'nemes', djinn: 'turban', mummy: 'wrap',
  wolf: 'beast', fox: 'beast', kitsune: 'beast', bear: 'beast', lion: 'beast', tiger: 'beast', boar: 'beast', cerbero: 'beast', behemoth: 'beast', chimera: 'beast', manticore: 'beast',
  minotaur: 'horns', demon: 'horns', titan: 'horns', rhino: 'horns', mammoth: 'horns', colosso: 'horns', apocalipse: 'horns', pesadelo: 'horns',
  falcon: 'bird', owl: 'bird', griffin: 'bird', phoenix: 'bird', hummingbird: 'bird', peacock: 'bird', aguia: 'bird', pegasus: 'bird', grifoguerra: 'bird',
  deer: 'antler', cervoastral: 'antler', unicorn: 'antler',
  salamander: 'reptile', serpent: 'reptile', basilisk: 'reptile', dragon: 'reptile', wyvern: 'reptile', hydra: 'reptile', axolotl: 'reptile', leviata: 'reptile', kraken: 'reptile', scorpion: 'reptile', spider: 'reptile', bat: 'reptile',
  skull: 'spirit', lich: 'spirit', necromante: 'spirit', reaper: 'spirit', banshee: 'spirit',
  arcanjo: 'celest', valquiria: 'celest', paladino: 'celest', eclipse: 'celest', nebulosa: 'celest', infinito: 'celest', aurora: 'celest',
};
function themeHelm(md: Mdl, hd: THREE.Object3D, sk: string, mt: THREE.Material, tr: THREE.Material, gm: THREE.Material) {
  const st = HELM_STYLE[sk]; if (!st) return false;
  const S = SETS[sk], dk = shiny(md, shade(S.color, -35), .03), wh = shiny(md, '#f2ead6', .08), red = shiny(md, '#2a0c0c');
  const cap = (k = 1, m = mt) => { mesh(md, HALF, m, hd, 0, .48, -.03, .6 * k, .58 * k, .62 * k); mesh(md, TOR, tr, hd, 0, .5, -.03, .55 * k, .57 * k, .2, Math.PI / 2); for (const sx of [-1, 1]) { mesh(md, RBOX, m, hd, sx * .53 * k, .33, .12, .1, .38, .34, -.1, 0, sx * .1); mesh(md, RBOX, tr, hd, sx * .55 * k, .33, .12, .03, .3, .3, -.1, 0, sx * .1); } mesh(md, RBOX, m, hd, 0, .32, -.44 * k, .86 * k, .38, .14, .18); };
  const brow = (m = tr) => { mesh(md, RBOX, m, hd, 0, .64, .52, .62, .07, .1, -.2); mesh(md, RBOX, m, hd, 0, .76, .48, .07, .22, .06, -.35); };
  const skullFace = (par: THREE.Object3D, x: number, y: number, z: number, k: number) => { mesh(md, RSPH, wh, par, x, y, z, .36 * k, .3 * k, .2 * k); for (const sx of [-1, 1]) { mesh(md, RSPH0, red, par, x + sx * .13 * k, y, z + .15 * k, .085 * k, .075 * k, .04 * k); mesh(md, RSPH0, gm, par, x + sx * .13 * k, y, z + .17 * k, .03 * k, .03 * k, .02 * k); } mesh(md, OCT, red, par, x, y - .1 * k, z + .17 * k, .035 * k, .05 * k, .02 * k); for (let i = 0; i < 5; i++) mesh(md, RBOX, wh, par, x + (i - 2) * .055 * k, y - .2 * k, z + .1 * k, .04 * k, .07 * k, .04 * k); };
  const fan = (n: number, x: number, y: number, z: number, len: number, spread: number, m: THREE.Material, rx = -.35, w = .07, m2?: THREE.Material) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * spread; mesh(md, RCONE, m2 && i % 2 ? m2 : m, hd, x + Math.sin(a) * .12, y, z, w * 1.25, len * 1.4 * (1 - Math.abs(a) * .2), w * .6, rx, 0, -a); } };
  const horn = (pts: (sx: number) => number[][], r: number, m: THREE.Material, tip?: THREE.Material) => { for (const sx of [-1, 1]) { const P = pts(sx); limb(md, hd, P, r, m); const a = P[P.length - 2], b = P[P.length - 1]; V0.fromArray(a); V1.fromArray(b); const d = V1.clone().sub(V0).normalize(); const o = mesh(md, RCONE, tip ?? m, hd, b[0] + d.x * .05, b[1] + d.y * .05, b[2] + d.z * .05, r * .6, .12, r * .6); o.quaternion.setFromUnitVectors(UPV, d); } };
  switch (st) {
    case 'nemes': { // toucado de faraó: listras, abas caindo nos ombros, cobra na testa e barba cerimonial
      const gd = mt, bl = tr, R0 = .6, C = .46; mesh(md, HALF, gd, hd, 0, C, -.03, R0, .62, R0 + .02);
      for (let i = 0; i < 4; i++) { const dy = .08 + i * .12, r = Math.sqrt(R0 * R0 - (dy * R0 / .62) ** 2); mesh(md, TOR, bl, hd, 0, C + dy, -.03, r - .045, r - .045, .22, Math.PI / 2); }
      mesh(md, RBOX, gd, hd, 0, .5, .55, .7, .1, .07, -.08); mesh(md, RBOX, bl, hd, 0, .5, .59, .72, .035, .02, -.08);
      for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * .5, .46, .16); g.rotation.set(-.12, 0, sx * .14); hd.add(g);
        mesh(md, RBOX, gd, g, 0, -.3, 0, .12, .66, .34); for (let i = 0; i < 6; i++) mesh(md, RBOX, bl, g, sx * .005, -.04 - i * .1, 0, .13, .04, .35); mesh(md, RBOX, bl, g, 0, -.64, 0, .14, .05, .36); }
      mesh(md, RSPH, gd, hd, 0, .28, -.42, .62, .5, .2); for (let i = 0; i < 3; i++) mesh(md, TOR, bl, hd, 0, .42 - i * .14, -.38, .5 - i * .06, .3, .4, .15);
      if (sk === 'oracle') { mesh(md, COIN, shiny(md, '#ffcf3a', 1), hd, 0, 1.28, -.08, .32, .04, .32, Math.PI / 2); mesh(md, TOR, bl, hd, 0, 1.28, -.06, .34, .34, .3); for (const sx of [-1, 1]) mesh(md, RCONE, gd, hd, sx * .24, 1.1, -.05, .07, .36, .04, 0, 0, sx * .35); }
      else { limb(md, hd, [[0, .56, .6], [0, .7, .66], [0, .84, .62]], .035, gd); mesh(md, RSPH, gd, hd, 0, .9, .62, .1, .13, .035); mesh(md, RSPH, bl, hd, 0, .9, .64, .06, .09, .02); for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .03, .95, .66, .015, .015, .01); }
      for (let i = 0; i < 5; i++) mesh(md, RCYL, i % 2 ? bl : gd, hd, 0, .12 - i * .06, .5 + i * .012, .055 - i * .004, .06, .055 - i * .004, .12);
      return true; }
    case 'turban': { mesh(md, RSPH, mt, hd, 0, .66, -.03, .6, .5, .62); for (let i = 0; i < 5; i++) mesh(md, TOR, i % 2 ? shiny(md, shade(S.color, 30), .05) : mt, hd, 0, .52 + i * .11, -.03, .62 - i * .07, .64 - i * .07, 1.1, Math.PI / 2 + (i % 2 ? .18 : -.14), 0, i * .5);
      mesh(md, RSPH, mt, hd, 0, 1.05, -.03, .3, .22, .3); mesh(md, TOR, tr, hd, 0, .62, .52, .14, .14, .4); mesh(md, OCT, gm, hd, 0, .66, .64, .1, .15, .06);
      for (let i = 0; i < 3; i++) mesh(md, RCONE, i === 1 ? tr : shiny(md, '#ffffff', .2), hd, (i - 1) * .06, 1.0, .5, .05, .55, .02, -.5, 0, (i - 1) * -.3); return true; }
    case 'wrap': { mesh(md, HALF, mt, hd, 0, .46, -.02, .6, .62, .62); for (let i = 0; i < 6; i++) mesh(md, TOR, i % 2 ? dk : mt, hd, 0, .5 + i * .09, -.02, .6 - i * .07, .6 - i * .07, .45, Math.PI / 2 + (i % 2 ? .15 : -.12), 0, i * .4);
      for (const sx of [-1, 1]) mesh(md, RBOX, mt, hd, sx * .3, .4, .5, .3, .08, .05, 0, 0, sx * .5); mesh(md, OCT, gm, hd, 0, .76, .58, .08, .1, .05); mesh(md, RBOX, mt, hd, .35, .1, .3, .08, .45, .06, .1, 0, .4); return true; }
    case 'beast': { // capacete com cara de bicho: orelhas, focinho na testa e presas
      cap(1.02); brow();
      const big = sk === 'fox' || sk === 'kitsune', round = sk === 'bear' || sk === 'tiger', pointed = sk === 'wolf' || sk === 'cerbero' || big;
      if (pointed) for (const sx of [-1, 1]) { mesh(md, RCONE, mt, hd, sx * .34, 1.0, -.05, big ? .14 : .11, big ? .42 : .32, .07, 0, 0, -sx * .35); mesh(md, RCONE, big ? wh : dk, hd, sx * .33, .98, -.0, big ? .08 : .06, big ? .3 : .22, .03, 0, 0, -sx * .35); }
      if (round) for (const sx of [-1, 1]) { mesh(md, RSPH, mt, hd, sx * .4, .95, -.05, .14, .14, .07); mesh(md, RSPH, dk, hd, sx * .4, .95, -.0, .08, .08, .04); }
      if (sk === 'tiger') for (let i = 0; i < 5; i++) mesh(md, RBOX, shiny(md, '#1d1620'), hd, (i - 2) * .16, .85, .3 - Math.abs(i - 2) * .12, .04, .2, .1, -.6, 0, (i - 2) * .3);
      if (sk === 'lion' || sk === 'chimera' || sk === 'manticore' || sk === 'behemoth') for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; mesh(md, RCONE, tr, hd, Math.sin(a) * .62, .5 + Math.cos(a) * .55, -.12, .1, .32, .06, 0, 0, -a); }
      if (sk === 'boar' || sk === 'behemoth') for (const sx of [-1, 1]) horn(s => [[s * .3, .4, .45], [s * .42, .46, .62], [s * .44, .62, .7]], .045, wh);
      if (sk === 'behemoth' || sk === 'chimera' || sk === 'manticore') horn(s => [[s * .3, .9, .05], [s * .55, 1.0, -.1], [s * .7, .9, -.3], [s * .72, .72, -.32]], .06, dk, tr);
      mesh(md, RSPH, mt, hd, 0, .78, .46, .2, .14, .2); mesh(md, RSPH0, dk, hd, 0, .82, .64, .07, .05, .04); for (const sx of [-1, 1]) mesh(md, RCONE, wh, hd, sx * .14, .62, .55, .03, .12, .03, Math.PI);
      if (big) fan(sk === 'kitsune' ? 9 : 3, 0, .7, -.6, .55, .3, mt, -2.1, .1, wh);
      if (sk === 'cerbero') for (const sx of [-1, 1]) { mesh(md, RSPH, mt, hd, sx * .6, .55, .1, .16, .14, .18); mesh(md, RSPH, mt, hd, sx * .62, .52, .27, .09, .07, .1); mesh(md, RSPH0, gm, hd, sx * .66, .6, .25, .03, .03, .02); for (const t of [-1, 1]) mesh(md, RCONE, mt, hd, sx * .6 + t * .07, .72, .06, .04, .12, .03); }
      for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .12, .8, .62, .035, .03, .02);
      return true; }
    case 'horns': { cap(1.03, dk); mesh(md, RBOX, mt, hd, 0, .66, .47, .6, .12, .1, -.15); for (const sx of [-1, 1]) mesh(md, RBOX, mt, hd, sx * .44, .34, .26, .1, .36, .3, 0, 0, sx * .12);
      if (sk === 'minotaur') horn(s => [[s * .42, .78, .05], [s * .7, .86, .12], [s * .86, 1.04, .22], [s * .84, 1.24, .26]], .08, wh, tr);
      else if (sk === 'demon' || sk === 'pesadelo') horn(s => [[s * .3, .92, .0], [s * .5, 1.12, -.1], [s * .62, 1.12, -.34], [s * .56, .9, -.44], [s * .6, .74, -.32]], .075, dk, tr);
      else if (sk === 'rhino') { const o = mesh(md, RCONE, wh, hd, 0, .95, .56, .1, .36, .1, .5); void o; mesh(md, RCONE, wh, hd, 0, 1.1, .3, .07, .2, .07, .3); }
      else if (sk === 'mammoth') { horn(s => [[s * .3, .34, .5], [s * .4, .2, .74], [s * .38, .3, .98], [s * .24, .5, 1.04]], .05, wh); for (let i = 0; i < 12; i++) { const a = (i - 5.5) * .25; mesh(md, RCONE, shiny(md, '#6a4a30'), hd, Math.sin(a) * .5, .95, -.1 - Math.abs(a) * .05, .1, .28, .06, -.5, 0, -a); } }
      else for (let i = 0; i < 7; i++) { const a = (i - 3) * .32; mesh(md, OCT, i % 2 ? tr : dk, hd, Math.sin(a) * .5, .98 + Math.cos(a) * .12, -.05, .07, .28 - Math.abs(i - 3) * .03, .07, 0, 0, -a * 1.1); }
      if (sk === 'titan' || sk === 'colosso' || sk === 'apocalipse') horn(s => [[s * .4, .82, .0], [s * .66, .98, -.05], [s * .8, 1.24, -.1]], .07, dk, tr);
      mesh(md, RBOX, gm, hd, 0, .6, .53, .38, .03, .02); for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .14, .6, .54, .045, .03, .02);
      return true; }
    case 'bird': { cap(1.02); mesh(md, RCONE, tr, hd, 0, .82, .58, .09, .34, .08, Math.PI / 2 + .6);
      if (sk === 'hummingbird') mesh(md, RCONE, tr, hd, 0, .78, .78, .03, .5, .03, Math.PI / 2 + .25);
      for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .2, .8, .5, .05, .04, .03);
      if (sk === 'owl') { for (const sx of [-1, 1]) { mesh(md, TOR, tr, hd, sx * .2, .78, .5, .14, .14, .3); fan(3, sx * .3, 1.0, .0, .3, .2, mt, .1, .06); } }
      else if (sk === 'phoenix') fan(7, 0, 1.0, -.15, .75, .22, shiny(md, '#ffb13d', .9), -.6, .09, shiny(md, '#ff5a2a', .9));
      else if (sk === 'peacock') { fan(9, 0, 1.0, -.25, .7, .2, mt, -.5, .07); for (let i = 0; i < 9; i++) { const a = (i - 4) * .2; mesh(md, RSPH0, gm, hd, Math.sin(a) * .5, 1.3 - Math.abs(a) * .2, -.45, .06, .06, .03); } }
      else if (sk === 'pegasus') { for (const sx of [-1, 1]) fan(4, sx * .5, .7, -.05, .45, .25, shiny(md, '#ffffff', .2), -.4, .07, tr); fan(5, 0, 1.0, -.1, .4, .1, tr, -1, .08); }
      else fan(5, 0, 1.0, -.15, sk === 'aguia' ? .55 : .42, .16, sk === 'aguia' ? wh : tr, -.8, .08, mt);
      if (sk === 'falcon' || sk === 'griffin' || sk === 'grifoguerra' || sk === 'aguia') for (const sx of [-1, 1]) fan(3, sx * .52, .6, -.05, .35, .2, mt, -.5, .06, tr);
      return true; }
    case 'antler': { cap(1.0); brow();
      if (sk === 'unicorn') { for (let i = 0; i < 5; i++) mesh(md, RCONE, i % 2 ? gm : wh, hd, 0, 1.0 + i * .1, .42 + i * .045, .09 - i * .014, .16, .09 - i * .014, .4); fan(6, 0, .95, -.25, .5, .12, tr, -1.3, .08, mt); }
      else { const a = sk === 'cervoastral' ? gm : shiny(md, '#d8c49a'); horn(s => [[s * .25, .92, -.02], [s * .42, 1.12, -.1], [s * .55, 1.34, -.16]], .045, a); for (const sx of [-1, 1]) { limb(md, hd, [[sx * .42, 1.12, -.1], [sx * .6, 1.16, .02]], .03, a); limb(md, hd, [[sx * .5, 1.26, -.14], [sx * .4, 1.44, -.1]], .025, a); limb(md, hd, [[sx * .55, 1.34, -.16], [sx * .72, 1.42, -.2]], .022, a); }
        for (const sx of [-1, 1]) mesh(md, RCONE, mt, hd, sx * .44, .82, -.02, .08, .2, .04, 0, 0, -sx * 1.1); }
      mesh(md, OCT, gm, hd, 0, .84, .5, .06, .09, .04); return true; }
    case 'reptile': { cap(1.02); brow(); for (let i = 0; i < 5; i++) mesh(md, SPH, dk, hd, (i - 2) * .2, .75, .38 - Math.abs(i - 2) * .14, .1, .03, .1, -.6, 0, (i - 2) * .4);
      if (sk === 'serpent') { mesh(md, RSPH, mt, hd, 0, .62, -.38, .72, .7, .1, .2); mesh(md, RSPH, tr, hd, 0, .62, -.33, .5, .5, .08, .2); }
      else if (sk === 'axolotl') for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(md, RCONE, tr, hd, sx * .55, .45 + i * .15, -.05, .07, .36, .04, 0, 0, -sx * (1.2 + (i - 1) * .4));
      else if (sk === 'hydra') for (let i = 0; i < 3; i++) { const x = (i - 1) * .34, h = i === 1 ? .12 : 0; limb(md, hd, [[x, .9, -.1], [x * 1.3, 1.15 + h, -.08], [x * 1.45, 1.32 + h, .05]], .08, mt, tr); mesh(md, RSPH, mt, hd, x * 1.45, 1.36 + h, .16, .12, .1, .17); mesh(md, RSPH, tr, hd, x * 1.45, 1.31 + h, .2, .09, .04, .13); for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, x * 1.45 + sx * .06, 1.41 + h, .25, .022, .022, .02); mesh(md, RCONE, tr, hd, x * 1.45, 1.46 + h, .08, .03, .14, .03, -.8); }
      else if (sk === 'scorpion') { limb(md, hd, [[0, .9, -.4], [0, 1.3, -.55], [0, 1.7, -.38], [0, 1.8, -.02], [0, 1.66, .26]], .13, mt, tr); mesh(md, RSPH, tr, hd, 0, 1.48, .24, .08, .07, .1); mesh(md, RCONE, gm, hd, 0, 1.38, .34, .05, .22, .05, 2.5); for (const sx of [-1, 1]) limb(md, hd, [[sx * .4, .6, .35], [sx * .55, .62, .6], [sx * .4, .66, .78]], .05, mt, tr); }
      else if (sk === 'spider') { for (let i = 0; i < 6; i++) mesh(md, RSPH0, gm, hd, (i % 3 - 1) * .13, .86 + Math.floor(i / 3) * .1, .5 - Math.floor(i / 3) * .06, .04, .04, .03); for (const sx of [-1, 1]) horn(s => [[s * .4, .8, .1], [s * .62, 1.0, .1], [s * .7, .74, .2]], .03, dk); }
      else if (sk === 'bat') for (const sx of [-1, 1]) { mesh(md, RCONE, mt, hd, sx * .4, 1.02, -.05, .18, .5, .05, 0, 0, -sx * .45); mesh(md, RCONE, tr, hd, sx * .39, 1.0, -.01, .1, .36, .02, 0, 0, -sx * .45); }
      else if (sk === 'kraken' || sk === 'leviata') { for (let i = 0; i < 6; i++) { const a = (i - 2.5) * .5, x = Math.sin(a) * .5, z = -Math.cos(a) * .3 - .1; limb(md, hd, [[x, .45, z], [x * 1.2, .2, z * 1.3], [x * 1.1, -.05, z * 1.5], [x * .9, -.18, z * 1.2]], .06, mt, tr); } if (sk === 'leviata') fan(5, 0, 1.0, -.1, .5, .18, tr, -.7, .09, gm); }
      else if (sk === 'salamander') fan(5, 0, .98, -.1, .4, .2, shiny(md, '#ff8a2a', .7), -.7, .07, tr);
      else if (sk === 'basilisk') { for (let i = 0; i < 7; i++) { const a = (i - 3) * .35; mesh(md, RCONE, tr, hd, Math.sin(a) * .5, 1.0 - Math.abs(a) * .1, -.05, .07, .4 - Math.abs(i - 3) * .05, .05, 0, 0, -a); } mesh(md, OCT, gm, hd, 0, .9, .5, .08, .12, .05); }
      else { horn(s => [[s * .3, .9, -.05], [s * .5, 1.05, -.3], [s * .55, 1.1, -.55]], .06, dk, tr); fan(4, 0, .95, -.3, .35, .1, tr, -1.2, .09); if (sk === 'wyvern') for (const sx of [-1, 1]) fan(3, sx * .5, .65, -.05, .3, .25, tr, -.3, .06); }
      for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .16, .72, .55, .045, .025, .02);
      return true; }
    case 'spirit': { const hood = sk === 'reaper' || sk === 'banshee' || sk === 'necromante';
      if (hood) { mesh(md, HALF, dk, hd, 0, .42, -.05, .7, .78, .72); mesh(md, TOR, tr, hd, 0, .46, .54, .38, .44, .1); mesh(md, RCONE, dk, hd, 0, .95, -.45, .3, .6, .2, -1.2); mesh(md, RBOX, dk, hd, 0, .3, -.55, .9, .7, .12, .25); for (const sx of [-1, 1]) mesh(md, RBOX, dk, hd, sx * .55, .25, .1, .12, .5, .4, -.1, 0, sx * .12);
        for (const sx of [-1, 1]) mesh(md, RSPH0, gm, hd, sx * .15, .6, .5, .05, .035, .02);
        if (sk === 'banshee') for (let i = 0; i < 5; i++) mesh(md, RBOX, shiny(md, S.trim, .5, .55), hd, (i - 2) * .22, .1, -.4, .14, .7, .03, .1, 0, (i - 2) * .1);
        if (sk === 'necromante') skullFace(hd, 0, 1.02, .3, .45);
        return true; }
      cap(1.0, dk); brow(); skullFace(hd, 0, .9, .44, .62);
      if (sk === 'lich') for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; mesh(md, RCONE, tr, hd, Math.sin(a) * .5, 1.05, Math.cos(a) * .1 - .05, .06, .35 - Math.abs(i - 3) * .03, .04, 0, 0, -a); mesh(md, RSPH0, gm, hd, Math.sin(a) * .5, 1.25 - Math.abs(i - 3) * .02, Math.cos(a) * .1 - .05, .03, .03, .03); }
      else { mesh(md, TOR, tr, hd, 0, 1.1, -.1, .22, .22, .3, 0, 0, 0); mesh(md, RSPH, gm, hd, -.06, 1.1, -.1, .16, .16, .04); }
      return true; }
    case 'celest': { if (sk === 'valquiria' || sk === 'paladino') { cap(1.03); mesh(md, RBOX, mt, hd, 0, .46, .44, .56, .5, .1); mesh(md, RBOX, red, hd, 0, .58, .5, .4, .03, .02); mesh(md, RBOX, tr, hd, 0, .5, .5, .05, .4, .02);
        if (sk === 'valquiria') for (const sx of [-1, 1]) fan(4, sx * .56, .75, -.05, .55, .25, shiny(md, '#ffffff', .25), -.5, .08, tr); else fan(7, 0, 1.0, -.15, .5, .08, shiny(md, '#c8202a', .1), -1.2, .07); return true; }
      if (sk === 'arcanjo') { mesh(md, TOR, gm, hd, 0, 1.3, -.05, .32, .32, .3, Math.PI / 2); for (const sx of [-1, 1]) fan(4, sx * .48, .7, -.05, .38, .25, shiny(md, '#ffffff', .25), -.4, .06, tr); mesh(md, RBOX, tr, hd, 0, .68, .5, .56, .05, .04, -.15); mesh(md, OCT, gm, hd, 0, .72, .55, .05, .08, .03); return true; }
      // coroas de mago: tiara com joias e astros flutuando
      mesh(md, TOR, tr, hd, 0, .7, -.02, .56, .58, .45, Math.PI / 2 + .08); for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; mesh(md, RCONE, tr, hd, Math.sin(a) * .55, .86, Math.cos(a) * .5 - .02, .055, .28 - Math.abs(i - 3) * .04, .04, -.15, 0, -a * .25); }
      mesh(md, OCT, gm, hd, 0, .8, .6, .08, .13, .05);
      if (sk === 'eclipse') { mesh(md, RSPH, shiny(md, '#120a1e'), hd, 0, 1.4, -.05, .16, .16, .16); mesh(md, TOR, gm, hd, 0, 1.4, -.05, .2, .2, .25); }
      else if (sk === 'nebulosa') for (let i = 0; i < 5; i++) { const a = i * 1.26; mesh(md, OCT, gm, hd, Math.sin(a) * .5, 1.25 + Math.cos(a * 2) * .08, Math.cos(a) * .4, .05, .07, .05); }
      else if (sk === 'infinito') for (const sx of [-1, 1]) mesh(md, TOR, gm, hd, sx * .16, 1.35, -.05, .16, .16, .25);
      else for (let i = 0; i < 5; i++) mesh(md, OCT, gm, hd, (i - 2) * .14, 1.12 + (2 - Math.abs(i - 2)) * .08, .02, .04, .14 + (2 - Math.abs(i - 2)) * .04, .03);
      return true; }
  }
  return false;
}
/** Ombreiras e peitoral com o tema do set. */
function themeArmor(md: Mdl, p: MD.Puppet, bn: (n: string) => THREE.Object3D | null, sk: string, mt: THREE.Material, tr: THREE.Material, gm: THREE.Material) {
  const st = HELM_STYLE[sk]; if (!st) return false; const S = SETS[sk], dk = shiny(md, shade(S.color, -35), .03), wh = shiny(md, '#f2ead6', .08);
  for (const side of ['l', 'r']) { const g = MD.attach(p, bn('upperarm.' + side)); if (!g) continue; const sx = side === 'l' ? 1 : -1;
    mesh(md, RSPH, mt, g, 0, .05, 0, .3, .22, .3); mesh(md, TOR, tr, g, 0, -.03, 0, .29, .29, .2, Math.PI / 2);
    if (st === 'nemes' || st === 'turban' || st === 'wrap') { for (let i = 0; i < 3; i++) mesh(md, TOR, i % 2 ? mt : tr, g, 0, .08 + i * .06, 0, .27 - i * .06, .27 - i * .06, .25, Math.PI / 2); }
    else if (st === 'beast') for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(md, RCONE, sk === 'lion' || sk === 'bear' || sk === 'mammoth' ? tr : wh, g, Math.sin(a) * .26, .16, Math.cos(a) * .26, .07, .16, .05, Math.cos(a) * .9, 0, -Math.sin(a) * .9); }
    else if (st === 'horns' || st === 'reptile') for (let i = 0; i < 3; i++) mesh(md, RCONE, st === 'horns' ? dk : tr, g, 0, .22, (i - 1) * .14, .06, .26 - Math.abs(i - 1) * .06, .06, (i - 1) * .4, 0, sx * .5);
    else if (st === 'bird' || (st === 'celest' && (sk === 'arcanjo' || sk === 'valquiria'))) for (let i = 0; i < 4; i++) mesh(md, RCONE, i % 2 ? tr : shiny(md, '#ffffff', .2), g, sx * .08, .02, -.1 + i * .07, .06, .34, .02, .2, 0, sx * (1.3 + i * .12));
    else if (st === 'spirit') { mesh(md, RSPH, wh, g, sx * .05, .24, .0, .13, .11, .12); for (const t of [-1, 1]) mesh(md, RSPH0, gm, g, sx * .05 + t * .045, .25, .1, .025, .025, .015); }
    else if (st === 'antler') mesh(md, RCONE, tr, g, 0, .28, 0, .05, .22, .05, 0, 0, sx * .4);
    else { mesh(md, OCT, gm, g, 0, .26, 0, .07, .1, .07); } }
  const ch = MD.attach(p, p.chest); if (ch) {
    if (st === 'nemes') { for (let i = 0; i < 3; i++) mesh(md, TOR, i % 2 ? tr : mt, ch, 0, .52, .1, .42 + i * .07, .42 + i * .07, .4, Math.PI / 2 - .5); mesh(md, OCT, gm, ch, 0, .32, .42, .09, .13, .05); for (const sx of [-1, 1]) mesh(md, RSPH0, tr, ch, sx * .2, .36, .38, .05, .05, .03); }
    else if (st === 'spirit') { mesh(md, RSPH, wh, ch, 0, .34, .4, .13, .11, .06); for (const t of [-1, 1]) mesh(md, RSPH0, gm, ch, t * .045, .35, .45, .025, .025, .015); }
    else if (st === 'beast') { mesh(md, RSPH, tr, ch, 0, .34, .4, .13, .13, .05); mesh(md, OCT, gm, ch, 0, .34, .45, .06, .08, .03); for (const sx of [-1, 1]) mesh(md, RCONE, wh, ch, sx * .1, .24, .43, .025, .1, .025, Math.PI); }
    else mesh(md, OCT, gm, ch, 0, .35, .42, .09, .13, .05); }
  return true;
}
function puppetGear(md: Mdl, p: MD.Puppet, look: Look, cls: string) {
  const bn = (n: string) => p.root.getObjectByName(n) ?? p.root.getObjectByName(n.replace('.', '')) ?? null;
  const setOf = (k?: string) => k ? SETS[k] : undefined, glowC = (k?: string) => setOf(k)?.trim ?? '#7fe3ff';
  if (look.helm) { const hd = MD.attach(p, p.head); if (hd) { const c1 = setOf(look.helmSet)?.color ?? look.helm, c2 = setOf(look.helmSet)?.trim ?? shade(look.helm, 40), mt = shiny(md, c1, .05), tr = shiny(md, c2, .15), gm = shiny(md, glowC(look.helmSet), 1);
    if (look.helmSet && themeHelm(md, hd, look.helmSet, mt, tr, gm)) return void puppetGearRest(md, p, look, bn, setOf, glowC);
    mesh(md, HALF, mt, hd, 0, .5, -.02, .52, .5, .54); mesh(md, TOR, tr, hd, 0, .52, -.02, .52, .54, .4, Math.PI / 2); mesh(md, RBOX, tr, hd, 0, .98, -.04, .07, .1, .62);
    for (const sx of [-1, 1]) mesh(md, RBOX, mt, hd, sx * .46, .32, .1, .08, .34, .3, 0, 0, sx * .12);
    mesh(md, RBOX, tr, hd, 0, .62, .48, .5, .08, .06); mesh(md, RBOX, gm, hd, 0, .62, .52, .36, .025, .02);
    if (cls === 'arcane_wizard') { mesh(md, OCT, gm, hd, 0, .86, .44, .08, .12, .05); for (const sx of [-1, 1]) mesh(md, RCONE, tr, hd, sx * .3, .98, .1, .05, .3, .05, 0, 0, -sx * .5); }
    else if (cls === 'mystic_archer') for (const sx of [-1, 1]) mesh(md, RCONE, shiny(md, '#7ae07a', .3), hd, sx * .45, .8, -.1, .06, .42, .03, -.4, 0, -sx * 1);
    else if (cls === 'shadow_summoner') for (let i = 0; i < 5; i++) { const a = (i - 2) * .45; mesh(md, RCONE, tr, hd, Math.sin(a) * .42, 1, Math.cos(a) * .1, .06, .28, .06, 0, 0, -a * .5); }
    else if (cls === 'spell_knight') for (let i = 0; i < 6; i++) mesh(md, RSPH0, gm, hd, 0, 1.05 + Math.sin(i) * .04, .2 - i * .12, .07, .1, .08); } }
  puppetGearRest(md, p, look, bn, setOf, glowC);
}
function puppetGearRest(md: Mdl, p: MD.Puppet, look: Look, bn: (n: string) => THREE.Object3D | null, setOf: (k?: string) => (typeof SETS)[string] | undefined, glowC: (k?: string) => string) {
  if (look.armor && look.armorSet) { const c1 = setOf(look.armorSet)?.color ?? look.armor, c2 = setOf(look.armorSet)?.trim ?? shade(look.armor, 40), mt = shiny(md, c1, .05), tr = shiny(md, c2, .15);
    if (!themeArmor(md, p, bn, look.armorSet, mt, tr, shiny(md, glowC(look.armorSet), 1))) {
    for (const side of ['l', 'r']) { const g = MD.attach(p, bn('upperarm.' + side)); if (g) { mesh(md, RSPH, mt, g, 0, .05, 0, .3, .24, .3); mesh(md, TOR, tr, g, 0, -.02, 0, .29, .29, .2, Math.PI / 2); mesh(md, RSPH0, tr, g, 0, .26, 0, .07, .07, .07); } }
    const ch = MD.attach(p, p.chest); if (ch) mesh(md, OCT, shiny(md, glowC(look.armorSet), 1), ch, 0, .35, .42, .09, .13, .05); } }
  if (look.pants && look.pantsSet) { const tr = shiny(md, setOf(look.pantsSet)?.trim ?? shade(look.pants, 40), .15);
    for (const side of ['l', 'r']) { const g = MD.attach(p, bn('lowerleg.' + side)); if (g) mesh(md, RSPH0, tr, g, 0, .0, .08, .06, .06, .04); } }
  if (look.boots && look.bootsSet) { const c1 = setOf(look.bootsSet)?.color ?? look.boots, c2 = setOf(look.bootsSet)?.trim ?? shade(look.boots, 40);
    const bm = shiny(md, c1, .05), bt = shiny(md, c2, .15), so = lam(md, '#2a1c14'); // 0.58.1: bota de verdade, cano justo na canela, pé coberto e sola reta
    for (const side of ['l', 'r']) { const g = MD.attach(p, bn('lowerleg.' + side)); if (g) { mesh(md, RCYL, bm, g, 0, .08, 0, .1, .16, .1); mesh(md, TOR, bt, g, 0, .01, 0, .1, .1, .25, Math.PI / 2); mesh(md, RSPH0, bt, g, 0, .03, .095, .025, .025, .014); }
      const f = MD.attach(p, bn('foot.' + side)); if (f) { const fg = new THREE.Group(); fg.rotation.x = -2.356; f.add(fg);
        mesh(md, RSPH, bm, fg, 0, -.06, .06, .125, .095, .18); mesh(md, RSPH, bm, fg, 0, -.078, .19, .105, .072, .1); mesh(md, RBOX, so, fg, 0, -.128, .09, .22, .035, .38); mesh(md, RBOX, bt, fg, 0, -.015, .1, .14, .025, .035, .4); } } }
}
// ---------- ícones do inventário renderizados dos modelos 3D (0.58) ----------
const ICON_KINDS = new Set(['weapon', 'helm', 'armor', 'pants', 'boots', 'wings', 'potion', 'jewel', 'box', 'pack', 'material', 'ring', 'amulet', 'pet']); // 0.65: armas também
let iconQ: string[] = [], iconRT: THREE.WebGLRenderTarget | null = null, iconScene: THREE.Scene | null = null, iconCam: THREE.PerspectiveCamera | null = null, iconsReady: (() => void) | null = null;
export function onIconsReady(cb: () => void) { iconsReady = cb; }
const ICON_S = 128, iconBuf = new Uint8Array(ICON_S * ICON_S * 4), B3 = new THREE.Box3(), V3 = new THREE.Vector3();
function iconTick() {
  if (!R || (!iconQ.length && !portQ.length)) return; const t0 = performance.now();
  if (!iconScene) { iconScene = new THREE.Scene(); iconScene.add(new THREE.HemisphereLight('#fff6e8', '#3a3048', 2.2)); const dl = new THREE.DirectionalLight('#ffffff', 2.4); dl.position.set(2, 4, 3); iconScene.add(dl); iconCam = new THREE.PerspectiveCamera(28, 1, .05, 50); iconRT = new THREE.WebGLRenderTarget(ICON_S, ICON_S); }
  const prevC = new THREE.Color(); R.getClearColor(prevC); const prevA = R.getClearAlpha(), prevRound = roundOn;
  while (iconQ.length && performance.now() - t0 < 6) { const key = iconQ.shift()!, d = ITEMS[key]; if (!d) continue; roundOn = true; let md = newMdl(), pet = false; let ok = false; try { if (d.kind === 'pet') { disposeMdl(md); md = MOUNTS.has(key) ? mountModel(key) : petModel(key); md.g.position.y = 0; pet = true; ok = true; } else ok = dropModel(md, d); } catch { ok = false; } roundOn = prevRound; // 0.60: pets e montarias também ganham ícone do modelo 3D
    if (!ok) { disposeMdl(md); continue; }
    md.shadow.visible = false; if (d.kind === 'weapon') md.g.rotation.set(.25, .35, .75 + Math.PI); else md.g.rotation.set(pet ? .2 : .35, pet ? .75 : -.7, 0); iconScene!.add(md.g); md.g.updateMatrixWorld(true); B3.setFromObject(pet && key === 'pet_dragon' && md.head ? md.head : md.g); if (pet && key === 'pet_dragon') B3.expandByScalar(.15); const c = B3.getCenter(V3.set(0, 0, 0)).clone(), sz = B3.getSize(V3).length();
    iconCam!.position.set(c.x, c.y + sz * .15, c.z + sz * 2.05); iconCam!.lookAt(c);
    R.setRenderTarget(iconRT); R.setClearColor(0x000000, 0); R.clear(); R.render(iconScene!, iconCam!); R.readRenderTargetPixels(iconRT!, 0, 0, ICON_S, ICON_S, iconBuf); R.setRenderTarget(null);
    const cvs = document.createElement('canvas'); cvs.width = cvs.height = ICON_S; const g = cvs.getContext('2d')!, im = g.createImageData(ICON_S, ICON_S);
    for (let y = 0; y < ICON_S; y++) for (let x = 0; x < ICON_S; x++) { const si = ((ICON_S - 1 - y) * ICON_S + x) * 4, di = (y * ICON_S + x) * 4, a = iconBuf[si + 3];
      for (let k = 0; k < 3; k++) { const v = a ? iconBuf[si + k] / a : 0; im.data[di + k] = Math.min(255, Math.round(Math.pow(Math.min(1, v), 1 / 2.2) * 255 * 1.05)); } im.data[di + 3] = a; }
    g.putImageData(im, 0, 0);
    setIconArt(key, cvs); iconScene!.remove(md.g); disposeMdl(md); }
  let portDone = false; // 0.65: retratos 3D do personagem vestindo um set, para a loja de sets
  while (portQ.length && MD.modelsReady() && performance.now() - t0 < 14) { const { key, look } = portQ.shift()!; try { const md = build({ id: -2, k: 'p', info: {}, x: 0, y: 0, hp: 1, dir: 0, moving: false, anim: 0, atkUntil: 0 }, look);
      if (md.pup) { md.pup.mixer.setTime(0); MD.play(md.pup, 'Idle', { fade: 0 }); md.pup.mixer.update(.8); } md.shadow.visible = false; md.g.rotation.set(0, -.45, 0); iconScene!.add(md.g); md.g.updateMatrixWorld(true);
      B3.setFromObject(md.g); const c = B3.getCenter(V3.set(0, 0, 0)).clone(), h = B3.max.y - B3.min.y; iconCam!.position.set(c.x, c.y + h * .06, c.z + h * 2.35); iconCam!.lookAt(c.x, c.y, c.z);
      if (!portRT) portRT = new THREE.WebGLRenderTarget(PORT_S, PORT_S); R.setRenderTarget(portRT); R.setClearColor(0x000000, 0); R.clear(); R.render(iconScene!, iconCam!); R.readRenderTargetPixels(portRT, 0, 0, PORT_S, PORT_S, portBuf); R.setRenderTarget(null);
      const cvs = document.createElement('canvas'); cvs.width = cvs.height = PORT_S; const g = cvs.getContext('2d')!, im = g.createImageData(PORT_S, PORT_S);
      for (let y = 0; y < PORT_S; y++) for (let x = 0; x < PORT_S; x++) { const si = ((PORT_S - 1 - y) * PORT_S + x) * 4, di = (y * PORT_S + x) * 4, a = portBuf[si + 3]; for (let k = 0; k < 3; k++) { const v = a ? portBuf[si + k] / a : 0; im.data[di + k] = Math.min(255, Math.round(Math.pow(Math.min(1, v), 1 / 2.2) * 255 * 1.05)); } im.data[di + 3] = a; }
      g.putImageData(im, 0, 0); portraits.set(key, cvs); iconScene!.remove(md.g); disposeMdl(md); portDone = true; } catch { portraits.set(key, document.createElement('canvas')); } }
  R.setClearColor(prevC, prevA); if ((!iconQ.length || portDone) && iconsReady && (portDone || !portQ.length)) iconsReady();
}
const PORT_S = 192, portBuf = new Uint8Array(PORT_S * PORT_S * 4), portQ: { key: string; look: Look }[] = [], portraits = new Map<string, HTMLCanvasElement>(); let portRT: THREE.WebGLRenderTarget | null = null;
/** Retrato 3D (cacheado) do personagem com o visual dado; devolve null enquanto não ficou pronto (o aviso de ícones prontos redesenha a loja). */
export function portrait(key: string, look: Look): HTMLCanvasElement | null { const c = portraits.get(key); if (c) return c.width ? c : null; if (!portQ.some(q => q.key === key)) portQ.push({ key, look }); return null; }
// ---------- montarias (0.58): Fenrir e dragão chinês com o jogador montado ----------
const MOUNTS = new Set(['pet_fenrir', 'pet_dragon']);
/** 0.64: alma das montarias. Olhos que piscam, cabeça que olha em volta, respiração, bigodes e juba no vento, brasas nas narinas,
 *  pérola flamejante girando, rugido de vez em quando (dragão); orelhas, cauda e boca ofegante (Fenrir). */
function animSoul(mt: Mdl, id: number, ts: number, moving: boolean, power: boolean) {
  const t = ts / 1000 + id * 1.7, blink = ((t + id * .37) % 3.9) < .13, br = Math.sin(t * 5.4);
  const so = (mt as any).soul, sf = (mt as any).soulF;
  if (so) { const cyc = (t + id) % 11, roar = power || (!moving && cyc > 9.6 && cyc < 10.6), rk = power ? 1 : roar ? Math.sin((cyc - 9.6) * Math.PI) : 0;
    for (const e of so.eyes) e.scale.y = blink ? .12 : 1;
    if (mt.head) { mt.head.rotation.y += Math.sin(t * .7) * .22 + Math.sin(t * 1.9 + 1) * .06; mt.head.rotation.x = so.hx0 + Math.sin(t * .55) * .06 - rk * .22; }
    so.jaw.rotation.x = so.jaw0 + (br * .5 + .5) * .05 + rk * .55;
    so.whisk.forEach((w: THREE.Object3D, i: number) => { const sx = i < 2 ? -1 : 1; w.rotation.x = Math.sin(t * 2.1 + i) * .18 + (moving ? .25 : 0); w.rotation.z = sx * Math.sin(t * 1.4 + i * .7) * .12; });
    so.mane.forEach((m: THREE.Object3D, i: number) => { m.rotation.x = Math.sin(t * 3 + i) * .12 - (moving ? .2 : 0); m.rotation.z = Math.sin(t * 2.3 + i * 2) * .08; });
    for (const s2 of so.breath as THREE.Object3D[]) s2.scale.set(1 + br * .03, 1 + br * .035, 1);
    so.glow.emissiveIntensity = .35 + (br * .5 + .5) * .3 + rk * .6;
    for (const m of so.embers as THREE.Mesh[]) { const u = ((t * 1.3 + m.userData.k / 3) % 1), big = 1 + rk * 2; m.position.set(m.userData.sx * (.05 + u * .03), .07 + u * .14, .35 + u * .12); m.scale.setScalar(Math.max(.001, (1 - u) * .018 * big)); }
    const pr = so.pearl as THREE.Group; pr.position.set(so.p0.x + Math.sin(t * .9) * .12, so.p0.y + Math.sin(t * 1.6) * .08, so.p0.z + Math.cos(t * .9) * .06); pr.rotation.y = t * 2.2;
    for (const f of so.flames as THREE.Mesh[]) f.scale.y = .16 * (.7 + .5 * Math.abs(Math.sin(t * 9 + f.userData.a * 3))); }
  if (sf) { for (const e of sf.eyes) e.scale.y = blink ? .12 : 1;
    sf.ears.forEach((ear: THREE.Object3D, i: number) => { const tw = ((t * 1.3 + i * .9) % 5) < .15; ear.rotation.z = (i ? -.2 : .2) + (tw ? (i ? -.35 : .35) : 0); ear.rotation.x = -.2 + Math.sin(t * 1.1 + i) * .05; });
    if (sf.tail) { sf.tail.rotation.y = Math.sin(t * (moving ? 9 : 3.2)) * (moving ? .2 : .35); sf.tail.rotation.x = moving ? -.15 : 0; }
    sf.jaw.rotation.x = sf.jaw0 + (power ? .45 : (br * .5 + .5) * (moving ? .2 : .08));
    if (mt.head) mt.head.rotation.y = Math.sin(t * .6) * .2 + Math.sin(t * 1.7) * .05; sf.bs0 ??= mt.body.scale.clone(); mt.body.scale.set(sf.bs0.x * (1 + br * .012), sf.bs0.y * (1 + br * .015), sf.bs0.z); }
}
function mountModel(key: string): Mdl {
  if (key === 'pet_fenrir') { const sp = petSprites(key)[0][0], cols = sampleCols(key, sp); roundOn = true; const md = creature(key, cols, 2.3); md.saddle = 1.1;
    const sd = new THREE.Group(); sd.position.set(0, .93, -.04); md.body.add(sd); mesh(md, RBOX, lam(md, '#5a3420'), sd, 0, 0, 0, .34, .06, .3); mesh(md, RBOX, shiny(md, '#d9a640', .2), sd, 0, .02, 0, .36, .03, .32); for (const sx of [-1, 1]) mesh(md, RBOX, lam(md, '#4a2a18'), sd, sx * .19, -.12, 0, .02, .24, .06);
    bakeModel(md); return md; }
  // dragão chinês (0.58.1): cabeça grande com chifres de cervo ramificados, bigodes longos, crina de fogo, boca com dentes;
  // corpo serpenteante que afina até a cauda, escamas, crista de espinhos, barriga em placas douradas, 4 patas com garras e tufo na cauda
  const mo0 = matteOn; matteOn = true; // escamas foscas (0.61)
  const md = newMdl(), b = md.body; md.float = true; md.hover = .55; md.segs = []; md.saddle = .2; b.scale.setScalar(1.6); b.position.z = .2;
  const R1 = shiny(md, '#c81e26', .1), SC = shiny(md, '#a3161e', .06), GB = shiny(md, '#f0be4a', .18), MN = shiny(md, '#ff8a22', .45), IV = shiny(md, '#efe3bd', .1), DK = shiny(md, '#1a0808'), TG = shiny(md, '#d0485a');
  const N = 18, d = .17; let prev: THREE.Object3D = b;
  const scales = (g: THREE.Object3D, r: number, len: number, i: number) => { for (const a of [-1.25, -.62, .62, 1.25]) mesh(md, SPH, SC, g, Math.sin(a) * r * .9, Math.cos(a) * r * .86, -len * .2 + (i % 2) * len * .2, r * .34, r * .09, r * .42, .25, 0, -a); };
  for (let i = 0; i < N; i++) { const g = new THREE.Group(), r = i < 3 ? .2 + .012 * i : .236 * Math.pow(1 - (i - 3) / (N - 2), .85) + .035; g.position.set(0, 0, i ? -d : .25); prev.add(g); prev = g; md.segs.push(g);
    g.userData.bx = i >= 4 ? Math.sin((i - 4) * .62) * .2 : 0; g.rotation.x = g.userData.bx;
    mesh(md, RSPH, R1, g, 0, 0, 0, r, r * .92, Math.max(d * .95, r * .85)); mesh(md, RBOX, GB, g, 0, -r * .6, 0, r * 1.2, r * .42, d * 1.02); scales(g, r, d, i);
    mesh(md, RCONE, i % 2 ? MN : GB, g, 0, r * .95, -d * .1, r * .26, r * (i < 8 ? 1 : .8), r * .14, -.5);
    if (i === 1 || i === 7) for (const sx of [-1, 1]) { const k = i === 1 ? 1 : .85, lg = new THREE.Group(); lg.position.set(sx * r * .82, -r * .3, 0); g.add(lg);
      limb(md, lg, [[0, 0, 0], [sx * .12 * k, -.1 * k, .07 * k], [sx * .15 * k, -.27 * k, .03 * k]], .05 * k, R1, GB);
      for (let f = 0; f < 3; f++) mesh(md, RCONE, MN, lg, sx * (.13 + f * .02) * k, -.1 * k, .02 - f * .03, .025, .14 * k, .02, -2.2, 0, sx * .6);
      const ft = new THREE.Group(); ft.position.set(sx * .15 * k, -.29 * k, .03 * k); lg.add(ft); mesh(md, RSPH0, R1, ft, 0, 0, .02, .055 * k, .04 * k, .06 * k);
      for (const t of [-.55, -.18, .18, .55]) { const tx = Math.sin(t) * .08 * k, tz = .03 + Math.cos(t) * .08 * k; limb(md, ft, [[0, 0, .02], [tx, -.01, tz]], .018 * k, R1); mesh(md, RCONE, IV, ft, tx * 1.15, -.025, tz + .02, .014 * k, .055 * k, .014 * k, Math.PI / 2 + .55, t, 0); }
      md.legs.push(lg); }
    if (i === N - 1) { for (let f = 0; f < 9; f++) { const a = (f - 4) * .32; mesh(md, RCONE, f % 2 ? GB : MN, g, Math.sin(a) * .05, Math.cos(a) * .05 + .02, -.18, .045, .38 - Math.abs(f - 4) * .03, .03, -Math.PI / 2 + Math.cos(a) * .55 - .55, 0, Math.sin(a) * .9); } } }
  // pescoço que sobe até a cabeça
  let nk: THREE.Object3D = b; const NR = [.2, .19, .18, .17], NX = [-.8, -.6, -.2, .3];
  for (let j = 0; j < 4; j++) { const g = new THREE.Group(), r = NR[j]; g.position.set(0, 0, j ? .17 : .32); g.rotation.x = NX[j]; nk.add(g); nk = g;
    mesh(md, RSPH, R1, g, 0, 0, 0, r, r * .92, .16); mesh(md, RBOX, GB, g, 0, -r * .6, 0, r * 1.15, r * .4, .17); scales(g, r, .14, j); mesh(md, RCONE, MN, g, 0, r * .95, 0, r * .26, r * 1.1, r * .14, -.5);
    for (const sx of [-1, 1]) for (let f = 0; f < 2; f++) mesh(md, RCONE, f ? GB : MN, g, sx * r * .78, r * .35, -.02 - f * .05, .05, .26 - f * .05, .035, -1.95, 0, sx * (.55 + f * .2)); }
  const hd = new THREE.Group(); hd.position.set(0, .03, .18); hd.rotation.x = 1.05; hd.scale.setScalar(1.3); nk.add(hd); md.head = hd;
  mesh(md, RSPH, R1, hd, 0, .02, 0, .19, .16, .21); for (const sx of [-1, 1]) mesh(md, RSPH0, GB, hd, sx * .085, .11, .09, .07, .032, .1, 0, 0, sx * .3);
  mesh(md, RBOX, R1, hd, 0, 0, .2, .19, .11, .26); mesh(md, RSPH, R1, hd, 0, .015, .33, .105, .075, .06); mesh(md, RBOX, GB, hd, 0, -.058, .2, .18, .03, .25);
  for (const sx of [-1, 1]) { mesh(md, RSPH0, R1, hd, sx * .05, .06, .31, .042, .036, .045); mesh(md, RSPH0, DK, hd, sx * .05, .066, .348, .018, .012, .01);
    for (let k = 0; k < 4; k++) mesh(md, RCONE, IV, hd, sx * .08, -.082, .1 + k * .065, .012, k === 3 ? .055 : .035, .012, Math.PI); }
  const jw = new THREE.Group(); jw.position.set(0, -.07, .03); jw.rotation.x = .28; hd.add(jw);
  mesh(md, RBOX, R1, jw, 0, -.03, .15, .16, .055, .24); mesh(md, RBOX, GB, jw, 0, -.058, .15, .14, .02, .22); mesh(md, RBOX, TG, jw, 0, .0, .13, .06, .014, .17);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) mesh(md, RCONE, IV, jw, sx * .065, .012, .12 + k * .065, .011, .032, .011);
  for (let f = 0; f < 5; f++) mesh(md, RCONE, MN, jw, (f - 2) * .03, -.08, .05 - Math.abs(f - 2) * .02, .03, .2, .025, Math.PI + .7);
  const eyesD = cuteEyes(md, hd, .1, .075, .1, .045, '#ffd23a', true, true), whisk: THREE.Group[] = [], maneG: THREE.Group[] = [], embers: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    limb(md, hd, [[sx * .07, .14, -.04], [sx * .14, .3, -.12], [sx * .2, .44, -.26], [sx * .22, .52, -.42]], .028, IV, GB);
    limb(md, hd, [[sx * .14, .3, -.12], [sx * .25, .38, -.06]], .02, IV); limb(md, hd, [[sx * .2, .44, -.26], [sx * .33, .52, -.22]], .018, IV); limb(md, hd, [[sx * .2, .44, -.26], [sx * .14, .58, -.2]], .017, IV);
    { const w1 = new THREE.Group(); w1.position.set(sx * .08, -.02, .31); hd.add(w1); limb(md, w1, [[0, 0, 0], [sx * .17, -.02, .06], [sx * .37, -.1, 0], [sx * .52, -.24, -.14], [sx * .58, -.4, -.31], [sx * .54, -.53, -.47]], .016, GB); whisk.push(w1);
      const w2 = new THREE.Group(); w2.position.set(sx * .1, .12, .14); hd.add(w2); limb(md, w2, [[0, 0, 0], [sx * .12, .08, 0], [sx * .22, .12, -.08]], .008, GB); whisk.push(w2); }
    mesh(md, RCONE, SC, hd, sx * .16, .07, -.06, .05, .15, .018, .3, 0, sx * -1.15);
    { const mg = new THREE.Group(); mg.position.set(sx * .05, .09, -.15); hd.add(mg); maneG.push(mg); for (let f = 0; f < 5; f++) mesh(md, RCONE, f % 2 ? GB : MN, mg, sx * f * .03, -f * .035, -f * .01, .05, .3 - f * .02, .035, -1.75 + f * .15, 0, sx * (.3 + f * .18)); }
    const EM = shiny(md, '#ffb03a', 1.2); for (let k = 0; k < 3; k++) { const m = mesh(md, RSPH0, EM, hd, sx * .05, .07, .35, .012, .012, .012); m.userData.sx = sx; m.userData.k = k; embers.push(m); } }
  const sd = new THREE.Group(); sd.position.set(0, .2, -.04); md.segs[2].add(sd); mesh(md, RBOX, lam(md, '#3a1a1a'), sd, 0, 0, 0, .3, .05, .34); mesh(md, RBOX, shiny(md, '#d9a640', .3), sd, 0, .02, 0, .32, .025, .36);
  for (const sx of [-1, 1]) mesh(md, RBOX, lam(md, '#2a1010'), sd, sx * .17, -.1, 0, .02, .2, .05);
  md.segs.forEach((g, i) => { g.rotation.y = Math.sin(-i * .55) * .12; }); md.h = 1.4; md.shadow.scale.set(.9, 1, 1.7); md.g.position.y = md.hover; md.g.updateMatrixWorld(true); const hw = hd.getWorldPosition(new THREE.Vector3()), pearl = new THREE.Group(); pearl.position.set(hw.x, hw.y - .55, hw.z + .75); pearl.scale.setScalar(1.6); md.g.add(pearl); // pérola flamejante que o dragão persegue
  mesh(md, RSPH, shiny(md, '#fff4d8', .9), pearl, 0, 0, 0, .1, .1, .1); mesh(md, TOR, shiny(md, '#ffc24a', .6), pearl, 0, 0, 0, .14, .14, .3, Math.PI / 2); const flames: THREE.Mesh[] = []; { const FL = shiny(md, '#ff8a22', 1); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, f = mesh(md, RCONE, FL, pearl, Math.cos(a) * .12, .02, Math.sin(a) * .12, .035, .16, .035, 0, 0, 0); f.userData.a = a; flames.push(f); } }
  (md as any).soul = { kind: 'dragon', hx0: hd.rotation.x, eyes: eyesD, jaw: jw, jaw0: jw.rotation.x, whisk, mane: maneG, embers, pearl, p0: pearl.position.clone(), flames, glow: MN, breath: md.segs.slice(0, 3) };
  const hp = hd.parent!; hp.remove(hd); skinBody(md, b, [R1], 'scale', 230, .05); skinBody(md, b, [GB], 'plate', 160, .06); hp.add(hd); matteOn = mo0; bakeModel(md); return md; // escamas no corpo, focinho liso
}
/** Pose de montado: pernas abertas e dobradas por cima da animação. */
function ridePose(p: MD.Puppet) {
  for (const side of ['l', 'r']) { const sx = side === 'l' ? 1 : -1, ul = p.root.getObjectByName('upperleg.' + side) ?? p.root.getObjectByName('upperleg' + side), ll = p.root.getObjectByName('lowerleg.' + side) ?? p.root.getObjectByName('lowerleg' + side);
    if (ul) { ul.rotation.x = -1.35; ul.rotation.z = sx * .55; } if (ll) ll.rotation.x = 1.5; }
}
function puppetMdl(p: MD.Puppet, h: number): Mdl { const md = newMdl(); md.body.add(p.root); md.pup = p; for (const m of p.mats) md.mats.push(m as unknown as THREE.MeshLambertMaterial); md.h = h; md.shadow.scale.set(h * .6, 1, h * .45); return md; }
/** Herói com modelo pronto: cor do set equipado (ou da classe), arma do equipamento e detalhes das artes. */
function puppetHero(look: Look): Mdl | null {
  const cls = look.cls ?? 'dark_warrior', cr = CLASS_RIG[cls]; if (!cr) return null;
  const set = !!(look.armorSet && look.armor), sw = cr.cloth && (set || cr.to || cr.grey) ? { h0: set || cr.to ? cr.cloth[0] : 999, h1: cr.cloth[1], to: set ? look.armor! : cr.to ?? '#000', grey: set ? look.armor! : cr.grey } : null;
  const p = MD.puppet(cr.m, 1.9, set ? (cr.cloth ? '#ffffff' : look.armor!) : cr.tint, null, set ? (cr.cloth ? 0 : .55) : cr.mix, sw, cls === 'spell_knight' || !!look.helm); if (!p) return null;
  const md = puppetMdl(p, 1.9), wt = puppetWeapon(md, p, look, cls); puppetExtras(md, p, cls, !!look.helm); puppetGear(md, p, look, cls); md.atkClip = cls === 'mystic_archer' || cls === 'arcane_wizard' || cls === 'shadow_summoner' ? cr.atk : ATK_OF[wt] ?? cr.atk; return md;
}
function puppetMob(key: string, h: number, gold: boolean): Mdl | null {
  const r = MOB_RIG[key]; if (!r) return null; const p = MD.puppet(r.m, h, gold ? '#ffd76a' : r.tint ?? null, null, gold ? .7 : r.mix ?? .6, r.swap ?? null, r.noHat ?? (r.m === 'mage' && (!!r.wings || key === 'boss'))); if (!p) return null;
  const md = puppetMdl(p, h), look = { hc: '#000', hs: 0, weapon: r.w ?? null } as Look, wt = puppetWeapon(md, p, look, 'dark_warrior');
  if (r.wings) { addWings(md, r.wings); md.wings.forEach(w => { if (w.parent) w.parent.position.y = h * .72; }); }
  if (/imp|demon/.test(key) && p.head) { const hd = MD.attach(p, p.head)!; hd.scale.multiplyScalar(h / 1.9); hd.position.y += .26 / p.k; const hm = shiny(md, key === 'ashdemon' ? '#ff7a2b' : '#2a1010', key === 'ashdemon' ? .5 : 0); for (const sx of [-1, 1]) mesh(md, RCONE, hm, hd, sx * .2, .62, .05, .06, .24, .06, -.15, 0, -sx * .45); }
  if (key === 'vorgath' && p.head) { const hd = MD.attach(p, p.head)!; hd.scale.multiplyScalar(h / 1.9); hd.position.y += .26 / p.k; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(md, CONE, lam(md, '#3a3640'), hd, Math.sin(a) * .18, .62, Math.cos(a) * .18, .04, .16, .04); } mesh(md, TOR, lam(md, '#a8843a'), hd, 0, .55, 0, .19, .19, .19, Math.PI / 2); }
  if (key === 'boss' && p.head) { const hd = MD.attach(p, p.head)!; hd.scale.multiplyScalar(h / 1.9); hd.position.y += .2 / p.k; const fr = glowM(md, '#bff4ff'); for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; mesh(md, CONE, fr, hd, Math.sin(a) * .2, .7 + (i % 2 ? 0 : .04), .05, .04, .2 + (i === 3 ? .1 : 0), .04, 0, 0, -a * .5); } }
  md.atkClip = ATK_OF[wt] ?? '1H_Melee_Attack_Chop'; return md;
}
const capeA = new THREE.Vector3(), capeB = new THREE.Vector3(), capeBk = new THREE.Vector3();
/** Ombros e costas no espaço do mundo e um passo do pano. Teleporte ou troca de mapa: a capa recomeça pendurada. */
function stepCape(md: Mdl, ts: number, dt: number, dead: boolean) {
  const c = md.cloth!; c.mesh.visible = md.g.visible && !dead; if (!c.mesh.visible) { c.ok = false; return; }
  md.g.updateWorldMatrix(true, true); const b = md.body, y = 1.34;
  capeA.set(-.24, y, -.17); b.localToWorld(capeA); capeB.set(.24, y, -.17); b.localToWorld(capeB);
  capeBk.set(0, 0, -1).applyQuaternion(md.g.quaternion).setY(0).normalize();
  if (c.ok && capeA.distanceTo(c.prev) > 2.5) c.ok = false; c.prev.copy(capeA);
  GX.stepCloth(c, capeA, capeB, capeBk, dt, ts / 1000, windK * (1 + rainAmt));
}
/** Anima os modelos prontos: parado, correndo, golpe (toca uma vez a cada ataque) e morte. */
function animPuppet(md: Mdl, e: EntLike, ts: number, dt: number, moving: boolean, speed: number, dead: boolean) {
  const p = md.pup!;
  if (dead) MD.play(p, 'Death_A', { once: true });
  else if (ts < e.atkUntil) { if (md.atkT !== e.atkUntil) { md.atkT = e.atkUntil; MD.play(p, md.atkClip ?? '1H_Melee_Attack_Chop', { once: true, speed: 2.2, restart: true, fade: .06 }); } }
  else if (moving) MD.play(p, speed > 2.2 ? 'Running_A' : 'Walking_A', { speed: Math.min(1.5, Math.max(.7, speed / (speed > 2.2 ? 4.5 : 1.8))) });
  else if (p.cur !== 'Idle') { const a = p.act.get(p.cur); if (!a || !a.isRunning() || p.cur === 'Running_A' || p.cur === 'Walking_A' || p.cur === 'Death_A') MD.play(p, 'Idle', { fade: .25 }); }
  p.mixer.update(Math.min(.1, dt));
}

// ---------- entidades ----------
const mdls = new Map<number, Mdl>();
const DIR_YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const angD = (a: number, b: number) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const tRing = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, depthWrite: false }));
tRing.renderOrder = 2; entG.add(tRing);
const beamGeo = new THREE.PlaneGeometry(.22, 1).translate(0, .5, 0), dropRingGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
interface EntLike { id: number; k: string; info: any; x: number; y: number; hp: number; dir: number; moving: boolean; anim: number; atkUntil: number; flash?: number }
export interface SyncOpts { you: number; target: number; ts: number; dt: number; lookOf: (e: EntLike) => Look }
function sigOf(e: EntLike, look: Look | null) {
  if (e.k === 'p') return MD.modelsVer + '|' + JSON.stringify(look) + '|' + (e.info.wings ?? '') + '|' + (e.info.pet ?? '');
  if (e.k === 'm') return `${MOB_RIG[e.info.mob] ? MD.modelsVer : 0}|${e.info.mob}|${e.info.g ? 1 : 0}|${e.info.wb ? 1 : 0}|${e.info.h ? 1 : 0}`;
  if (e.k === 'd') return `${e.info.key}|${e.info.rarity}|${e.info.pl}|${e.info.gold ?? 0}`;
  return e.k + (e.info.mob ?? '');
}
/** Anjo e diabinho de estimação com os modelos prontos, pequenos, com asas, auréola ou chifres. */
function puppetPet(key: string): Mdl | null {
  const angel = key === 'pet_angel', p = MD.puppet(angel ? 'mage' : 'rogue_hooded', .75, angel ? '#fff4d8' : '#e0503a', null, angel ? .55 : .75, angel ? { h0: 200, h1: 330, to: '#f2e6c4' } : { h0: 120, h1: 200, to: '#8a1a1a' }, angel); if (!p) return null;
  const md = puppetMdl(p, .75); md.shadow.scale.set(.45, 1, .35); const hd = MD.attach(p, p.head);
  if (hd && angel) mesh(md, TOR, glowM(md, '#ffe08a'), hd, 0, .43, 0, .13, .13, .13, Math.PI / 2);
  if (hd && !angel) for (const sx of [-1, 1]) mesh(md, CONE, lam(md, '#2a1010'), hd, sx * .12, .4, .03, .03, .13, .03, 0, 0, -sx * .5);
  const root = new THREE.Group(); root.position.set(0, .5, -.12); md.body.add(root);
  for (const sx of [-1, 1]) { const w = new THREE.Group(); root.add(w); smoothWing(md, w, sx, .38, !angel, angel ? '#fff8e0' : '#5a1a1a', lam(md, angel ? '#fff8e0' : '#5a1a1a'), 1); mergeWing(md, w, angel ? '#fff8e0' : '#5a1a1a', angel ? '#ffe08a' : '#ff5a2a', 1); md.wings.push(w); }
  md.fly = true; return md;
}
function petModel(key: string): Mdl {
  if (key === 'pet_angel' || key === 'pet_imp') { const pm = puppetPet(key); if (pm) return pm; }
  const sp = petSprites(key)[0][0], cols = sampleCols(key, sp), md = creature(key, cols, .55);
  md.fly = key === 'pet_angel' || key === 'pet_imp' || key === 'pet_dragon'; bakeModel(md); return md;
}
function build(e: EntLike, look: Look | null): Mdl { roundOn = true; try { return buildRaw(e, look); } finally { roundOn = false; } } // modelos novos em qualquer qualidade gráfica
function buildRaw(e: EntLike, look: Look | null): Mdl {
  if (e.k === 'p') { const md = puppetHero(look!) || hero(look!); if (e.info.wings) addWings(md, e.info.wings); bakeModel(md);
    // 3. capa de pano (Média+): Dark Warrior e Spell Knight sempre; outras classes quando vestem um set; asas tomam o lugar da capa
    const capeC = look!.armorSet && look!.armor ? shade(SETS[look!.armorSet]?.color ?? look!.armor, -30) : look!.cls === 'dark_warrior' ? '#6e1820' : look!.cls === 'spell_knight' ? '#22306a' : null;
    if (qual >= 1 && md.pup && !e.info.wings && capeC) { md.cloth = GX.makeCloth(capeC, .56, .95); S.add(md.cloth.mesh); } if (e.info.pet && MOUNTS.has(e.info.pet) && md.pup) { const mt = mountModel(e.info.pet); md.mount = mt; md.g.add(mt.g); mt.shadow.visible = false; md.shadow.scale.set(1.4, 1, 1.8); md.body.position.y = mt.saddle! + (mt.segs ? mt.hover : 0); } else if (e.info.pet) { md.pet = petModel(e.info.pet); entG.add(md.pet.g); entG.add(md.pet.shadow); } return md; }
  if (e.k === 'm') {
    const key = e.info.mob, sz = mobSize(key) / 32;
    const cols: [string, string, string] = e.info.g ? ['#d9a62a', '#a8761a', '#fff2a0'] : MOB_COLS[key] ?? sampleCols(key, mobSprites(key)[0][0]);
    const h = 1.75 * Math.pow(sz / 1.75, .6) * (e.info.wb ? 1.4 : e.info.h ? 1.1 : 1), emiss = e.info.g ? '#a07010' : e.info.wb ? '#801010' : e.info.h ? '#40106a' : null;
    const pm = puppetMob(key, h * 1.05, !!e.info.g); if (pm) { if (emiss) for (const m of pm.mats) if (m.emissive && !(m as any).userData.glow) { m.emissive.set(emiss); m.emissiveIntensity = .35; } pm.wb = !!e.info.wb; bakeModel(pm); return pm; }
    const md = creature(key, cols, h, emiss);
    md.wb = !!e.info.wb; bakeModel(md); return md;
  }
  if (e.k === 's') { const c = e.info.mob === 'wisp' ? '#6dff9c' : '#a04dff'; return creature(e.info.mob === 'wisp' ? 'wisp' : 'shade', [c, shade(c, -40), '#ffffff'], .9, null); }
  // item caído: ícone de frente para a câmera e, se raro, um feixe de luz
  const md = newMdl(), d = e.info.key ? ITEMS[e.info.key] : null, gold = !d && (e.info.gold ?? 0) > 0;
  if (gold) { goldModel(md, e.info.gold); md.gold = true; }
  else if (!(d && dropModel(md, d))) { const sm = new THREE.SpriteMaterial({ map: tex(icon(e.info.key ?? null)), transparent: true, alphaTest: .3 }); const spr = new THREE.Sprite(sm); spr.scale.set(.85, .85, 1); md.body.add(spr); md.spr = spr; }
  // brilho no chão na cor da raridade (ou do +, do set, do baú), faíscas girando e feixe de luz cruzado nos melhores
  const pl = e.info.pl ?? 0, rar = e.info.rarity ?? 0, special = rar > 0 || !!d?.set || d?.kind === 'box' || d?.kind === 'jewel' || d?.kind === 'wings' || pl >= 7;
  const col = gold ? '#ffcf4a' : rar ? RARITY[rar].color : d?.kind === 'box' ? d.blade! : pl >= 9 ? '#ff9de6' : pl >= 7 ? '#ffe08a' : d?.set ? '#ffd76a' : d?.kind === 'jewel' ? d.blade ?? '#8affd8' : d?.kind === 'wings' ? d.blade ?? '#bfe0ff' : '#fff4d8';
  { const rm = new THREE.MeshBasicMaterial({ color: col, map: tex(glowSprite(col)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: special ? .9 : gold ? .7 : .45, fog: false });
    const ring = new THREE.Mesh(dropRingGeo, rm); ring.position.y = .03; ring.scale.setScalar(special ? 1.5 : gold ? 1.2 : 1); md.g.add(ring); md.ring = ring; }
  if (special || gold) { md.sparks = []; const n = gold ? 3 : rar >= 3 || pl >= 9 ? 6 : 4; for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(glowSprite(col)), color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.setScalar(.22); md.g.add(sp); md.sparks.push(sp); md.mats.push(sp.material as any); } }
  if (rar >= 2 || d?.set || d?.kind === 'box' || pl >= 9) {
    const bm = new THREE.MeshBasicMaterial({ color: col, map: tex(glowSprite(col)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: .8, fog: false });
    const beam = new THREE.Mesh(beamGeo, bm); beam.scale.set(rar === 4 ? 2.4 : 1.6, rar === 4 ? 4.4 : 2.8, 1); md.g.add(beam); md.beam = beam;
    const b2 = new THREE.Mesh(beamGeo, bm); b2.rotation.y = Math.PI / 2; beam.add(b2);
  }
  md.h = 1; md.shadow.scale.set(.6, 1, .4); return md;
}
/** Atualiza os modelos 3D a partir das entidades que o servidor mandou. */
export function syncEnts(ents: Map<number, EntLike>, o: SyncOpts) {
  const { ts, dt } = o;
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
    if (md.die && md.pup && ts - md.die < 1300) { MD.play(md.pup, 'Death_A', { once: true, speed: 1.6 }); md.pup.mixer.update(Math.min(.1, o.dt)); const u = Math.max(0, (ts - md.die - 750) / 550); md.g.position.y = -u * .3 * md.h; for (const m of md.mats) { m.transparent = true; m.opacity = 1 - u; } continue; }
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
  if (e.k === 'd') { md.g.position.set(e.x, 0, e.y); md.body.position.y = md.gold ? 0 : .55 + Math.sin(ts / 220 + e.id) * .07; if (md.spin) md.body.rotation.y = ts / 900 + e.id; md.shadow.position.set(e.x, .02, e.y); if (md.beam) { md.beam.rotation.set(0, ts / 1400, 0); (md.beam.material as THREE.MeshBasicMaterial).opacity = .55 + Math.sin(ts / 180) * .2; }
    if (md.ring) { const k = 1 + Math.sin(ts / 300 + e.id) * .08; md.ring.scale.set(md.ring.userData.s ??= md.ring.scale.x, 1, 1); md.ring.scale.setScalar(md.ring.userData.s * k); md.ring.position.set(0, .03, 0); }
    if (md.sparks) md.sparks.forEach((sp, i) => { const a = ts / 700 + i / md.sparks!.length * Math.PI * 2 + e.id, r = .45 + Math.sin(ts / 400 + i) * .08; sp.position.set(Math.cos(a) * r, .35 + ((ts / 900 + i * .37) % 1) * 1.1, Math.sin(a) * r); (sp.material as THREE.SpriteMaterial).opacity = 1 - ((ts / 900 + i * .37) % 1); });
    return; }
  const moving = Math.hypot(vx, vz) > .002;
  let want = md.yaw ?? 0;
  if (moving) want = Math.atan2(vx, vz); else if (ts < e.atkUntil) want = DIR_YAW[e.dir] ?? want;
  md.yaw = (md.yaw ?? 0) + angD(md.yaw ?? 0, want) * Math.min(1, dt * 14);
  const dead = e.k === 'p' && e.hp <= 0, hov = md.float ? md.hover + Math.sin(ts / 380 + e.id) * .08 * md.h : 0;
  md.g.position.set(e.x, hov, e.y); md.g.rotation.set(dead ? -Math.PI / 2 : 0, md.yaw, 0); if (dead) md.g.position.y = .15;
  md.shadow.position.set(e.x, .03, e.y);
  const ph = e.anim * Math.PI / 2, sw = moving ? Math.sin(ph) * .65 : 0, atk = ts < e.atkUntil ? 1 - (e.atkUntil - ts) / 240 : -1;
  if (md.pup && md.mount) { const mt = md.mount; md.g.rotation.set(0, md.yaw ?? 0, 0); md.g.position.y = 0; animPuppet(md, e, ts, dt, false, 0, dead); if (!dead) ridePose(md.pup);
    if (mt.segs) { const hv = mt.hover + Math.sin(ts / 420 + e.id) * .06, sp = moving ? 140 : 420; mt.g.position.y = hv; md.body.position.y = mt.saddle! + hv + Math.sin(ts / sp + 2 * .7) * .05;
      mt.segs.forEach((g, i) => { g.rotation.y = Math.sin(ts / sp - i * .55) * (moving ? .22 : .1); g.rotation.x = (g.userData.bx || 0) + Math.cos(ts / sp - i * .55) * .06; }); mt.legs.forEach((l, i) => { l.rotation.x = Math.sin(ts / (moving ? 120 : 500) + i * 1.6) * .5; }); if (mt.head) mt.head.rotation.y = -Math.sin(ts / sp) * .15; }
    else { mt.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(ts / 75 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI * .5 : 0)) * .7 : 0; }); const bob = moving ? Math.abs(Math.sin(ts / 75)) * .06 : Math.sin(ts / 700) * .01; mt.body.position.y = bob; md.body.position.y = mt.saddle! + bob; if (mt.head) mt.head.rotation.x = Math.sin(ts / 600) * .05; } if (!dead) animSoul(mt, e.id, ts, moving, ts < e.atkUntil); }
  else if (md.pup) { md.g.rotation.set(0, md.yaw ?? 0, 0); md.g.position.y = 0; animPuppet(md, e, ts, dt, moving, Math.hypot(vx, vz) / Math.max(dt, .001), dead); }
  if (md.cloth) stepCape(md, ts, dt, dead);
  else if (md.crawl) { md.legs.forEach((l, i) => { const ph2 = ((i >> 1) + (i & 1)) % 2 ? Math.PI : 0; l.rotation.y = (l.userData.y0 ?? 0) + (moving ? Math.sin(ts / 70 + ph2) * .32 : Math.sin(ts / 600 + i) * .04); l.rotation.z = moving ? Math.max(0, Math.sin(ts / 70 + ph2 + 1.2)) * .25 * (i & 1 ? 1 : -1) : 0; }); md.body.position.y = moving ? Math.abs(Math.sin(ts / 70)) * .02 : 0; if (md.head) md.head.rotation.x = atk >= 0 ? -Math.sin(atk * Math.PI) * .5 : 0; md.body.position.z = atk >= 0 ? Math.sin(atk * Math.PI) * .25 : 0; }
  else if (md.quad) { md.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(ts / 90 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * .6 : 0; }); if (md.head) md.head.rotation.x = atk >= 0 ? -Math.sin(atk * Math.PI) * .5 : 0; md.body.position.z = atk >= 0 ? Math.sin(atk * Math.PI) * .25 : 0; }
  else {
    md.legs.forEach((l, i) => { l.rotation.x = i ? -sw : sw; });
    md.arms.forEach((a, i) => { a.rotation.x = i ? sw * .8 : -sw * .8; });
    if (atk >= 0 && md.arms[1]) md.arms[1].rotation.x = -2.6 + atk * 2.4;
    md.body.position.y = moving ? Math.abs(Math.sin(ph)) * .05 : Math.sin(ts / 420 + e.id) * .012;
  }
  if (md.arch === 'slime' || md.arch === 'toad') { const s = 1 + Math.sin(ts / 160 + e.id) * .06; md.body.scale.y = md.body.scale.x * s; }
  if (md.wings.length) { const f = Math.sin(ts / (moving ? 80 : 160) + e.id) * (md.float ? .5 : .28); md.wings.forEach((w, i) => { w.rotation.y = (w.userData.s ?? (i ? 1 : -1)) * (.55 + f); }); }
  // brilho: acerto (branco), melhoria +7 a +15 e monstros dourados/despertos
  const flash = ts < (e.flash ?? 0), tier = e.k === 'p' ? glowTier(e.info.plus ?? 0) : null, base = e.info?.g ? '#a07010' : md.wb ? '#801010' : e.info?.h ? '#40106a' : null;
  const key = flash ? 'f' : tier ? 't' : base ?? '-';
  if (key !== md.glowC || tier) { md.glowC = key; for (const m of md.mats) { if (!m.emissive || (m as any).userData.glow) continue;
    if (flash) { m.emissive.set('#ffffff'); m.emissiveIntensity = .7; } else if (tier) { m.emissive.set(tier); m.emissiveIntensity = .16 + Math.sin(ts / 260) * .1; } else if (base) { m.emissive.set(base); m.emissiveIntensity = .35; } else { m.emissive.set('#000000'); m.emissiveIntensity = 0; } } }
  // pet: acompanha ao lado, com atraso
  if (md.pet) { const p = md.pet, side = Math.cos(md.yaw ?? 0) >= 0 ? 1 : -1, tx = e.x + side * 1.3, tz = e.y + .2;
    if (md.px === undefined || Math.hypot(tx - md.px, tz - (md.pz ?? 0)) > 6) { md.px = tx; md.pz = tz; } else { md.px += (tx - md.px) * Math.min(1, dt * 4.5); md.pz! += (tz - md.pz!) * Math.min(1, dt * 4.5); }
    const pv = Math.hypot(tx - md.px, tz - md.pz!), fl = p.fly ? .9 + Math.sin(ts / 300 + e.id) * .12 : 0; p.g.position.set(md.px, fl, md.pz!); p.shadow.position.set(md.px, .03, md.pz!);
    const pw = pv > .08 ? Math.atan2(tx - md.px, tz - md.pz!) : (md.yaw ?? 0); p.yaw = (p.yaw ?? 0) + angD(p.yaw ?? 0, pw) * Math.min(1, dt * 8); p.g.rotation.y = p.yaw;
    p.legs.forEach((l, i) => { l.rotation.x = pv > .08 && !p.fly ? Math.sin(ts / 80 + i * Math.PI) * .6 : 0; }); if (p.pup) p.pup.mixer.update(dt); if (p.wings.length) p.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (.55 + Math.sin(ts / 90) * .5); }); }
}
/** Silhueta do seu personagem: aparece só onde ele está escondido atrás de casas, árvores e paredes. */
const GHOST = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: .4, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false });
function addGhost(md: Mdl) {
  md.ghost = true; const list: THREE.Mesh[] = []; md.g.traverse(o => { o.layers.set(1); if ((o as THREE.Mesh).isMesh && !(o as any).isSprite && !o.userData.fur) list.push(o as THREE.Mesh); });
  for (const m of list) {
    const sk = m as unknown as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh) { const gm = new THREE.SkinnedMesh(sk.geometry, GHOST); gm.bind(sk.skeleton, sk.bindMatrix); gm.position.copy(sk.position); gm.quaternion.copy(sk.quaternion); gm.scale.copy(sk.scale); gm.frustumCulled = false; gm.castShadow = false; gm.layers.set(2); sk.parent!.add(gm); continue; }
    const gm = new THREE.Mesh(m.geometry, GHOST); gm.castShadow = false; gm.layers.set(2); m.add(gm); }
  if (md.pet) md.pet.g.traverse(o => o.layers.set(1));
}
/** Altura da cabeça (para nomes e barras de vida). */
export function headH(id: number) { const md = mdls.get(id); return md ? md.h + (md.float ? .1 : 0) : 1.8; }
export function clearEnts() { for (const md of mdls.values()) disposeMdl(md); mdls.clear(); }

// ---------- efeitos ----------
const PMAX = 1000, pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX), pAlpha = new Float32Array(PMAX);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('palpha', new THREE.BufferAttribute(pAlpha, 1));
const pMat = new THREE.ShaderMaterial({
  uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute vec3 pcol; attribute float psize; attribute float palpha; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=pcol; vA=palpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=max(1.0, psize*scale/-mv.z); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=dot(d,d); if(r>0.25) discard; float a=vA*(1.0-r*3.2); gl_FragColor=vec4(vC*a*1.25, a); }',
});
const fxLights: THREE.PointLight[] = [];
export const fxQual = () => qual;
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
export interface FxState { rings: { x: number; y: number; r: number; t: number; max: number; c: string; tele?: boolean }[]; slashes: { x: number; y: number; a: number; t: number }[]; bolts: { x: number; y: number; tx: number; ty: number; t: number; c: string }[]; parts: { x: number; y: number; life: number; max: number; c: string; s: number; z?: number; c2?: string; sg?: number; by?: number }[]; lights?: { x: number; y: number; c: string; r: number; t: number; max: number; i: number }[]; marker: { x: number; y: number; t: number } | null }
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
  let n = 0; for (const p of f.parts) { if (n >= PMAX) break; if (p.by === undefined) p.by = p.y + .55; const u = p.life / p.max, c = rgb(p.c), i = n * 3; pPos[i] = p.x; pPos[i + 1] = Math.max(.06, p.by - p.y); pPos[i + 2] = p.by + (p.z ?? 0);
    if (p.c2) { const d = rgb(p.c2); pCol[i] = c[0] + (d[0] - c[0]) * u; pCol[i + 1] = c[1] + (d[1] - c[1]) * u; pCol[i + 2] = c[2] + (d[2] - c[2]) * u; } else { pCol[i] = c[0]; pCol[i + 1] = c[1]; pCol[i + 2] = c[2]; }
    pSize[n] = p.s / 32 * 1.9 * (p.sg === undefined ? 1 : 1 + (p.sg - 1) * u); pAlpha[n] = 1 - u; n++; }
  // 0.64: luz de verdade nos impactos (fogo laranja, raio branco, gelo azul), só no gráfico alto; 3 luzes fixas para não recompilar os shaders
  if (f.lights && (qual >= 2 || fxLights.length)) { if (!fxLights.length) for (let k = 0; k < 3; k++) { const L = new THREE.PointLight('#ffffff', 0, 6, 1.6); fxLights.push(L); fxG.add(L); }
    const act = qual >= 2 ? f.lights.slice(-3) : []; fxLights.forEach((L, k) => { const l = act[k]; if (!l) { L.intensity = 0; return; } const u = l.t / l.max; L.color.set(l.c); L.distance = l.r; L.intensity = l.i * Math.pow(1 - u, 1.5); L.position.set(l.x, 1.3, l.y + .3); }); }
  pGeo.setDrawRange(0, n); for (const k of ['position', 'pcol', 'psize', 'palpha']) (pGeo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  if (f.marker) { const u = f.marker.t / .5; markM.visible = true; markM.position.set(f.marker.x, .05, f.marker.y); markM.scale.setScalar(1.6 - u * .9); (markM.material as THREE.MeshBasicMaterial).opacity = 1 - u; } else markM.visible = false;
}

// ---------- luz, clima e desenho ----------
const DAY_SKY = new THREE.Color('#fff4e0'), C2 = new THREE.Color(), C3 = new THREE.Color();
/** Cor da luz de cada região (céu, chão, sol): cada mapa ganha o seu clima. */
const MAP_LIGHT: Record<string, [string, string, string]> = {
  frostvale: ['#e8f2ff', '#5a6a80', '#f0f6ff'], cume: ['#e0eeff', '#4a5a74', '#ffffff'], eldergrove: ['#f0ffe0', '#3a5030', '#fff0c0'],
  infernal: ['#ffd8c0', '#4a2018', '#ffb080'], ashen: ['#e0dcf0', '#2a2634', '#d8d0f0'], dunas: ['#fff0d0', '#6a5030', '#ffe0a0'],
  celestial: ['#fff8e8', '#6a6070', '#fff4d0'], pantano: ['#e0f0d0', '#2a3a20', '#e8f0c0'], vulcao: ['#ffd0b0', '#3a1810', '#ff9a60'],
  necropole: ['#d0e4e8', '#1a2428', '#b8d0e0'], sombria: ['#d0dcf0', '#1a2030', '#b8c8f0'], abismo: ['#d0eaff', '#142030', '#a8d8ff'],
  caos: ['#ffd0d8', '#3a1018', '#ff8a7a'], rubra: ['#ffd8d8', '#3a1418', '#ffb0a0'], jardim: ['#fffaf0', '#5a6040', '#fff4d8'],
  forja: ['#ffe0c8', '#3a2014', '#ffb070'], estrelas: ['#e0d8ff', '#1a1838', '#c8c0ff'], criador: ['#fffbe8', '#6a6050', '#fff0c0'],
  vazio: ['#e8d8ff', '#1a1430', '#c8a8ff'],
};
export function setAmbience(night: number, nightRGB: [number, number, number], fog: string | null, bright = 1, fogK = 1) {
  bright *= 1 - rainAmt * .3; // céu fechado na chuva
  WINM.color.setRGB(.42 + night * (composer ? 1.25 : .62), .4 + night * (composer ? 1.1 : .58), .48 + night * (composer ? .7 : .45));
  C2.setRGB(nightRGB[0] / 255, nightRGB[1] / 255, nightRGB[2] / 255, THREE.SRGBColorSpace);
  const ml = curMap ? MAP_LIGHT[curMap.id] : undefined;
  hemi.color.copy(ml ? C3.set(ml[0]) : DAY_SKY).lerp(C2, night); hemi.groundColor.set(ml ? ml[1] : '#4a4232').lerp(C3.set('#151325'), night);
  hemi.intensity = (1.75 - night * .75) * bright; sun.intensity = (2.3 - night * 1.45) * bright; sun.color.set(ml ? ml[2] : '#ffe6c0').lerp(C3.set('#7a8ad0'), night);
  const fc = fog ? new THREE.Color(fog).lerp(C3.set('#0a0814'), .3 + night * .3) : new THREE.Color('#0a0814');
  if (!S.fog) S.fog = new THREE.Fog(fc, 30, 90); (S.fog as THREE.Fog).color.copy(fc); S.background = fc.clone().multiplyScalar(.5);
  (S.fog as THREE.Fog).near = lastD * (fogK < 1 ? .55 : 1.15) ; (S.fog as THREE.Fog).far = lastD * (fog ? 2.4 : 3.2) * fogK;
  const gk = composer ? 1.45 : 1; // com pós-processamento o brilho somado passa pelo tone mapping e fica mais fraco
  for (const g of glowSprites) (g.s.material as THREE.SpriteMaterial).opacity = Math.min(1, gk * (g.night ? g.base * Math.min(1, .15 + night * 1.2) : g.base * (.8 + night * .4)));
  curNight = night;
  S.environmentIntensity = envK * (1 - night * .65) * bright;
  const fd = fogFx ? fogFx.u.uDen.value : 0;
  for (const b of beams) b.u.uO.value = (b.night ? b.base * Math.min(1, .08 + night * 1.3) : b.base * (.7 + night * .5)) * (1 + fd * .8); // o facho aparece mais cortando a neblina
  if (fogFx) fogFx.u.uCol.value.copy((S.fog as THREE.Fog).color).lerp(C3.set('#c8d0dc'), .5 - night * .3);
  GX.uSkyRefl.value.copy(hemi.color).multiplyScalar(.6 + night * .2);
  if (mirror) mirror.u.uLight.value.copy(hemi.color).multiplyScalar(Math.min(1.1, hemi.intensity * .62));
}
let curNight = 0, lightAt = 0;
/** Os modelos prontos chegaram depois do mapa: refaz só os NPCs. */
function rebuildNpcs() {
  const b = npcBuilt!; b.ver = MD.modelsVer;
  for (const it of npcM) { if (it.n.id === 'prensa' || it.n.id === 'bau') continue; const md = puppetHero(b.npcLook(it.n)); if (!md) continue; if (it.n.id === 'artifice') addWings(md, 'wing_arcane_wizard_1'); bakeModel(md); md.yaw = Math.PI * .25;
    md.g.position.copy(it.m.g.position); md.shadow.position.copy(it.m.shadow.position); disposeMdl(it.m); mapG.add(md.g); mapG.add(md.shadow); it.m = md; }
}
export function render(ts: number, youPos: { x: number; y: number } | null) {
  if (!R) return;
  if (needRebuild && lastBuild) { const lb = lastBuild; clearEnts(); buildMap(lb.m, lb.bake, lb.npcLook); }
  GX.uTime.value = ts / 1000; const wdt = Math.min(.1, Math.max(0, (ts - lastTs) / 1000)); lastTs = ts;
  if (curMap) { const tg = rainTarget(curMap.id, Date.now()); rainAmt += (tg - rainAmt) * Math.min(1, wdt * .4); GX.uWet.value += ((rainAmt > .05 ? Math.min(1, rainAmt * 1.4) : 0) - GX.uWet.value) * Math.min(1, wdt * (rainAmt > GX.uWet.value ? .25 : .03)); }
  if (rainFx) { rainFx.u.uCenter.value.set(camT.x, 0, camT.z); rainFx.u.uAmt.value = rainAmt; rainFx.lines.visible = rainFx.splash.visible = rainAmt > .01; }
  if (fogFx) { fogFx.u.uCenter.value.set(camT.x, 0, camT.z); fogFx.u.uDen.value = Math.min(1.2, (curMap ? FOG_MAPS[curMap.id] ?? 0 : 0) + curNight * .35 * (RAIN_MAPS.has(curMap?.id ?? '') ? 1 : 0) + rainAmt * .6); fogFx.g.visible = fogFx.u.uDen.value > .02; }
  if (puddle) { puddle.mesh.position.set(camT.x, .012, camT.z); puddle.mesh.visible = GX.uWet.value > .04; }
  if (field) (field.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(camT.x, 0, camT.z);
  // 11. desfoque de movimento: só quando a câmera anda bem mais rápido que a caminhada (investidas, teleporte curto)
  if (grade) { blurV.set(0, 0); if (qual >= 3 && prevOk) { V.copy(prevT).project(cam); blurV.set(V.x * .5, V.y * .5); const L = blurV.length(); if (L < .006 || L > .5) blurV.set(0, 0); else if (L > .035) blurV.multiplyScalar(.035 / L); }
    grade.mat.uniforms.uBlur.value.copy(blurV); prevT.set(camT.x, 0, camT.z); prevOk = true; }
  const f = Math.floor(ts / 260) % 4; for (const w of waterMats) if (w.m.map !== w.frames[f]) w.m.map = w.frames[f];
  if (iconQ.length || portQ.length) iconTick();
  if (lavaTex) lavaTex.offset.set(ts / 90000, Math.sin(ts / 7000) * .015 + ts / 140000);
  if (cloudTex) cloudTex.offset.set(ts / 160000, ts / 230000); if (cloudPuffs) cloudPuffs.position.set(Math.sin(ts / 9000) * .3, Math.sin(ts / 3000) * .04, Math.cos(ts / 11000) * .2);
  for (const p of portalFx) { p.disc.rotation.z = ts / 900; p.ring.rotation.z = -ts / 420; if (p.ring2) p.ring2.rotation.z = ts / 260; (p.disc.material as THREE.MeshBasicMaterial).opacity = .75 + Math.sin(ts / 300) * .2; }
  for (const g of glowSprites) { const k = (g.s.userData.base ??= g.s.scale.x) * (1 + Math.sin(ts / 260 + g.ph) * .06); g.s.scale.set(k, k, 1); }
  if (trapSpikes) { const up = trapUp(Date.now()); if (up !== trapUpNow) { trapUpNow = up; trapSpikes.position.y = up ? .2 : -.24; } }
  const ndt = npcTs ? Math.min(.1, (ts - npcTs) / 1000) : 0; npcTs = ts;
  if (npcBuilt && npcBuilt.ver !== MD.modelsVer && MD.modelsReady()) rebuildNpcs();
  for (const { m, n } of npcM) { if (m.pup) { m.pup.mixer.update(ndt); m.g.rotation.y = m.yaw ?? 0; continue; } m.body.position.y = Math.sin(ts / 420 + n.x) * .012; if (m.wings.length) m.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (.55 + Math.sin(ts / 160) * .25); }); }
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


// ---------- boneco para o site (aba Minha conta) ----------
/** Mesmo boneco do jogo, com o equipamento, as asas e a montaria (Fenrir ou dragão), pronto para pôr numa cena própria.
 *  Pets que não são montaria ficam ao lado. Devolve null se os modelos ainda não carregaram. */
export function heroForSite(look: Look, wings?: string | null, pet?: string | null): { g: THREE.Group; h: number } | null {
  if (!MD.modelsReady()) return null;
  const md = build({ id: -1, k: 'p', info: { wings: wings ?? null, pet: pet ?? null }, x: 0, y: 0, hp: 1, dir: 0, moving: false, anim: 0, atkUntil: 0 }, look);
  const g = new THREE.Group(); g.add(md.g);
  if (md.pup) { md.pup.mixer.setTime(0); MD.play(md.pup, 'Idle', { fade: 0 }); md.pup.mixer.update(.8); if (md.mount) ridePose(md.pup); }
  if (md.pet) { md.pet.g.removeFromParent(); md.pet.shadow.removeFromParent(); md.pet.g.position.set(.95, md.pet.fly ? .7 : 0, -.2); g.add(md.pet.g); }
  return { g, h: md.h };
}
