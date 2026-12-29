// Gráficos 0.66: os 12 efeitos de realismo, cada um ligado a partir de uma qualidade gráfica.
// 0 Baixa · 1 Média · 2 Alta · 3 Ultra. Tudo é gerado por código (sem baixar imagens novas).
import * as THREE from 'three';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** Relógio comum dos shaders (segundos). */
export const uTime = { value: 0 };
/** 0 seco … 1 encharcado (chuva). Compartilhado pelo chão e pelas poças espelhadas. */
export const uWet = { value: 0 };
/** Cor do céu refletida nas poças quando não há espelho de verdade (Alta). */
export const uSkyRefl = { value: new THREE.Color('#9ab8e0') };

// ---------- 1. Ruído procedural + 8. dispersão de luz (neve e gelo acendem por dentro) ----------
const NOISE_GLSL = /* glsl */`
float gfxHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gfxNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gfxHash(i), gfxHash(i + vec2(1, 0)), f.x), mix(gfxHash(i + vec2(0, 1)), gfxHash(i + vec2(1, 1)), f.x), f.y); }
float gfxFbm(vec2 p) { return gfxNoise(p) * .55 + gfxNoise(p * 2.03 + 7.1) * .3 + gfxNoise(p * 4.11 + 3.7) * .15; }
`;
export interface GroundLook { noise: number; sss: THREE.Color; sparkle: number }
/** Chão de cada região: força do ruído, cor da luz que atravessa a neve e brilho dos cristais de gelo. */
export function groundLook(id: string): GroundLook {
  const snow = /frost|cume/.test(id), sand = /dunas|solmira/.test(id);
  return { noise: snow ? .14 : sand ? .2 : .24, sss: new THREE.Color(snow ? '#4f7fc0' : '#000000').multiplyScalar(snow ? .2 : 0), sparkle: snow ? 1.1 : sand ? .3 : 0 };
}
/** Põe ruído (quebra a repetição da textura), brilho de gelo e dispersão de luz num material Lambert do chão. */
export function patchGround(mat: THREE.MeshLambertMaterial, gl: GroundLook, sss: boolean) {
  const u = { uNoiseK: { value: gl.noise }, uSSS: { value: sss ? gl.sss : new THREE.Color(0) }, uSpark: { value: sss ? gl.sparkle : 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uTime, uWet, uSkyRefl });
    sh.vertexShader = 'varying vec3 vGfxW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGfxW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGfxW;\nuniform float uNoiseK, uSpark, uTime, uWet;\nuniform vec3 uSSS, uSkyRefl;\n' + NOISE_GLSL + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gN = gfxFbm(vGfxW.xz * .55) * .65 + gfxFbm(vGfxW.xz * 2.7) * .35;
        diffuseColor.rgb *= 1.0 + (gN - .5) * uNoiseK;
        float gLum = dot(diffuseColor.rgb, vec3(.299, .587, .114));
        float gPud = smoothstep(.52, .62, gfxFbm(vGfxW.xz * .22 + 11.0)) * uWet; // poças: mesmo desenho das poças espelhadas
        diffuseColor.rgb *= 1.0 - .38 * uWet - .25 * gPud;                       // chão molhado escurece`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uSSS * smoothstep(.45, .85, gLum) * (.55 + .45 * gN);
        float gS = gfxHash(floor(vGfxW.xz * 26.0)); float gTw = .5 + .5 * sin(uTime * 3.0 + gS * 40.0);
        totalEmissiveRadiance += vec3(step(.992, gS) * gTw * uSpark * smoothstep(.5, .8, gLum));
        totalEmissiveRadiance += uSkyRefl * gPud * .22 * (.8 + .2 * sin(uTime * 2.0 + vGfxW.x * 3.0));`);
  };
  mat.customProgramCacheKey = () => 'gfxGround';
}

// ---------- 2. Mapa de normais do chão (relevo sem polígonos a mais) ----------
const nCache = new Map<string, THREE.Texture>();
/** Textura de normais sem emenda: 'ripple' faz as ondinhas da areia, 'rough' o relevo de terra, pedra e neve. */
export function normalTex(kind: 'ripple' | 'rough'): THREE.Texture {
  const hit = nCache.get(kind); if (hit) return hit;
  const N = 256, h = new Float32Array(N * N); let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const grid = (cells: number) => { const g = Array.from({ length: cells * cells }, r); return (x: number, y: number) => { const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (a: number, b: number) => g[((b % cells) + cells) % cells * cells + ((a % cells) + cells) % cells]; return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy; }; };
  const o1 = grid(8), o2 = grid(16), o3 = grid(32);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = o1(x, y) * .5 + o2(x, y) * .3 + o3(x, y) * .2;
    if (kind === 'ripple') v = v * .35 + Math.sin((x + y * .35 + o1(x, y) * 40) / N * Math.PI * 2 * 9) * .5;
    h[y * N + x] = v;
  }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, img = g.createImageData(N, N), k = kind === 'ripple' ? 3.2 : 5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hl = h[y * N + (x + N - 1) % N], hr = h[y * N + (x + 1) % N], hu = h[((y + N - 1) % N) * N + x], hd = h[((y + 1) % N) * N + x];
    let nx = (hl - hr) * k, ny = (hu - hd) * k; const nz = 1, L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; const o = (y * N + x) * 4;
    img.data[o] = (nx * .5 + .5) * 255; img.data[o + 1] = (ny * .5 + .5) * 255; img.data[o + 2] = (nz / L * .5 + .5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.anisotropy = 4; nCache.set(kind, t); return t;
}

// ---------- 5. Céu HDRI gerado por código (luz e reflexo do ambiente em cada região) ----------
/** zênite, horizonte, chão, cor do sol, altura do sol (0 = horizonte) e força do reflexo. */
const SKY: Record<string, [string, string, string, string, number, number]> = {
  valoria: ['#4f86d8', '#cfe2ff', '#5a5040', '#fff2d0', .7, .8], frostvale: ['#6a90c8', '#e8f2ff', '#a8b8cc', '#ffffff', .45, 1],
  cume: ['#5a80c0', '#f0f6ff', '#c0cce0', '#ffffff', .5, 1], solmira: ['#3a4a8a', '#ff9a50', '#6a4a2a', '#ffb060', .08, .9],
  dunas: ['#4a5a9a', '#ffb070', '#7a5a30', '#ffc070', .12, .9], infernal: ['#2a0a0a', '#ff5a20', '#200806', '#ff7030', .2, .7],
  vulcao: ['#200808', '#ff4a1a', '#180604', '#ff6020', .2, .7], forja: ['#2a1208', '#ff7a2a', '#1a0a04', '#ffa050', .3, .7],
  caos: ['#2a0610', '#ff3a4a', '#18040a', '#ff6a5a', .25, .7], rubra: ['#200810', '#c02a3a', '#140408', '#ff7080', .25, .6],
  eldergrove: ['#2a5a3a', '#b8e0a0', '#20301a', '#fff0b0', .55, .6], sombria: ['#141e38', '#4a6a9a', '#0a0e18', '#9ab0ff', .3, .5],
  pantano: ['#2a3a20', '#9ab878', '#18200e', '#e0f0a0', .4, .5], necropole: ['#101a20', '#5a7a80', '#080c10', '#a0e0d0', .3, .5],
  ashen: ['#1a1824', '#6a6080', '#0e0c14', '#c0b0ff', .3, .5], abismo: ['#0a1428', '#3a6aa0', '#060a14', '#8ad0ff', .3, .6],
  celestial: ['#7aa0e8', '#fff0d0', '#a09080', '#fff4d0', .8, 1], jardim: ['#80b0f0', '#fff4e0', '#8a9060', '#fff8e0', .8, .9],
  criador: ['#9ab8f0', '#fff4d0', '#a09880', '#fff0c0', .85, 1], estrelas: ['#0a0828', '#5a4aa0', '#06041a', '#c8c0ff', .4, .7],
  vazio: ['#120a28', '#7a5ac0', '#0a0618', '#d0a8ff', .4, .7],
};
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top, hor, bot, sunC, sunD; varying vec3 vD;
    void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(hor, top, pow(y, .55)) : mix(hor, bot, pow(-y, .4));
      float s = max(dot(normalize(vD), sunD), 0.0); c += sunC * (pow(s, 600.0) * 18.0 + pow(s, 12.0) * .6);
      gl_FragColor = vec4(c, 1.0); }`,
});
let pmrem: THREE.PMREMGenerator | null = null, envRT: THREE.WebGLRenderTarget | null = null;
/** Faz a luz de ambiente da região (equivalente a um céu HDRI). Devolve a força sugerida do reflexo. */
export function skyEnv(R: THREE.WebGLRenderer, S: THREE.Scene, id: string, on: boolean): number {
  envRT?.dispose(); envRT = null; S.environment = null; if (!on) return 0;
  const k = SKY[id] ?? SKY.valoria; const u = skyMat.uniforms;
  u.top.value.set(k[0]).lerp(new THREE.Color(k[1]), .35); u.hor.value.set(k[1]); u.bot.value.set(k[2]).lerp(new THREE.Color(k[1]), .55); // chão do céu mais claro: metal visto de cima não fica preto u.sunC.value.set(k[3]); u.sunD.value.set(-.55, k[4], -.3).normalize();
  const sc = new THREE.Scene(); const g = new THREE.SphereGeometry(10, 32, 16); sc.add(new THREE.Mesh(g, skyMat));
  pmrem ??= new THREE.PMREMGenerator(R); envRT = pmrem.fromScene(sc, 0); g.dispose();
  S.environment = envRT.texture; return k[5];
}

// ---------- 9. Partículas do clima em 3D (neve, areia, brasas, vaga-lumes...) ----------
export type Amb = 'snow' | 'ash' | 'embers' | 'sand' | 'spores' | 'motes' | 'fireflies' | 'void' | 'wisps';
const AMB: Record<Amb, { v: [number, number, number]; s: number; add: boolean; wob: number; flick: number }> = {
  snow: { v: [.35, -1.25, .15], s: .11, add: false, wob: .35, flick: 0 }, ash: { v: [.2, -.45, .05], s: .07, add: false, wob: .25, flick: 0 },
  embers: { v: [.15, 1.3, .05], s: .07, add: true, wob: .3, flick: 1 }, sand: { v: [3.2, -.15, 1.1], s: .045, add: false, wob: .15, flick: 0 },
  spores: { v: [.05, .3, .05], s: .06, add: true, wob: .4, flick: .3 }, motes: { v: [.05, .25, 0], s: .055, add: true, wob: .3, flick: .5 },
  fireflies: { v: [0, .05, 0], s: .09, add: true, wob: .9, flick: 1 }, void: { v: [0, .45, 0], s: .06, add: true, wob: .4, flick: .6 },
  wisps: { v: [.15, .15, 0], s: .22, add: true, wob: .6, flick: .4 },
};
const BOX = new THREE.Vector3(44, 9, 44);
export const pScale = { value: 400 };
/** Campo de partículas que acompanha a câmera; o movimento é todo feito na placa de vídeo. */
export function ambientField(amb: Amb, cols: string[], count: number): THREE.Points {
  const a = AMB[amb], pos = new Float32Array(count * 3), col = new Float32Array(count * 3), ph = new Float32Array(count), C = new THREE.Color();
  for (let i = 0; i < count; i++) { pos[i * 3] = Math.random() * BOX.x; pos[i * 3 + 1] = Math.random() * BOX.y; pos[i * 3 + 2] = Math.random() * BOX.z; C.set(cols[i % cols.length]); col.set([C.r, C.g, C.b], i * 3); ph[i] = Math.random() * 100; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: a.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime, uScale: pScale, uCenter: { value: new THREE.Vector3() }, uBox: { value: BOX }, uVel: { value: new THREE.Vector3(...a.v) }, uSize: { value: a.s }, uWob: { value: a.wob }, uFlick: { value: a.flick }, uAlpha: { value: a.add ? .9 : .85 } },
    vertexShader: `uniform float uTime, uScale, uSize, uWob, uFlick; uniform vec3 uCenter, uBox, uVel; attribute float ph; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position + uVel * uTime; p.x += sin(uTime * .7 + ph) * uWob; p.z += cos(uTime * .6 + ph * 1.3) * uWob;
        p = mod(p - uCenter + uBox * .5, uBox) - uBox * .5 + uCenter; p.y = mod(position.y + uVel.y * uTime, uBox.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * uScale / -mv.z;
        float edge = 1.0 - smoothstep(.35, .5, max(abs(p.x - uCenter.x) / uBox.x, abs(p.z - uCenter.z) / uBox.z));
        vA = edge * mix(1.0, max(0.0, sin(uTime * 2.3 + ph * 7.0)), uFlick) * smoothstep(0.0, .6, p.y); vC = color; }`,
    fragmentShader: `uniform float uAlpha; varying vec3 vC; varying float vA;
      void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, (1.0 - r) * vA * uAlpha); }`,
    vertexColors: true,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; return p;
}

// ---------- 10. Luz volumétrica (facho de luz nos portais e postes) ----------
const BEAM_V = `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const BEAM_F = `uniform vec3 uC; uniform float uO, uTime, uDown; varying vec2 vUv; varying vec3 vN, vV;
  void main(){ float h = mix(vUv.y, 1.0 - vUv.y, uDown); float side = pow(abs(dot(vN, vV)), 1.6);
    float dust = .75 + .25 * sin(vUv.y * 18.0 - uTime * 1.6 + vUv.x * 25.0);
    gl_FragColor = vec4(uC, pow(1.0 - h, 1.7) * side * dust * uO); }`;
export interface Beam { m: THREE.Mesh; u: { uO: { value: number } }; base: number; night: boolean }
/** Cone de luz aditivo. down: a luz sai de cima (poste) e abre até o chão. */
export function volBeam(col: string, rTop: number, rBot: number, h: number, opacity: number, down = false): Beam {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 20, 1, true); g.translate(0, h / 2, 0);
  const u = { uC: { value: new THREE.Color(col) }, uO: { value: opacity }, uTime, uDown: { value: down ? 1 : 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  m.renderOrder = 2; return { m, u, base: opacity, night: down };
}

// ---------- 3. Mapa de rugosidade dos modelos (metal e joias brilham, couro e pano não) ----------
const rCache = new Map<string, THREE.Texture>();
/** Lê a textura do boneco e marca o que é metal (cinza claro e dourado) e o que é pano/couro. Verde = rugosidade, azul = metal. */
export function roughMetal(src: THREE.Texture): THREE.Texture | null {
  const hit = rCache.get(src.uuid); if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number }; if (!img || !img.width || typeof document === 'undefined') return null;
  const W = Math.min(256, img.width), H = Math.min(256, img.height), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); if (!x) return null;
  x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, g = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
    let h = 0; if (mx !== mn) { h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h *= 60; if (h < 0) h += 360; }
    const silver = s < .2 && l > .42, gold = h > 32 && h < 58 && s > .45 && l > .38, brown = h > 15 && h < 40 && s > .25 && l < .45;
    const metal = silver ? .45 : gold ? .6 : 0, rough = silver ? .38 : gold ? .3 : brown ? .92 : .8;
    a[i] = 255; a[i + 1] = rough * 255; a[i + 2] = metal * 255; a[i + 3] = 255;
  }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = src.flipY; t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.magFilter = src.magFilter; t.minFilter = src.minFilter;
  rCache.set(src.uuid, t); return t;
}

// ---------- 7. Reflexo planar da água (espelho de verdade, só no Ultra) ----------
const WATER_SHADER = {
  name: 'GfxWater',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tWater: { value: null }, uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vRef; varying vec2 vUv; void main(){ vUv = uv; vRef = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse, tWater; uniform float uTime; uniform vec3 uLight; varying vec4 vRef; varying vec2 vUv;
    void main(){ vec2 w = vec2(sin(vRef.y * 9.0 + uTime * 1.7), cos(vRef.x * 8.0 + uTime * 1.3)) * .012 * vRef.w;
      vec3 refl = texture2DProj(tDiffuse, vec4(vRef.xy + w, vRef.zw)).rgb; vec3 base = texture2D(tWater, vUv).rgb * uLight;
      gl_FragColor = vec4(mix(base, refl * vec3(.85, .95, 1.05), .42) + base * .08, 1.0); }`,
};
export interface Mirror { mesh: Reflector; u: { tWater: { value: THREE.Texture | null }; uLight: { value: THREE.Color } } }
/** Água espelhada: geometria no plano XY local, deitada no chão por rotação. */
export function waterMirror(quads: number[], y: number, w: number, h: number): Mirror {
  const pos: number[] = [], uv: number[] = [];
  for (let k = 0; k < quads.length; k += 2) { const i = quads[k], j = quads[k + 1];
    pos.push(i, -j, 0, i, -(j + 1), 0, i + 1, -(j + 1), 0, i, -j, 0, i + 1, -(j + 1), 0, i + 1, -j, 0); uv.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new Reflector(g, { textureWidth: Math.max(256, Math.round(w)), textureHeight: Math.max(256, Math.round(h)), shader: WATER_SHADER, multisample: 0, clipBias: .003 });
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; const U = (mesh.material as THREE.ShaderMaterial).uniforms;
  U.uTime = uTime as any; return { mesh, u: U as any };
}

// ---------- 4. Oclusão de ambiente (GTAO, metade da resolução) ----------
/** GTAO que ignora brilhos, partículas e coisas transparentes (não fazem sombra de contato). */
export class SoftAO extends GTAOPass {
  constructor(scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number) {
    super(scene, cam, w / 2, h / 2); this.blendIntensity = .85;
    this.updateGtaoMaterial({ radius: .9, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 10 });
    this.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  }
  setSize(w: number, h: number) { super.setSize(Math.max(1, w / 2), Math.max(1, h / 2)); }
  overrideVisibility() {
    const cache = (this as any)._visibilityCache as Map<THREE.Object3D, boolean>;
    this.scene.traverse(o => { cache.set(o, o.visible); const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite || (mt && !Array.isArray(mt) && (mt.transparent || (mt as THREE.MeshBasicMaterial).isMeshBasicMaterial || (mt as THREE.ShaderMaterial).isShaderMaterial))) o.visible = false; });
  }
}

// ---------- 11. Desfoque de movimento + 12. correção de cor (o jogo vira filme) ----------
/** Cor de cada região: tom das luzes, tom das sombras, saturação, contraste e vinheta. */
const GRADE: Record<string, [string, string, number, number, number]> = {
  valoria: ['#ffe9b0', '#2a3a6a', 1.08, 1.05, .22], frostvale: ['#e4f2ff', '#1d3a78', 1.0, 1.06, .25], cume: ['#eef6ff', '#24407a', .96, 1.07, .25],
  infernal: ['#ffb070', '#3a0812', 1.12, 1.1, .35], vulcao: ['#ffa060', '#300810', 1.12, 1.1, .35], forja: ['#ffc080', '#301408', 1.1, 1.08, .32],
  caos: ['#ff9a90', '#300818', 1.12, 1.1, .38], rubra: ['#ffb0b0', '#2a0610', 1.05, 1.1, .38], eldergrove: ['#d8ffb0', '#0a2a20', 1.1, 1.06, .3],
  sombria: ['#c8dcff', '#0a1430', 1.0, 1.08, .4], pantano: ['#e0f0b0', '#142010', 1.0, 1.06, .35], necropole: ['#c8ece8', '#08141a', .9, 1.08, .42],
  ashen: ['#c0b8e0', '#0a0818', .9, 1.08, .38], abismo: ['#c0e4ff', '#06122a', 1.0, 1.08, .4], celestial: ['#ffe8c0', '#34488f', 1.05, 1.03, .18],
  jardim: ['#fff0d0', '#3a4a70', 1.1, 1.03, .18], criador: ['#fff4d0', '#405080', 1.05, 1.03, .18], estrelas: ['#d8d0ff', '#100830', 1.05, 1.08, .4],
  vazio: ['#e0c8ff', '#140a30', 1.05, 1.08, .4], solmira: ['#ffe0a0', '#7a3a20', 1.1, 1.06, .25], dunas: ['#fff0b8', '#8a4a20', 1.08, 1.06, .25],
};
export class GradePass extends Pass {
  mat: THREE.ShaderMaterial; quad: THREE.Mesh; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sc = new THREE.Scene();
  constructor() {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uHi: { value: new THREE.Color('#ffffff') }, uLo: { value: new THREE.Color('#000000') }, uK: { value: .25 }, uSat: { value: 1.05 }, uCon: { value: 1.04 }, uVig: { value: .22 }, uBlur: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uHi, uLo; uniform float uK, uSat, uCon, uVig; uniform vec2 uBlur; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
          if (dot(uBlur, uBlur) > 1e-6) { vec3 acc = c; for (int i = 1; i <= 6; i++) { float t = float(i) / 6.0 - .5; acc += texture2D(tDiffuse, vUv + uBlur * t).rgb; } c = acc / 7.0; }
          float l = dot(c, vec3(.299, .587, .114));
          vec3 tH = uHi - dot(uHi, vec3(.299, .587, .114)), tL = uLo - dot(uLo, vec3(.299, .587, .114)); // só o tom, sem clarear nem escurecer
          c += tH * smoothstep(.25, 1.0, l) * uK * 1.6 + tL * (1.0 - smoothstep(0.0, .6, l)) * uK * 1.6;
          c = mix(vec3(l), c, uSat); c = (c - .5) * uCon + .5;
          vec2 d = vUv - .5; c *= 1.0 - uVig * smoothstep(.25, .85, dot(d, d) * 2.2);
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.sc.add(this.quad);
  }
  setMap(id: string) { const g = GRADE[id] ?? GRADE.valoria, u = this.mat.uniforms; u.uHi.value.set(g[0]); u.uLo.value.set(g[1]); u.uSat.value = g[2]; u.uCon.value = g[3]; u.uVig.value = g[4]; u.uK.value = .22; }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.mat.uniforms.tDiffuse.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); r.render(this.sc, this.cam);
  }
  dispose() { this.mat.dispose(); this.quad.geometry.dispose(); }
}

// ---------- 7. Chuva: riscos caindo e respingos no chão ----------
/** Riscos de chuva (cada gota é uma linha curta que cai em diagonal) que acompanham a câmera. */
export function rainField(count: number): { lines: THREE.LineSegments; splash: THREE.Points; u: { uCenter: { value: THREE.Vector3 }; uAmt: { value: number } } } {
  const box = new THREE.Vector3(36, 14, 36), base = new Float32Array(count * 6), tip = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { const x = Math.random() * box.x, y = Math.random() * box.y, z = Math.random() * box.z; base.set([x, y, z, x, y, z], i * 6); tip[i * 2] = 0; tip[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const u = { uTime, uCenter: { value: new THREE.Vector3() }, uBox: { value: box }, uAmt: { value: 0 }, uScale: pScale };
  const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uAmt; uniform vec3 uCenter, uBox; attribute float tip; varying float vA;
      void main(){ vec3 v = vec3(-1.6, -16.0, -.8); vec3 p = position; p.xz += v.xz * uTime; p.xz = mod(p.xz - uCenter.xz + uBox.xz * .5, uBox.xz) - uBox.xz * .5 + uCenter.xz;
        p.y = mod(position.y + v.y * uTime, uBox.y); p += normalize(v) * tip * .55;
        float cut = step(fract(position.x * 7.13 + position.z * 3.7), uAmt); vA = cut * (.25 + .35 * tip) * smoothstep(0.0, .3, p.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(.78, .84, .95, vA); }`,
  }));
  lines.frustumCulled = false; lines.renderOrder = 4;
  // respingos: anéis que abrem e somem no chão
  const n2 = Math.round(count / 5), sp = new Float32Array(n2 * 3), ph = new Float32Array(n2);
  for (let i = 0; i < n2; i++) { sp.set([Math.random() * box.x, .03, Math.random() * box.z], i * 3); ph[i] = Math.random(); }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(sp, 3)); g2.setAttribute('ph', new THREE.BufferAttribute(ph, 1)); g2.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const splash = new THREE.Points(g2, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uAmt, uScale; uniform vec3 uCenter, uBox; attribute float ph; varying float vT, vA;
      void main(){ float t = fract(uTime * 1.7 + ph); vT = t; vec3 p = position; float cyc = floor(uTime * 1.7 + ph);
        p.xz += vec2(fract(cyc * .37) , fract(cyc * .71)) * uBox.xz; p.xz = mod(p.xz - uCenter.xz + uBox.xz * .5, uBox.xz) - uBox.xz * .5 + uCenter.xz;
        vA = step(fract(ph * 13.1), uAmt) * (1.0 - t); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (.04 + t * .13) * uScale / -mv.z; }`,
    fragmentShader: `varying float vT, vA; void main(){ float r = length(gl_PointCoord - .5) * 2.0; float ring = smoothstep(.65, .85, r) * (1.0 - smoothstep(.85, 1.0, r)); gl_FragColor = vec4(.85, .9, 1.0, ring * vA * .38); }`,
  }));
  splash.frustumCulled = false; splash.renderOrder = 4;
  return { lines, splash, u };
}

// ---------- 6. Neblina volumétrica (camadas de névoa rente ao chão que se movem) ----------
export function fogLayers(col: string): { g: THREE.Group; u: { uCenter: { value: THREE.Vector3 }; uDen: { value: number }; uCol: { value: THREE.Color } } } {
  const u = { uTime, uCenter: { value: new THREE.Vector3() }, uDen: { value: 0 }, uCol: { value: new THREE.Color(col) } }, g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(70, 70, 1, 1); geo.rotateX(-Math.PI / 2);
  [.18, .55, 1.0, 1.5].forEach((y, i) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...u, uY: { value: y }, uK: { value: i } }, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform vec3 uCenter; uniform float uY; varying vec3 vW; void main(){ vec3 p = position + vec3(uCenter.x, uY, uCenter.z); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: NOISE_GLSL + `uniform float uTime, uDen, uK; uniform vec3 uCenter, uCol; varying vec3 vW;
        void main(){ vec2 q = vW.xz * (.09 + uK * .02) + vec2(uTime * (.025 + uK * .01), uTime * .013 * (uK - 1.5));
          float n = gfxFbm(q) * .7 + gfxFbm(q * 2.3 + 5.0) * .3; float edge = 1.0 - smoothstep(18.0, 33.0, length(vW.xz - uCenter.xz));
          float a = smoothstep(.38, .8, n) * uDen * edge * (1.0 - uK * .18) * .34; gl_FragColor = vec4(uCol, a); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 1; g.add(m);
  });
  return { g, u };
}

// ---------- 8. Reflexo no chão molhado (poças que espelham luzes e prédios, Ultra) ----------
const PUDDLE_SHADER = {
  name: 'GfxPuddle',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uWet: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vRef; varying vec3 vW; void main(){ vRef = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: NOISE_GLSL + `uniform sampler2D tDiffuse; uniform float uWet, uTime; varying vec4 vRef; varying vec3 vW;
    void main(){ float pud = smoothstep(.52, .62, gfxFbm(vW.xz * .22 + 11.0)); float film = .22 + .78 * pud; // poça inteira espelha, o resto só um brilho de molhado
      vec2 w = vec2(sin(vW.x * 6.0 + uTime * 4.0), cos(vW.z * 5.0 + uTime * 3.5)) * .004 * vRef.w;
      vec3 refl = texture2DProj(tDiffuse, vec4(vRef.xy + w, vRef.zw)).rgb;
      gl_FragColor = vec4(refl, film * uWet * .7); }`,
};
export function puddleMirror(w: number, h: number): { mesh: Reflector; u: { uWet: { value: number } } } {
  const g = new THREE.PlaneGeometry(64, 64); const mesh = new Reflector(g, { textureWidth: Math.max(256, Math.round(w)), textureHeight: Math.max(256, Math.round(h)), shader: PUDDLE_SHADER, multisample: 0, clipBias: .002 });
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = .012; const mt = mesh.material as THREE.ShaderMaterial; mt.transparent = true; mt.depthWrite = false; mt.uniforms.uWet = uWet as any; mt.uniforms.uTime = uTime as any; mesh.renderOrder = 1;
  return { mesh, u: mt.uniforms as any };
}

// ---------- 3. Capa com simulação de pano (Verlet) ----------
export interface Cloth { mesh: THREE.Mesh; pts: Float32Array; old: Float32Array; cols: number; rows: number; rest: number; w: number; prev: THREE.Vector3; ok: boolean; seed: number }
/** Capa de pano: grade de pontos presos nos ombros, com gravidade, vento e inércia do corpo. */
export function makeCloth(col: string, w = .62, len = 1.0): Cloth {
  const cols = 5, rows = 8, g = new THREE.PlaneGeometry(w, len, cols - 1, rows - 1);
  // barra rasgada: a última fileira fica em zigue-zague
  const mt = new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(g, mt); mesh.castShadow = true; mesh.frustumCulled = false;
  const n = cols * rows; return { mesh, pts: new Float32Array(n * 3), old: new Float32Array(n * 3), cols, rows, rest: len / (rows - 1), w, prev: new THREE.Vector3(), ok: false, seed: Math.random() * 100 };
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3();
/** Um passo da simulação. anchorL/anchorR: ombros (mundo); back: direção das costas (mundo, unitária). */
export function stepCloth(c: Cloth, anchorL: THREE.Vector3, anchorR: THREE.Vector3, back: THREE.Vector3, dt: number, t: number, wind: number) {
  const { cols, rows, pts, old, rest } = c; dt = Math.min(dt, 1 / 30);
  if (!c.ok) { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j * cols + i) * 3; _a.lerpVectors(anchorL, anchorR, i / (cols - 1)); _a.addScaledVector(back, .04).y -= j * rest; pts.set([_a.x, _a.y, _a.z], k); old.set([_a.x, _a.y, _a.z], k); } c.ok = true; }
  const gx = Math.sin(t * 1.3 + c.seed) * wind, gz = Math.cos(t * .9 + c.seed) * wind;
  for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j * cols + i) * 3;
    const flut = Math.sin(t * 6 + j * .9 + i * 1.7 + c.seed) * wind * .6;
    for (let a = 0; a < 3; a++) { const cur = pts[k + a], v = (cur - old[k + a]) * .965; old[k + a] = cur; const acc = a === 1 ? -9.8 : a === 0 ? gx + back.x * (2.2 + flut) : gz + back.z * (2.2 + flut); pts[k + a] = cur + v + acc * dt * dt; } }
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < cols; i++) { const k = i * 3; _a.lerpVectors(anchorL, anchorR, i / (cols - 1)); pts[k] = _a.x; pts[k + 1] = _a.y; pts[k + 2] = _a.z; }
    const link = (p: number, q: number, len: number) => { const a = p * 3, b = q * 3; const dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1], dz = pts[b + 2] - pts[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - len) / d * .5, pinA = p < cols;
      if (pinA) { pts[b] -= dx * f * 2; pts[b + 1] -= dy * f * 2; pts[b + 2] -= dz * f * 2; } else { pts[a] += dx * f; pts[a + 1] += dy * f; pts[a + 2] += dz * f; pts[b] -= dx * f; pts[b + 1] -= dy * f; pts[b + 2] -= dz * f; } };
    const cw = c.w / (cols - 1);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = j * cols + i; if (i < cols - 1) link(p, p + 1, cw); if (j < rows - 1) link(p, p + cols, rest); }
    // não atravessa o corpo: fica atrás do plano das costas
    _r.lerpVectors(anchorL, anchorR, .5);
    for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j * cols + i) * 3; _f.set(pts[k] - _r.x, 0, pts[k + 2] - _r.z); const d = _f.dot(back), min = .06 + j * .012; if (d < min) { pts[k] += back.x * (min - d); pts[k + 2] += back.z * (min - d); }
      if (pts[k + 1] < .03) pts[k + 1] = .03; }
  }
  const pos = c.mesh.geometry.attributes.position as THREE.BufferAttribute;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j * cols + i) * 3, vi = j * cols + i; pos.setXYZ(vi, pts[k], pts[k + 1], pts[k + 2]); }
  pos.needsUpdate = true; c.mesh.geometry.computeVertexNormals(); c.mesh.geometry.computeBoundingSphere();
}
