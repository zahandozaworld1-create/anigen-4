// MONKEY KING — Part 2: Under the Mountain.  Frame renderer: renderFrame(t) is a pure function of time.
// Engine, rig and FX systems come from the MUSASHI upgrades (reference/musashi/web/m1); shots live in film_part2_shots.js.
import * as THREE from 'three';
import { V, lerp, smooth, clamp01, scene, camera, composer, bokeh, grade, load, prep, updateCameraFX, U, fx } from '../reference/musashi/web/m1/engine.js';
import { makeRig, samplePend, simulatePend } from '../reference/musashi/web/m1/rig.js';
import { SHOTS, X } from './film_part2_shots.js';

const Q = new URLSearchParams(location.search);
const A = '/assets/monkey2/';

const texLoader = new THREE.TextureLoader();
const tex = (f, flip = false) => new Promise((res) => texLoader.load(A + f, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = flip; t.anisotropy = 4; res(t); }));

function addPend(r, name, o) {
  const n = r.root.getObjectByName(name); if (!n) return null;
  const p = Object.assign({ o: n, len: 0.12, k: 14, c: 4, g: 4, inert: 1.0, max: 1.6, kind: 'hair' }, o); p.q0 = n.quaternion.clone(); r.pend.push(p); return p;
}

async function setup() {
  const TL = await (await fetch(Q.get('tl') || '/parts/part-2/timeline.json')).json(); window.TL = TL;
  X.sets = {};
  for (const k of ['heaven', 'mountain', 'road', 'desert', 'river', 'temple']) {
    const g = prep(await load(A + 'set_' + k + '.glb')); g.name = k; scene.add(g); X.sets[k] = g;
  }
  // clouds and season covers: no shadow casting from the cloud floor (soft look), covers fade in/out
  X.sets.heaven.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.material.roughness = 1; o.material.emissive = new THREE.Color('#ffd9a0'); o.material.emissiveIntensity = 0.12; } });
  for (const nm of ['SnowCover', 'MossCover']) {
    const o = X.sets.mountain.getObjectByName(nm); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); fx(m.material); m.material.transparent = true; m.material.opacity = 0; m.castShadow = false; m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; } });
    X[nm] = o;
  }
  X.seasonTree = X.sets.mountain.getObjectByName('SeasonTree');
  X.seasonTree.traverse((o) => { if (o.isMesh && /blossom/.test(o.material.name)) { o.material = o.material.clone(); fx(o.material); X.blossomMat = o.material; } });
  X.rigs = {};
  for (const k of ['wukong', 'monk', 'pig', 'river', 'demon']) {
    const g = prep(await load(A + k + '.glb'), { rim: true }); scene.add(g); const r = makeRig(g); r.root.rotation.order = 'YXZ'; X.rigs[k] = r;
  }
  { // Wukong: tail chain + second scarf tail as pendulums, decal swaps for expressions, hidden circlet
    const r = X.rigs.wukong;
    for (let i = 0; i < 7; i++) addPend(r, 'Tail' + i, { len: 0.12, k: 22 - i * 2, c: 4.5, g: 1.2, inert: 0.9, max: 1.1, kind: 'tail' });
    r.eyes = r.root.getObjectByName('EyesDecal'); r.mouth = r.root.getObjectByName('MouthDecal');
    r.circlet = []; r.root.traverse((o) => { if (/^Circlet/.test(o.name)) r.circlet.push(o); });
    r.eyeTex = {}; r.mouthTex = {};
    for (const v of ['grin', 'wide', 'calm', 'fierce', 'sly', 'open']) r.eyeTex[v] = await tex(`wk_eyes_${v}.png`);
    for (const v of ['grin', 'smile', 'o', 'strain', 'flat']) r.mouthTex[v] = await tex(`wk_mouth_${v}.png`);
    r.face = (e, m) => { r.eyes.material.map = r.eyeTex[e]; r.mouth.material.map = r.mouthTex[m]; };
    for (const o of [r.eyes, r.mouth]) o.material.map.colorSpace = THREE.SRGBColorSpace;
  }
  // horse: FK rig + mane/tail pendulums (compatible with samplePend/simulatePend)
  {
    const g = prep(await load(A + 'horse.glb'), { rim: true }); scene.add(g); g.rotation.order = 'YXZ';
    const h = { root: g, pend: [], body: g.getObjectByName('Body'), neck: g.getObjectByName('HNeck'), head: g.getObjectByName('HHead'), legs: {} };
    for (const l of ['FL', 'FR', 'BL', 'BR']) h.legs[l] = [0, 1, 2].map((k) => g.getObjectByName(`Leg${l}${k}`));
    h.rest = new Map(); g.traverse((o) => h.rest.set(o, o.quaternion.clone())); h.body0 = h.body.position.clone();
    for (let i = 0; i < 5; i++) addPend(h, 'Mane' + i, { len: 0.15, k: 18, c: 4, g: 5, inert: 1, max: 1.0 });
    addPend(h, 'HTail0', { len: 0.3, k: 10, c: 3, g: 6, inert: 1, max: 1.2 }); addPend(h, 'HTail1', { len: 0.35, k: 8, c: 3, g: 6, inert: 1, max: 1.2 });
    X.horse = h;
  }
  X.hand = prep(await load(A + 'big_hand.glb'), { rim: false }); scene.add(X.hand);
  X.handJ = {}; X.hand.traverse((o) => { if (/^(Finger|Thumb)/.test(o.name)) X.handJ[o.name] = o; });
  X.handRest = new Map(); for (const o of Object.values(X.handJ)) X.handRest.set(o, o.quaternion.clone());
  X.buddha = prep(await load(A + 'buddha.glb'), { rim: false }); scene.add(X.buddha);
  for (const root of [X.hand, X.buddha]) root.traverse((o) => { if (o.isMesh && /halo|mark|lotus/.test(o.material.name)) { o.material.emissiveIntensity = /halo/.test(o.material.name) ? 0.5 : 1.4; o.castShadow = false; } });
  X.bunny = prep(await load(A + 'bunny.glb'), { rim: true }); scene.add(X.bunny);
  const birdSrc = prep(await load(A + 'bird.glb'), { rim: true });
  X.birds = [0, 1, 2].map(() => { const b = birdSrc.clone(true); scene.add(b); return b; });
  X.props = {};
  for (const p of ['staff', 'cloud', 'rake', 'spade', 'monkstaff']) { X.props[p] = prep(await load(A + p + '.glb'), { rim: true }); scene.add(X.props[p]); }
  X.props.cloud.traverse((o) => { if (o.isMesh) { o.material.emissive = new THREE.Color('#ffe8c0'); o.material.emissiveIntensity = 0.35; o.castShadow = false; } });
  X.props.cloud2 = X.props.cloud.clone(true); scene.add(X.props.cloud2);
  { // calligraphy brush (procedural)
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 10), fx(new THREE.MeshStandardMaterial({ color: '#6a4a2a', roughness: 0.6 })));
    handle.position.y = 0.06; const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.08, 10), fx(new THREE.MeshStandardMaterial({ color: '#151010', roughness: 0.8 })));
    tip.rotation.x = Math.PI; tip.position.y = -0.13; g.add(handle, tip); scene.add(g); X.props.brush = g;
  }
  // ink characters for "齊天大聖到此一遊" (Great Sage Equal to Heaven was here) + the talisman
  X.ink = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fx(new THREE.MeshStandardMaterial({ map: await tex(`ink_${i}.png`, true), transparent: true, alphaTest: 0.3, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
    m.renderOrder = 2; m.castShadow = false; scene.add(m); X.ink.push(m);
  }
  X.talisman = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.0), fx(new THREE.MeshStandardMaterial({ map: await tex('talisman.png', true), emissive: '#ffcf60', emissiveIntensity: 0.6, roughness: 0.7, side: THREE.DoubleSide })));
  scene.add(X.talisman);
  X.allRigs = [...Object.values(X.rigs), X.horse];
  await document.fonts.ready;
  window.ready = true;
}

// ---------------------------------------------------------------- overlays
const $ = (id) => document.getElementById(id);
const el = { cap: $('cap'), title: $('title'), chip: $('chip'), legend: $('legend'), counter: $('counter'), name: $('name'), end: $('endtxt'), black: $('black'), next: $('next') };
const popScale = (a) => (a < 1 ? lerp(0.7, 1.08, a) : lerp(1.08, 1.0, Math.min(1, (a - 1) / 0.6)));
const showEl = (e, on) => { e.style.display = on ? 'block' : 'none'; };
function keyed(keys, t) { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const k = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]); return lerp(keys[i - 1][1], keys[i][1], k * k * (3 - 2 * k)); } return keys[keys.length - 1][1]; }
function overlays(t) {
  const TL = window.TL, card = (k) => TL.cards.filter((c) => c.kind === k).find((c) => t >= c.t0 && t < c.t1);
  const endC = card('end'), w = TL.captions.find((c) => t >= c.t0 && t < c.t1);
  if (w && !endC) { showEl(el.cap, 1); el.cap.textContent = w.text; el.cap.className = 'o' + (w.hl ? ' hl' : '');
    el.cap.style.transform = `scale(${popScale((t - w.t0) / 0.12) * (w.hl ? 1.06 : 1)}) rotate(${w.tilt}deg)`; } else showEl(el.cap, 0);
  const ti = card('title');
  if (ti) { const a = t - ti.t0 - 0.5; const s = a < 0 ? 3 : a < 0.2 ? lerp(2.6, 0.92, a / 0.2) : lerp(0.92, 1.0, Math.min(1, (a - 0.2) / 0.2));
    const sh = a < 0 ? 0 : Math.max(0, 1 - a / 0.6) * 16, out = smooth(ti.t1 - 0.3, ti.t1, t);
    showEl(el.title, a >= 0); el.title.style.opacity = 1 - out; el.title.style.transform = `translate(${Math.sin(a * 70) * sh}px, ${Math.cos(a * 53) * sh - out * 60}px) scale(${s})`; } else showEl(el.title, 0);
  const ch = card('chip');
  if (ch) { const a = smooth(ch.t0, ch.t0 + 0.25, t) * (1 - smooth(ch.t1 - 0.2, ch.t1, t)); showEl(el.chip, 1); el.chip.firstChild.textContent = ch.text; el.chip.style.opacity = a; el.chip.style.transform = `translateY(${(1 - a) * -40}px)`; } else showEl(el.chip, 0);
  const lg = card('legend');
  if (lg) { const a = smooth(lg.t0, lg.t0 + 0.25, t) * (1 - smooth(lg.t1 - 0.2, lg.t1, t)); showEl(el.legend, 1); el.legend.firstChild.textContent = lg.text; el.legend.style.opacity = a; el.legend.style.top = card('chip') ? '14.2%' : '8.8%'; } else showEl(el.legend, 0);
  const co = card('counter');
  if (co) { const v = keyed(co.keys, t), n = Math.round(v); const a = smooth(co.t0, co.t0 + 0.2, t) * (1 - smooth(co.t1 - 0.2, co.t1, t));
    showEl(el.counter, 1); el.counter.style.opacity = a; el.counter.firstChild.textContent = co.label; el.counter.lastChild.textContent = n;
    const tick = v % 1; el.counter.lastChild.style.transform = `scale(${1 + 0.16 * Math.max(0, 1 - tick * 4) * (n > 0 ? 1 : 0)})`; el.counter.lastChild.style.display = 'block'; el.counter.lastChild.style.transformOrigin = '100% 50%'; } else showEl(el.counter, 0);
  const nm = card('name');
  if (nm) { const a = t - nm.t0; showEl(el.name, 1); el.name.firstChild.textContent = nm.a; el.name.lastChild.textContent = nm.b;
    el.name.style.opacity = smooth(0, 0.35, a) * (1 - smooth(nm.t1 - 0.3, nm.t1, t)); el.name.style.transform = `scale(${a < 0.18 ? lerp(1.5, 0.96, a / 0.18) : lerp(0.96, 1, Math.min(1, (a - 0.18) / 0.3))})`; } else showEl(el.name, 0);
  if (endC) { const a = smooth(endC.t0, endC.t0 + 0.6, t) * (1 - smooth(endC.t1 - 0.25, endC.t1, t)); showEl(el.end, 1); el.end.textContent = endC.text; el.end.style.opacity = a; el.end.style.transform = `translateY(${(1 - a) * 30}px)`; } else showEl(el.end, 0);
  showEl(el.black, !!card('black'));
  const nx = card('next');
  if (nx) { const a = (t - nx.t0) / 0.14; showEl(el.next, 1); el.next.innerHTML = nx.html; el.next.style.transform = `scale(${popScale(a)})`; } else showEl(el.next, 0);
}

// ---------------------------------------------------------------- frame render
let currentShot = null;
const LOOKBACK = 14, DT = 1 / 30;
window.renderFrame = (t, frameIndex = 0) => {
  const TL = window.TL;
  const sh = TL.shots.find((s) => t >= s.t0 && t < s.t1) || TL.shots[TL.shots.length - 1];
  const S = SHOTS[sh.name], D = sh.t1 - sh.t0, u = Math.max(0, t - sh.t0);
  if (currentShot !== sh.name) { S.stage(); currentShot = sh.name; }
  window.__shotT0 = sh.t0; U.time.value = t;
  grade.uniforms.flash.value = 0; grade.uniforms.flashCol.value.set('#ffffff');
  const rigs = (S.rigs || []).map((k) => (k === 'horse' ? X.horse : X.rigs[k]));
  if (rigs.length) {   // secondary motion: re-pose at look-back samples and integrate the pendulums
    const hist = rigs.map(() => []);
    for (let k = LOOKBACK; k >= 1; k--) {
      const ts = t - k * DT, us = Math.max(0, ts - sh.t0); S.update(us, sh.t0 + us, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); });
    }
    S.update(u, t, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); simulatePend(r, hist[i], DT, (S.wind || V(0, 0, 0)).clone().multiplyScalar(1 + 0.5 * Math.sin(t * 1.7 + i))); });
  } else S.update(u, t, D, sh);
  const c = S.cam(u, D, sh);
  const punch = 1 + 0.06 * (1 - smooth(0, 0.3, u));
  camera.fov = c.fov * (S.noPunch ? 1 : punch); camera.position.copy(c.pos);
  if (c.shake) camera.position.add(V(Math.sin(t * 37) * c.shake, Math.sin(t * 53) * c.shake * 0.7, Math.sin(t * 29) * c.shake * 0.4));
  camera.up.set(0, 1, 0);
  camera.lookAt(c.look);
  if (c.roll) camera.rotateZ(c.roll);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  S.fx(u, t, D, sh);
  if (!S.noFlash) grade.uniforms.flash.value = Math.max(grade.uniforms.flash.value, 0.26 * (1 - smooth(0, 0.1, u)));
  bokeh.uniforms.focus.value = c.focus; bokeh.uniforms.aperture.value = c.ap;
  grade.uniforms.seed.value = (frameIndex * 7.13) % 100;
  grade.uniforms.fade.value = sh.name === 'black' ? 1 : (S.fade ? S.fade(u, D) : 0);
  updateCameraFX(S.raysK ?? 1, S.flareK ?? 1);
  composer.render();
  overlays(t);
  return sh.name;
};
setup().catch((e) => { console.error('setup failed', e.stack || e); window.setupError = String(e.stack || e); });
