// MONKEY KING Part 1 — shot staging, choreography and cameras.  Characters face +Z, their left is +X.
import * as THREE from 'three';
import { V, lerp, lerpV, smooth, clamp01, hash, scene, camera, applyLook, LOOKS, sun, rimLight, fireLight, lampLights, grade, bloom, U } from './film_part1_lib/engine.js';
import { P, REST, pose, track, mixPose, addPose, walkPose, breathe, ease, place, placeProp, gripWorld, toWorld, dirWorld, setFace, tailPose } from './film_part1_lib/rig.js';
import { petalsAt, petals, dust, smoke, puffsAt, mistAt, mist, shaftsAt, shafts, embersAt, embers, setCrowd, hideCrowdFrom, rain, flame } from './film_part1_lib/fxsys.js';
import { sparks, sparksAt, streaks, streaksAt } from './film_part1_lib/fx_monkey.js';

export const X = {};
const PI = Math.PI;

// ------------------------------------------------------------------ helpers
const _ray = new THREE.Raycaster(), _gy = new Map();
export function groundY(set, x, z, any = false) {
  const k = `${set.name}|${any}|${Math.round(x * 4)}|${Math.round(z * 4)}`;
  if (_gy.has(k)) return _gy.get(k);
  const vis = set.visible; set.visible = true; const g = any ? set : (set.getObjectByName('Ground') || set); set.updateMatrixWorld(true);
  _ray.set(V(Math.round(x * 4) / 4, 500, Math.round(z * 4) / 4), V(0, -1, 0));
  const hit = _ray.intersectObject(g, true)[0]; const y = hit ? hit.point.y : 0; _gy.set(k, y); set.visible = vis; return y;
}
function slowmo(u, at, k = 0.3, w = 0.35) {
  const n = 48; let a = 0; const du = u / n;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * du; a += du * (1 - (1 - k) * Math.exp(-(((x - at) / w) ** 2))); }
  return a;
}
const W = () => X.rigs.wukong;
function hideAll() {
  for (const s of Object.values(X.sets)) s.visible = false;
  for (const r of Object.values(X.rigs)) { r.root.visible = false; r.root.rotation.set(0, 0, 0); }
  for (const p of Object.values(X.props)) { p.visible = false; p.scale.setScalar(1); p.rotation.set(0, 0, 0); }
  for (const c of Object.values(X.crowds)) { c.visible = false; hideCrowdFrom(c, 0); }
  for (const o of [petals, rain, dust, smoke, mist, shafts, embers, flame, sparks, streaks, X.sea, X.pool, X.fall, X.beams, X.glows]) o.visible = false;
  X.extra && X.extra.forEach((o) => (o.visible = false));
  bloom.strength = 0.35; grade.uniforms.vig.value = 0.38; smoke.material.color.set('#6e6660'); dust.material.color.set('#c9b08c');
  if (X.crackMat) X.crackMat.emissiveIntensity = 3;
  (X.pillarMats || []).forEach((m) => (m.emissiveIntensity = 0));
}
function show(...o) { for (const x of o) (x.root || x).visible = true; }
const wk = (p, face, t, tail = {}) => { const r = W(); pose(r, p); setFace(r, face); tailPose(r, t, tail); };
function holdStaff(r, staff, p, side = 'R', dir = null, off = 0) {
  const d = dir || dirWorld(r, p.sw || [0, 1, 0.2]);
  placeProp(staff, gripWorld(r, side).addScaledVector(d, off), d, dirWorld(r, [0, 0, 1]).add(V(0, 0.001, 0)), r.root.scale.x);
}
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
function cloudUnder(c, pos, s = 2.2, t = 0) { c.visible = true; c.position.set(pos.x, pos.y - 0.12 + Math.sin(t * 2.2) * 0.03, pos.z); c.scale.setScalar(s); }
function extraMesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.visible = false; scene.add(m); (X.extra = X.extra || []).push(m); return m; }
let broom = null, scroll = null;
function props2() {
  if (broom) return;
  broom = new THREE.Group();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 8), new THREE.MeshStandardMaterial({ color: '#8a6a40', roughness: 0.8 })); st.position.y = 0.45;
  const br = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#d8b860', roughness: 0.95, side: THREE.DoubleSide })); br.position.y = -0.3; br.rotation.x = PI;
  broom.add(st, br); broom.traverse((o) => (o.castShadow = true)); broom.visible = false; scene.add(broom); (X.extra = X.extra || []).push(broom);
  scroll = new THREE.Group();
  const pap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 12), new THREE.MeshStandardMaterial({ color: '#f2e6c8', roughness: 0.8 })); pap.rotation.z = PI / 2;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), new THREE.MeshStandardMaterial({ color: '#b02a20', roughness: 0.5 })); rod.rotation.z = PI / 2;
  scroll.add(pap, rod); scroll.visible = false; scene.add(scroll); X.extra.push(scroll);
}

// ------------------------------------------------------------------ pose library
const STAND = P({ hips: [0, -0.04, 0], hL: [0.3, 1.0, -0.04], hR: [-0.3, 1.0, -0.04], eL: [1, 0, -0.4], eR: [-1, 0, -0.4], fL: [0.13, 0.09, 0.04], fR: [-0.13, 0.09, -0.02], hd: [0, 0, 0.12] });
const CROUCH = P({ hips: [0, -0.52, 0], hr: [0.55, 0, 0], ch: [0.2, 0, 0], nk: [-0.55, 0, 0], fL: [0.2, 0.09, 0.12], fR: [-0.2, 0.09, 0.08], kL: [0.5, 0, 1], kR: [-0.5, 0, 1],
  hL: [0.22, 0.38, 0.38], hR: [-0.22, 0.38, 0.38], eL: [1, 0, 0], eR: [-1, 0, 0] });
const RISE = P({ hips: [0, -0.02, 0], ch: [-0.2, 0, 0], nk: [-0.15, 0, 0], hd: [-0.25, 0, 0], hL: [0.55, 1.78, 0.12], hR: [-0.55, 1.78, 0.12], eL: [1, -0.3, -0.2], eR: [-1, -0.3, -0.2],
  fL: [0.16, 0.09, 0.05], fR: [-0.16, 0.09, -0.02] });
const RUN = (t) => walkPose(t, { speed: 2.2, run: 1, stride: 0.42, arm: 0.3 });
const LEAP = P({ hips: [0, 0, 0], hr: [0.2, 0, 0], ch: [-0.1, 0, 0], nk: [-0.3, 0, 0], hL: [0.18, 1.95, 0.35], hR: [-0.18, 1.95, 0.35], eL: [1, 0, 0], eR: [-1, 0, 0],
  fL: [0.12, 0.55, -0.45], fR: [-0.12, 0.3, -0.35], kL: [0.1, -1, 0.3], kR: [-0.1, -1, 0.3], tL: 0.8, tR: 0.8 });
const SIT_THRONE = P({ hips: [0, -0.45, 0.02], hr: [-0.12, 0, 0], fL: [0.17, -0.42, 0.48], fR: [-0.17, -0.42, 0.45], kL: [0.2, 1, 0.3], kR: [-0.2, 1, 0.3],
  hL: [0.22, 0.6, 0.42], hR: [-0.25, 0.62, 0.38], eL: [1, -0.3, -0.3], eR: [-1, -0.3, -0.3] });
const FIST_UP = { hR: [-0.32, 1.86, 0.18], eR: [-1, 0, -0.2], ch: [-0.15, 0.1, 0], hd: [-0.25, -0.2, 0] };
const SAD_SIT = P({ hips: [0, -0.6, 0], hr: [0.1, 0, 0], ch: [0.38, 0, 0], nk: [0.35, 0, 0], hd: [0.15, 0, 0], fL: [0.12, 0.09, 0.36], fR: [-0.12, 0.09, 0.34], kL: [0.3, 1, 0.5], kR: [-0.3, 1, 0.5],
  hL: [0.1, 0.6, 0.46], hR: [-0.1, 0.6, 0.46], eL: [1, 0, -0.2], eR: [-1, 0, -0.2] });
const PALM_UP = { hR: [-0.06, 0.95, 0.42], eR: [-1, -0.4, 0], wR: [0, 0, 1.5], nk: [0.15, 0, 0], hd: [0.1, 0, 0], ch: [0.2, 0, 0] };
const BOW = P({ hips: [0, -0.06, -0.06], hr: [0.45, 0, 0], ch: [0.25, 0, 0], nk: [0.15, 0, 0], hL: [0.04, 1.02, 0.42], hR: [-0.04, 1.02, 0.42], eL: [1, -0.6, 0], eR: [-1, -0.6, 0],
  fL: [0.12, 0.09, 0.05], fR: [-0.12, 0.09, -0.02] });
const MUDRA = P({ hips: [0, -0.06, 0], hL: [0.04, 1.3, 0.28], hR: [-0.04, 1.3, 0.28], eL: [1, -0.5, 0], eR: [-1, -0.5, 0], fL: [0.15, 0.09, 0.04], fR: [-0.15, 0.09, -0.02] });
const LOOKOUT = P({ hips: [0, -0.05, 0], hR: [-0.1, 1.72, 0.22], eR: [-1, 0.2, -0.2], hL: [0.3, 1.0, -0.04], eL: [1, 0, -0.4], fL: [0.16, 0.09, 0.2], fR: [-0.14, 0.09, -0.18], ch: [0.05, 0.2, 0], hd: [0, -0.15, 0] });
const LIFT = P({ hips: [0, -0.2, 0], hr: [0.05, 0, 0], ch: [-0.1, 0, 0], fL: [0.26, 0.09, 0.06], fR: [-0.26, 0.09, -0.02], kL: [0.5, 0, 1], kR: [-0.5, 0, 1],
  hL: [0.06, 1.25, 0.3], hR: [-0.06, 1.05, 0.3], eL: [1, -0.5, 0], eR: [-1, -0.5, 0] });
const LIFT_UP = P({ hips: [0, -0.06, 0], ch: [-0.2, 0, 0], hd: [-0.3, 0, 0], fL: [0.24, 0.09, 0.06], fR: [-0.24, 0.09, -0.02], hL: [0.06, 1.85, 0.25], hR: [-0.06, 1.6, 0.25], eL: [1, 0, 0], eR: [-1, 0, 0] });
const HOLD_STAFF = P({ hips: [0, -0.06, 0], hR: [-0.18, 1.12, 0.32], eR: [-1, -0.5, -0.2], hL: [0.3, 1.0, -0.04], eL: [1, 0, -0.4], fL: [0.15, 0.09, 0.08], fR: [-0.15, 0.09, -0.06], sw: [0, 1, 0.05] });
const EAR = P({ hips: [0, -0.04, 0], hR: [-0.22, 1.72, 0.04], eR: [-1, 0.3, -0.4], hL: [0.3, 1.0, -0.04], eL: [1, 0, -0.4], hd: [0, 0.2, 0.15], fL: [0.13, 0.09, 0.04], fR: [-0.13, 0.09, -0.02] });
const PLANT = P({ hips: [0, -0.15, 0], hR: [-0.25, 1.15, 0.3], hL: [-0.12, 0.95, 0.32], eR: [-1, -0.4, 0], eL: [1, -0.5, 0], fL: [0.2, 0.09, 0.15], fR: [-0.2, 0.09, -0.15], hd: [-0.4, 0, 0], ch: [-0.1, 0, 0] });
const BROOM_SLUMP = P({ hips: [0, -0.04, 0], hr: [0.05, 0, 0], ch: [0.12, 0, 0.05], nk: [0.1, 0, 0], hd: [0.05, 0.1, 0.2], hR: [-0.22, 1.08, 0.18], eR: [-1, -0.3, -0.3], hL: [-0.1, 1.0, 0.22], eL: [1, -0.3, 0], fL: [0.13, 0.09, 0.04], fR: [-0.13, 0.09, -0.02] });
const ANGRY = P({ hips: [0, -0.12, 0], ch: [0.18, 0, 0], nk: [0.05, 0, 0], hd: [0.1, 0, 0], hL: [0.3, 1.18, 0.28], hR: [-0.3, 1.18, 0.28], eL: [1, -0.5, -0.2], eR: [-1, -0.5, -0.2],
  fL: [0.2, 0.09, 0.12], fR: [-0.2, 0.09, -0.1] });
const KICK = P({ hips: [0, -0.05, -0.05], hr: [-0.2, 0, 0], ch: [0.1, 0, 0], fR: [-0.1, 0.75, 0.62], kR: [-0.1, 0.4, 1], tR: -0.5, fL: [0.12, 0.09, -0.05], hL: [0.42, 1.25, -0.05], hR: [-0.45, 1.2, -0.1], eL: [1, 0, -0.4], eR: [-1, 0, -0.4] });
const SIT_EAT = P({ hips: [0, -0.68, 0], hr: [-0.32, 0, 0], ch: [-0.08, 0, 0], fL: [0.22, 0.09, 0.55], fR: [-0.12, 0.3, 0.5], kL: [0.4, 1, 0.5], kR: [-0.3, 1, 0.6],
  hR: [-0.06, 1.48, 0.3], eR: [-1, -0.4, -0.2], hL: [0.36, 1.0, 0.25], eL: [1, -0.2, -0.3], hd: [-0.1, -0.15, 0.1] });
const HERO = P({ hips: [0, -0.05, 0], ch: [-0.16, 0, 0], hd: [-0.15, 0.25, 0], hR: [-0.38, 1.18, 0.12], eR: [-1, -0.2, -0.3], hL: [0.3, 1.0, -0.04], eL: [1, 0, -0.4],
  fL: [0.2, 0.09, 0.08], fR: [-0.2, 0.09, -0.06], sw: [0, 1, 0.0] });
const SURF = P({ hips: [0, -0.18, 0], hr: [0.08, 0.5, 0], ch: [0.05, -0.2, 0], nk: [0, -0.3, 0], fL: [0.2, 0.09, 0.24], fR: [-0.2, 0.09, -0.26], kL: [0.4, 0, 1], kR: [-0.4, 0, 1],
  hL: [0.62, 1.36, 0.05], hR: [-0.62, 1.3, -0.05], eL: [0.5, -1, 0], eR: [-0.5, -1, 0] });
const SPIN = P({ hips: [0, -0.16, 0], fL: [0.24, 0.09, 0.15], fR: [-0.24, 0.09, -0.15], kL: [0.5, 0, 1], kR: [-0.5, 0, 1], hR: [0.0, 1.95, 0.12], eR: [-1, 0.3, 0], hL: [0.45, 1.3, 0.15], eL: [1, -0.4, 0], hd: [-0.1, 0, 0] });
const SWING = P({ hips: [0, -0.2, 0.08], hr: [0.12, -0.9, 0], ch: [0.15, -0.5, 0], nk: [-0.1, 0.9, 0], fL: [0.22, 0.09, 0.42], fR: [-0.2, 0.09, -0.32], tR: -0.3,
  hR: [0.32, 1.0, 0.35], hL: [0.18, 1.0, 0.45], eL: [0.6, -0.8, 0.2], eR: [-0.3, -0.8, 0.3], sw: [0.95, 0.05, 0.4] });
const WIND = P({ hips: [0, -0.16, -0.05], hr: [0.08, 0.9, 0], ch: [0.1, 0.5, 0], nk: [0, -0.9, 0], fL: [0.2, 0.09, 0.25], fR: [-0.2, 0.09, -0.28],
  hR: [-0.3, 1.25, -0.25], hL: [-0.1, 1.3, -0.05], eL: [0.6, -0.4, -0.6], eR: [-0.6, -0.4, -0.6], sw: [-0.8, 0.45, -0.5] });
const PLUCK = P({ hips: [0, -0.1, 0], hR: [-0.06, 1.95, -0.02], eR: [-1, 0.4, -0.3], hL: [0.06, 1.55, 0.3], eL: [1, -0.4, 0], hd: [0.1, 0, 0], fL: [0.18, 0.09, 0.08], fR: [-0.18, 0.09, -0.06] });
const BLOW = P({ hips: [0, -0.12, 0.05], hr: [0.15, 0, 0], ch: [0.2, 0, 0], hL: [0.05, 1.62, 0.3], hR: [-0.45, 1.1, -0.1], eL: [1, -0.4, 0], eR: [-1, 0, -0.4], fL: [0.18, 0.09, 0.16], fR: [-0.18, 0.09, -0.12] });
const LAUGH = P({ hips: [0, -0.1, -0.03], hr: [-0.1, 0, 0], ch: [-0.28, 0, 0], nk: [-0.2, 0, 0], hd: [-0.3, 0, 0], hL: [0.14, 1.1, 0.26], hR: [-0.14, 1.1, 0.26], eL: [1, -0.4, -0.2], eR: [-1, -0.4, -0.2],
  fL: [0.18, 0.09, 0.08], fR: [-0.18, 0.09, -0.04] });
const CHEEKY = P({ hips: [0, -0.06, 0], hL: [0.3, 1.0, -0.04], eL: [1, 0, -0.4], hR: [-0.12, 1.62, 0.28], eR: [-1, -0.2, -0.2], hd: [0, 0.15, 0.15], fL: [0.13, 0.09, 0.04], fR: [-0.13, 0.09, -0.02] });

// helper poses for the cast
const M_TEACH = P({ hR: [-0.12, 1.4, 0.3], eR: [-1, -0.4, -0.2], hL: [0.18, 1.0, 0.22], eL: [1, -0.3, -0.2] });
const M_HANDS = P({ hL: [0.05, 1.05, 0.3], hR: [-0.05, 1.05, 0.3], eL: [1, -0.5, 0], eR: [-1, -0.5, 0] });
const DK_SHOCK = P({ hips: [0, -0.05, -0.08], ch: [-0.2, 0, 0], hd: [-0.15, 0, 0], hL: [0.5, 1.55, 0.3], hR: [-0.5, 1.6, 0.3], eL: [1, -0.4, -0.3], eR: [-1, -0.4, -0.3], fL: [0.15, 0.09, -0.15], fR: [-0.12, 0.09, 0.05] });
const OFFER = P({ hips: [0, -0.04, 0], hr: [0.15, 0, 0], ch: [0.1, 0, 0], hL: [0.12, 1.12, 0.42], hR: [-0.12, 1.12, 0.42], eL: [1, -0.6, 0], eR: [-1, -0.6, 0] });

// ------------------------------------------------------------------ crowd helpers
function monkeysAt(list, t, cheer = 1) {   // list: [{x,y,z,yaw}]
  const gs = cheer ? [X.crowds.mkAc, X.crowds.mkBc, X.crowds.mkCc] : [X.crowds.mkAr, X.crowds.mkBr, X.crowds.mkCr]; const n = [0, 0, 0];
  gs.forEach((g) => (g.visible = true));
  list.forEach((m, i) => { const k = i % 3; const hop = cheer ? Math.abs(Math.sin(t * 7 + i * 1.7)) * 0.12 : 0;
    setCrowd(gs[k], n[k]++, V(m.x, m.y + hop, m.z), m.yaw + Math.sin(t * 3 + i) * 0.15, 1, cheer ? -0.05 : 0); });
  gs.forEach((g, k) => hideCrowdFrom(g, n[k]));
}
// soldiers: list [{p:V, yaw, kind:'g'|'c', v:0|1, hit: t or null, dir:V}]
function soldiersAt(list, t) {
  const G = { g0: X.crowds.sd0g, g1: X.crowds.sd1g, c0: X.crowds.sd0c, c1: X.crowds.sd1c }; const n = { g0: 0, g1: 0, c0: 0, c1: 0 };
  Object.values(G).forEach((g) => (g.visible = true));
  for (const s of list) {
    const key = s.kind + s.v; let p = s.p.clone(), tilt = 0, roll = 0, yaw = s.yaw;
    if (s.hit != null && t > s.hit) { const a = t - s.hit; p.addScaledVector(s.dir, a * 7); p.y += a * 4.5 - 9 * a * a; tilt = -Math.min(1.6, a * 5); roll = a * 4 * (hash(s.p.x) - 0.5); yaw += a * 3; }
    setCrowd(G[key], n[key]++, p, yaw, 1, tilt, roll);
  }
  for (const k in G) hideCrowdFrom(G[k], n[k]);
}

// ------------------------------------------------------------------ shots
const EGG = () => V(0, X.eggTop - 0.08, 0);
const GORGE = V(40, 0, 0), CAVE = V(80, 0, 0), STABLE = V(-40, 0.35, 0), ORCH = V(40, 0.2, 0), BATTLE = V(0, 16, 70);
let waterfallState = () => {};
function gorgeFX(t, strong = 1) {
  show(X.fall, X.pool); X.fall.position.set(40, 9.6, -6.9); X.fall.at(t, 1.4);
  X.pool.position.set(40, -1.35, -2);
  puffsAt(smoke, t, [{ at: [40, -1.2, -6.3], t0: -30, n: 30, r: 3.2, up: 1.0, s: 2.6, life: 1e9, loop: 3.2, k: 1.2 }]);
  smoke.material.color.set('#f4fbff'); smoke.material.opacity = 0.55 * strong;
  mistAt(t, { center: V(40, -1, -4), radius: 9, y: 0.2, height: 2.5, w: 10, opacity: 0.35, color: '#e8f4f8', n: 10 });
}
function heavenClouds(t, c = V(0, 0, 0)) { if (window.__noMist) return; mistAt(t, { center: c.clone().add(V(0, -6, -40)), radius: 40, y: -4, height: 1, w: 14, opacity: 0.15, color: '#fff6e6', n: 8, drift: 0.5 }); }

export const SHOTS = {
  // ---------------------------------------------------------------- 0 title: the staff spins across the screen in a flash and slams down
  title: {
    stage() { hideAll(); show(X.sets.heaven, X.props.staff); applyLook(LOOKS.sky, V(0, 6, 62), 12); bloom.strength = 0.7; },
    update(u) {
      const s = X.props.staff, k = smooth(0.0, 0.5, u), ang = lerp(-PI * 5.5, 0, ease.out(k));
      s.position.set(lerp(-7, 0, ease.out(k)), lerp(9.4, 6.9, ease.out(k)) + (u > 0.5 ? -0.15 * Math.exp(-(u - 0.5) * 9) * Math.sin((u - 0.5) * 40) : 0), 62);
      s.rotation.set(0, 0, ang); s.scale.setScalar(3.6);
    },
    fx(u, t) {
      sparksAt(t, { mode: 'burst', at: V(0, 3.0, 62.5), t0: window.__shotT0 + 0.52, n: 260, power: 6, size: 0.12, color: '#ffe08a', life: 1.6 });
      streaksAt(t, V(1, -0.3, 0), { amount: 1 - smooth(0.3, 0.6, u), len: 4, spread: 4, speed: 60, opacity: 0.6, color: '#ffe8b0' });
      X.glows.set([{ at: X.props.staff.position.clone(), s: lerp(2, 7, Math.exp(-(((u - 0.52) / 0.12) ** 2))), col: '#ffd27a', a: 0.6 + 0.4 * Math.exp(-(((u - 0.52) / 0.12) ** 2)), depth: false }]);
      heavenClouds(t, V(0, 0, 50));
    },
    cam(u) { return { pos: V(0, 5.9 + u * 0.08, 70.5 - u * 0.4), look: V(0, 6.5, 60), fov: 44, focus: 8, ap: 0.0005, shake: u > 0.5 && u < 0.85 ? 0.004 * (1 - (u - 0.5) / 0.35) : 0 }; },
  },
  // ---------------------------------------------------------------- 1 Flower-Fruit Mountain vista
  vista: {
    stage() { hideAll(); show(X.sets.mountain, X.props.egg); applyLook(LOOKS.mountain, V(0, 0, 0), 30, { sun: [0.45, 0.32, -0.8] }); },
    update(u, t) { const e = X.props.egg; e.position.copy(EGG()); e.scale.setScalar(1.25); e.getObjectByName('ShellTop').visible = false; e.getObjectByName('ShellBot').visible = false; },
    fx(u, t) { gorgeFX(t); petalsAt(t, { amount: 0.5, wind: V(1.4, 0, 0.4), box: [26, 14, 26], size: 2.2 });
      mistAt(t, { center: V(0, -10, 0), radius: 70, y: 0, height: 8, w: 60, opacity: 0.5, color: '#eaf0ee', n: 18, drift: 0.8 });
      shaftsAt(t, { list: [[-6, 14, -14, 4, 30], [8, 14, -20, 5, 34], [20, 14, -10, 3, 28]], color: '#fff2d0', opacity: 0.08, dir: V(-0.45, -1, 0.7) }); },
    cam(u, D) { const k = ease.io(clamp01(u / (D + 0.5)));
      return { pos: lerpV(V(26, 18, 46), V(9, 6.5, 19), k), look: lerpV(V(4, 0, -6), V(0, 1.5, 0), k), fov: 46, focus: 30, ap: 0.0002 }; },
  },
  // ---------------------------------------------------------------- 2 the stone egg glows and cracks
  egg: {
    stage() { hideAll(); show(X.sets.mountain, X.props.egg); applyLook(LOOKS.mountain, V(0, 1, 0), 8, { sun: [0.45, 0.32, -0.8], exp: 0.98 }); bloom.strength = 0.8; },
    update(u, t, D) { const e = X.props.egg; e.position.copy(EGG()); e.scale.setScalar(1.25); e.rotation.set(0, 0.4, 0);
      e.getObjectByName('ShellTop').visible = false; e.getObjectByName('ShellBot').visible = false;
      const k = smooth(0, D, u); X.crackMat.emissiveIntensity = 2 + 10 * k * k + 3 * Math.sin(t * 20) * k;
      e.position.x += Math.sin(t * 61) * 0.02 * k * k; },
    fx(u, t, D) { const k = smooth(0, D, u); X.glows.set([{ at: EGG().add(V(0, 0.9, 0.2)), s: 2 + 5 * k, col: '#ffcf6a', a: 0.3 + 0.6 * k }]);
      sparksAt(t, { mode: 'orbit', at: EGG().add(V(0, 0.3, 0)), n: Math.floor(60 + 200 * k), size: 0.06, color: '#ffe08a' });
      petalsAt(t, { amount: 0.35, wind: V(1, 0, 0.3), box: [10, 6, 10], size: 1.4 });
      shaftsAt(t, { list: [[1, 6, -3, 1.4, 12], [-2.5, 6, -1, 1.1, 11]], color: '#fff0c8', opacity: 0.09, dir: V(-0.45, -1, 0.7) }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const e = EGG();
      return { pos: lerpV(V(2.9, e.y + 1.25, 4.6), V(1.7, e.y + 1.0, 3.1), k), look: e.clone().add(V(0, 0.85, 0)), fov: 40, focus: lerp(5.3, 3.5, k), ap: 0.003, shake: 0.0012 * k * k }; },
  },
  // ---------------------------------------------------------------- 3 the egg bursts; the monkey rises
  burst: {
    stage() { hideAll(); show(X.sets.mountain, X.props.egg, W()); applyLook(LOOKS.mountain, V(0, 1, 0), 8, { sun: [0.45, 0.32, -0.8] }); bloom.strength = 0.8; },
    update(u, t) {
      const e = X.props.egg, B = 0.12; e.position.copy(EGG()); e.scale.setScalar(1.25); e.rotation.set(0, 0.4, 0);
      const pre = u < B; e.getObjectByName('EggWhole').visible = pre; e.getObjectByName('EggCracks').visible = pre;
      const top = e.getObjectByName('ShellTop'), bot = e.getObjectByName('ShellBot'); top.visible = bot.visible = !pre;
      const a = Math.max(0, u - B); top.position.set(-a * 1.6, a * 3.4 - 4.9 * a * a, -a * 1.2); top.rotation.set(-a * 5, 0, a * 3);
      bot.position.set(0, 0, 0); bot.scale.set(1 + 0.15 * smooth(0, 0.2, a), 1, 1 + 0.15 * smooth(0, 0.2, a));
      const r = W(); place(r, 0, EGG().y + 0.02, 0, 0.25);
      const k = ease.outBack(clamp01((u - 0.35) / 0.75));
      wk(mixPose(CROUCH, RISE, k), u < 0.9 ? 'shock' : 'grin', t, { curl: lerp(0.2, 0.9, k) });
      r.root.visible = u > B * 0.6;
    },
    fx(u, t) { const T0 = window.__shotT0 + 0.12;
      sparksAt(t, { mode: 'burst', at: EGG().add(V(0, 0.9, 0)), t0: T0, n: 400, power: 6, size: 0.1, color: '#ffe08a', life: 1.8 });
      puffsAt(dust, t, [{ at: [EGG().x, EGG().y + 0.3, 0], t0: T0, n: 26, r: 2.4, up: 0.8, s: 1.3, life: 1.6 }]); dust.material.color.set('#f6e8c8');
      grade.uniforms.flash.value = 0.9 * Math.exp(-(((u - 0.12) / 0.08) ** 2)); grade.uniforms.flashCol.value.set('#fff2c0');
      X.glows.set([{ at: EGG().add(V(0, 1.0, 0)), s: 7 * Math.exp(-Math.max(0, u - 0.12) * 2.5), col: '#ffd27a', a: 0.9 }]);
      petalsAt(t, { amount: 0.8, swirl: 0.9, center: EGG().add(V(0, 1, 0)), box: [8, 5, 8], size: 1.6, wind: V(2, 0.5, 1) }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const e = EGG();
      return { pos: lerpV(V(0.5, e.y + 0.9, 4.2), V(0.9, e.y + 0.75, 3.3), k), look: e.clone().add(V(0, lerp(0.9, 1.35, k), 0)), fov: 42, focus: 3.6, ap: 0.0025, shake: 0.006 * Math.exp(-Math.max(0, u - 0.12) * 4) * (u > 0.12 ? 1 : 0) }; },
    rigs: ['wukong'], wind: V(0.5, 0.3, 0.6),
  },
  // ---------------------------------------------------------------- 4 golden light shoots from his eyes up to Heaven
  eyes: {
    stage() { hideAll(); show(X.sets.mountain, W()); applyLook(LOOKS.mountain, V(0, 1, 0), 6, { sun: [0.45, 0.32, -0.8] }); bloom.strength = 0.6; },
    update(u, t) { const r = W(); place(r, 0, EGG().y + 0.02, 0, 0.25); wk(addPose(RISE, { hd: [-0.45, 0, 0], nk: [-0.2, 0, 0] }), 'shock', t, { curl: 0.9 }); },
    fx(u, t) { const r = W(); r.head.updateMatrixWorld(true); const L = smooth(0, 0.5, u) * 70;
      const eyes = [-1, 1].map((s) => r.head.localToWorld(V(s * 0.052, 0.171, 0.2)));
      const up = toWorld(r, [0, 1, 0]).sub(toWorld(r, [0, 0, 0])).normalize().add(dirWorld(r, [0, 0, 1]).multiplyScalar(-0.3)).normalize();
      X.beams.set(eyes.flatMap((e) => [{ from: e, to: e.clone().addScaledVector(up, L), w: 0.035, col: '#fff0b0', a: 0.9 }, { from: e, to: e.clone().addScaledVector(up, L), w: 0.14, col: '#ffb840', a: 0.35 }]));
      X.glows.set(eyes.map((e) => ({ at: e.clone().addScaledVector(up, 0.05), s: 0.12 + 0.02 * Math.sin(t * 30), col: '#fff4c0', a: 0.9, depth: false })));
      sparksAt(t, { mode: 'rise', at: EGG().add(V(0, 1.2, 0)), n: 120, box: [3, 3, 3], speed: 1.5, size: 0.05 }); },
    cam(u, D) { const r = W(); const h = toWorld(r, [0, 1.75, 0]); const k = ease.io(clamp01(u / D));
      return { pos: toWorld(r, [lerp(0.4, 0.3, k), lerp(2.35, 2.25, k), lerp(1.5, 1.25, k)]), look: h.clone().add(V(0, 0.02, 0)), fov: 42, focus: 1.1, ap: 0.003, shake: 0.0015 }; },
    rigs: ['wukong'], wind: V(0.3, 0.8, 0.3),
  },
  // ---------------------------------------------------------------- 5 the heavenly court looks down, startled
  court: {
    stage() { hideAll(); show(X.sets.heaven); applyLook(LOOKS.heaven, V(0, 0, -9), 14); bloom.strength = 0.8; },
    update(u, t) {
      const em = X.crowds.emperor; em.visible = true; const jolt = 0.04 * Math.exp(-u * 4) * Math.sin(u * 30);
      setCrowd(em, 0, V(0, 0.3, -8.2), 0.1, 1.05, -0.08 + jolt);
      const ca = X.crowds.courtA, cb = X.crowds.courtB; ca.visible = cb.visible = true;
      [[-1.5, -7.2, 0.4], [1.6, -7.0, -0.3], [-3.0, -6.4, 0.6], [3.1, -6.6, -0.5]].forEach(([x, z, y], i) => setCrowd(i % 2 ? cb : ca, Math.floor(i / 2), V(x, 0.3, z), y, 1, -0.1 + jolt * (i + 1)));
      hideCrowdFrom(ca, 2); hideCrowdFrom(cb, 2);
    },
    fx(u, t) { const L = 80; X.beams.set([{ from: V(-6, -10, -30), to: V(-4.5, L, -36), w: 0.6, col: '#fff0b0', a: 0.6 }, { from: V(-4.6, -10, -30), to: V(-3.1, L, -36), w: 0.6, col: '#fff0b0', a: 0.6 },
      { from: V(-6, -10, -30), to: V(-4.5, L, -36), w: 2, col: '#ffb840', a: 0.2 }, { from: V(-4.6, -10, -30), to: V(-3.1, L, -36), w: 2, col: '#ffb840', a: 0.2 }]);
      heavenClouds(t, V(0, 0, -10)); sparksAt(t, { mode: 'rise', at: V(0, 0, -8), n: 120, box: [10, 5, 8], speed: 0.4, size: 0.05 }); },
    cam(u, D) { const k = ease.out(clamp01(u / D)); return { pos: lerpV(V(1.6, 1.3, 0.4), V(1.2, 1.25, -1.4), k), look: V(-0.6, 2.0, -8), fov: 40, focus: 7.5, ap: 0.0012, shake: 0.002 * Math.exp(-u * 3) }; },
  },
  // ---------------------------------------------------------------- 6 the dare: he leaps through the waterfall
  leap: {
    stage() { hideAll(); show(X.sets.mountain, W()); applyLook(LOOKS.mountain, V(40, 0, -1), 14, { sun: [0.6, 0.5, -0.4] }); },
    update(u, t, D) {
      const r = W(); const s = slowmo(u, 1.0, 0.35, 0.3); const T0 = 0.45, T1 = 1.45;
      if (s < T0) { const p = V(40, -0.6, lerp(5.6, 4.6, s / T0)); place(r, p.x, p.y, p.z, PI); wk(RUN(s), 'grin', t, { curl: 0.5 }); }
      else { const a = clamp01((s - T0) / (T1 - T0)); const p = V(40, -0.6 + 4.2 * Math.sin(a * PI * 0.8) - (a > 0.7 ? (a - 0.7) * 1.5 : 0), lerp(4.6, -6.9, a));
        place(r, p.x, p.y, p.z, PI); r.root.rotation.x = lerp(-0.2, 0.9, a); wk(mixPose(RUN(T0), LEAP, ease.out(clamp01(a * 3))), 'laugh', t, { curl: 0.2, wave: 0.3 }); r.root.visible = p.z > -6.7; }
      const L = []; for (let i = 0; i < 9; i++) { const ang = -1.2 + i * 0.3; L.push({ x: 40 + Math.sin(ang) * (2.6 + (i % 2) * 0.8), y: -0.62 - (i % 3) * 0.25, z: 5.2 + Math.cos(ang) * 1.4, yaw: PI + Math.sin(ang) * 0.4 }); }
      monkeysAt(L, t, 1);
    },
    fx(u, t) { gorgeFX(t); const s = slowmo(u, 1.0, 0.35, 0.3); const sT = window.__shotT0 + 1.2;
      puffsAt(dust, t, [{ at: [40, 3.0, -6.4], t0: sT, n: 26, r: 1.8, up: 0.6, s: 1.1, life: 1.2 }]); dust.material.color.set('#ffffff');
      sparksAt(t, { mode: 'rise', at: V(40, -1.2, -5), n: 160, box: [8, 6, 3], speed: -1.5, size: 0.05, color: '#e8f8ff' }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(43.2, 0.6, 10.5), V(42.6, 1.4, 9.0), k), look: lerpV(V(40.1, 1.6, 2.5), V(40, 3.6, -4.0), k), fov: 48, focus: 7, ap: 0.0008, shake: 0.001 }; },
    rigs: ['wukong'], wind: V(0.4, 0.4, 1.2),
  },
  // ---------------------------------------------------------------- 7 the hidden cave: crowned king of the monkeys
  cave: {
    stage() { hideAll(); show(X.sets.mountain, W()); applyLook(LOOKS.cave, V(80, 0, -3), 12, { hI: 1.5, exp: 1.2, hs: '#c8c0b0', hg: '#6a5a48' }); props2();
      fireLight.position.set(80.5, 2.6, 0.5); fireLight.intensity = 22; fireLight.distance = 18; fireLight.color.set('#ffa860');
      lampLights.forEach((L, i) => { L.position.set(80 + (i - 1) * 4.5, 2.6, -6 + (i === 1 ? 2 : 0)); L.intensity = 7; L.distance = 12; L.color.set(i === 1 ? '#a8d8ff' : '#ffb060'); });
      bloom.strength = 0.7; },
    update(u, t) {
      const r = W(); place(r, 80, 0.62, -5.9, 0);
      const k = ease.outBack(clamp01((u - 0.5) / 0.5));
      wk(mixPose(SIT_THRONE, { ...SIT_THRONE, ...FIST_UP }, k), u > 0.6 ? 'laugh' : 'grin', t, { curl: 0.7 });
      const L = []; for (let i = 0; i < 18; i++) { const row = Math.floor(i / 6), c = i % 6; const x = 80 + (c - 2.5) * 1.15 + (row % 2) * 0.5, z = -2.6 + row * 1.25;
        L.push({ x, y: 0.02, z, yaw: PI + (80 - x) * 0.08 }); }
      monkeysAt(L, t, 1);
    },
    fx(u, t) { shaftsAt(t, { list: [[78, 5, 2, 2.2, 12], [82, 5, 3, 1.8, 12], [80, 5, 5, 2.6, 13]], color: '#bfe4ff', opacity: 0.1, dir: V(0, -0.6, -1) });
      sparksAt(t, { mode: 'rise', at: V(80, 0, -3), n: 140, box: [10, 5, 8], speed: 0.4, size: 0.06, color: '#ffd890' });
      X.glows.set([{ at: V(80, 2.6, -5.4), s: 3.5, col: '#ffb860', a: 0.25 }]); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(80.9, 2.1, -0.4), V(80.5, 1.9, -1.8), k), look: lerpV(V(80, 1.3, -5.6), V(80, 1.4, -5.9), k), fov: 40, focus: lerp(8.5, 6.5, k), ap: 0.0015 }; },
    rigs: ['wukong'],
  },
  // ---------------------------------------------------------------- 8 dusk: even kings die (wide silhouette)
  sad1: {
    stage() { hideAll(); show(X.sets.mountain, W()); applyLook(LOOKS.dusk, V(5, 0, 4), 10, { sun: [-0.5, 0.08, -0.86] }); bloom.strength = 0.6; },
    update(u, t) { const r = W(); place(r, 4.6, groundY(X.sets.mountain, 4.6, 3.4), 3.4, PI + 0.5); wk(SAD_SIT, 'sad', t, { curl: 0.1, wave: 0.2, sway: 0.05 }); },
    fx(u, t) { petalsAt(t, { amount: 0.2, wind: V(0.5, 0, 0.2), box: [14, 8, 14], size: 1.6 }); mistAt(t, { center: V(0, -12, -10), radius: 60, y: 0, height: 8, w: 60, opacity: 0.5, color: '#e8a888', n: 16 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(9.8, 1.3, 11.8), V(9.0, 1.4, 10.6), k), look: V(4.4, 1.2, 3.2), fov: 38, focus: 9.5, ap: 0.0008 }; },
    rigs: ['wukong'], wind: V(0.4, 0, 0.2),
  },
  // ---------------------------------------------------------------- 9 close: a petal falls into his palm
  sad2: {
    stage() { hideAll(); show(X.sets.mountain, W()); applyLook(LOOKS.dusk, V(5, 0, 4), 6, { sun: [-0.5, 0.08, -0.86] }); bloom.strength = 0.6; },
    update(u, t) { const r = W(); place(r, 4.6, groundY(X.sets.mountain, 4.6, 3.4), 3.4, PI + 0.5); wk({ ...SAD_SIT, ...PALM_UP }, 'sad', t, { curl: 0.1, wave: 0.2, sway: 0.05 }); },
    fx(u, t, D) { const r = W(); const palm = gripWorld(r, 'R').add(V(0, 0.05, 0)); const k = clamp01(u / (D * 0.75));
      petalsAt(t, { amount: 0.08, wind: V(0.3, 0, 0.1), box: [6, 4, 6], size: 1.2 });
      X.glows.set([{ at: palm.clone().add(V(Math.sin(u * 3) * 0.15 * (1 - k), 1.2 * (1 - ease.out(k)), 0)), s: 0.12, col: '#ffb0c8', a: 0.9 }]); },
    cam(u, D) { const r = W(); const k = ease.io(clamp01(u / D));
      return { pos: toWorld(r, [lerp(0.5, 0.35, k), lerp(0.75, 0.72, k), lerp(1.4, 1.1, k)]), look: toWorld(r, [0, lerp(1.08, 1.02, k), 0.15]), fov: 40, focus: lerp(1.4, 1.1, k), ap: 0.004 }; },
    rigs: ['wukong'], wind: V(0.3, 0, 0.1),
  },
  // ---------------------------------------------------------------- 10 across the ocean on a raft
  raft: {
    stage() { hideAll(); show(X.sets.sea, X.sea, X.props.raft, W()); applyLook(LOOKS.sea, V(0, 0, 58), 10); X.sea.position.set(0, 0.25, 0); X.sea.setAmp(1.0); X.sea.refreshEnv(); },
    update(u, t) { const z = 58 - u * 2.2, bob = Math.sin(t * 1.4) * 0.1, roll = Math.sin(t * 1.1) * 0.06;
      const rf = X.props.raft; rf.position.set(0, 0.32 + bob, z); rf.rotation.set(Math.sin(t * 1.3) * 0.04, PI, roll);
      const r = W(); place(r, 0.1, 0.42 + bob, z - 0.2, PI); r.root.rotation.z = roll * 0.6; wk(LOOKOUT, 'grin', t, { curl: 0.6 }); },
    fx(u, t) { puffsAt(smoke, t, [{ at: [0, 0.4, 56.9 - (t - window.__shotT0) * 2.2], t0: -10, n: 16, r: 1.2, up: 0.5, s: 0.8, life: 1e9, loop: 1.2, k: 2 }]); smoke.material.color.set('#ffffff'); smoke.material.opacity = 0.4;
      mistAt(t, { center: V(0, 0, 0), radius: 120, y: 0.5, height: 4, w: 70, opacity: 0.3, color: '#e0e8f0', n: 14 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const z = 58 - u * 2.2;
      return { pos: V(lerp(-1.6, -1.1, k), 1.3 + Math.sin(u * 1.5) * 0.05, z - lerp(4.2, 3.2, k)), look: V(0.1, 1.35, z), fov: 42, focus: 3.8, ap: 0.0012 }; },
    rigs: ['wukong'], wind: V(-0.3, 0.1, 1.6),
  },
  // ---------------------------------------------------------------- 11 he finds a master in a misty mountain temple
  master: {
    stage() { hideAll(); show(X.sets.sea, X.sea, W(), X.rigs.master); applyLook(LOOKS.morning, V(0, 6, -1), 10); X.sea.position.set(0, 0.25, 0); X.sea.refreshEnv(); },
    update(u, t) { const y = 6.15; const m = X.rigs.master; place(m, 0, y, -2.4, 0);
      pose(m, breathe(mixPose(M_HANDS, M_TEACH, ease.io(clamp01((u - 0.2) / 0.6))), t)); setFace(m, null);
      const ic = X.sets.sea.getObjectByName('Incense'); if (ic) ic.visible = false; const r = W(); place(r, 0, y, 0.15, PI); wk(BOW, 'grin', t, { curl: 0.35, sway: 0.15 }); },
    fx(u, t) { shaftsAt(t, { list: [[-2, 12, -4, 2.2, 14], [2, 12, -2, 1.6, 13], [0, 12, 1, 1.8, 13]], color: '#fff0d0', opacity: 0.1, dir: V(-0.5, -1, -0.4) });
      mistAt(t, { center: V(0, 5, 0), radius: 18, y: 0.6, height: 2.5, w: 16, opacity: 0.35, color: '#f4ece4', n: 14 });
      embersAt(t, { at: V(0, 7.1, 1.8), n: 40, rise: 1.0, spread: 0.2, height: 2, color: '#d8c8b0', size: 0.05 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(3.4, 7.3, 2.2), V(2.7, 7.25, 1.5), k), look: V(0, 7.2, -1.1), fov: 40, focus: 4.0, ap: 0.0015 }; },
    rigs: ['wukong', 'master'], wind: V(0.3, 0, 0.2),
  },
  // ---------------------------------------------------------------- 12 seventy-two transformations: bird, fish, tree
  transform: {
    stage() { hideAll(); show(X.sets.sea, X.sea, X.rigs.master); applyLook(LOOKS.morning, V(0, 6, -1), 10); X.sea.position.set(0, 0.25, 0); X.sea.refreshEnv(); bloom.strength = 0.6; },
    update(u, t, D) { const y = 6.15; const m = X.rigs.master; place(m, 0, y, -3.6, 0); pose(m, breathe(M_HANDS, t)); setFace(m, null);
      const T = [0.42, 1.05, 1.7, 2.3]; const r = W(); const ic = X.sets.sea.getObjectByName('Incense'); if (ic) ic.visible = false; const ph = u < T[0] ? 0 : u < T[1] ? 1 : u < T[2] ? 2 : u < T[3] ? 3 : 4;
      r.root.visible = ph === 0 || ph === 4; place(r, 0, y, 0, 0); r.root.visible = ph === 0 || ph === 4;
      wk(ph === 0 ? MUDRA : CHEEKY, ph === 0 ? 'grin' : 'laugh', t, { curl: 0.7 });
      const b = X.props.bird, f = X.props.fish, tr = X.props.tree; b.visible = ph === 1; f.visible = ph === 2; tr.visible = ph === 3;
      if (ph === 1) { const a = u - T[0]; b.position.set(Math.sin(a * 5) * 1.2, y + 1.2 + a * 0.8, Math.cos(a * 5) * 0.8); b.rotation.set(0, a * 5 + PI / 2, Math.sin(a * 5) * 0.4); b.scale.setScalar(1.6);
        const w1 = b.getObjectByName('Wing-1') || b.getObjectByName('Wing_1'), w2 = b.getObjectByName('Wing1'); if (w1) w1.rotation.z = Math.sin(t * 30) * 0.7; if (w2) w2.rotation.z = -Math.sin(t * 30) * 0.7; }
      if (ph === 2) { const a = (u - T[1]) / (T[2] - T[1]); f.position.set(lerp(-1, 1, a), y + 0.3 + Math.sin(a * PI) * 1.6, 0.3); f.rotation.set(Math.cos(a * PI) * 1.0, PI / 2, Math.sin(t * 25) * 0.3); f.scale.setScalar(1.3); }
      if (ph === 3) { tr.position.set(0, y, 0); tr.scale.setScalar(1.0 + 0.05 * Math.sin(t * 8)); tr.rotation.set(0, 0.6, Math.sin(t * 2) * 0.04); }
    },
    fx(u, t) { const T = [0.42, 1.05, 1.7, 2.3], T0 = window.__shotT0, y = 6.15;
      puffsAt(dust, t, T.map((x) => ({ at: [0, y + 0.9, 0], t0: T0 + x - 0.05, n: 10, r: 1.2, up: 0.6, s: 0.9, life: 0.6 }))); dust.material.color.set('#ffffff');
      let fl = 0; for (const x of T) fl = Math.max(fl, 0.5 * Math.exp(-(((u - x) / 0.06) ** 2))); grade.uniforms.flash.value = fl; grade.uniforms.flashCol.value.set('#fff6d8');
      const near = T.reduce((a, x) => (u >= x - 0.05 && x > a ? x : a), -10);
      sparksAt(t, { mode: 'burst', at: V(0, y + 1, 0), t0: T0 + near, n: 160, power: 3, size: 0.07, color: '#ffe8a0', life: 0.7 });
      mistAt(t, { center: V(0, 5, 0), radius: 18, y: 0.6, height: 2.5, w: 16, opacity: 0.3, color: '#f4ece4', n: 12 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(0.6, 7.25, 4.4), V(-0.4, 7.4, 3.8), k), look: V(0, 7.15, -0.2), fov: 42, focus: 4.2, ap: 0.001 }; },
    rigs: ['wukong', 'master'], wind: V(0.3, 0, 0.2),
  },
  // ---------------------------------------------------------------- 13 the cloud somersault
  somersault: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud); applyLook(LOOKS.sky, V(0, 16, 46), 10, { sun: [0.5, 0.3, 0.7] }); bloom.strength = 0.5; },
    update(u, t) { const r = W(); const fl = clamp01(u / 0.45), go = Math.max(0, u - 0.5);
      const p = V(0, 16 + Math.sin(fl * PI) * 1.6, 46 - go * go * 60 - go * 6);
      place(r, p.x, p.y, p.z, PI); r.root.rotation.x = -fl * PI * 2;
      wk(fl < 1 ? mixPose(LEAP, CROUCH, Math.sin(fl * PI)) : SURF, 'laugh', t, { curl: 0.3, wave: 0.4 });
      cloudUnder(X.props.cloud, fl < 1 ? V(0, 16, 46) : p, 2.4, t); },
    fx(u, t) { const go = Math.max(0, u - 0.5); const T0 = window.__shotT0;
      const tr = []; for (let i = 0; i < 10; i++) { const a = go - i * 0.06; if (a < 0) continue; tr.push({ at: [0, 16, 46 - a * a * 60 - a * 6], t0: T0 + 0.5 + a, n: 4, r: 0.6, up: 0.1, s: 1.6, life: 1.4 }); }
      puffsAt(smoke, t, tr); smoke.material.color.set('#ffffff'); smoke.material.opacity = 0.7;
      streaksAt(t, V(0, 0, -1), { amount: smooth(0.5, 0.7, u), len: 6, spread: 5, speed: 70, opacity: 0.45, color: '#fff2d0' }); heavenClouds(t, V(0, 0, 40)); },
    cam(u, D) { const go = Math.max(0, u - 0.5); const tgt = V(0, 16.6, 46 - Math.min(go, 0.45) * Math.min(go, 0.45) * 60 - Math.min(go, 0.45) * 6);
      return { pos: V(3.4, 16.9, 50.2 - Math.min(go, 0.7) * 6), look: tgt, fov: 44, focus: 5, ap: 0.0006, shake: 0.002 * smooth(0.45, 0.6, u) }; },
    rigs: ['wukong'], wind: V(0, 0.4, 2.5),
  },
  // ---------------------------------------------------------------- 14 the Dragon King's palace: he lifts the iron pillar
  palace: {
    stage() { hideAll(); show(X.sets.palace, W(), X.rigs.dragonking, X.props.pillar); applyLook(LOOKS.under, V(0, 2, 4), 14); bloom.strength = 0.7; },
    update(u, t, D) { const lift = ease.inBack(clamp01((u - 0.7) / 1.1)) * 1.4; const pl = X.props.pillar; pl.scale.setScalar(6);
      pl.position.set(0, 0.9 + 5.1 + Math.max(0, lift), 4); pl.rotation.set(0, 0, Math.sin(t * 18) * 0.004 * smooth(0.5, 1, u));
      X.pillarMats.forEach((m) => (m.emissiveIntensity = 0.15 + 1.4 * smooth(0.6, 2.0, u)));
      const r = W(); place(r, 0.0, 0.9 + Math.max(0, lift) * 0.6, 4.42, PI);
      wk(mixPose(LIFT, LIFT_UP, ease.io(clamp01((u - 0.8) / 1.0))), u > 0.9 ? 'laugh' : 'angry', t, { curl: 0.6 });
      const dk = X.rigs.dragonking; place(dk, -1.0, 0, 6.8, 2.6); pose(dk, breathe(mixPose(P({}), DK_SHOCK, ease.outBack(clamp01((u - 1.0) / 0.4))), t)); setFace(dk, null); },
    fx(u, t) { sparksAt(t, { mode: 'rise', at: V(0, 0, 4), n: 260, box: [14, 10, 12], speed: 1.0, size: 0.07, color: '#d8ffff' });
      shaftsAt(t, { list: [[-3, 12, 0, 3, 24], [3, 12, 6, 2.5, 22], [0, 12, -6, 4, 26], [6, 12, -2, 2, 20]], color: '#bff8ff', opacity: 0.12, dir: V(0.15, -1, 0.2) });
      X.glows.set([{ at: V(0, 3.5, 4.2), s: 3 + 3 * smooth(0.8, 2, u), col: '#ffcc66', a: 0.2 + 0.4 * smooth(0.8, 2, u) }]);
      puffsAt(dust, t, [{ at: [0, 0.9, 4], t0: window.__shotT0 + 1.4, n: 16, r: 2, up: 0.5, s: 1.2, life: 1.4 }]); dust.material.color.set('#c8e8e0'); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(2.4, 1.3, 11.8), V(2.0, 1.2, 10.4), k), look: V(-0.4, 2.0, 5.2), fov: 46, focus: 7, ap: 0.0008, shake: 0.002 * smooth(1.2, 2.0, u) }; },
    rigs: ['wukong', 'dragonking'], wind: V(0.2, 0.6, 0.2),
  },
  // ---------------------------------------------------------------- 15 the pillar shrinks into a golden staff... tucked behind his ear
  shrink: {
    stage() { hideAll(); show(X.sets.palace, W(), X.props.pillar); applyLook(LOOKS.under, V(0, 2, 4), 8); bloom.strength = 0.9; },
    update(u, t, D) { const r = W(); place(r, 0.0, 0.9, 4.42, PI); const k = ease.io(clamp01(u / 0.6)), e = ease.io(clamp01((u - 0.7) / 0.45));
      const p = mixPose(HOLD_STAFF, EAR, e); wk(p, 'grin', t, { curl: 0.7 });
      const pl = X.props.pillar; X.pillarMats.forEach((m) => (m.emissiveIntensity = 1.6 * (1 - k) + 0.3));
      if (u < 0.7) { const s = lerp(6, 1, k); const g = gripWorld(r, 'R'); pl.scale.setScalar(s * 0.84);
        placeProp(pl, g, V(0, 1, 0), V(0, 0, 1), s * 0.84); pl.rotation.y = u * 3; }
      else { const s = lerp(0.84, 0.06, e); const d = dirWorld(r, [0, 1, 0.1]).applyAxisAngle(V(0, 1, 0), 0); const g = gripWorld(r, 'R');
        placeProp(pl, g, d.clone().applyAxisAngle(dirWorld(r, [0, 0, 1]), e * PI * 4), V(0, 0, 1), s); }
    },
    fx(u, t) { const r = W(); X.glows.set([{ at: gripWorld(r, 'R'), s: 1.4 * (1 - smooth(0.4, 0.8, u)) + 0.4 * Math.exp(-(((u - 1.1) / 0.06) ** 2)), col: '#ffd070', a: 0.9 }]);
      sparksAt(t, { mode: 'orbit', at: gripWorld(r, 'R').add(V(0, -0.8, 0)), n: 180, size: 0.05, color: '#ffe8a0' }); },
    cam(u, D) { const r = W(); const k = ease.io(clamp01(u / D));
      return { pos: toWorld(r, [lerp(-0.7, -0.45, k), lerp(1.55, 1.6, k), lerp(1.7, 1.15, k)]), look: toWorld(r, [-0.1, lerp(1.3, 1.6, k), 0]), fov: 42, focus: 1.6, ap: 0.003 }; },
    rigs: ['wukong'], wind: V(0.2, 0.6, 0.2),
  },
  // ---------------------------------------------------------------- 16 a staff that grows to the size of a mountain
  grow: {
    stage() { hideAll(); show(X.sets.mountain, W(), X.props.staff); applyLook(LOOKS.mountain, V(2, 0, 2), 12, { sun: [0.3, 0.55, -0.7] }); bloom.strength = 0.7; },
    update(u, t, D) { const r = W(); place(r, 2.2, groundY(X.sets.mountain, 2.2, 2.4), 2.4, -0.5); wk(PLANT, u > 0.6 ? 'laugh' : 'grin', t, { curl: 0.8 });
      const s = X.props.staff; const k = ease.in(clamp01(u / (D - 0.2))); const sc = lerp(0.84, 140, k);
      const base = gripWorld(r, 'R').add(V(0, -0.6, 0)); base.y = groundY(X.sets.mountain, 2.2, 2.4) - 0.1;
      s.scale.set(lerp(0.84, 7, k), sc, lerp(0.84, 7, k)); s.rotation.set(0, 0, 0); s.position.set(gripWorld(r, 'R').x, base.y + 0.85 * sc, gripWorld(r, 'R').z); },
    fx(u, t, D) { const k = clamp01(u / (D - 0.2)); const T0 = window.__shotT0;
      puffsAt(dust, t, [{ at: [2.0, 0.1, 2.6], t0: T0 + 0.25, n: 26, r: 3, up: 0.6, s: 1.6, life: 2.2 }]); dust.material.color.set('#d8c8a8');
      petalsAt(t, { amount: 0.6, swirl: 1.5, center: V(2, 1, 2.4), box: [10, 6, 10], size: 1.6, wind: V(1, 1, 0.5) });
      sparksAt(t, { mode: 'rise', at: V(2, 0, 2.4), n: 160, box: [3, 40 * k, 3], speed: 20, size: 0.08, color: '#ffe8a0' }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const lk = lerp(1.2, 30, k * k * k);
      return { pos: V(5.0, 0.6, 9.0), look: V(2.2, lk, 2.4), fov: 56, focus: 4.5, ap: 0.0006, shake: 0.004 * smooth(0.2, 1.0, u) }; },
    rigs: ['wukong'], wind: V(0.5, 0.8, 0.5),
  },
  // ---------------------------------------------------------------- 17 Heaven offers him a job
  heaven: {
    stage() { hideAll(); props2(); show(X.sets.heaven, W(), X.rigs.official, scroll); applyLook(LOOKS.heaven, V(0, 0, -6), 10); },
    update(u, t) { const of = X.rigs.official; place(of, -0.6, 0.3, -6.1, PI / 2 - 0.3); pose(of, breathe(OFFER, t)); setFace(of, null);
      const g = gripWorld(of, 'R').lerp(gripWorld(of, 'L'), 0.5); scroll.position.copy(g); scroll.rotation.set(0, of.root.rotation.y, 0);
      const r = W(); place(r, 0.62, 0.3, -5.9, -PI / 2 + 0.3); wk(u < 0.9 ? STAND : CHEEKY, 'grin', t, { curl: 0.8 }); },
    fx(u, t) { heavenClouds(t, V(0, 0, -6)); sparksAt(t, { mode: 'rise', at: V(0, 0.2, -7), n: 100, box: [10, 5, 8], speed: 0.4, size: 0.05 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(0.3, 1.45, -0.4), V(0.15, 1.5, -1.4), k), look: V(0, 1.4, -6.2), fov: 40, focus: 4, ap: 0.0015 }; },
    rigs: ['wukong', 'official'], wind: V(0.4, 0, 0.3),
  },
  // ---------------------------------------------------------------- 18 ...minding the horses
  stable: {
    stage() { hideAll(); props2(); show(X.sets.heaven, W(), broom); applyLook(LOOKS.heaven, STABLE, 10, { sun: [0.5, 0.45, 0.6] }); },
    update(u, t) { const r = W(); place(r, -40.1, 0.35, 0.8, 0.1); wk(BROOM_SLUMP, 'sad', t, { curl: 0.0, wave: 0.2, sway: 0.1 });
      const g = gripWorld(r, 'R'); broom.position.copy(g).add(V(0, -0.35, 0.04)); broom.rotation.set(0.1, 0, -0.12);
      const hw = X.crowds.horseW, hb = X.crowds.horseB; hw.visible = hb.visible = true;
      [-4.2, -1.4, 1.4, 4.2].forEach((x, i) => setCrowd(i % 2 ? hb : hw, Math.floor(i / 2), V(-40 + x, 0.35, -3.4), Math.sin(t * 0.8 + i) * 0.15, 0.9, Math.sin(t * 2.1 + i * 2) * 0.03));
      hideCrowdFrom(hw, 2); hideCrowdFrom(hb, 2); },
    fx(u, t) { puffsAt(dust, t, [{ at: [-40, 0.4, -1], t0: -10, n: 10, r: 4, up: 0.15, s: 0.5, life: 1e9, loop: 4, k: 0.4 }]); dust.material.color.set('#e8d8a8'); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(-38.6, 1.35, 4.8), V(-39.2, 1.4, 3.7), k), look: V(-40.2, 1.3, -0.6), fov: 42, focus: lerp(4.2, 3.0, k), ap: 0.0012 }; },
    rigs: ['wukong'],
  },
  // ---------------------------------------------------------------- 19 he is insulted: kicks the bucket, fur on end
  insult: {
    stage() { hideAll(); props2(); show(X.sets.heaven, W(), broom); applyLook(LOOKS.heaven, STABLE, 8, { sun: [0.5, 0.45, 0.6] }); X.bucket = X.bucket || X.sets.heaven.getObjectByName('Bucket'); },
    update(u, t) { const r = W(); place(r, -40.1, 0.35, 0.8, 0.1); const k = ease.outBack(clamp01(u / 0.25)), kk = clamp01((u - 0.7) / 0.25);
      const p = u < 0.7 ? mixPose(BROOM_SLUMP, ANGRY, k) : mixPose(ANGRY, KICK, ease.snap(kk) * (1 - smooth(1.3, 1.8, u)));
      wk(p, 'angry', t, { curl: 1.0, wave: 1.5, sway: 0.5 });
      broom.visible = u < 0.7 || u > 3; const g = gripWorld(r, 'R'); broom.position.copy(g).add(V(0, -0.35, 0.04)); broom.rotation.set(0.1, 0, -0.12);
      if (X.bucket) { const a = Math.max(0, u - 0.82); X.bucket.position.set(2.5 + a * 3, 0.15 + Math.max(0, a * 5 - 6 * a * a), 2.5 - a * 4); X.bucket.rotation.set(a * 8, 0, a * 5); X.bucket.visible = true; } },
    fx(u, t) { grade.uniforms.flash.value = Math.max(0.35 * Math.exp(-(((u - 0.05) / 0.08) ** 2)), 0.3 * Math.exp(-(((u - 0.82) / 0.06) ** 2))); grade.uniforms.flashCol.value.set('#ff8a40');
      sparksAt(t, { mode: 'burst', at: toWorld(W(), [0, 1.8, 0]), t0: window.__shotT0 + 0.08, n: 120, power: 2.5, size: 0.06, color: '#ff9a40', life: 0.8 }); },
    cam(u, D) { const r = W(); const k = ease.out(clamp01(u / 0.35)); const kk = smooth(0.7, 1.2, u);
      return { pos: toWorld(r, [lerp(0.35, 0.2, k) + kk * 0.6, lerp(1.6, 1.55, k), lerp(1.8, 1.0, k) + kk * 1.6]), look: toWorld(r, [0, lerp(1.6, 1.5, k) - kk * 0.4, 0]), fov: 42, focus: lerp(1.8, 1.0, k) + kk * 1.6, ap: 0.003, shake: 0.004 * Math.exp(-u * 5) + 0.003 * Math.exp(-Math.max(0, u - 0.82) * 6) * (u > 0.82) }; },
    rigs: ['wukong'], wind: V(0, 0.8, 0),
  },
  // ---------------------------------------------------------------- 20 he eats the peaches of immortality
  peach: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.peach, X.props.peach2); applyLook(LOOKS.heaven, ORCH, 10, { sun: [-0.4, 0.5, -0.7] }); },
    update(u, t) { const r = W(); place(r, 40.3, 0.2, 0.9, 0.35); const bite = Math.sin(clamp01(u / 0.5) * PI * 0.5);
      const chew = Math.max(0, Math.sin(u * 5.5));
      wk(addPose(SIT_EAT, { hR: [0, -0.25 * (1 - chew), 0.08 * (1 - chew)] }, 1), chew > 0.6 ? 'grin' : 'laugh', t, { curl: 0.9 });
      const p1 = X.props.peach; p1.scale.setScalar(1.8); p1.position.copy(gripWorld(r, 'R')).add(dirWorld(r, [0, 0, 1]).multiplyScalar(0.06));
      const p2 = X.props.peach2; p2.scale.setScalar(1.8); const a = (u * 1.3) % 1; p2.position.copy(gripWorld(r, 'L')).add(V(0, Math.sin(a * PI) * 0.55, 0)); p2.rotation.set(u * 6, u * 4, 0); },
    fx(u, t) { petalsAt(t, { amount: 0.5, wind: V(0.6, 0, 0.2), box: [12, 7, 12], size: 1.8 }); heavenClouds(t, ORCH);
      shaftsAt(t, { list: [[38, 8, -2, 2, 16], [42, 8, 1, 1.6, 15]], color: '#fff0c8', opacity: 0.12, dir: V(0.4, -1, 0.7) }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: lerpV(V(42.0, 1.15, 3.6), V(41.5, 1.0, 2.9), k), look: V(40.35, 0.75, 0.9), fov: 42, focus: lerp(3.4, 2.5, k), ap: 0.0025 }; },
    rigs: ['wukong'],
  },
  // ---------------------------------------------------------------- 21 the Great Sage lands on the palace roof
  sage: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.staff); applyLook(LOOKS.heaven, V(0, 12, -28), 12, { sun: [-0.8, 0.35, 0.4], rays: 0.2, flare: 0.1 }); bloom.strength = 0.45;
      X.ridgeY = X.ridgeY || groundY(X.sets.heaven, 0, -28, true); },
    update(u, t) { const r = W(); const k = clamp01(u / 0.45); const y0 = X.ridgeY;
      place(r, 0, y0 + 2.5 * (1 - ease.out(k)) * (1 - k) + 0.0, -28, 0);
      const land = ease.outBack(clamp01((u - 0.4) / 0.45)); wk(mixPose(LEAP, HERO, k < 1 ? k : 1), 'grin', t, { curl: 0.9 });
      holdStaff(r, X.props.staff, HERO, 'R', V(0, 1, 0)); X.props.staff.position.y -= 0.55; },
    fx(u, t) { puffsAt(dust, t, [{ at: [0, X.ridgeY, -28], t0: window.__shotT0 + 0.42, n: 18, r: 1.6, up: 0.4, s: 1, life: 1.2 }]); dust.material.color.set('#fff2d8');
      sparksAt(t, { mode: 'burst', at: V(0, X.ridgeY + 0.2, -28), t0: window.__shotT0 + 0.42, n: 140, power: 3.5, size: 0.08, color: '#ffe08a', life: 1.2 }); heavenClouds(t, V(0, 0, -20)); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const y = X.ridgeY;
      return { pos: lerpV(V(4.2, y + 1.6, -20.5), V(3.4, y + 1.5, -22.0), k), look: V(0, y + 0.9, -28), fov: 40, focus: 15, ap: 0.0004, shake: 0.004 * Math.exp(-Math.max(0, u - 0.42) * 6) * (u > 0.42) }; },
    rigs: ['wukong'], wind: V(1.4, 0.2, 0.6),
  },
  // ---------------------------------------------------------------- 22 GREAT SAGE, EQUAL TO HEAVEN (name card)
  sage2: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.staff); applyLook(LOOKS.heaven, V(0, 12, -28), 8, { sun: [-0.8, 0.3, -0.5], rays: 0.3, flare: 0.3 }); bloom.strength = 0.5; X.ridgeY = X.ridgeY || groundY(X.sets.heaven, 0, -28, true); },
    update(u, t) { const r = W(); place(r, 0, X.ridgeY, -28, 0.2); wk(breathe(HERO, t, 2), 'grin', t, { curl: 0.9 }); holdStaff(r, X.props.staff, HERO, 'R', V(0, 1, 0)); X.props.staff.position.y -= 0.55; },
    fx(u, t) { heavenClouds(t, V(0, 0, -20)); sparksAt(t, { mode: 'rise', at: V(0, X.ridgeY - 1, -28), n: 140, box: [6, 5, 6], speed: 0.6, size: 0.06 }); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const y = X.ridgeY;
      return { pos: lerpV(V(0.9, y + 0.6, -25.0), V(0.6, y + 0.75, -25.8), k), look: V(0, y + 1.25, -28), fov: 42, focus: lerp(3.2, 2.4, k), ap: 0.002 }; },
    rigs: ['wukong'], wind: V(1.8, 0.3, 0.8),
  },
  // ---------------------------------------------------------------- 23 Heaven sends an army
  army: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud, X.props.staff); applyLook(LOOKS.sky, BATTLE, 22, { sun: [0.45, 0.35, 0.8] }); bloom.strength = 0.6; },
    update(u, t) { const r = W(); place(r, BATTLE.x, BATTLE.y, BATTLE.z, 0.6); wk(STAFF_POSE(), 'grin', t, { curl: 0.9 }); holdStaff(r, X.props.staff, STAFF_POSE()); cloudUnder(X.props.cloud, BATTLE, 2.4, t);
      soldiersAt(ring(t, lerp(13, 9, ease.io(clamp01(u / 2)))), t); },
    fx(u, t) { heavenClouds(t, BATTLE.clone().add(V(0, -6, 0))); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const a = lerp(0.3, -0.25, k);
      return { pos: BATTLE.clone().add(V(Math.sin(a) * 15, lerp(11, 7, k), Math.cos(a) * 15)), look: BATTLE.clone().add(V(0, 0.6, 0)), fov: 44, focus: 15, ap: 0.0003 }; },
    rigs: ['wukong'], wind: V(0.8, 0.2, 0.4),
  },
  // ---------------------------------------------------------------- 24 ...he beats all of them (spinning staff)
  fight: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud, X.props.staff); applyLook(LOOKS.sky, BATTLE, 12, { sun: [0.45, 0.35, 0.8] }); bloom.strength = 0.5; },
    update(u, t) { const r = W(); place(r, BATTLE.x, BATTLE.y, BATTLE.z, 0.6 + u * 2.2); cloudUnder(X.props.cloud, BATTLE, 2.4, t);
      wk(SPIN, 'laugh', t, { curl: 1.0, wave: 1.2 }); const g = gripWorld(r, 'R'); const ang = t * 16;
      placeProp(X.props.staff, g.clone().add(V(0, 0.1, 0)), V(Math.cos(ang), 0.12, Math.sin(ang)).normalize(), V(0, 1, 0), 0.84); X.props.staff.position.addScaledVector(V(Math.cos(ang), 0.12, Math.sin(ang)).normalize(), -0.7);
      soldiersAt(ring(t, 3.0, window.__shotT0 + 0.15, 0.09).filter((q) => Math.cos(Math.atan2(q.p.x - BATTLE.x, q.p.z - BATTLE.z)) < 0.3), t); },
    fx(u, t) { heavenClouds(t, BATTLE.clone().add(V(0, -6, 0))); streaksAt(t, V(1, 0, 0.3), { amount: 0.6, len: 3, spread: 4, speed: 30, opacity: 0.35, color: '#fff2d0' });
      sparksAt(t, { mode: 'burst', at: BATTLE.clone().add(V(0, 1.4, 0)), t0: window.__shotT0 + 0.2 + Math.floor(Math.max(0, t - window.__shotT0 - 0.2) / 0.36) * 0.36, n: 140, power: 4, size: 0.08, color: '#ffe08a', life: 0.5 }); },
    cam(u, D) { const a = 0.25 - u * 0.5; return { pos: BATTLE.clone().add(V(Math.sin(a) * 9.5, 3.4, Math.cos(a) * 9.5)), look: BATTLE.clone().add(V(0, 1.0, 0)), fov: 40, focus: 9.5, ap: 0.0012, shake: 0.002 }; },
    rigs: ['wukong'], wind: V(1.2, 0.4, 0.6),
  },
  // ---------------------------------------------------------------- 25 clones plucked from his fur
  clones: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud); applyLook(LOOKS.sky, BATTLE, 14, { sun: [0.45, 0.35, 0.8] }); bloom.strength = 0.5; },
    update(u, t) { const r = W(); place(r, BATTLE.x, BATTLE.y, BATTLE.z, 0.5); cloudUnder(X.props.cloud, BATTLE, 2.4, t);
      wk(u < 0.35 ? PLUCK : BLOW, u < 0.35 ? 'grin' : 'laugh', t, { curl: 0.9 });
      const c = X.crowds.clone; c.visible = u > 0.45; const k = ease.outBack(clamp01((u - 0.45) / 0.4));
      for (let i = 0; i < 8; i++) { const a = 0.5 + (i / 8) * PI * 2, R = lerp(0.5, 3.2 + (i % 2) * 1.2, k);
        setCrowd(c, i, BATTLE.clone().add(V(Math.sin(a) * R, Math.sin(t * 6 + i) * 0.08 + (i % 3) * 0.3, Math.cos(a) * R)), a + PI * 0.15, k + 0.001, 0, 0); }
      hideCrowdFrom(c, 8); soldiersAt(ring(t, 7.5, window.__shotT0 + 0.6, 0.05), t); },
    fx(u, t) { const T0 = window.__shotT0; puffsAt(dust, t, [{ at: [BATTLE.x, BATTLE.y + 1.4, BATTLE.z + 0.4], t0: T0 + 0.42, n: 30, r: 3.6, up: 0.4, s: 1.1, life: 0.9 }]); dust.material.color.set('#ffffff');
      sparksAt(t, { mode: 'burst', at: BATTLE.clone().add(V(0, 1.4, 0.3)), t0: T0 + 0.42, n: 260, power: 5, size: 0.08, color: '#ffe8a0', life: 1 }); heavenClouds(t, BATTLE.clone().add(V(0, -6, 0)));
      grade.uniforms.flash.value = 0.45 * Math.exp(-(((u - 0.45) / 0.07) ** 2)); },
    cam(u, D) { const k = ease.out(clamp01((u - 0.35) / 0.6)); return { pos: BATTLE.clone().add(V(lerp(1.1, 3.5, k), lerp(1.7, 4.2, k), lerp(2.4, 9.5, k))), look: BATTLE.clone().add(V(0, lerp(1.5, 0.8, k), 0)), fov: 44, focus: lerp(2.6, 9, k), ap: 0.001 }; },
    rigs: ['wukong'], wind: V(0.8, 0.3, 0.5),
  },
  // ---------------------------------------------------------------- 26 he laughs as soldiers tumble through the clouds
  laugh: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud, X.props.staff); applyLook(LOOKS.sky, BATTLE, 14, { sun: [0.45, 0.35, 0.8] }); bloom.strength = 0.5; },
    update(u, t) { const r = W(); place(r, BATTLE.x, BATTLE.y, BATTLE.z, 0.3); cloudUnder(X.props.cloud, BATTLE, 2.4, t);
      wk(addPose(LAUGH, { hips: [0, Math.abs(Math.sin(t * 9)) * 0.02, 0], ch: [-Math.abs(Math.sin(t * 9)) * 0.06, 0, 0] }), 'laugh', t, { curl: 1.0, wave: 1.5 });
      X.props.staff.visible = true; placeProp(X.props.staff, toWorld(r, [0.55, 0.0, -0.2]), dirWorld(r, [0.15, 1, -0.1]), V(0, 0, 1), 0.84);
      const L = []; for (let i = 0; i < 10; i++) L.push({ p: BATTLE.clone().add(V(-4 + i * 0.9, 3 - (i % 3), -4 - (i % 4))), yaw: hash(i) * 6, kind: i % 2 ? 'g' : 'c', v: i % 2, hit: window.__shotT0 - 0.6 + hash(i + 3) * 0.4, dir: V(hash(i) - 0.5, -0.6, -0.6).normalize() });
      soldiersAt(L, t);
      const c = X.crowds.clone; c.visible = true; for (let i = 0; i < 4; i++) setCrowd(c, i, BATTLE.clone().add(V(-3 + i * 2, 0.3 + Math.sin(t * 5 + i) * 0.1, -2.5 - (i % 2))), 0.3 + i, 1); hideCrowdFrom(c, 4); },
    fx(u, t) { heavenClouds(t, BATTLE.clone().add(V(0, -6, 0))); },
    cam(u, D) { const k = ease.io(clamp01(u / D)); const r = W();
      return { pos: toWorld(r, [lerp(0.6, 0.8, k), lerp(1.2, 1.3, k), lerp(2.6, 2.2, k)]), look: toWorld(r, [0, 1.25, 0]), fov: 42, focus: 2.6, ap: 0.0025 }; },
    rigs: ['wukong'], wind: V(0.8, 0.3, 0.5),
  },
  // ---------------------------------------------------------------- 27 then the Buddha offered him a bet... (vast golden hand in the clouds)
  hand: {
    stage() { hideAll(); show(X.sets.heaven, W(), X.props.cloud, X.props.staff, X.props.hand); applyLook(LOOKS.sky, BATTLE, 12, { sun: [0.15, 0.22, -1.0], sunI: 2.2, rays: 0.5, flare: 0.25, exp: 0.85, raysThr: 0.98 }); bloom.strength = 0.5; },
    update(u, t, D) { const r = W(); place(r, BATTLE.x, BATTLE.y, BATTLE.z, PI); cloudUnder(X.props.cloud, BATTLE, 2.4, t);
      wk(addPose(HERO, { hd: [-0.35, -0.25, 0], ch: [-0.1, 0, 0] }), 'shock', t, { curl: 0.4, wave: 0.4 }); holdStaff(r, X.props.staff, HERO, 'R', V(0, 1, 0)); X.props.staff.position.y -= 0.55;
      const h = X.props.hand; const k = ease.out(clamp01(u / (D * 0.9))); h.scale.setScalar(13); h.position.set(BATTLE.x, BATTLE.y - 22 + 26 * k, BATTLE.z - 75); h.rotation.set(-0.12, 0, 0); },
    fx(u, t) { heavenClouds(t, BATTLE.clone().add(V(0, -6, -20)));
      mistAt(t, { center: BATTLE.clone().add(V(0, -2, -60)), radius: 40, y: 0, height: 10, w: 60, opacity: 0.5, color: '#ffe0b0', n: 16, drift: 0.4 });
      },
    cam(u, D) { const k = ease.io(clamp01(u / D)); return { pos: BATTLE.clone().add(V(lerp(1.6, 1.1, k), lerp(1.0, 1.3, k), lerp(4.6, 3.4, k))), look: BATTLE.clone().add(V(-0.4, lerp(2.4, 4.6, k), -20)), fov: 46, focus: 4, ap: 0.0012 }; },
    rigs: ['wukong'], wind: V(0.4, 0.1, 1.0),
  },
  black: { stage() { hideAll(); }, update() {}, fx() {}, cam() { return { pos: V(0, 0, 10), look: V(0, 0, 0), fov: 40, focus: 10, ap: 0.0001 }; } },
};
const STAFF_POSE = () => P({ hips: [0, -0.12, 0], hR: [-0.18, 1.08, 0.3], hL: [0.18, 1.22, 0.26], eR: [-0.8, -0.6, -0.3], eL: [0.8, -0.6, -0.3], fL: [0.2, 0.09, 0.18], fR: [-0.2, 0.09, -0.2], sw: [0.6, 0.55, 0.5], hd: [0, -0.2, 0] });
// soldiers ringed around the battle point, each on its own cloud level; `hitT0` > 0 knocks the inner ones away in sequence
function ring(t, R, hitT0 = null, dt = 0.1) {
  const L = [];
  for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2 + 0.1, rr = R + (i % 3) * 1.3 + hash(i) * 0.5; const p = BATTLE.clone().add(V(Math.sin(a) * rr, (i % 4) * 0.5 - 0.6 + Math.sin(t * 1.5 + i) * 0.05, Math.cos(a) * rr));
    const hit = hitT0 != null && i % 3 === 0 ? hitT0 + (i / 3) * dt : null;
    L.push({ p, yaw: a + PI, kind: i % 2 ? 'g' : 'c', v: (i >> 1) % 2, hit, dir: V(Math.sin(a), 0.2, Math.cos(a)).normalize() }); }
  return L;
}
