// Sons do Eternal MU: a maioria é sintetizada na hora com Web Audio (golpes, magias, passos, interface, ambiente e música).
// Desde a 0.55, pegar item, XP, subir de nível, morrer e as vozes dos monstros usam arquivos gravados (public/sfx, gerados no ElevenLabs);
// enquanto um arquivo não carregou, toca o som sintetizado no lugar.

let ac: AudioContext | null = null, master: GainNode, fxBus: GainNode, ambBus: GainNode, verb: ConvolverNode, noiseBuf: AudioBuffer;
let enabled = true;

function ensure(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ac) {
      ac = new AudioContext();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(ac.destination);
      master = ac.createGain(); master.gain.value = .8; master.connect(comp);
      fxBus = ac.createGain(); fxBus.gain.value = .9; fxBus.connect(master);
      ambBus = ac.createGain(); ambBus.gain.value = .6; ambBus.connect(master);
      // eco de salão: ruído que some aos poucos
      verb = ac.createConvolver(); const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .32; verb.connect(vg).connect(master);
      loadSamples(ac);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume().catch(() => { });
    return ac;
  } catch { return null; }
}
if (typeof addEventListener === 'function') addEventListener('pointerdown', () => { if (enabled && ac) ac.resume().catch(() => { }); });

export function setAudio(on: boolean) { enabled = on; if (!ac) return; if (on) { ac.resume().catch(() => { }); if (scene) startScene(scene, sceneSafe, true); } else { stopScene(); ac.suspend().catch(() => { }); } }

// ---------- sons gravados ----------
const SAMPLES = ['pickup', 'coin', 'xp', 'levelup', 'death', 'die_beast', 'die_undead', 'die_demon', 'die_slime', 'die_insect', 'die_humanoid', 'growl', 'roar'];
const bufs = new Map<string, AudioBuffer>(); let samplesAsked = false;
function loadSamples(a: AudioContext) {
  if (samplesAsked || typeof fetch !== 'function') return; samplesAsked = true;
  for (const n of SAMPLES) fetch(`/sfx/${n}.mp3?v=1`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => a.decodeAudioData(b)).then(buf => { bufs.set(n, buf); }).catch(() => { /* fica no sintetizado */ });
}
/** Toca um som gravado (volume e leve variação de tom); devolve false se ainda não carregou. */
function sample(a: AudioContext, name: string, vol = 1, t = a.currentTime, vary = .06, wet = .15): boolean {
  const b = bufs.get(name); if (!b) return false;
  const s = a.createBufferSource(); s.buffer = b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary; const g = a.createGain(); g.gain.value = vol; s.connect(g).connect(fxBus);
  if (wet) { const w = a.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } s.start(t); return true;
}

// ---------- peças básicas ----------
type Dest = AudioNode;
function env(a: AudioContext, t: number, peak: number, att: number, dec: number, dest: Dest, wet = 0) {
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dec);
  g.connect(dest); if (wet) { const w = a.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } return g;
}
function osc(a: AudioContext, type: OscillatorType, f0: number, f1: number, t: number, dur: number, out: AudioNode, detune = 0) {
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); o.detune.value = detune; o.connect(out); o.start(t); o.stop(t + dur + .05); return o;
}
function noise(a: AudioContext, t: number, dur: number, out: AudioNode, ftype: BiquadFilterType, f0: number, f1 = f0, q = 1) {
  const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = a.createBiquadFilter(); f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  s.connect(f).connect(out); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05); return f;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function chime(a: AudioContext, t: number, freqs: number[], gap: number, vol: number, type: OscillatorType = 'sine', len = .5) {
  freqs.forEach((f, i) => { const g = env(a, t + i * gap, vol, .005, len, fxBus, .5); osc(a, type, f, f, t + i * gap, len, g); osc(a, 'sine', f * 2, f * 2, t + i * gap, len * .6, env(a, t + i * gap, vol * .25, .005, len * .5, fxBus)); });
}
function boom(a: AudioContext, t: number, vol = .5, len = 1) { noise(a, t, len, env(a, t, vol, .01, len, fxBus, .35), 'lowpass', 900, 80, .7); osc(a, 'sine', 90, 35, t, len * .8, env(a, t, vol * .9, .005, len * .7, fxBus)); }

export interface SfxOpts { crit?: boolean; you?: boolean; n?: number; d?: number; kind?: string }
/** Toca um efeito pelo nome. */
export function sfx(name: string, o: SfxOpts = {}) {
  const a = ensure(); if (!a) return; const t = a.currentTime + .005, d = (o.d ?? 400) / 1000;
  // sons gravados primeiro; sem o arquivo, cai no sintetizado abaixo
  if (name === 'pickup' && sample(a, 'pickup', .8, t)) return;
  if (name === 'coin' && sample(a, 'coin', .7, t)) return;
  if (name === 'xp' && sample(a, 'xp', .45, t, .1, 0)) return;
  if (name === 'levelup' && sample(a, 'levelup', .95, t, 0, .3)) return;
  if (name === 'defeat' && sample(a, 'death', .9, t, 0, .3)) return;
  if (name === 'roar' && sample(a, 'roar', .9, t, .05, .3)) return;
  if (name === 'growl' && (sample(a, 'growl', .55, t, .12) || true)) return;
  if (name === 'mobdie' && o.kind && sample(a, 'die_' + o.kind, o.you ? .75 : .5, t, .1)) return;
  if (name === 'pickup') name = 'coin';
  if (name === 'xp') return;
  switch (name) {
    case 'hit': { // golpe: pancada surda + estalo; crítico ganha um tinido metálico
      osc(a, 'sine', o.you ? 120 : 170, 55, t, .14, env(a, t, o.you ? .55 : .45, .003, .14, fxBus));
      noise(a, t, .07, env(a, t, .28, .002, .07, fxBus), 'bandpass', o.you ? 900 : 2000, o.you ? 500 : 1200, 1.2);
      if (o.crit) { for (const f of [980, 1470, 2200]) osc(a, 'square', f, f * .98, t, .22, env(a, t, .05, .002, .22, fxBus, .4)); }
      if (o.you) osc(a, 'sawtooth', 140, 70, t, .2, env(a, t, .12, .005, .2, fxBus)); break; }
    case 'bolt': noise(a, t, .2, env(a, t, .2, .02, .18, fxBus, .2), 'bandpass', 700, 3200, 2.5); osc(a, 'sine', 1100, 320, t, .16, env(a, t, .08, .005, .16, fxBus)); break;
    case 'curse': for (const f of [104, 110.5]) osc(a, 'sawtooth', f, f * .9, t, .6, (() => { const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(env(a, t, .14, .05, .55, fxBus, .5)); return lp; })());
      osc(a, 'sine', 466, 440, t, .6, env(a, t, .05, .1, .5, fxBus, .6)); break;
    case 'summon': osc(a, 'sine', 220, 660, t, .5, env(a, t, .14, .08, .45, fxBus, .6)); for (let i = 0; i < 6; i++) { const f = rnd(1800, 3600), tt = t + i * .06; osc(a, 'sine', f, f, tt, .2, env(a, tt, .03, .005, .2, fxBus, .6)); } break;
    case 'meteor': osc(a, 'sine', 1500, 180, t, .55, env(a, t, .08, .02, .55, fxBus)); noise(a, t, .55, env(a, t, .12, .3, .3, fxBus), 'bandpass', 3000, 400, 1.5); boom(a, t + .55, .55, 1.1); break;
    case 'charge': { const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(1800, t + d); const g = a.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + .08); lp.connect(g).connect(fxBus);
      for (const dt of [-8, 8]) osc(a, 'sawtooth', 70, 230, t, d, lp, dt); break; }
    case 'boom': boom(a, t, .6, 1.2); break;
    case 'twister': { const f = noise(a, t, d, env(a, t, .22, .15, Math.max(.2, d - .1), fxBus, .3), 'bandpass', 500, 500, 3); const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 7; lg.gain.value = 350; l.connect(lg).connect(f.frequency); l.start(t); l.stop(t + d + .1); break; }
    case 'teleport': osc(a, 'sine', 300, 1900, t, .22, env(a, t, .12, .01, .22, fxBus, .5)); osc(a, 'triangle', 600, 3800, t, .22, env(a, t, .04, .01, .22, fxBus, .5)); break;
    case 'spin': noise(a, t, .3, env(a, t, .26, .03, .27, fxBus), 'bandpass', 600, 1800, 1.8); noise(a, t + .1, .25, env(a, t + .1, .18, .03, .22, fxBus), 'bandpass', 900, 2400, 1.8); break;
    case 'dash': noise(a, t, .25, env(a, t, .3, .01, .24, fxBus), 'lowpass', 2500, 400, 1); osc(a, 'sine', 200, 80, t, .2, env(a, t, .2, .005, .2, fxBus)); break;
    case 'mobdie': osc(a, 'sawtooth', 220, 60, t, .35, (() => { const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(env(a, t, .14, .01, .35, fxBus)); return lp; })()); noise(a, t + .05, .3, env(a, t + .05, .16, .01, .3, fxBus, .3), 'lowpass', 1500, 300); break;
    case 'spirits': for (const f of [330, 392, 494]) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 5; lg.gain.value = 6; const o2 = osc(a, 'sine', f, f, t, d, env(a, t, .05, .2, Math.max(.2, d - .2), fxBus, .7)); l.connect(lg).connect(o2.frequency); l.start(t); l.stop(t + d); } break;
    case 'slash': noise(a, t, .18, env(a, t, .3, .01, .17, fxBus), 'bandpass', 1200, 3500, 1.5); osc(a, 'sine', 160, 70, t + .05, .12, env(a, t + .05, .25, .003, .12, fxBus)); break;
    case 'wave': noise(a, t, .25, env(a, t, .18, .01, .24, fxBus, .3), 'highpass', 1500, 4000, 1); osc(a, 'square', 520, 260, t, .22, (() => { const lp = a.createBiquadFilter(); lp.frequency.value = 1400; lp.connect(env(a, t, .06, .005, .22, fxBus, .3)); return lp; })()); break;
    case 'zap': for (let i = 0; i < 7; i++) { const tt = t + i * rnd(.03, .06); noise(a, tt, .04, env(a, tt, .22, .001, .04, fxBus, .3), 'highpass', rnd(2000, 5000), rnd(2000, 5000), 1); } osc(a, 'square', 120, 60, t, .35, (() => { const lp = a.createBiquadFilter(); lp.frequency.value = 600; lp.connect(env(a, t, .08, .005, .35, fxBus)); return lp; })()); break;
    case 'buff': chime(a, t, [523, 659, 784], .07, .08, 'triangle', .5); break;
    case 'success': chime(a, t, [784, 988, 1175, 1568], .06, .09, 'triangle', .6); for (let i = 0; i < 8; i++) { const f = rnd(2500, 5000), tt = t + .25 + i * .04; osc(a, 'sine', f, f, tt, .12, env(a, tt, .025, .002, .12, fxBus, .6)); } break;
    case 'fail': osc(a, 'sawtooth', 220, 90, t, .5, (() => { const lp = a.createBiquadFilter(); lp.frequency.value = 800; lp.connect(env(a, t, .12, .01, .5, fxBus)); return lp; })()); boom(a, t + .1, .2, .5); break;
    case 'coin': { const n = Math.min(4, o.n ?? 1); for (let i = 0; i < n; i++) { const tt = t + i * .07; for (const f of [2100, 2650]) osc(a, 'sine', f + i * 40, f + i * 40, tt, .14, env(a, tt, .06, .002, .14, fxBus, .3)); } break; }
    case 'heal': chime(a, t, [660, 880, 1320], .05, .06, 'sine', .6); break;
    case 'roar': { const ws = a.createWaveShaper(), c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 4); } ws.curve = c; const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; ws.connect(lp).connect(env(a, t, .3, .15, 1.1, fxBus, .5));
      for (const f of [72, 76, 108]) osc(a, 'sawtooth', f, f * .7, t, 1.2, ws); noise(a, t, 1.2, env(a, t, .18, .2, 1, fxBus, .4), 'bandpass', 500, 200, 1); break; }
    case 'ui': chime(a, t, [880, 1320], .05, .04, 'triangle', .18); break;
    case 'notify': chime(a, t, [988, 1319], .12, .06, 'sine', .45); break;
    case 'duel': for (const f of [147, 220]) osc(a, 'sawtooth', f, f, t, .6, (() => { const lp = a.createBiquadFilter(); lp.frequency.value = 1000; lp.connect(env(a, t, .08, .05, .55, fxBus, .5)); return lp; })()); break;
    case 'levelup': chime(a, t, [523, 659, 784, 1047], .11, .1, 'triangle', .8); chime(a, t + .46, [1319, 1568], .08, .06, 'sine', 1); break;
    case 'defeat': for (const [i, f] of [392, 330, 262, 196].entries()) osc(a, 'triangle', f, f, t + i * .22, .5, env(a, t + i * .22, .08, .02, .5, fxBus, .5)); break;
  }
}

// ---------- passos ----------
const SURF: Record<string, 'snow' | 'stone' | 'grass' | 'sand' | 'ash'> = { frostvale: 'snow', cume: 'snow', infernal: 'ash', vulcao: 'ash', caos: 'ash', forja: 'ash', ashen: 'stone', necropole: 'stone', abismo: 'stone', rubra: 'stone', criador: 'stone', celestial: 'stone', vazio: 'stone', estrelas: 'stone', valoria: 'stone', solmira: 'sand', dunas: 'sand' };
export function step(mapId: string) {
  const a = ensure(); if (!a) return; const t = a.currentTime, s = SURF[mapId] ?? 'grass';
  const [ft, f0, f1, v, len]: [BiquadFilterType, number, number, number, number] = s === 'snow' ? ['bandpass', 1800, 900, .07, .09] : s === 'stone' ? ['bandpass', 700, 300, .07, .05] : s === 'sand' ? ['highpass', 2500, 1800, .04, .08] : s === 'ash' ? ['lowpass', 600, 200, .07, .07] : ['bandpass', 1100, 500, .045, .07];
  noise(a, t, len, env(a, t, v * rnd(.8, 1.15), .004, len, fxBus), ft, f0 * rnd(.9, 1.1), f1, 1.3);
}

// ---------- ambiente e música de cada mapa ----------
let scene = '', sceneSafe = false, sceneNodes: AudioScheduledSourceNode[] = [], sceneGain: GainNode | null = null, timer = 0;
type Mood = { amb: 'wind' | 'cold' | 'fire' | 'forest' | 'cave' | 'air' | 'desert' | 'town'; root: number; scale: number[]; prog: number[][] };
const MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], PHRYG = [0, 1, 3, 5, 7, 8, 10];
function mood(id: string, safe: boolean): Mood {
  if (safe) return { amb: 'town', root: /solmira/.test(id) ? 50 : 55, scale: /solmira/.test(id) ? PHRYG : MAJOR, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]] };
  if (/frost|cume/.test(id)) return { amb: 'cold', root: 52, scale: DORIAN, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]] };
  if (/infernal|vulcao|caos|forja/.test(id)) return { amb: 'fire', root: 45, scale: PHRYG, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]] };
  if (/elder|sombria|pantano/.test(id)) return { amb: 'forest', root: 50, scale: DORIAN, prog: [[0, 3, 7], [5, 9, 12], [3, 7, 10], [-2, 2, 5]] };
  if (/ashen|necropole|abismo|rubra|arena/.test(id)) return { amb: 'cave', root: 43, scale: MINOR, prog: [[0, 3, 7], [-4, 0, 3], [1, 5, 8], [-5, -2, 2]] };
  if (/celestial|jardim|criador|estrelas|vazio/.test(id)) return { amb: 'air', root: 57, scale: MAJOR, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]] };
  if (/dunas/.test(id)) return { amb: 'desert', root: 47, scale: PHRYG, prog: [[0, 4, 7], [1, 5, 8], [0, 4, 7], [-2, 1, 5]] };
  return { amb: 'wind', root: 50, scale: DORIAN, prog: [[0, 3, 7], [5, 9, 12], [3, 7, 10], [-2, 2, 5]] };
}
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function stopScene() {
  clearInterval(timer); timer = 0; if (!ac) return; const g = sceneGain, t = ac.currentTime;
  if (g) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1.2); }
  const old = sceneNodes; sceneNodes = []; setTimeout(() => { for (const n of old) try { n.stop(); } catch { /* */ } g?.disconnect(); }, 1400); sceneGain = null;
}
/** Troca o som de fundo ao entrar num mapa: vento, fogo, floresta, caverna... e uma música calma com os acordes do lugar. */
export function setScene(id: string, safe: boolean) { if (id === scene) return; scene = id; sceneSafe = safe; startScene(id, safe, false); }
function startScene(id: string, safe: boolean, force: boolean) {
  const a = ensure(); if (!a || (!force && !enabled)) return; stopScene();
  const m = mood(id, safe), g = a.createGain(); g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(1, a.currentTime + 2.5); g.connect(ambBus); sceneGain = g;
  // camada contínua de ambiente
  const bed = (ft: BiquadFilterType, f: number, vol: number, lfoHz: number, lfoAmt: number) => {
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = a.createBiquadFilter(); fl.type = ft; fl.frequency.value = f; fl.Q.value = .7; const vg = a.createGain(); vg.gain.value = vol;
    const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = lfoHz; lg.gain.value = lfoAmt; l.connect(lg).connect(fl.frequency); s.connect(fl).connect(vg).connect(g); s.start(); l.start(); sceneNodes.push(s, l);
  };
  const drone = (f: number, vol: number) => { const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f; const vg = a.createGain(); vg.gain.value = vol; o.connect(vg).connect(g); o.start(); sceneNodes.push(o); };
  if (m.amb === 'cold') { bed('lowpass', 500, .09, .07, 300); bed('bandpass', 1400, .025, .11, 600); }
  else if (m.amb === 'fire') { bed('lowpass', 140, .22, .05, 40); drone(41, .05); }
  else if (m.amb === 'forest') bed('lowpass', 700, .03, .08, 250);
  else if (m.amb === 'cave') { drone(55, .04); drone(55.6, .03); bed('lowpass', 300, .025, .03, 100); }
  else if (m.amb === 'air') { bed('highpass', 3000, .012, .05, 800); bed('lowpass', 600, .03, .06, 200); }
  else if (m.amb === 'desert') bed('bandpass', 900, .06, .09, 500);
  else if (m.amb === 'town') bed('lowpass', 600, .025, .06, 200);
  else bed('lowpass', 600, .05, .07, 250);
  // detalhes que aparecem de vez em quando + música
  let nextDetail = a.currentTime + rnd(2, 5), nextChord = a.currentTime + 1.5, nextNote = a.currentTime + 4, ci = 0;
  const mus = a.createGain(); mus.gain.value = 1.6; mus.connect(g); const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(mus); const wet = a.createGain(); wet.gain.value = .55; lp.connect(wet).connect(verb);
  sceneNodes.push({ stop: () => mus.disconnect() } as unknown as AudioScheduledSourceNode);
  timer = window.setInterval(() => {
    if (!ac || ac.state !== 'running' || sceneGain !== g) return; const t = ac.currentTime;
    if (t > nextDetail) {
      nextDetail = t + rnd(3, 8);
      if (m.amb === 'forest' || m.amb === 'town') { const n = Math.floor(rnd(2, 5)); for (let i = 0; i < n; i++) { const tt = t + i * rnd(.08, .14), f = rnd(2600, 4200); osc(ac, 'sine', f, f * rnd(1.1, 1.4), tt, .07, env(ac, tt, .018, .005, .07, g, .3)); } }
      else if (m.amb === 'cave') { const tt = t, f = rnd(900, 1500); osc(ac, 'sine', f, f * .5, tt, .12, env(ac, tt, .05, .002, .12, g, .9)); }
      else if (m.amb === 'fire') for (let i = 0; i < 5; i++) { const tt = t + rnd(0, .6); noise(ac, tt, .02, env(ac, tt, .06, .001, .02, g), 'bandpass', rnd(1500, 4000), rnd(1500, 4000), 2); }
      else if (m.amb === 'cold' || m.amb === 'air') { const f = hz(m.root + 24 + m.scale[Math.floor(rnd(0, 7))]); osc(ac, 'sine', f, f, t, 1.2, env(ac, t, .015, .01, 1.2, g, .9)); }
    }
    if (t > nextChord - .1) { // acorde suave e longo
      const ch = m.prog[ci++ % m.prog.length], at = nextChord;
      for (const iv of ch) { const f = hz(m.root + iv), vg = ac.createGain(); vg.gain.setValueAtTime(.0001, at); vg.gain.linearRampToValueAtTime(.028, at + 2); vg.gain.linearRampToValueAtTime(.0001, at + 8); vg.connect(lp);
        for (const dt of [-6, 6]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = dt; o.connect(vg); o.start(at); o.stop(at + 8.1); } }
      nextChord = at + 7;
    }
    if (t > nextNote) { // melodia esparsa por cima
      nextNote = t + rnd(1.2, 3.2); if (Math.random() < .3) return;
      const deg = m.scale[Math.floor(rnd(0, 7))], f = hz(m.root + 12 + deg + (Math.random() < .3 ? 12 : 0)), vg = ac.createGain();
      vg.gain.setValueAtTime(.0001, t); vg.gain.exponentialRampToValueAtTime(.022, t + .02); vg.gain.exponentialRampToValueAtTime(.0001, t + 1.6); vg.connect(lp);
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(vg); o.start(t); o.stop(t + 1.7);
      const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const v2 = ac.createGain(); v2.gain.value = .25; o2.connect(v2).connect(vg); o2.start(t); o2.stop(t + .5);
    }
  }, 200);
}
