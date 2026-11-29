// MUSASHI Part 1 — shot staging, choreography and cameras.
import * as THREE from 'three';
import { V, lerp, lerpV, smooth, clamp01, hash, scene, camera, applyLook, LOOKS, sun, rimLight, fireLight, lampLights, grade, bloom, U } from './engine.js';
import { P, REST, pose, track, mixPose, addPose, walkPose, breathe, ease, place, placeProp, gripWorld, toWorld, dirWorld } from './rig.js';
import { petalsAt, petals, rainAt, rain, dust, smoke, puffsAt, mistAt, mist, shaftsAt, shafts, embersAt, embers, flameAt, flame, setBanner, setCrowd, hideCrowdFrom } from './fxsys.js';

export const X = {};        // filled by film_part1.js: sets, rigs, props, crowds, banners
const PI = Math.PI;

// ------------------------------------------------------------------ helpers
const _ray = new THREE.Raycaster(), _gy = new Map();
export function groundY(set, x, z) {
  const k = `${set.name}|${Math.round(x * 2)}|${Math.round(z * 2)}`;
  if (_gy.has(k)) return _gy.get(k);
  const g = set.getObjectByName('Ground') || set; g.updateMatrixWorld(true);
  _ray.set(V(Math.round(x * 2) / 2, 400, Math.round(z * 2) / 2), V(0, -1, 0));
  const hit = _ray.intersectObject(g, true)[0]; const y = hit ? hit.point.y : 0; _gy.set(k, y); return y;
}
function slowmo(u, at, k = 0.3, w = 0.35) {    // animation time with a smooth slow-motion dip around `at`
  const n = 48; let a = 0; const du = u / n;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * du; a += du * (1 - (1 - k) * Math.exp(-(((x - at) / w) ** 2))); }
  return a;
}
function hideAll() {
  for (const s of Object.values(X.sets)) s.visible = false;
  for (const r of Object.values(X.rigs)) r.root.visible = false;
  for (const p of X.allProps) p.visible = false;
  for (const c of Object.values(X.crowds)) c.visible = false;
  for (const b of Object.values(X.banners)) b.visible = false;
  for (const o of [petals, rain, dust, smoke, mist, shafts, embers, flame]) o.visible = false;
  for (const r of Object.values(X.rigs)) { if (r.hilt.K) r.hilt.K.visible = true; if (r.hilt.W) r.hilt.W.visible = true; r.root.rotation.set(0, 0, 0); }
  X.lanterns.forEach((l) => (l.visible = false));
  bloom.strength = 0.35; grade.uniforms.vig.value = 0.38;
}
function show(...o) { for (const x of o) (x.root || x).visible = true; }
function hold(r, prop, p, side = 'R', off = 0.04, dirKey = 'sw') {
  const d = dirWorld(r, p[dirKey] || [0, -1, 0.2]);
  placeProp(prop, gripWorld(r, side).addScaledVector(d, off * r.root.scale.x), d, dirWorld(r, [0, 0, 1]).add(V(0, 0.001, 0)), r.root.scale.x);
}
REST.sw = [0, -0.9, 0.3]; REST.sw2 = [0, -0.9, 0.3];
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// ------------------------------------------------------------------ pose library (character-local; faces +Z; left = +X)
const GUARD = P({ hips: [0, -0.07, 0], hr: [0.05, -0.15, 0], ch: [0.04, 0.12, 0], fL: [0.13, 0.09, 0.2], fR: [-0.15, 0.09, -0.24], tR: 0.0,
  hR: [-0.03, 1.08, 0.33], hL: [0.04, 1.0, 0.25], eL: [0.7, -0.7, -0.2], eR: [-0.7, -0.7, -0.2], sw: [0, 0.55, 1] });
const JODAN = P({ hips: [0, -0.04, 0], hr: [-0.05, -0.1, 0], ch: [-0.12, 0.08, 0], nk: [0.08, 0, 0], fL: [0.13, 0.09, 0.22], fR: [-0.15, 0.09, -0.26],
  hR: [-0.03, 1.86, 0.12], hL: [0.04, 1.78, 0.06], eL: [0.9, 0.3, -0.2], eR: [-0.9, 0.3, -0.2], sw: [0, 0.55, -0.85] });
const CUT = P({ hips: [0, -0.18, 0.12], hr: [0.25, -0.1, 0], ch: [0.25, 0.1, 0], nk: [-0.3, 0, 0], fL: [0.14, 0.09, 0.55], fR: [-0.14, 0.09, -0.45], tR: -0.4,
  hR: [-0.03, 0.98, 0.55], hL: [0.04, 0.92, 0.46], eL: [0.7, -0.8, 0], eR: [-0.7, -0.8, 0], sw: [0, -0.3, 1] });
const STAFF_GUARD = P({ hips: [0, -0.1, 0], hr: [0.05, -0.5, 0], ch: [0.05, 0.25, 0], nk: [0, 0.3, 0], fL: [0.17, 0.09, 0.22], fR: [-0.18, 0.09, -0.24],
  hR: [-0.18, 0.98, 0.18], hL: [0.14, 1.12, 0.3], eL: [0.8, -0.6, -0.3], eR: [-0.8, -0.6, -0.3], sw: [0.55, 0.45, 0.7] });
const STAFF_WIND = P({ hips: [0, -0.16, -0.05], hr: [0.08, 0.9, 0], ch: [0.1, 0.5, 0], nk: [0, -0.9, 0], fL: [0.2, 0.09, 0.25], fR: [-0.2, 0.09, -0.28],
  hR: [-0.3, 1.25, -0.25], hL: [-0.1, 1.3, -0.05], eL: [0.6, -0.4, -0.6], eR: [-0.6, -0.4, -0.6], sw: [-0.8, 0.45, -0.5] });
const STAFF_SWING = P({ hips: [0, -0.2, 0.1], hr: [0.12, -0.9, 0], ch: [0.15, -0.5, 0], nk: [-0.1, 0.9, 0], fL: [0.22, 0.09, 0.42], fR: [-0.2, 0.09, -0.32], tR: -0.3,
  hR: [0.32, 1.0, 0.35], hL: [0.18, 1.0, 0.45], eL: [0.6, -0.8, 0.2], eR: [-0.3, -0.8, 0.3], sw: [0.95, 0.05, 0.4] });
const ARMS_CROSS = P({ hL: [-0.06, 1.18, 0.2], hR: [0.06, 1.2, 0.18], eL: [1, -0.4, 0], eR: [-1, -0.4, 0] });
const SIT = P({ hips: [0, -0.72, -0.05], hr: [-0.25, 0, 0], ch: [-0.05, 0, 0], nk: [0.45, 0.2, 0.2], fL: [0.2, 0.09, 0.55], fR: [-0.18, 0.09, 0.5], kL: [0.4, 1, 0.6], kR: [-0.4, 1, 0.6],
  hL: [0.22, 0.45, 0.42], hR: [-0.2, 0.44, 0.4], eL: [0.8, -0.2, -0.4], eR: [-0.8, -0.2, -0.4], sw: [0.95, 0.05, 0.1] });
const NITEN = P({ hips: [0, -0.12, 0], hr: [0.05, 0, 0], ch: [0.06, 0, 0], fL: [0.18, 0.09, 0.18], fR: [-0.18, 0.09, -0.2],
  hR: [-0.22, 1.22, 0.36], hL: [0.24, 1.05, 0.3], eR: [-0.9, -0.4, -0.2], eL: [0.9, -0.4, -0.2], sw: [-0.25, 0.75, 0.8], sw2: [0.35, 0.35, 0.95] });
const SHOULDER_SWORD = P({ ch: [-0.04, 0, 0], hR: [-0.2, 1.36, 0.14], eR: [-0.8, -0.5, -0.3], hL: [0.24, 0.93, 0.06], sw: [0.15, 0.55, -0.82] });
const fallBack = (r, base, a, dist = 1.2, side = 0) => {     // knocked off the feet: tip around the heels, slide back, bounce
  const k = clamp01(a / 0.55), e = ease.in(k), land = smooth(0.45, 0.6, a);
  r.root.rotation.x = -1.48 * e; r.root.rotation.z = side * 0.3 * e;
  const ry = r.root.rotation.y, back = V(-Math.sin(ry), 0, -Math.cos(ry));
  r.root.position.copy(base).addScaledVector(back, dist * ease.out(clamp01(a / 0.7))); r.root.position.y = base.y + 0.18 * e + 0.06 * Math.sin(clamp01((a - 0.55) / 0.3) * PI) * land;
  return P({ hL: [0.5, 1.5 - 0.4 * e, 0.2], hR: [-0.5, 1.5 - 0.4 * e, 0.25], eL: [1, 0, -0.3], eR: [-1, 0, -0.3], fL: [0.15, 0.25 + 0.3 * (1 - land), 0.35], fR: [-0.14, 0.15, 0.2], nk: [0.5 * e, 0, 0] });
};

// ------------------------------------------------------------------ shots
const ROAD_X = (z) => -3 * Math.sin(0.06 * z);
export const SHOTS = {
  // ---------------------------------------------------------------- 0 title: blade drawn at sunset, petals, slam
  title: {
    stage() { hideAll(); show(X.sets.hill, X.rigs.musashi); applyLook(LOOKS.dusk, V(0, 8, 2), 10, { sun: [0.25, 0.1, -1.0] }); },
    update(u) {
      const r = X.rigs.musashi; place(r, 0, 7.95, 2.0, PI - 0.4);
      const a = smooth(0.0, 0.5, u);
      const p = mixPose(P({ hR: [0.05, 1.08, 0.24], hL: [0.17, 1.0, 0.12], ch: [0.1, 0.25, 0], hd: [0.1, -0.2, 0], fL: [0.14, 0.09, 0.15], fR: [-0.14, 0.09, -0.15], sw: [-0.85, 0.1, 0.5] }),
        P({ hR: [-0.45, 1.25, 0.32], hL: [0.18, 1.0, 0.12], ch: [0.05, -0.1, 0], hd: [0.05, 0.1, 0], fL: [0.14, 0.09, 0.15], fR: [-0.14, 0.09, -0.15], sw: [-0.75, 0.45, 0.48] }), ease.snap(a));
      pose(r, p); r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06);
    },
    fx(u, t) { petalsAt(t, { amount: 1, swirl: 1.2, wind: V(3, 0.4, 1), center: camera.position.clone().add(V(0, 0, -3)), box: [8, 6, 8], size: 1.2 }); },
    cam(u) { const k = ease.io(clamp01(u / 2.4)); const r = X.rigs.musashi;
      return { pos: toWorld(r, [lerp(-0.5, 0.7, k), lerp(0.75, 0.95, k), lerp(1.6, 2.5, k)]), look: toWorld(r, [lerp(-0.25, 0, k), lerp(1.2, 1.45, k), 0.2]), fov: 34, focus: lerp(1.7, 2.6, k), ap: 0.0025 }; },
    rigs: ['musashi'], wind: V(1.5, 0, 0.5),
  },
  // ---------------------------------------------------------------- 1 Japan 1584: castle above the valley at dawn
  vista: {
    stage() { hideAll(); show(X.sets.village); applyLook(LOOKS.dawn, V(-20, 0, -40), 80); },
    update() {},
    fx(u, t) { mistAt(t, { center: V(-20, 0, -40), radius: 60, y: 3, height: 6, w: 50, opacity: 0.22, color: '#f0d8c8', n: 12 }); },
    cam(u, D) { const k = smooth(0, D + 0.6, u);
      return { pos: lerpV(V(30, 26, 46), V(22, 22, 32), k), look: lerpV(V(-40, 16, -80), V(-46, 18, -88), k), fov: 34, focus: 90, ap: 0.0001 }; },
  },
  vista2: {
    stage() { hideAll(); show(X.sets.village); applyLook(LOOKS.dawn, V(0, 0, -6), 30); },
    update() {},
    fx(u, t) { mistAt(t, { center: V(0, 0, -10), radius: 26, y: 0.2, height: 2.0, w: 22, opacity: 0.26, color: '#efd6c6', n: 14 });
      petalsAt(t, { amount: 0.25, wind: V(0.8, 0, 0.2) }); shaftsAt(t, { list: [[-6, 6, -16, 3, 16], [2, 6, -20, 4, 18], [9, 6, -14, 2.5, 15]], color: '#ffd8a8', opacity: 0.09, dir: V(0.6, -0.5, 0.75) }); },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(4, 1.9, 13), V(2.4, 2.4, 9.5), k), look: lerpV(V(-2, 3.2, -14), V(-1.5, 3.4, -14), k), fov: 38, focus: 18, ap: 0.0008 }; },
  },
  // ---------------------------------------------------------------- 2 "an age of war": army column marches past the village; a small boy watches
  army: {
    stage() { hideAll(); show(X.sets.village, X.rigs.young, X.crowds.ashE, X.banners.east); applyLook(LOOKS.dawn, V(0, 0, -8), 22, { dens: 0.007 }); },
    update(u, t) { const r = X.rigs.young; r.root.scale.setScalar(0.6); place(r, 1.6, 0, -4.6, PI + 0.1); pose(r, breathe(P({ nk: [-0.12, 0.15, 0], hL: [0.22, 0.95, 0.06], hR: [-0.24, 0.93, 0.0] }), t)); },
    fx(u, t) {
      const C = X.crowds.ashE, B = X.banners.east; let n = 0;
      for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) {
        const x = -34 + i * 2.2 + u * 1.25 - row * 1.1, z = -10.3 - row * 0.9;
        const y = groundY(X.sets.village, x, z); const bob = Math.abs(Math.sin(t * 4 + i * 1.3 + row)) * 0.05;
        setCrowd(C, n++, V(x, y + bob, z), PI / 2 + Math.sin(i) * 0.05, 1.0, -0.12);
        if (row === 1 && i % 3 === 0) setBanner(B, i / 3, V(x - 0.3, y + bob, z - 0.3), PI / 2, 1.1);
      }
      hideCrowdFrom(C, n);
      mistAt(t, { center: V(0, 0, -18), radius: 22, y: 0.4, height: 2.5, w: 22, opacity: 0.35, color: '#e8cfc0', n: 14 });
      puffsAt(smoke, t, [{ at: [-48, 18, -95], t0: -20, n: 40, r: 2, up: 2.2, s: 5, life: 1e9, loop: 12, k: 0.3 }, { at: [40, 12, -120], t0: -14, n: 40, r: 2, up: 2.0, s: 6, life: 1e9, loop: 12, k: 0.3 }]);
      smoke.material.opacity = 0.4;
    },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(2.5, 0.85, -1.6), V(2.1, 0.9, -2.2), k), look: lerpV(V(0.4, 1.5, -12), V(0.8, 1.6, -12), k), fov: 38, focus: lerp(3.2, 2.6, k), ap: 0.0014 }; },
    rigs: ['young'], wind: V(0.6, 0, 0),
  },
  // ---------------------------------------------------------------- 3 village square: the 13-year-old faces a grown samurai
  duelset: {
    stage() { hideAll(); show(X.sets.village, X.rigs.young, X.rigs.arima, X.crowds.villA, X.crowds.villB, X.crowds.villC); applyLook(LOOKS.morning, V(0, 0, 0), 12); X.villageCrowd(0, 0); },
    update(u, t) {
      const y = X.rigs.young, a = X.rigs.arima; y.root.scale.setScalar(0.8);
      place(y, 0, 0, 1.9, PI); place(a, 0.1, 0, -1.9, 0);
      const py = breathe(STAFF_GUARD, t, 1.5); pose(y, py); hold(y, X.props.staff[0], py, 'R', 0.35);
      const pa = breathe(addPose(ARMS_CROSS, { ch: [-0.06, 0, 0], nk: [-0.1, 0, 0], hips: [0, 0, 0] }), t); pose(a, pa);
    },
    fx(u, t) { X.villageCrowd(u, 0); petalsAt(t, { amount: 0.3, wind: V(1, 0, 0.3) }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(0.75, 0.95, 4.6), V(0.55, 1.0, 3.6), k), look: lerpV(V(0, 1.45, -1.9), V(0.05, 1.6, -1.9), k), fov: 34, focus: lerp(6.6, 5.6, k), ap: 0.0016 }; },
    rigs: ['young', 'arima'], wind: V(0.5, 0, 0),
  },
  arima: {
    stage() { hideAll(); show(X.sets.village, X.rigs.young, X.rigs.arima, X.crowds.villA, X.crowds.villB, X.crowds.villC); applyLook(LOOKS.morning, V(0, 0, 0), 12); },
    update(u, t) {
      const y = X.rigs.young, a = X.rigs.arima; y.root.scale.setScalar(0.8); place(y, 0, 0, 1.9, PI); place(a, 0.1, 0, -1.9, 0);
      pose(y, breathe(STAFF_GUARD, t, 1.5)); hold(y, X.props.staff[0], STAFF_GUARD, 'R', 0.35);
      // Arima uncrosses his arms, grips the hilt and draws into a high guard
      const draw0 = P({ hR: [0.12, 1.02, 0.25], hL: [0.2, 1.0, 0.1], ch: [0.05, 0.2, 0], sw: [-0.6, 0.1, 0.8] });
      const p = track(u, [[0, addPose(ARMS_CROSS, { ch: [-0.06, 0, 0] })], [0.45, draw0, ease.io], [0.95, P({ ...JODAN, sw: [0, 0.3, 1] }), ease.snap], [1.6, JODAN, ease.io]]);
      pose(a, breathe(p, t)); if (u > 0.5) { a.hilt.K.visible = false; hold(a, X.props.katana[1], p, 'R', 0.06); } else a.hilt.K.visible = true;
    },
    fx(u, t) { X.villageCrowd(u + 3, 0); petalsAt(t, { amount: 0.3, wind: V(1, 0, 0.3) }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(1.25, 0.8, 1.4), V(1.0, 0.8, 0.9), k), look: lerpV(V(0.1, 1.6, -1.9), V(0.1, 1.7, -1.9), k), fov: 38, focus: lerp(3.6, 3.1, k), ap: 0.0018 }; },
    rigs: ['arima', 'young'], wind: V(0.5, 0, 0),
  },
  strike: {
    stage() { hideAll(); show(X.sets.village, X.rigs.young, X.rigs.arima, X.crowds.villA, X.crowds.villB, X.crowds.villC); applyLook(LOOKS.morning, V(0, 0, 0), 12); },
    update(u, t, D, sh) {
      const I = sh.ev.impact, a = slowmo(u, I, 0.22, 0.32), y = X.rigs.young, ar = X.rigs.arima; y.root.scale.setScalar(0.8);
      // Arima charges in from z=-1.9 with an overhead cut; the boy ducks under it and sweeps the staff into his side
      place(y, 0, 0, 1.4, PI);
      const py = track(a, [[0, STAFF_GUARD], [I - 0.32, STAFF_WIND, ease.inBack], [I, STAFF_SWING, ease.snap], [I + 0.7, addPose(STAFF_SWING, { hips: [0, 0.05, 0] }), ease.out]]);
      pose(y, py); hold(y, X.props.staff[0], py, 'R', 0.35);
      const base = V(lerp(0.1, 0.25, ease.io(clamp01(a / I))), 0, lerp(-1.9, 0.15, ease.in(clamp01(a / I))));
      place(ar, base.x, 0, base.z, 0); ar.root.rotation.order = 'YXZ';
      let pa;
      if (a < I) pa = mixPose(addPose(walkPose(a * 1.6, { run: 1, stride: 0.4 }), { hL: [-0.2, 0.85, -0.1], hR: [0.2, 0.92, -0.1] }), JODAN, 0.85);
      else pa = fallBack(ar, base, a - I, 1.4, 0.4);
      pose(ar, pa); ar.hilt.K.visible = false; const kat = X.props.katana[1];
      if (a < I + 0.05) hold(ar, kat, a < I ? JODAN : pa, 'R', 0.06);
      else { const k = a - I; placeProp(kat, toWorld(ar, [0, 0, 0]).add(V(1.4 + k * 2.2, 1.9 + k * 3 - 4.9 * k * k, -0.6 - k)), V(Math.sin(k * 14), Math.cos(k * 14), 0.2).normalize(), V(0, 0, 1)); }
    },
    fx(u, t, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.22, 0.32); X.villageCrowd(u + 5, smooth(I, I + 0.25, a));
      puffsAt(dust, a, [{ at: [0.4, 0.1, -1.2], t0: I + 0.5, n: 40, r: 1.6, up: 0.25, s: 1.4, life: 2.2 }, { at: [0.1, 0.05, 0.3], t0: I - 0.05, n: 18, r: 0.8, up: 0.2, s: 0.7, life: 1.4 }]);
      grade.uniforms.flash.value = 0.55 * Math.exp(-(((a - I) / 0.05) ** 2)) * (a > I - 0.05 ? 1 : 0); },
    cam(u, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.22, 0.32), k = smooth(0, D, u);
      return { pos: lerpV(V(5.6, 1.2, -3.2), V(4.6, 1.0, -2.4), k), look: V(0.1, 1.0, 0.35), fov: 40, focus: lerp(6.3, 5.1, k), ap: 0.0009, shake: 0.012 * Math.exp(-(((a - I) / 0.12) ** 2)) }; },
    rigs: ['young', 'arima'], wind: V(0.5, 0, 0),
  },
  // ---------------------------------------------------------------- 4 travel montage
  leave: {
    stage() { hideAll(); show(X.sets.road, X.rigs.musashi); applyLook(LOOKS.sunrise, V(0, 0, -20), 14, { sun: [0.15, 0.1, -1] }); },
    update(u, t) { const r = X.rigs.musashi; const z = -16 - u * 1.25, x = ROAD_X(z); place(r, x, groundY(X.sets.road, x, z), z, PI + 0.05);
      const p = addPose(walkPose(t, { speed: 0.9 }), {}); p.hR = [-0.22, 1.48, 0.0]; p.eR = [-0.8, -0.4, -0.4]; p.sw = [0.2, 0.3, -1]; pose(r, p); hold(r, X.props.staff[0], p, 'R', -0.6); },
    fx(u, t) { mistAt(t, { center: V(0, 2, -40), radius: 30, y: 1, height: 4, w: 30, opacity: 0.4, color: '#ffd0a8' }); },
    cam(u, D) { const r = X.rigs.musashi, c = r.root.position; return { pos: c.clone().add(V(0.7, 1.3, 5.0 - u * 0.4)), look: c.clone().add(V(0, 1.4, -8)), fov: 40, focus: 5.0, ap: 0.0012 }; },
    rigs: ['musashi'], wind: V(0, 0, 0.8),
  },
  road: {
    stage() { hideAll(); show(X.sets.road, X.rigs.musashi); applyLook(LOOKS.storm, V(0, 0, 30), 14); },
    update(u, t) { const r = X.rigs.musashi; const z = 30 + u * 1.2, x = ROAD_X(z); place(r, x, groundY(X.sets.road, x, z), z, -0.05);
      const p = addPose(walkPose(t, { speed: 0.85, lean: 0.14 }), { nk: [0.25, 0, 0] }); pose(r, p); },
    fx(u, t) { rainAt(t, 1, V(-2, -16, 1)); mistAt(t, { center: V(0, 0, 36), radius: 18, y: 0.5, height: 3, w: 20, opacity: 0.35, color: '#9aa4b0' });
      const fl = Math.exp(-(((u - 0.35) / 0.05) ** 2)) + 0.6 * Math.exp(-(((u - 0.55) / 0.04) ** 2)); grade.uniforms.flash.value = 0.45 * fl; grade.uniforms.flashCol.value.set('#dfe8ff'); },
    cam(u) { const r = X.rigs.musashi, c = r.root.position; return { pos: c.clone().add(V(-0.6, 1.1, 4.6 - u * 0.6)), look: c.clone().add(V(0, 1.35, 0)), fov: 36, focus: 4.5, ap: 0.0016 }; },
    rigs: ['musashi'], wind: V(-2, 0, 0.6),
  },
  forest: {
    stage() { hideAll(); show(X.sets.road, X.rigs.musashi); applyLook(LOOKS.night, V(60, 0, 0), 10, { dens: 0.014, sun: [-0.3, 0.6, -0.55] }); },
    update(u, t) { const r = X.rigs.musashi; place(r, 60.3, 0, -1.6, 0.1);
      const p = addPose(SIT, { ch: [Math.sin(t * 1.6) * 0.02, 0, 0] }); pose(r, p); r.hilt.K.visible = true; },
    fx(u, t) { const f = V(60.3, 0.05, 0.1); flameAt(t, f); fireLight.position.set(60.3, 0.7, 0.1); fireLight.intensity = 9 + 2.5 * Math.sin(t * 13) + 1.5 * Math.sin(t * 29);
      embersAt(t, { at: f.clone().add(V(0, 0.3, 0)), n: 90, height: 2.2 });
      shaftsAt(t, { list: [[57, 6, -5, 1.4, 14], [63, 6, -6, 1.1, 13], [59, 6, 2.5, 0.9, 12]], color: '#a8c0ff', opacity: 0.08, dir: V(0.3, -1, 0.35) });
      mistAt(t, { center: V(60, 0, -2), radius: 12, y: 0.1, height: 1.5, w: 12, opacity: 0.25, color: '#6a7898' }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(62.4, 0.9, 2.6), V(61.6, 0.85, 1.7), k), look: V(60.3, 0.75, -1.4), fov: 38, focus: lerp(4.6, 3.6, k), ap: 0.002 }; },
    rigs: ['musashi'], wind: V(0.2, 0, 0),
  },
  fight: {
    stage() { hideAll(); show(X.sets.road, X.rigs.musashi, X.rigs.swB); applyLook(LOOKS.dusk, V(0, 0, 8), 12, { sun: [-0.9, 0.12, 0.3] }); },
    update(u, t, D, sh) {
      const m = X.rigs.musashi, s = X.rigs.swB, C = sh.ev.clash, Hh = sh.ev.hit; const z0 = 8, x0 = ROAD_X(z0), y0 = groundY(X.sets.road, x0, z0);
      place(m, x0 - 1.1, y0, z0, PI / 2); place(s, x0 + 1.15, y0, z0, -PI / 2); s.root.rotation.order = 'YXZ';
      const pm = track(u, [[0, GUARD], [C - 0.12, JODAN, ease.inBack], [C, CUT, ease.snap], [Hh - 0.15, GUARD, ease.io], [Hh, addPose(CUT, { hips: [0, 0, 0.1] }), ease.snap], [D, addPose(CUT, { hips: [0, 0.04, 0] }), ease.out]]);
      pose(m, pm); m.hilt.K.visible = false; hold(m, X.props.bokken[0], pm, 'R', 0.06);
      let ps; const kat = X.props.katana[2]; s.hilt.K.visible = false;
      if (u < Hh) { ps = track(u, [[0, GUARD], [C - 0.1, JODAN, ease.inBack], [C, addPose(CUT, { fL: [0, 0, -0.2], hips: [0, 0.05, -0.1] }), ease.snap], [Hh, GUARD, ease.io]]); pose(s, ps); hold(s, kat, ps, 'R', 0.06); }
      else { ps = fallBack(s, V(x0 + 1.15, y0, z0), u - Hh, 1.6, -0.5); pose(s, ps); const k = u - Hh;
        placeProp(kat, toWorld(s, [0, 0, 0]).add(V(0.5 + k * 2, 1.6 + k * 4 - 4.9 * k * k, -k * 1.5)), V(Math.sin(k * 16), Math.cos(k * 16), 0.3).normalize(), V(0, 0, 1)); }
    },
    fx(u, t, D, sh) { const z0 = 8, x0 = ROAD_X(z0), y0 = groundY(X.sets.road, x0, z0);
      embersAt(t, { at: V(x0, y0 + 1.75, z0), n: 160, color: '#ffe2a0', size: 0.05, burst: { t0: t - u + sh.ev.clash } });
      puffsAt(dust, u, [{ at: [x0 + 2.6, y0 + 0.1, z0], t0: sh.ev.hit + 0.5, n: 30, r: 1.4, up: 0.25, s: 1.2 }]);
      grade.uniforms.flash.value = 0.5 * Math.exp(-(((u - sh.ev.clash) / 0.04) ** 2)) + 0.4 * Math.exp(-(((u - sh.ev.hit) / 0.04) ** 2)); },
    cam(u, D) { const z0 = 8, x0 = ROAD_X(z0), y0 = groundY(X.sets.road, x0, z0), k = smooth(0, D, u);
      return { pos: V(x0 - 4.4 + 0.5 * k, y0 + 1.25, z0 + 4.2 - 0.4 * k), look: V(x0 + 0.3, y0 + 1.15, z0), fov: 40, focus: 5.6, ap: 0.0009 }; },
    rigs: ['musashi', 'swB'], wind: V(0.6, 0, 0),
  },
  // ---------------------------------------------------------------- 5 Sekigahara
  battle_wide: {
    stage() { hideAll(); show(X.sets.field, X.crowds.ashE, X.crowds.ashW, X.banners.east, X.banners.west); applyLook(LOOKS.battle, V(0, 0, 0), 50, { dens: 0.004, haze: 0.0005 }); },
    update() {},
    fx(u, t) { X.armies(u, t, 1.0); puffsAt(smoke, t, X.battleSmoke); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(-40, 8, 8), V(-33, 6, 6), k), look: lerpV(V(6, 1.0, -4), V(9, 1.5, -4), k), fov: 42, focus: 44, ap: 0.0002 }; },
  },
  battle_chaos: {
    stage() { hideAll(); show(X.sets.field, X.rigs.musashi, X.crowds.ashE, X.crowds.ashW, X.banners.east, X.banners.west); applyLook(LOOKS.battle, V(0, 0, 0), 24); },
    update(u, t) { const r = X.rigs.musashi; const x = -10 + u * 3.6, z = 4; place(r, x, groundY(X.sets.field, x, z), z, PI / 2 + 0.1);
      const p = walkPose(t, { speed: 1.5, run: 1, stride: 0.42 }); p.hR = [-0.2, 1.15, 0.25]; p.hL = [0.12, 1.12, 0.45]; p.sw = [0.05, 0.25, 1]; p.eR = [-0.8, -0.5, -0.2]; p.eL = [0.8, -0.5, -0.2];
      pose(r, p); hold(r, X.props.spear[0], p, 'R', 0.6); },
    fx(u, t) { X.armies(u + 1.8, t, 0.0, true); puffsAt(smoke, t, X.battleSmoke); puffsAt(dust, t, X.runDust(X.rigs.musashi, t)); },
    cam(u) { const r = X.rigs.musashi, c = r.root.position; return { pos: c.clone().add(V(-0.6, 1.05, 3.3)), look: c.clone().add(V(1.2, 1.25, -0.6)), fov: 40, focus: 3.3, ap: 0.0016, shake: 0.004 }; },
    rigs: ['musashi'], wind: V(-1.5, 0, 0),
  },
  survive: {
    stage() { hideAll(); show(X.sets.field, X.rigs.musashi, X.banners.west, X.banners.east); applyLook(LOOKS.battle, V(0, 0, 0), 14, { sun: [0.1, 0.12, -1], dens: 0.016 });
      const B = X.banners.west; for (let i = 0; i < B.userData.n; i++) setBanner(B, i, V(-9 + (i % 8) * 2.6 + hash(i) * 1.5, groundY(X.sets.field, 0, 0) - 0.2, -3 - Math.floor(i / 8) * 3 + hash(i + 3)), hash(i) * 6, 1, i % 3 ? 1.2 * (hash(i + 7) - 0.5) : 1.3);
      const E = X.banners.east; for (let i = 0; i < E.userData.n; i++) setBanner(E, i, V(0, -50, 0), 0, 0.01); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0, groundY(X.sets.field, 0, 0), 0, PI - 0.25);
      const p = addPose(breathe(P({ hR: [-0.28, 0.9, 0.08], hips: [0, -0.04, 0], nk: [0.15, 0.2, 0], ch: [0.12, 0, 0], sw: [-0.2, -1, 0.1] }), t * 1.6, 3), {}); pose(r, p); hold(r, X.props.spear[0], P({ sw: [-0.05, -1, 0.35] }), 'R', 0.6); },
    fx(u, t) { puffsAt(smoke, t, X.battleSmoke); mistAt(t, { center: V(0, 0, -6), radius: 16, y: 0.3, height: 3, w: 16, opacity: 0.4, color: '#b8a088' });
      shaftsAt(t, { list: [[-3, 7, -12, 3, 18], [4, 7, -14, 2.5, 18]], color: '#ffd0a0', opacity: 0.08, dir: V(-0.1, -0.15, 1) }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(0.8, 0.9, 3.2), V(0.55, 1.0, 2.4), k), look: V(0, 1.45, 0), fov: 36, focus: lerp(3.3, 2.5, k), ap: 0.0018 }; },
    rigs: ['musashi'], wind: V(1.4, 0, 0.4),
  },
  // ---------------------------------------------------------------- 6 Kyoto: the Yoshioka school
  kyoto_gate: {
    stage() { hideAll(); show(X.sets.kyoto, X.rigs.musashi); applyLook(LOOKS.morning, V(0, 0, 4), 18, { sun: [-0.85, 0.45, 0.3], exp: 0.9, dens: 0.004, rays: 0.15 }); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0.2, 0, 11.5 - u * 1.25, PI); const p = walkPose(t, { speed: 0.9 }); p.hL = [0.2, 0.98, 0.1]; pose(r, p); },
    fx(u, t) { petalsAt(t, { amount: 0.4, wind: V(0.6, 0, -0.3) }); shaftsAt(t, { list: [[-1.5, 4, 9, 2, 10], [1.8, 4, 8, 1.6, 10]], color: '#ffe4c0', opacity: 0.07, dir: V(0.3, -0.3, -0.9) }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(1.2, 0.7, 3.4), V(1.0, 0.75, 4.4), k), look: lerpV(V(0, 1.7, 11), V(0, 1.75, 10), k), fov: 36, focus: lerp(8.2, 6.0, k), ap: 0.0012 }; },
    rigs: ['musashi'], wind: V(0.3, 0, 0),
  },
  kyoto_school: {
    stage() { hideAll(); show(X.sets.kyoto, X.rigs.musashi, X.rigs.master, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.morning, V(0, 0, -4), 16, { sun: [-0.3, 0.3, 0.9], exp: 0.86, dens: 0.008 }); X.students(); },
    update(u, t) { const r = X.rigs.musashi, m = X.rigs.master; place(r, 0.2, 0, 1.5, PI); pose(r, breathe(P({ hL: [0.2, 0.98, 0.1] }), t)); r.hilt.K.visible = true;
      const z = -6.5 + 2.4 * ease.io(clamp01(u / 1.8)); place(m, 0, 0, z, 0); const pm = u < 1.8 ? walkPose(t, { speed: 0.85 }) : breathe(GUARD, t);
      pose(m, pm); hold(m, X.props.bokken[1], u < 1.8 ? P({ sw: [0.15, -0.45, -0.9] }) : GUARD, u < 1.8 ? 'L' : 'R', 0.06); },
    fx(u, t) { petalsAt(t, { amount: 0.35, wind: V(0.6, 0, -0.3) }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(1.0, 1.75, 3.6), V(0.85, 1.7, 3.0), k), look: lerpV(V(-0.2, 1.5, -6), V(-0.1, 1.55, -4), k), fov: 34, focus: lerp(9, 6.5, k), ap: 0.0012 }; },
    rigs: ['musashi', 'master'], wind: V(0.3, 0, 0),
  },
  duel_master: {
    stage() { hideAll(); show(X.sets.kyoto, X.rigs.musashi, X.rigs.master, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.morning, V(0, 0, -2), 14, { sun: [-0.3, 0.3, 0.9], exp: 0.86, dens: 0.008 }); X.students(); },
    update(u, t, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.2, 0.3), r = X.rigs.musashi, m = X.rigs.master;
      place(r, 0.2, 0, 0.9, PI); const pr = track(a, [[0, GUARD], [I - 0.25, addPose(GUARD, { hips: [0, -0.05, 0] }), ease.io], [I, addPose(CUT, { hr: [0.25, 0.5, 0] }), ease.snap], [I + 1.0, addPose(CUT, { hips: [0, 0.06, 0], ch: [-0.1, 0, 0] }), ease.out]]);
      pose(r, pr); r.hilt.K.visible = true; hold(r, X.props.bokken[0], pr, 'R', 0.06);
      const z = lerp(-4.1, -0.5, ease.in(clamp01(a / I))); place(m, 0.05, 0, z, 0); m.root.rotation.order = 'YXZ';
      let pm;
      if (a < I) pm = mixPose(walkPose(a * 1.5, { run: 1, stride: 0.4 }), JODAN, 0.8);
      else { const k = a - I; pm = track(k, [[0, addPose(JODAN, { hips: [0, -0.05, 0.2] })], [0.35, P({ hips: [0, -0.5, 0.3], hr: [0.6, 0, 0], ch: [0.3, 0, 0], nk: [0.3, 0, 0], fL: [0.12, 0.09, 0.35], fR: [-0.12, 0.25, -0.35], kL: [0.2, 0, 1], kR: [-0.2, -1, 0.3], hL: [0.3, 0.5, 0.4], hR: [-0.3, 0.5, 0.4], sw: [0.9, -0.3, 0.3] }), ease.out],
        [1.0, P({ hips: [0, -0.62, 0.35], hr: [1.1, 0, 0], ch: [0.4, 0, 0], nk: [0.3, 0, 0], fL: [0.12, 0.09, 0.2], fR: [-0.12, 0.09, -0.45], kL: [0.2, 0, 1], kR: [-0.2, -1, 0.3], hL: [0.3, 0.15, 0.7], hR: [-0.3, 0.15, 0.65], sw: [0.9, -0.3, 0.3] }), ease.in]]); }
      pose(m, pm); m.hilt.K.visible = true;
      if (a < I + 0.1) hold(m, X.props.bokken[1], a < I ? JODAN : pm, 'R', 0.06);
      else { const k = a - I; placeProp(X.props.bokken[1], toWorld(m, [-0.6 - k * 0.8, Math.max(0.03, 1.2 - 3 * k * k), 0.4]), V(1, Math.max(0, 0.6 - k), 0.2).normalize(), V(0, 1, 0)); } },
    fx(u, t, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.2, 0.3); grade.uniforms.flash.value = 0.55 * Math.exp(-(((a - I) / 0.05) ** 2)) * (a > I - 0.05 ? 1 : 0); grade.uniforms.flashCol.value.set('#ffffff');
      petalsAt(t, { amount: 0.5, wind: V(1.2, 0, -0.2), swirl: 0.3 * smooth(I, I + 0.3, a) }); },
    cam(u, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.2, 0.3); const k = smooth(0, D, u); const c = V(0.1, 1.05, 0.15);
      return { pos: c.clone().add(V(lerp(3.9, 3.5, k), -0.2, lerp(-0.9, -0.5, k))), look: c, fov: 46, focus: 3.8, ap: 0.0012, shake: 0.01 * Math.exp(-(((a - I) / 0.1) ** 2)) }; },
    rigs: ['musashi', 'master'], wind: V(0.3, 0, 0),
  },
  duel_brother: {
    stage() { hideAll(); show(X.sets.kyoto, X.rigs.musashi, X.rigs.brother); applyLook(LOOKS.golden, V(0, 0, 0), 14, { sun: [0.9, 0.18, 0.35] }); },
    update(u, t, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.22, 0.3), r = X.rigs.musashi, b = X.rigs.brother;
      // brother charges from the left; Musashi steps aside and cuts across
      const side = ease.snap(clamp01((a - (I - 0.3)) / 0.3));
      place(r, lerp(0, 0.55, side), 0, 0, -PI / 2 + 0.3 * side);
      const pr = track(a, [[0, GUARD], [I - 0.3, addPose(GUARD, { hips: [0, -0.06, 0] }), ease.io], [I, addPose(CUT, { hr: [0.2, -0.6, 0], ch: [0.2, -0.4, 0] }), ease.snap], [I + 1.0, addPose(CUT, { hips: [0, 0.05, 0] }), ease.out]]);
      pose(r, pr); r.hilt.K.visible = true; hold(r, X.props.bokken[0], pr, 'R', 0.06);
      const x = lerp(-4.2, -0.1, ease.in(clamp01(a / I))); place(b, x, 0, 0.05, PI / 2); b.root.rotation.order = 'YXZ';
      let pb; if (a < I) pb = mixPose(walkPose(a * 1.6, { run: 1, stride: 0.45 }), JODAN, 0.85);
      else { const k = a - I; pb = fallBack(b, V(x, 0, 0.05), k * 0.9, 1.0, 0.8); b.root.rotation.y = PI / 2 + k * 1.2; }
      pose(b, pb); b.hilt.K.visible = true;
      if (a < I + 0.05) hold(b, X.props.bokken[2], a < I ? JODAN : pb, 'R', 0.06);
      else { const k = a - I; placeProp(X.props.bokken[2], V(x + 0.8 + k * 1.6, 1.8 + 3 * k - 4.9 * k * k, 0.6 + k), V(Math.sin(k * 12), Math.cos(k * 12), 0).normalize(), V(0, 0, 1)); } },
    fx(u, t, D, sh) { const I = sh.ev.impact, a = slowmo(u, I, 0.22, 0.3); grade.uniforms.flash.value = 0.5 * Math.exp(-(((a - I) / 0.05) ** 2)) * (a > I - 0.05 ? 1 : 0);
      petalsAt(t, { amount: 0.8, wind: V(1.6, 0.2, 0.4), swirl: 0.5 }); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(3.0, 1.0, 4.6), V(2.6, 1.05, 4.0), k), look: V(-1.0, 1.2, -0.2), fov: 40, focus: lerp(5.4, 4.8, k), ap: 0.0012 }; },
    rigs: ['musashi', 'brother'], wind: V(1.2, 0, 0.3),
  },
  // ---------------------------------------------------------------- 7 the ambush at the old pine (night)
  ambush: {
    stage() { hideAll(); show(X.sets.pine, X.rigs.musashi, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.night, V(0, 0, 0), 16); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0.4, groundY(X.sets.pine, 0.4, 0.6), 0.6, 0.3); pose(r, breathe(P({ nk: [0, -0.5, 0], hd: [0, -0.2, 0], hL: [0.2, 0.98, 0.1] }), t)); },
    fx(u, t) { X.ring(lerp(11, 7.0, ease.out(clamp01(u / 1.8))), t, u); X.moonFX(t); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(2.2, 15, 16), V(1.6, 10.5, 11.5), k), look: V(0.4, 0.3, 0.4), fov: 44, focus: lerp(22, 15.5, k), ap: 0.0003 }; },
    rigs: ['musashi'], wind: V(0.4, 0, 0),
  },
  ring: {
    stage() { hideAll(); show(X.sets.pine, X.rigs.musashi, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.night, V(0, 0, 0), 12); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0.4, groundY(X.sets.pine, 0.4, 0.6), 0.6, 0.3 + u * 0.15); pose(r, breathe(P({ nk: [0.05, 0.3 * Math.sin(u * 1.4), 0], hL: [0.2, 0.98, 0.1] }), t, 1.5)); },
    fx(u, t) { X.ring(lerp(7.0, 5.0, ease.io(clamp01(u / 2.4))), t, u + 2); X.moonFX(t); },
    cam(u, D) { const k = smooth(0, D, u); const a = 0.4 + k * 0.5; return { pos: V(0.4 + Math.sin(a) * 1.2, lerp(27, 19, k), 0.6 + Math.cos(a) * 1.2), look: V(0.4, 0, 0.6), fov: 46, focus: lerp(27, 19, k), ap: 0.0002, roll: a }; },
    rigs: ['musashi'], wind: V(0.4, 0, 0),
  },
  draw: {
    stage() { hideAll(); show(X.sets.pine, X.rigs.musashi, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.night, V(0, 0, 0), 8); },
    update(u, t, D, sh) { const r = X.rigs.musashi, K = sh.ev.k, Wk = sh.ev.w; place(r, 0.4, groundY(X.sets.pine, 0.4, 0.6), 0.6, 0.3);
      const reachK = P({ hR: [0.1, 1.02, 0.22], hL: [0.24, 0.93, 0.06], ch: [0.08, 0.25, 0], hd: [0.1, 0, 0], sw: [-0.7, 0.2, 0.7] });
      const outK = P({ hR: [-0.4, 1.2, 0.32], hL: [0.22, 0.95, 0.06], ch: [0, -0.1, 0], sw: [-0.6, 0.55, 0.6] });
      const reachW = P({ ...outK, hL: [0.1, 1.0, 0.2], ch: [0.05, 0.15, 0], sw2: [-0.5, 0.2, 0.8] });
      const p = track(u, [[0, P({ hL: [0.2, 0.98, 0.1] })], [K - 0.15, reachK, ease.io], [K + 0.12, outK, ease.snap], [Wk - 0.15, reachW, ease.io], [Wk + 0.12, NITEN, ease.snap], [D, addPose(NITEN, { hips: [0, -0.03, 0] }), ease.io]]);
      pose(r, breathe(p, t)); if (u > K - 0.05) { r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); }
      if (u > Wk - 0.05) { r.hilt.W.visible = false; hold(r, X.props.waki[0], p, 'L', 0.06, 'sw2'); } },
    fx(u, t) { X.ring(5.2, t, u + 5); X.moonFX(t); bloom.strength = 0.6; },
    cam(u, D) { const r = X.rigs.musashi, c = toWorld(r, [0, 1.45, 0]); const k = smooth(0, D, u);
      return { pos: toWorld(r, [lerp(0.35, 0.15, k), lerp(1.2, 1.35, k), lerp(2.0, 1.45, k)]), look: c, fov: 34, focus: lerp(2.0, 1.5, k), ap: 0.003 }; },
    rigs: ['musashi'], wind: V(0.5, 0, 0.2),
  },
  spin: {
    stage() { hideAll(); show(X.sets.pine, X.rigs.musashi, X.rigs.swA, X.rigs.swB, X.rigs.swA2, X.rigs.swB2, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.night, V(0, 0, 0), 9); },
    update(u, t, D, sh) { const r = X.rigs.musashi, a = u * 0.55; const c0 = V(0.4, groundY(X.sets.pine, 0.4, 0.6), 0.6);
      const spinA = 0.3 + ease.io(clamp01(a / 0.62)) * PI * 2; place(r, c0.x, c0.y, c0.z, spinA);
      const p = addPose(NITEN, { hR: [-0.35, 0.0, 0.25], hL: [0.35, 0.1, 0.25], sw: [-0.9, 0.15, 0.3], sw2: [0.9, 0.1, 0.3], hips: [0, -0.1, 0], ch: [0.1, 0, 0] }); pose(r, p);
      r.hilt.K.visible = r.hilt.W.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); hold(r, X.props.waki[0], p, 'L', 0.06, 'sw2');
      const atk = [X.rigs.swA, X.rigs.swB, X.rigs.swA2, X.rigs.swB2], hits = [sh.ev.h1, sh.ev.h2, sh.ev.h3, sh.ev.h2 + 0.05];
      atk.forEach((s, i) => { const ang = 0.6 + i * PI / 2, R = 1.9; const base = V(c0.x + Math.sin(ang) * R, c0.y, c0.z + Math.cos(ang) * R);
        place(s, base.x, base.y, base.z, ang + PI); s.root.rotation.order = 'YXZ'; const h = hits[i] * 0.55; s.hilt.K.visible = false;
        let ps; if (a < h) { ps = track(a, [[0, GUARD], [h - 0.1, JODAN, ease.io]]); pose(s, ps); hold(s, X.props.katana[2 + i], ps, 'R', 0.06); }
        else { ps = fallBack(s, base, (a - h) * 1.6, 1.6, i % 2 ? 0.6 : -0.6); pose(s, ps); const k = a - h;
          placeProp(X.props.katana[2 + i], toWorld(s, [0, 1.6 + k * 4, -k * 3]), V(Math.sin(k * 20 + i), Math.cos(k * 20 + i), 0.3).normalize(), V(0, 0, 1)); } }); },
    fx(u, t, D, sh) { X.ring(5.0, t, u + 7, true); X.moonFX(t); const c = V(0.4, 1.4, 0.6);
      embersAt(t, { at: c, n: 160, color: '#e8f0ff', size: 0.05, burst: { t0: t - u + sh.ev.h2 } }); bloom.strength = 0.6;
      grade.uniforms.flash.value = 0.25 * (Math.exp(-(((u - sh.ev.h1) / 0.03) ** 2)) + Math.exp(-(((u - sh.ev.h2) / 0.03) ** 2)) + Math.exp(-(((u - sh.ev.h3) / 0.03) ** 2))); grade.uniforms.flashCol.value.set('#dfe8ff'); },
    cam(u, D) { const a = -u * 1.4 + 2.2; const c = V(0.4, 1.0, 0.6); return { pos: c.clone().add(V(Math.sin(a) * 4.2, 0.9 - u * 0.3, Math.cos(a) * 4.2)), look: c.clone().add(V(0, 0.2, 0)), fov: 40, focus: 4.2, ap: 0.0012 }; },
    rigs: ['musashi', 'swA', 'swB', 'swA2', 'swB2'], wind: V(1, 0, 0.5),
  },
  vanish: {
    stage() { hideAll(); show(X.sets.pine, X.rigs.musashi, X.rigs.swA, X.rigs.swB, X.crowds.swA, X.crowds.swB); applyLook(LOOKS.night, V(0, 0, -4), 12); },
    update(u, t) { const r = X.rigs.musashi; const z = 0.6 - u * 1.2; place(r, 0.6, groundY(X.sets.pine, 0.6, z), z, PI + 0.1);
      const p = walkPose(t, { speed: 0.85 }); p.hR = [-0.26, 0.85, 0.1]; p.hL = [0.26, 0.86, 0.1]; p.sw = [-0.3, -1, 0.3]; p.sw2 = [0.3, -1, 0.3]; pose(r, p);
      r.hilt.K.visible = r.hilt.W.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); hold(r, X.props.waki[0], p, 'L', 0.06, 'sw2');
      [[X.rigs.swA, -2.0, 1.2, 0.6], [X.rigs.swB, 2.4, 1.8, -0.9]].forEach(([s, x, z, ry]) => { place(s, x, groundY(X.sets.pine, x, z), z, ry); s.root.rotation.order = 'YXZ';
        pose(s, addPose(SIT, { nk: [0.1, 0.4, 0], hips: [0, 0.03, 0] })); }); },
    fx(u, t) { X.ring(5.6, t, u + 9, true); X.moonFX(t); mistAt(t, { center: V(0.5, 0, -6), radius: 7, y: 0.0, height: 2.2, w: 9, opacity: 0.5 + 0.3 * u, color: '#7d8cab', n: 18 }); },
    cam(u, D) { return { pos: V(0.9, 1.25, 4.6 - u * 0.3), look: V(0.5, 1.2, -3), fov: 38, focus: 4 + u * 1.2, ap: 0.0012 }; },
    rigs: ['musashi'], wind: V(0.4, 0, 0),
  },
  // ---------------------------------------------------------------- 8 hilltop at sunrise
  hill_wide: {
    stage() { hideAll(); show(X.sets.hill, X.rigs.musashi); applyLook(LOOKS.sunrise, V(0, 8, 2), 10, { sun: [0.55, 0.1, -1], exp: 0.92 }); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0, 7.95, 2, PI); const p = breathe(SHOULDER_SWORD, t); pose(r, p); r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); },
    fx(u, t) { X.hillMist(t); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(1.0, 8.35, 9.2), V(0.8, 8.45, 8.0), k), look: V(-0.5, 9.1, -6), fov: 38, focus: lerp(7.6, 6.3, k), ap: 0.0008 }; },
    rigs: ['musashi'], wind: V(0.8, 0, 0.6),
  },
  hill_close: {
    stage() { hideAll(); show(X.sets.hill, X.rigs.musashi); applyLook(LOOKS.sunrise, V(0, 8, 2), 6); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0, 7.95, 2, PI); const p = breathe(addPose(SHOULDER_SWORD, { nk: [-0.08, 0.2, 0] }), t); pose(r, p); r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); },
    fx(u, t) { X.hillMist(t); },
    cam(u, D) { const k = smooth(0, D, u); const r = X.rigs.musashi, c = toWorld(r, [0.05, 1.66, 0]); return { pos: toWorld(r, [lerp(0.95, 0.75, k), lerp(1.6, 1.66, k), lerp(1.25, 1.0, k)]), look: c, fov: 32, focus: 1.3, ap: 0.003 }; },
    rigs: ['musashi'], wind: V(1.2, 0, 0.8),
  },
  name: {
    stage() { hideAll(); show(X.sets.hill, X.rigs.musashi); applyLook(LOOKS.sunrise, V(0, 8, 2), 8); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0, 7.95, 2, PI); const turn = smooth(1.0, 2.4, u);
      const p = breathe(addPose(SHOULDER_SWORD, { nk: [0, 0.55 * turn, 0], hd: [0, 0.25 * turn, 0], ch: [0, 0.12 * turn, 0] }), t); pose(r, p); r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); },
    fx(u, t) { X.hillMist(t); },
    cam(u, D) { const k = smooth(0, D, u); return { pos: lerpV(V(0.9, 9.0, 5.4), V(0.75, 9.55, 3.6), k), look: lerpV(V(0, 9.4, 1.2), V(0, 9.65, 1.6), k), fov: 34, focus: lerp(3.6, 2.0, k), ap: 0.002 }; },
    rigs: ['musashi'], wind: V(1.0, 0, 0.6),
  },
  ending: {
    stage() { hideAll(); show(X.sets.hill, X.rigs.musashi); applyLook(LOOKS.sunrise, V(0, 8, 2), 12, { sun: [0.0, 0.12, -1.0] }); },
    update(u, t) { const r = X.rigs.musashi; place(r, 0, 7.95, 2, PI); const p = breathe(addPose(SHOULDER_SWORD, {}), t); pose(r, p); r.hilt.K.visible = false; hold(r, X.props.katana[0], p, 'R', 0.06); },
    fx(u, t) { X.hillMist(t); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(1.4, 8.6, 6.4), V(4, 12, 16), k), look: lerpV(V(0, 9.0, -2), V(0, 7.5, -20), k), fov: 40, focus: lerp(5, 14, k), ap: 0.0006 }; },
    rigs: ['musashi'], wind: V(0.8, 0, 0.6),
  },
  black: { stage() { hideAll(); }, update() {}, fx() {}, cam() { return { pos: V(0, 5, 10), look: V(0, 5, 0), fov: 40, focus: 10, ap: 0 }; } },
};
