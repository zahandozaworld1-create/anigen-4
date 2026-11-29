// MUSASHI — Part 1: The Undefeated.  Frame renderer: renderFrame(t) is a pure function of time.
import * as THREE from 'three';
import { V, lerp, smooth, clamp01, hash, scene, camera, composer, bokeh, grade, bloom, load, prep, updateCameraFX, U, lampLights, fx } from './m1/engine.js';
import { makeRig, samplePend, simulatePend } from './m1/rig.js';
import { makeCrowd, setCrowd, hideCrowdFrom, makeBanners, setBanner, mistAt, shaftsAt } from './m1/fxsys.js';
import { SHOTS, X, groundY } from './m1/shots.js';

const Q = new URLSearchParams(location.search);
const A = '/assets/musashi/';
const PI = Math.PI;

async function setup() {
  const TL = await (await fetch(Q.get('tl') || '/parts/part-1/timeline.json')).json(); window.TL = TL;
  X.sets = {};
  for (const [k, f] of Object.entries({ village: 'set_village', road: 'set_road', field: 'set_field', kyoto: 'set_kyoto', pine: 'set_pine', hill: 'set_hill' })) {
    const g = prep(await load(A + f + '.glb')); g.name = k; scene.add(g); X.sets[k] = g;
  }
  X.rigs = {};
  const chars = { musashi: 'musashi', young: 'musashi_young', arima: 'arima', master: 'yoshioka_master', brother: 'yoshioka_brother', swA: 'swordsman_a', swB: 'swordsman_b' };
  const raw = {};
  for (const [k, f] of Object.entries(chars)) { raw[k] = prep(await load(A + f + '.glb'), { rim: true }); scene.add(raw[k]); X.rigs[k] = makeRig(raw[k]); }
  for (const k of ['swA', 'swB']) { const c = raw[k].clone(true); scene.add(c); X.rigs[k + '2'] = makeRig(c); }
  for (const r of Object.values(X.rigs)) r.root.rotation.order = 'YXZ';
  const propSrc = {}; for (const p of ['katana', 'wakizashi', 'bokken', 'staff', 'spear']) propSrc[p] = prep(await load(A + p + '.glb'), { rim: true });
  const mk = (p, n) => Array.from({ length: n }, () => { const c = propSrc[p].clone(true); scene.add(c); return c; });
  X.props = { katana: mk('katana', 7), waki: mk('wakizashi', 1), bokken: mk('bokken', 3), staff: mk('staff', 1), spear: mk('spear', 1) };
  X.allProps = Object.values(X.props).flat();
  X.crowds = {};
  for (const [k, f, n] of [['villA', 'statue_villager_a', 10], ['villB', 'statue_villager_b', 10], ['villC', 'statue_villager_c', 10], ['ashE', 'statue_ashigaru_east', 170],
                           ['ashW', 'statue_ashigaru_west', 170], ['swA', 'statue_swordsman_a', 18], ['swB', 'statue_swordsman_b', 18]]) {
    X.crowds[k] = makeCrowd(prep(await load(A + f + '.glb'), { rim: true }), n);
  }
  X.banners = { east: makeBanners(40, '#1d2846', '#ece4d2', 0), west: makeBanners(40, '#ece4d2', '#8e1d18', 1) };
  // paper lanterns for the night ambush (emissive, a few real point lights follow the nearest ones)
  const lanMat = fx(new THREE.MeshStandardMaterial({ color: '#ffc27a', emissive: '#ff9a3a', emissiveIntensity: 2.4, roughness: 0.8 }));
  X.lanterns = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.12, 4, 12), lanMat); scene.add(m); m.visible = false; return m; });
  { const gp = X.sets.pine.getObjectByName('GreatPine'); gp.position.set(-4.5, groundY(X.sets.pine, -4.5, -7.5) - 0.1, -7.5); const mk = X.sets.pine.getObjectByName('Marker'); if (mk) mk.position.set(-3.0, mk.position.y, -6.0); }
  defineHelpers();
  await document.fonts.ready;
  window.ready = true;
}

function defineHelpers() {
  // village onlookers in a ring around the duel; `react` 0..1 makes them recoil (gasp)
  X.villageCrowd = (u, react) => {
    const groups = [X.crowds.villA, X.crowds.villB, X.crowds.villC];
    for (let i = 0; i < 30; i++) {
      const g = groups[i % 3], k = Math.floor(i / 3);
      let a = (i / 30) * PI * 2 + hash(i) * 0.15; if (Math.cos(a) > 0.93) a += 0.5;           // keep the camera side (+z) open
      const R = 5.4 + hash(i + 4) * 1.6, x = Math.sin(a) * R, z = Math.cos(a) * R;
      const yaw = Math.atan2(-x, -z) + (hash(i + 2) - 0.5) * 0.5, sc = 0.92 + hash(i + 8) * 0.16;
      const rr = react * (0.5 + 0.5 * hash(i + 9)), bob = Math.abs(Math.sin(u * 3 + i)) * 0.015;
      setCrowd(g, k, V(x - Math.sin(yaw) * 0.25 * rr, bob, z - Math.cos(yaw) * 0.25 * rr), yaw + Math.sin(u * 0.8 + i) * 0.06, sc, -0.22 * rr);
    }
  };
  // Sekigahara: two armies charging; `wide` 1 = whole field, chaos = Musashi in the middle of the clash
  X.armies = (u, t, wide, chaos = false) => {
    const E = X.crowds.ashE, Wc = X.crowds.ashW, BE = X.banners.east, BW = X.banners.west, f = X.sets.field;
    let ne = 0, nw = 0, be = 0, bw = 0;
    for (let i = 0; i < 170; i++) {
      const row = Math.floor(i / 17), col = i % 17, jit = hash(i) - 0.5, ph = hash(i + 3) * 6.28;
      const spd = 4.2 + hash(i + 5) * 1.2;
      // east army runs +x, west runs -x; they meet around x=0
      const lane = -16 + col * 2.0 + jit * 1.2 + (chaos ? 0 : 0);
      let xe = -34 - row * 2.6 + jit * 1.5 + u * spd, xw = 34 + row * 2.6 - jit * 1.5 - u * spd;
      if (chaos) { xe = -14 - row * 2.2 + jit * 2 + u * spd * 0.8; xw = 16 + row * 2.2 - jit * 2 - u * spd * 0.8; }
      xe = Math.min(xe, -0.8 + jit * 3); xw = Math.max(xw, 0.8 + jit * 3);
      const ze = lane - 4, zw = lane + 0.7 * jit - 4;
      const bobE = Math.abs(Math.sin(t * 9 + ph)) * 0.12, bobW = Math.abs(Math.sin(t * 9 + ph + 1)) * 0.12;
      if (chaos && Math.abs(ze - 4) < 1.6 && Math.abs(xe - (-10 + (u - 1.8) * 3.6)) < 1.5) { /* keep Musashi's lane clear */ } else
        setCrowd(E, ne++, V(xe, groundY(f, xe, ze) + bobE, ze), PI / 2 + jit * 0.3, 1, -0.15);
      setCrowd(Wc, nw++, V(xw, groundY(f, xw, zw) + bobW, zw), -PI / 2 + jit * 0.3, 1, -0.15);
      if (row % 3 === 1 && col % 2 === 0 && be < 40) setBanner(BE, be++, V(xe - 0.4, groundY(f, xe, ze) + bobE, ze + 0.3), PI / 2, 1.15, -0.1);
      if (row % 3 === 1 && col % 2 === 1 && bw < 40) setBanner(BW, bw++, V(xw + 0.4, groundY(f, xw, zw) + bobW, zw + 0.3), -PI / 2, 1.15, -0.1);
    }
    hideCrowdFrom(E, ne); hideCrowdFrom(Wc, nw);
    for (let i = be; i < 40; i++) setBanner(BE, i, V(0, -60, 0), 0, 0.01); for (let i = bw; i < 40; i++) setBanner(BW, i, V(0, -60, 0), 0, 0.01);
  };
  X.battleSmoke = [
    { at: [-20, 0.5, -30], t0: -30, n: 26, r: 2.5, up: 1.4, s: 3.5, life: 1e9, loop: 9, k: 0.3 }, { at: [18, 0.5, -24], t0: -26, n: 26, r: 2.5, up: 1.4, s: 3.5, life: 1e9, loop: 9, k: 0.3 },
    { at: [2, 0.5, -42], t0: -40, n: 26, r: 3, up: 1.6, s: 4.5, life: 1e9, loop: 10, k: 0.3 }, { at: [-12, 0.3, 14], t0: -20, n: 22, r: 2, up: 1.0, s: 3, life: 1e9, loop: 8, k: 0.3 },
  ];
  X.runDust = (r, t) => { const out = []; for (let k = 0; k < 4; k++) { const t0 = Math.floor(t * 3) / 3 - k / 3; out.push({ at: [-10 + (t0 - (window.__shotT0 || 0)) * 3.6, 0.05, 4], t0, n: 6, r: 0.5, up: 0.2, s: 0.5, life: 1.2 }); } return out; };
  // Yoshioka students kneeling/standing in two lines along the courtyard
  X.students = () => {
    let a = 0, b = 0;
    for (let i = 0; i < 16; i++) {
      const side = i < 8 ? -1 : 1, k = i % 8, x = side * (4.2 + (k % 2) * 1.1), z = -6 + Math.floor(k / 2) * 2.4;
      const g = i % 2 ? X.crowds.swB : X.crowds.swA; setCrowd(g, i % 2 ? b++ : a++, V(x, 0, z), side < 0 ? PI / 2 : -PI / 2, 0.98 + hash(i) * 0.06);
    }
    hideCrowdFrom(X.crowds.swA, a); hideCrowdFrom(X.crowds.swB, b);
  };
  // the ring of Yoshioka swordsmen closing in under the pine (+ lanterns on poles behind them)
  X.ring = (R, t, u, fallen = false) => {
    let a = 0, b = 0; const c = V(0.4, 0, 0.6);
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * PI * 2 + 0.05, rr = R + (i % 2) * 1.3 + hash(i) * 0.4;
      const x = c.x + Math.sin(ang) * rr, z = c.z + Math.cos(ang) * rr, y = groundY(X.sets.pine, x, z);
      const g = i % 2 ? X.crowds.swB : X.crowds.swA; const sway = Math.sin(t * 2 + i) * 0.03;
      const knocked = fallen && i % 5 === 0;
      setCrowd(g, i % 2 ? b++ : a++, V(x, y + Math.abs(Math.sin(t * 5 + i)) * 0.01, z), ang + PI + sway, 0.98 + hash(i + 1) * 0.06, knocked ? -1.3 : 0);
    }
    hideCrowdFrom(X.crowds.swA, a); hideCrowdFrom(X.crowds.swB, b);
    X.lanterns.forEach((l, i) => { const ang = (i / 8) * PI * 2 + 0.3, rr = R + 2.2; l.visible = true;
      l.position.set(c.x + Math.sin(ang) * rr, groundY(X.sets.pine, c.x + Math.sin(ang) * rr, c.z + Math.cos(ang) * rr) + 1.9 + Math.sin(t * 2 + i) * 0.04, c.z + Math.cos(ang) * rr); });
    // three real lights on the lanterns nearest the camera
    const near = X.lanterns.slice().sort((p, q) => p.position.distanceTo(camera.position) - q.position.distanceTo(camera.position));
    lampLights.forEach((L, i) => { L.position.copy(near[i].position); L.intensity = 7 * (0.9 + 0.1 * Math.sin(t * 9 + i)); L.distance = 14; });
  };
  X.moonFX = (t) => {
    shaftsAt(t, { list: [[-2, 6, -1, 1.6, 14], [2.5, 6, 1.5, 1.2, 13], [0.5, 6, -4, 1.0, 12], [-4, 6, 3, 1.3, 13]], color: '#9fb8ff', opacity: 0.07, dir: V(0.35, -1, 0.4) });
    mistAt(t, { center: V(0, 0, 0), radius: 16, y: 0.1, height: 2, w: 14, opacity: 0.32, color: '#5d6a8a', n: 14 });
  };
  X.hillMist = (t) => mistAt(t, { center: V(0, 0, -30), radius: 60, y: 2.5, height: 3, w: 60, opacity: 0.6, color: '#ffd2b0', n: 18, drift: 0.6 });
}

// ---------------------------------------------------------------- overlays
const $ = (id) => document.getElementById(id);
const el = { cap: $('cap'), title: $('title'), chip: $('chip'), legend: $('legend'), counter: $('counter'), ghost: $('ghost'), name: $('name'), end: $('endtxt'), black: $('black'), next: $('next'), p2: $('part2') };
const popScale = (a) => (a < 1 ? lerp(0.7, 1.08, a) : lerp(1.08, 1.0, Math.min(1, (a - 1) / 0.6)));
const showEl = (e, on) => { e.style.display = on ? 'block' : 'none'; };
function overlays(t) {
  const TL = window.TL, card = (k) => TL.cards.filter((c) => c.kind === k).find((c) => t >= c.t0 && t < c.t1);
  const endC = card('end'), w = TL.captions.find((c) => t >= c.t0 && t < c.t1);
  if (w && !endC) { showEl(el.cap, 1); el.cap.textContent = w.text; el.cap.className = 'o' + (w.hl ? ' hl' : '');
    el.cap.style.transform = `scale(${popScale((t - w.t0) / 0.12) * (w.hl ? 1.06 : 1)}) rotate(${w.tilt}deg)`; } else showEl(el.cap, 0);
  const ti = card('title');
  if (ti) { const a = t - ti.t0 - 0.55; const s = a < 0 ? 3 : a < 0.2 ? lerp(2.6, 0.92, a / 0.2) : lerp(0.92, 1.0, Math.min(1, (a - 0.2) / 0.2));
    const sh = a < 0 ? 0 : Math.max(0, 1 - a / 0.6) * 16, out = smooth(ti.t1 - 0.3, ti.t1, t);
    showEl(el.title, a >= 0); el.title.style.opacity = 1 - out; el.title.style.transform = `translate(${Math.sin(a * 70) * sh}px, ${Math.cos(a * 53) * sh - out * 60}px) scale(${s})`; } else showEl(el.title, 0);
  const ch = card('chip');
  if (ch) { const a = smooth(ch.t0, ch.t0 + 0.25, t) * (1 - smooth(ch.t1 - 0.2, ch.t1, t)); showEl(el.chip, 1); el.chip.firstChild.textContent = ch.text; el.chip.style.opacity = a; el.chip.style.transform = `translateY(${(1 - a) * -40}px)`; } else showEl(el.chip, 0);
  const lg = card('legend');
  if (lg) { const a = smooth(lg.t0, lg.t0 + 0.25, t) * (1 - smooth(lg.t1 - 0.2, lg.t1, t)); showEl(el.legend, 1); el.legend.style.opacity = a; el.legend.style.top = card('chip') ? '14.2%' : '8.8%'; } else showEl(el.legend, 0);
  const co = card('counter');
  if (co) { const k = clamp01((t - co.t0) / (co.t1 - co.t0 - 0.3)); const n = Math.round(lerp(co.from, co.to, k * k * 0.4 + k * 0.6)); const a = smooth(co.t0, co.t0 + 0.2, t) * (1 - smooth(co.t1 - 0.2, co.t1, t));
    showEl(el.counter, 1); el.counter.style.opacity = a; el.counter.lastChild.textContent = n;
    const tick = (k * (co.to - co.from)) % 1; el.counter.lastChild.style.transform = `scale(${1 + 0.18 * Math.max(0, 1 - tick * 5)})`; el.counter.lastChild.style.display = 'block'; el.counter.lastChild.style.transformOrigin = '100% 50%'; } else showEl(el.counter, 0);
  const gh = card('ghost');
  if (gh) { const a = smooth(gh.t0, gh.t0 + 0.6, t) * (1 - smooth(gh.t1 - 0.3, gh.t1, t)); showEl(el.ghost, 1); el.ghost.style.opacity = a;
    el.ghost.innerHTML = t < gh.split ? '60+ DUELS' : '60+ DUELS<br><span class="y">UNDEFEATED.</span>'; el.ghost.style.transform = `scale(${lerp(1.08, 1.0, smooth(gh.t0, gh.t0 + 1.2, t))})`;
    el.ghost.style.letterSpacing = `${lerp(18, 10, smooth(gh.t0, gh.t0 + 1.2, t))}px`; } else showEl(el.ghost, 0);
  const nm = card('name');
  if (nm) { const a = t - nm.t0; showEl(el.name, 1); el.name.style.opacity = smooth(0, 0.35, a) * (1 - smooth(nm.t1 - 0.3, nm.t1, t)); el.name.style.transform = `scale(${a < 0.18 ? lerp(1.6, 0.96, a / 0.18) : lerp(0.96, 1, Math.min(1, (a - 0.18) / 0.3))})`; } else showEl(el.name, 0);
  if (endC) { const a = smooth(endC.t0, endC.t0 + 0.5, t); showEl(el.end, 1); el.end.textContent = endC.text; el.end.style.opacity = a; el.end.style.transform = `translateY(${(1 - a) * 30}px)`; } else showEl(el.end, 0);
  showEl(el.black, !!card('black'));
  const p2 = card('part2');
  if (p2) { const a = (t - p2.t0) / 0.14; showEl(el.p2, 1); el.p2.style.transform = `scale(${popScale(a)})`; } else showEl(el.p2, 0);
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
  // secondary motion: re-pose at look-back samples and integrate the pendulums
  const rigs = (S.rigs || []).map((k) => X.rigs[k]);
  if (rigs.length) {
    const hist = rigs.map(() => []);
    for (let k = LOOKBACK; k >= 1; k--) {
      const ts = t - k * DT, us = Math.max(0, ts - sh.t0); S.update(us, sh.t0 + us, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); });
    }
    S.update(u, t, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); simulatePend(r, hist[i], DT, (S.wind || V(0, 0, 0)).clone().multiplyScalar(1 + 0.5 * Math.sin(t * 1.7 + i))); });
  } else S.update(u, t, D, sh);
  const c = S.cam(u, D, sh);
  const punch = 1 + 0.06 * (1 - smooth(0, 0.3, u));            // zoom punch on every cut
  camera.fov = c.fov * (sh.name === 'title' || sh.name === 'black' ? 1 : punch); camera.position.copy(c.pos);
  if (c.shake) camera.position.add(V(Math.sin(t * 37) * c.shake * 20, Math.sin(t * 53) * c.shake * 14, 0));
  camera.up.set(0, 1, 0); if (c.roll) camera.up.set(Math.sin(c.roll), 0, Math.cos(c.roll)).normalize();
  camera.lookAt(c.look); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  S.fx(u, t, D, sh);
  if (sh.name !== 'title') grade.uniforms.flash.value = Math.max(grade.uniforms.flash.value, 0.28 * (1 - smooth(0, 0.1, u)));
  else grade.uniforms.flash.value = Math.max(grade.uniforms.flash.value, 0.85 * Math.exp(-(((u - sh.ev.flash) / 0.05) ** 2)), 0.6 * Math.exp(-(((u - sh.ev.slam) / 0.06) ** 2)));
  bokeh.uniforms.focus.value = c.focus; bokeh.uniforms.aperture.value = c.ap;
  grade.uniforms.seed.value = (frameIndex * 7.13) % 100;
  grade.uniforms.fade.value = sh.name === 'black' ? 1 : 0;
  updateCameraFX(1, 1);
  composer.render();
  overlays(t);
  return sh.name;
};
setup().catch((e) => { console.error('setup failed', e.stack || e); window.setupError = String(e.stack || e); });
