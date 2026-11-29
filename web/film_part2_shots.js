// MONKEY KING Part 2 — shot staging, choreography, cameras and lighting.
import * as THREE from 'three';
import { V, lerp, lerpV, smooth, clamp01, hash, scene, camera, applyLook, grade, bloom, U, fx, sun, fireLight, lampLights, renderer } from '../reference/musashi/web/m1/engine.js';
import { P, REST, pose, track, mixPose, addPose, walkPose, breathe, ease, place, placeProp, gripWorld, toWorld, dirWorld } from '../reference/musashi/web/m1/rig.js';
import { petalsAt, petals, rainAt, rain, dust, smoke, puffsAt, mistAt, mist, shaftsAt, shafts, embersAt, embers, flame } from '../reference/musashi/web/m1/fxsys.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const X = {};
const PI = Math.PI;

// ------------------------------------------------------------------ looks (sky, fog, sun, grade) for this part
const LK = {
  heaven:  { top: '#2c3c8c', mid: '#c88a68', hor: '#f4b878', fog: '#e8b088', dens: 0.0030, base: 4, fall: 0.08, haze: 0.0003, sun: [0.0, 0.18, -1.0], sunC: '#ffcf80', sunI: 3.0, hs: '#e8c8b0', hg: '#a07050', hI: 0.9, exp: 0.95,
             lift: [0.03, 0.015, 0.03], gain: [1.08, 0.98, 0.86], sat: 1.15, rim: '#ffcf80', rimA: 0.7, rays: 0.3, flare: 0.35, cloud: 0.45, cloudC: '#f8dcc0', env: 0.5 },
  palm:    { top: '#2c3c8c', mid: '#c08068', hor: '#f0b070', fog: '#d8a080', dens: 0.0012, base: 20, fall: 0.06, haze: 0.0002, sun: [0.15, 0.3, -1.0], sunC: '#ffcf80', sunI: 3.2, hs: '#e8c8b0', hg: '#b08050', hI: 0.9, exp: 0.95,
             lift: [0.03, 0.015, 0.03], gain: [1.08, 0.98, 0.86], sat: 1.15, rim: '#ffcf80', rimA: 0.75, rays: 0.35, flare: 0.35, cloud: 0.45, cloudC: '#f8dcc0', env: 0.55 },
  shock:   { top: '#3a3a70', mid: '#a07080', hor: '#f0b080', fog: '#c89880', dens: 0.0040, base: 30, fall: 0.05, haze: 0.0008, sun: [0.15, 0.4, -1.0], sunC: '#ffc070', sunI: 3.0, hs: '#c0a8d0', hg: '#806040', hI: 0.85, exp: 1.0,
             lift: [0.03, 0.02, 0.05], gain: [1.06, 0.97, 0.92], sat: 1.05, rim: '#ffb060', rimA: 0.8, rays: 0.9, flare: 0.4, cloud: 0.6, env: 0.45 },
  storm:   { top: '#2a3040', mid: '#4a5060', hor: '#7a8090', fog: '#6a7080', dens: 0.0090, base: 0, fall: 0.03, haze: 0.0020, sun: [0.3, 0.5, -0.6], sunC: '#c8d0e0', sunI: 1.4, hs: '#8a96aa', hg: '#40444a', hI: 1.1, exp: 1.05,
             lift: [0.02, 0.03, 0.05], gain: [0.95, 1.0, 1.06], sat: 0.8, rim: '#c0d4ff', rimA: 0.45, rays: 0.0, flare: 0.0, cloud: 0.95, env: 0.3 },
  winter:  { top: '#6a84b0', mid: '#a8b8cc', hor: '#dde4ec', fog: '#c8d2de', dens: 0.0080, base: 0, fall: 0.05, haze: 0.0012, sun: [0.5, 0.35, -0.7], sunC: '#e8eeff', sunI: 2.2, hs: '#c8d8f0', hg: '#7a8090', hI: 1.1, exp: 1.02,
             lift: [0.02, 0.03, 0.06], gain: [0.95, 1.0, 1.08], sat: 0.8, rim: '#d8e4ff', rimA: 0.4, rays: 0.2, flare: 0.1, cloud: 0.7, env: 0.4 },
  spring:  { top: '#5a88c8', mid: '#a8c4e0', hor: '#f0e4d0', fog: '#d8dcd0', dens: 0.0040, base: 0, fall: 0.05, haze: 0.0006, sun: [0.55, 0.55, -0.5], sunC: '#fff0d8', sunI: 3.2, hs: '#d0e0ff', hg: '#6a7040', hI: 0.95, exp: 1.0,
             lift: [0.015, 0.02, 0.03], gain: [1.04, 1.0, 0.96], sat: 1.1, rim: '#fff0d8', rimA: 0.35, rays: 0.4, flare: 0.3, cloud: 0.55, env: 0.4 },
  autumn:  { top: '#5a6aa8', mid: '#d0a888', hor: '#ffcf8c', fog: '#e0b088', dens: 0.0045, base: 0, fall: 0.06, haze: 0.0007, sun: [-0.7, 0.2, -0.6], sunC: '#ffc27a', sunI: 3.2, hs: '#d0b8d8', hg: '#5a4028', hI: 0.85, exp: 1.02,
             lift: [0.04, 0.02, 0.05], gain: [1.08, 0.99, 0.9], sat: 1.12, rim: '#ffb060', rimA: 0.55, rays: 0.6, flare: 0.5, cloud: 0.5, env: 0.35 },
  dawn:    { top: '#4e6a9c', mid: '#c0aec0', hor: '#ffd0a0', fog: '#d8c4bc', dens: 0.0060, base: 0, fall: 0.06, haze: 0.0008, sun: [-0.5, 0.18, -0.85], sunC: '#ffcf9a', sunI: 2.8, hs: '#b8c4e0', hg: '#5a5040', hI: 0.9, exp: 1.02,
             lift: [0.03, 0.025, 0.05], gain: [1.05, 1.0, 0.95], sat: 1.06, rim: '#ffc890', rimA: 0.5, rays: 0.6, flare: 0.5, cloud: 0.45, env: 0.35 },
  golden:  { top: '#5a6aa8', mid: '#d6a888', hor: '#ffcf8c', fog: '#e0b088', dens: 0.0032, base: 0, fall: 0.05, haze: 0.0005, sun: [-0.8, 0.16, 0.55], sunC: '#ffc27a', sunI: 3.4, hs: '#d0b8d8', hg: '#5a4028', hI: 0.85, exp: 0.95,
             lift: [0.03, 0.02, 0.04], gain: [1.06, 0.99, 0.9], sat: 1.12, rim: '#ffb060', rimA: 0.6, rays: 0.3, flare: 0.25, cloud: 0.5, env: 0.35 },
  desert:  { top: '#4a78c0', mid: '#c0b0a0', hor: '#ffd8a0', fog: '#e8c098', dens: 0.0050, base: 0, fall: 0.05, haze: 0.0010, sun: [0.85, 0.22, -0.4], sunC: '#ffd090', sunI: 3.8, hs: '#e0c8a8', hg: '#8a6040', hI: 0.9, exp: 1.0,
             lift: [0.04, 0.02, 0.0], gain: [1.12, 1.0, 0.86], sat: 1.1, rim: '#ffc070', rimA: 0.7, rays: 0.7, flare: 0.7, cloud: 0.2, env: 0.35 },
  river:   { top: '#4a78c0', mid: '#a0bcd8', hor: '#f0e0c8', fog: '#c8d4d8', dens: 0.0040, base: 0, fall: 0.06, haze: 0.0006, sun: [-0.5, 0.45, 0.6], sunC: '#fff0d0', sunI: 3.0, hs: '#c8dcff', hg: '#5a6a40', hI: 0.9, exp: 0.92,
             lift: [0.01, 0.02, 0.03], gain: [1.03, 1.0, 0.98], sat: 1.08, rim: '#fff0d8', rimA: 0.4, rays: 0.2, flare: 0.15, cloud: 0.6, env: 0.45 },
  sunset:  { top: '#3a3a70', mid: '#b07080', hor: '#ffa060', fog: '#c08070', dens: 0.0050, base: 0, fall: 0.07, haze: 0.0008, sun: [-0.85, 0.07, 0.45], sunC: '#ff9a50', sunI: 2.8, hs: '#a08ab8', hg: '#4a3428', hI: 0.8, exp: 1.04,
             lift: [0.05, 0.02, 0.06], gain: [1.12, 0.96, 0.86], sat: 1.12, rim: '#ff9a50', rimA: 0.7, rays: 0.7, flare: 0.7, cloud: 0.6, env: 0.3 },
  hall:    { top: '#40302a', mid: '#6a4a30', hor: '#a87848', fog: '#8a6038', dens: 0.0200, base: 0, fall: 0.02, haze: 0.0040, sun: [0.0, 0.35, 1.0], sunC: '#ffd090', sunI: 2.6, hs: '#ffd8a0', hg: '#5a3820', hI: 0.7, exp: 0.95,
             lift: [0.04, 0.02, 0.01], gain: [1.1, 1.0, 0.85], sat: 1.1, rim: '#ffc070', rimA: 0.7, rays: 0.6, flare: 0.15, cloud: 0.0, env: 0.6 },
  peaks:   { top: '#4a6aa8', mid: '#d8b0a0', hor: '#ffd8a8', fog: '#f0d0b8', dens: 0.0028, base: 0, fall: 0.012, haze: 0.0004, sun: [0.8, 0.22, -0.5], sunC: '#ffcf8a', sunI: 3.2, hs: '#d0c0e0', hg: '#5a5048', hI: 0.9, exp: 0.95,
             lift: [0.04, 0.03, 0.05], gain: [1.08, 1.0, 0.92], sat: 1.1, rim: '#ffc890', rimA: 0.6, rays: 0.3, flare: 0.3, cloud: 0.5, env: 0.35 },
};

// ------------------------------------------------------------------ helpers
const _ray = new THREE.Raycaster(), _gy = new Map();
export function groundY(set, x, z) {
  const k = `${set.name}|${Math.round(x * 4)}|${Math.round(z * 4)}`;
  if (_gy.has(k)) return _gy.get(k);
  const g = set.getObjectByName('Ground') || set; g.updateMatrixWorld(true);
  _ray.set(V(Math.round(x * 4) / 4, 900, Math.round(z * 4) / 4), V(0, -1, 0));
  const hit = _ray.intersectObject(g, true)[0]; const y = hit ? hit.point.y : 0; _gy.set(k, y); return y;
}
function surfaceY(obj, x, z, from = 900) { obj.updateMatrixWorld(true); _ray.set(V(x, from, z), V(0, -1, 0)); const h = _ray.intersectObject(obj, true)[0]; return h ? h.point.y : 0; }
function slowmo(u, at, k = 0.3, w = 0.35) {
  const n = 48; let a = 0; const du = u / n;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * du; a += du * (1 - (1 - k) * Math.exp(-(((x - at) / w) ** 2))); }
  return a;
}
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const ALL_FX = () => [petals, rain, dust, smoke, mist, shafts, embers, flame];
function hideAll() {
  for (const s of Object.values(X.sets)) s.visible = false;
  for (const r of X.allRigs) { r.root.visible = false; r.root.rotation.set(0, 0, 0); }
  for (const o of [X.hand, X.buddha, X.bunny, ...X.birds, ...Object.values(X.props), ...X.ink, X.talisman, X.water, ...X.debris]) if (o) o.visible = false;
  for (const o of ALL_FX()) o.visible = false;
  for (const r of Object.values(X.rigs)) r.root.scale.setScalar(1);
  X.rigs.wukong.root.scale.setScalar(0.9); X.rigs.river.root.scale.setScalar(1.1); X.rigs.pig.root.scale.setScalar(1.02); X.rigs.demon.root.scale.setScalar(1.15);
  wkCirclet(false); X.rigs.wukong.face('grin', 'grin');
  petals.material.color.set('#ffc4d4'); petals.material.emissive.set('#ff9ab8');
  embers.material.blending = THREE.AdditiveBlending;
  bloom.strength = 0.3; bloom.threshold = 0.95; grade.uniforms.vig.value = 0.36; grade.uniforms.ca.value = 0.0015;
  X.sets.mountain.position.set(0, 0, 0); X.hand.scale.setScalar(12); handMat(0);
  sun.shadow.radius = 7;
}
function show(...o) { for (const x of o) (x.root || x).visible = true; }
function wkCirclet(on, glow = 0) { for (const o of X.rigs.wukong.circlet) { o.visible = on; if (o.isMesh) { o.material.emissive = o.material.emissive || new THREE.Color(); o.material.emissive.set('#ffc040'); o.material.emissiveIntensity = glow; } o.traverse?.((m) => { if (m.isMesh) { m.material.emissive.set('#ffc040'); m.material.emissiveIntensity = glow; } }); } }
function hold(r, prop, p, side = 'R', off = 0.0, dirKey = 'sw', scale = 1) {
  const d = dirWorld(r, p[dirKey] || [0, -1, 0.2]);
  placeProp(prop, gripWorld(r, side).addScaledVector(d, off * r.root.scale.x), d, dirWorld(r, [0, 0, 1]).add(V(0, 0.001, 0)), scale);
}
REST.sw = [0, -0.9, 0.3]; REST.sw2 = [0, -0.9, 0.3];
// rotate a rig about its hips (flips/somersaults): angle about the character's local X axis
function flipAt(r, hipsW, ang, yaw, roll = 0) {
  r.root.rotation.set(ang, yaw, roll, 'YXZ'); r.root.updateMatrixWorld(true);
  const off = V(0, 0.97 * r.root.scale.x, 0).applyEuler(r.root.rotation); r.root.position.copy(hipsW).sub(off);
}

// ------------------------------------------------------------------ pose library (character-local, faces +Z, left = +X)
const STAND = P({ hL: [0.25, 0.92, 0.04], hR: [-0.25, 0.92, 0.04] });
const SURF = P({ hips: [0, -0.12, 0], hr: [0.05, 0.6, 0], ch: [0.08, -0.35, 0], nk: [0, -0.35, 0], fL: [0.05, 0.09, 0.3], fR: [-0.08, 0.09, -0.3], kL: [0.3, 0, 1], kR: [-0.3, 0, 1], tL: 0, tR: 0,
  hL: [0.38, 1.02, 0.28], hR: [-0.36, 0.92, -0.22], eL: [0.6, -0.4, -1], eR: [-0.6, -0.4, -1], sw: [-0.2, -0.2, -1] });
const TUCK = P({ hips: [0, 0.05, 0], hr: [0.6, 0, 0], ch: [0.5, 0, 0], nk: [0.4, 0, 0], fL: [0.12, 0.62, 0.42], fR: [-0.12, 0.62, 0.42], kL: [0.3, 0.5, 1], kR: [-0.3, 0.5, 1], tL: 0.6, tR: 0.6,
  hL: [0.2, 0.75, 0.45], hR: [-0.2, 0.75, 0.45], eL: [0.8, -0.3, 0], eR: [-0.8, -0.3, 0], sw: [0.9, 0.1, 0.1] });
const CROUCH = P({ hips: [0, -0.34, -0.05], hr: [0.45, 0, 0], ch: [0.3, 0, 0], nk: [-0.4, 0, 0], fL: [0.13, 0.09, 0.12], fR: [-0.13, 0.09, 0.08], kL: [0.3, 0, 1], kR: [-0.3, 0, 1],
  hL: [0.3, 0.45, 0.2], hR: [-0.3, 0.6, 0.15], eL: [0.8, 0, -0.5], eR: [-0.8, 0, -0.5], sw: [0.1, 0.9, -0.4] });
const LAUNCH = P({ hips: [0, 0.12, 0], hr: [-0.2, 0, 0], ch: [-0.25, 0, 0], nk: [0.3, 0, 0], fL: [0.12, 0.0, -0.15], fR: [-0.12, 0.0, -0.18], tL: -0.8, tR: -0.8,
  hL: [0.32, 1.9, 0.1], hR: [-0.32, 1.85, 0.05], eL: [0.8, 0.4, -0.3], eR: [-0.8, 0.4, -0.3], sw: [0, 1, 0.1] });
const STAFF_SHOULDER = P({ ch: [-0.02, 0, 0], hR: [-0.22, 1.42, -0.05], eR: [-0.9, -0.3, -0.4], hL: [0.25, 0.9, 0.05], sw: [0.95, 0.12, -0.25] });
const HAND_HIP = P({ hL: [0.3, 0.98, -0.02], eL: [1, 0.2, 0.3] });
const LOOK_UP = P({ nk: [-0.35, 0, 0], hd: [-0.25, 0, 0], ch: [-0.08, 0, 0] });
const LAUGH = P({ ch: [-0.12, 0, 0.05], nk: [-0.1, 0, 0], hd: [-0.08, 0.1, 0.12], hL: [0.24, 1.02, 0.18], hR: [-0.3, 1.15, 0.12], eL: [0.7, -0.4, -0.5], eR: [-0.7, -0.4, -0.5], sw: [-0.3, 0.9, 0.2] });
const TRIUMPH = P({ hips: [0, -0.04, 0], ch: [-0.15, 0, 0], nk: [-0.15, 0, 0], fL: [0.2, 0.09, 0.08], fR: [-0.2, 0.09, -0.06], hL: [0.42, 1.85, 0.12], hR: [-0.42, 1.95, 0.05],
  eL: [0.8, 0.3, -0.4], eR: [-0.8, 0.3, -0.4], sw: [-0.3, 1, 0.05] });
const SHOCK = P({ hips: [0, -0.05, -0.04], ch: [-0.12, 0, 0], nk: [0.08, 0, 0], hd: [-0.05, 0, 0], hL: [0.3, 1.25, 0.32], hR: [-0.3, 1.22, 0.3], eL: [0.9, -0.5, -0.2], eR: [-0.9, -0.5, -0.2], sw: [0.3, -0.9, 0.3] });
const FALL = P({ hips: [0, 0.0, 0], ch: [-0.3, 0, 0.1], nk: [-0.3, 0, 0], fL: [0.25, 0.35, 0.3], fR: [-0.2, 0.15, -0.25], hL: [0.6, 1.6, 0.2], hR: [-0.6, 1.7, 0.1], eL: [1, 0.3, -0.3], eR: [-1, 0.3, -0.3] });
const KNEEL = P({ hips: [0, -0.5, -0.12], hr: [0.15, 0, 0], ch: [0.4, 0, 0], nk: [0.3, 0, 0], fL: [0.15, 0.09, 0.32], fR: [-0.15, 0.06, -0.38], kL: [0.2, 0.2, 1], kR: [-0.2, -1, 0.3], tR: -1.2,
  hL: [0.06, 0.95, 0.34], hR: [-0.06, 0.97, 0.34], eL: [0.9, -0.3, -0.2], eR: [-0.9, -0.3, -0.2], sw: [0, -1, 0.15] });
const SIT_X = P({ hips: [0, -0.78, 0], hr: [0.02, 0, 0], fL: [-0.14, 0.12, 0.3], fR: [0.14, 0.1, 0.32], kL: [1, 0.25, 0.4], kR: [-1, 0.25, 0.4], tL: 0.0, tR: 0.0,
  hL: [0.16, 0.42, 0.28], hR: [-0.16, 0.42, 0.28], eL: [0.8, -0.4, -0.3], eR: [-0.8, -0.4, -0.3], wL: [0, 0, 0.6], wR: [0, 0, -0.6] });
const RIDE = P({ hips: [0, -0.05, 0], fL: [0.32, 0.42, 0.18], fR: [-0.32, 0.42, 0.18], kL: [1, 0, 0.6], kR: [-1, 0, 0.6], tL: 0.3, tR: 0.3,
  hL: [0.12, 1.0, 0.36], hR: [-0.12, 1.0, 0.36], eL: [0.8, -0.5, -0.2], eR: [-0.8, -0.5, -0.2] });
const PRAY = P({ hL: [0.02, 1.2, 0.26], hR: [-0.02, 1.2, 0.26], eL: [1, -0.6, -0.2], eR: [-1, -0.6, -0.2], wL: [0, 0, 0.3], wR: [0, 0, -0.3] });
const REACH_UP = P({ ch: [-0.15, 0, 0], nk: [-0.4, 0, 0], hL: [0.18, 1.85, 0.35], hR: [-0.12, 1.95, 0.4], eL: [0.8, 0.2, -0.4], eR: [-0.8, 0.2, -0.4] });
const SPIN = (a) => P({ hips: [0, -0.12, 0], hr: [0.08, 0.3 * Math.sin(a), 0], ch: [0.1, 0.4 * Math.sin(a), 0], fL: [0.2, 0.09, 0.25], fR: [-0.2, 0.09, -0.25],
  hR: [-0.05 + 0.25 * Math.cos(a), 1.1 + 0.15 * Math.sin(a), 0.38], hL: [0.15, 1.05, 0.3], eL: [0.8, -0.5, -0.2], eR: [-0.8, -0.5, -0.2], sw: [Math.cos(a * 3), Math.sin(a * 3), 0.25] });
const SWING_HIT = P({ hips: [0, -0.18, 0.12], hr: [0.15, -0.8, 0], ch: [0.2, -0.5, 0], nk: [0, 0.7, 0], fL: [0.22, 0.09, 0.45], fR: [-0.2, 0.09, -0.32], tR: -0.3,
  hR: [0.3, 1.05, 0.45], hL: [0.15, 1.05, 0.4], eL: [0.6, -0.8, 0.2], eR: [-0.3, -0.8, 0.3], sw: [0.95, 0.1, 0.4] });
const OGRE_LUNGE = P({ hips: [0, -0.2, 0.1], hr: [0.3, 0, 0], ch: [0.3, 0, 0], nk: [-0.4, 0, 0], fL: [0.2, 0.09, 0.4], fR: [-0.2, 0.09, -0.3], hL: [0.45, 1.5, 0.45], hR: [-0.45, 1.5, 0.45], eL: [1, 0.5, -0.3], eR: [-1, 0.5, -0.3] });
const BOW = P({ hr: [0.25, 0, 0], ch: [0.35, 0, 0], nk: [0.25, 0, 0], hL: [0.02, 1.08, 0.32], hR: [-0.02, 1.08, 0.32], eL: [1, -0.6, -0.2], eR: [-1, -0.6, -0.2] });
const SHOULDER_TOOL = (side = 'R') => side === 'R' ? P({ hR: [-0.25, 1.48, 0.0], eR: [-1, -0.2, -0.3], hL: [0.3, 0.95, 0.05], sw: [0.4, 0.55, -0.75] }) : P({ hL: [0.25, 1.48, 0.0], eL: [1, -0.2, -0.3], sw: [-0.4, 0.55, -0.75] });
const STAFF_WALK = P({ hR: [-0.2, 1.12, 0.15], eR: [-0.8, -0.6, -0.2], sw: [0, 1, 0.12] });

// wide characters need wider resting hands
const widen = (p, k) => addPose(p, { hL: [k, 0, 0], hR: [-k, 0, 0] });
function walker(r, base, t, yaw, opt = {}) {
  const sc = r.root.scale.x, stride = opt.stride || 0.3, freq = opt.freq || 1.0, dist = 4 * stride * freq * sc * t;
  const fwd = V(Math.sin(yaw), 0, Math.cos(yaw));
  const p = base.clone().addScaledVector(fwd, dist);
  if (opt.set) p.y = groundY(opt.set, p.x, p.z);
  place(r, p.x, p.y + (opt.lift || 0), p.z, yaw);
  return walkPose(t * freq + (opt.ph || 0), { stride, speed: 1, arm: opt.arm ?? 0.16, bob: 0.03 });
}

// ---------------------------------------------------------------- horse FK
function horsePose(h, t, { freq = 0.9, amp = 0.32, graze = 0, idle = false } = {}) {
  for (const [o, q] of h.rest) o.quaternion.copy(q);
  h.body.position.copy(h.body0);
  const ph = t * PI * 2 * freq, offs = { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 };
  for (const [l, js] of Object.entries(h.legs)) {
    const a = idle ? 0 : ph + offs[l] * PI * 2, s = Math.sin(a), lift = Math.max(0, Math.cos(a));
    js[0].rotation.x = -amp * s; js[1].rotation.x = (l[0] === 'F' ? 1 : -1) * -0.5 * lift * (idle ? 0 : 1); js[2].rotation.x = (l[0] === 'F' ? 0.6 : 0.3) * lift * (idle ? 0 : 1);
  }
  h.body.position.y += idle ? Math.sin(t * 1.5) * 0.005 : -Math.abs(Math.sin(ph * 2)) * 0.03;
  h.neck.rotation.x += (idle ? 0 : Math.sin(ph * 2) * 0.05) + graze * 0.9;
  h.head.rotation.x += graze * 0.3 + Math.sin(t * 1.3) * 0.04;
}
function placeHorse(h, x, y, z, yaw) { h.root.position.set(x, y, z); h.root.rotation.set(0, yaw, 0, 'YXZ'); h.root.visible = true; }
function rideMonk(t, h) {
  const m = X.rigs.monk; h.root.updateMatrixWorld(true);
  const seat = h.body.localToWorld(V(0, 0.33, 0.0));
  place(m, seat.x, seat.y - 0.93, seat.z, h.root.rotation.y);
  pose(m, breathe(addPose(RIDE, { hips: [0, Math.sin(t * 2 * PI * 0.9 * 2) * 0.01, 0] }), t));
}

// ---------------------------------------------------------------- the great hand (palm up, fingers toward +Z, scale 12)
const qPalmUp = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -PI / 2));
const HAND_POS = V(0, 40, 0);
function handPose({ curl = [0.25, 0.15, 0.1], up = 0, spread = 0.0, thumb = 0.3 } = {}) {
  const j = X.handJ, _q = new THREE.Quaternion(), _e = new THREE.Euler();
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
    const o = j[`Finger${i}_${k}`]; if (!o) continue;
    const c = k === 0 ? lerp(curl[0], PI / 2 - 0.05, up) : lerp(curl[k], 0.0, up);
    _e.set(c, 0, k === 0 ? (i - 1.5) * spread : 0, 'ZXY'); o.quaternion.copy(X.handRest.get(o)).multiply(_q.setFromEuler(_e));
  }
  for (let k = 0; k < 3; k++) { const o = j[`Thumb_${k}`]; const th = lerp(thumb, -0.7, up); _e.set(th * (k ? 0.5 : 1), 0, 0); o.quaternion.copy(X.handRest.get(o)).multiply(_q.setFromEuler(_e)); }
}
function placeHand(pos = HAND_POS, q = qPalmUp, cfg = { up: 1, spread: 0.06 }) {
  X.hand.visible = true; X.hand.position.copy(pos); X.hand.quaternion.copy(q); handPose(cfg); X.hand.updateMatrixWorld(true);
}
function placeBuddha() {   // seated figure behind the hand, scaled to it; its forearm reaches the wrist
  const B = X.buddha; B.visible = true; B.scale.setScalar(12); B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); B.updateMatrixWorld(true);
  const m = B.getObjectByName('HandMount').getWorldPosition(new THREE.Vector3());
  B.position.copy(HAND_POS).sub(m).add(V(0, -2, -6)); B.updateMatrixWorld(true);
}
const PALM_C = () => X.hand.localToWorld(V(0, 1.0, 0));                       // palm centre (world)
const palmY = (x, z) => surfaceY(X.hand, x, z, 200);
const FINGER_BASE = (i) => X.handJ[`Finger${i}_0`].getWorldPosition(new THREE.Vector3());
let _handMats = null;
function handMat(k) {   // 0 = gold, 1 = stone (the hand becoming a mountain)
  if (!_handMats) { _handMats = []; X.hand.traverse((o) => { if (o.isMesh && /gold/.test(o.material.name)) { o.material = o.material.clone(); fx(o.material); _handMats.push(o.material); } }); }
  for (const m of _handMats) { m.color.set('#f0b848').lerp(new THREE.Color('#7c776e'), k); m.metalness = lerp(0.85, 0.0, k); m.roughness = lerp(0.32, 0.95, k); }
}
// ink characters on the palm side of the middle finger (Finger1)
function inkAt(n, reveal = 8) {
  const base = FINGER_BASE(1), toPalm = PALM_C().sub(base).setY(0).normalize();
  for (let i = 0; i < 8; i++) {
    const m = X.ink[i]; const k = clamp01(reveal - i); m.visible = k > 0;
    m.position.copy(base).addScaledVector(toPalm, 2.75 + 0.05 * (9.2 - i * 0.62)).add(V(0, 9.2 - i * 0.62, 0));
    m.lookAt(m.position.clone().add(toPalm)); m.scale.setScalar(0.62 * (0.6 + 0.4 * ease.outBack(k)));
    m.material.opacity = k;
  }
}

// ---------------------------------------------------------------- mountain helpers
const HEAD = () => { const o = X.sets.mountain.getObjectByName('HeadSpot'); return o.getWorldPosition(new THREE.Vector3()); };
function trappedWukong(t, { eyes = 'fierce', mouth = 'strain', look = [0, 0, 0], struggle = 1 } = {}) {
  const r = X.rigs.wukong, h = HEAD();
  place(r, h.x, h.y - 1.33, h.z + 0.05, 0);
  const s = struggle * (Math.sin(t * 9) * 0.04 + Math.sin(t * 13.7) * 0.03);
  pose(r, P({ nk: [look[0], look[1] + s, look[2]], hd: [look[0] * 0.5, s, s * 0.5], hL: [0.25, 1.1, 0.25], hR: [-0.25, 1.1, 0.25] }));
  r.face(eyes, mouth);
}
function seasonCovers(snow, moss, bloom2, leaf = '#f3b9c9') {
  X.SnowCover.traverse((m) => { if (m.isMesh) { m.material.opacity = snow; m.visible = snow > 0.01; } });
  X.MossCover.traverse((m) => { if (m.isMesh) { m.material.opacity = moss; m.visible = moss > 0.01; } });
  X.seasonTree.traverse((o) => { if (o.isMesh && o.material === X.blossomMat) o.visible = bloom2 > 0.01; });
  X.blossomMat.color.set(leaf);
}

// ---------------------------------------------------------------- water (reflective river surface)
function makeWater() {
  if (X.water) return X.water;
  const shader = {
    uniforms: { color: { value: new THREE.Color('#5a7a80') }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: U.time },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      void main(){ vUv = textureMatrix * vec4(position,1.0); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float time; varying vec4 vUv; varying vec3 vW;
      vec2 wv(vec2 p){ return vec2(sin(p.x*1.7+time*1.6)+sin(p.y*2.3-time*1.1)*0.6+sin((p.x+p.y)*4.1+time*2.7)*0.25, cos(p.y*1.9+time*1.3)+cos(p.x*2.9-time*1.9)*0.5); }
      void main(){
        vec2 n = wv(vW.xz*0.9)*0.5 + wv(vW.xz*3.3+7.0)*0.18;
        vec4 uv = vUv; uv.xy += n * 0.014 * uv.w;
        vec3 refl = texture2DProj(tDiffuse, uv).rgb;
        vec3 V = normalize(cameraPosition - vW); float fres = 0.18 + 0.82*pow(1.0 - max(V.y,0.0), 4.0);
        vec3 c = mix(color, refl, fres);
        float sp = pow(max(0.0, n.x*0.5+0.5), 24.0); c += vec3(1.0,0.95,0.85)*sp*0.25;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const w = new Reflector(new THREE.PlaneGeometry(400, 60), { textureWidth: 540, textureHeight: 960, clipBias: 0.003, shader });
  w.rotation.x = -PI / 2; w.position.y = -0.05; w.userData.noDepth = false; scene.add(w); X.water = w; return w;
}

// ---------------------------------------------------------------- debris rocks
X.debris = [];
function debrisAt(at, t0, t, n = 10, power = 6) {
  if (!X.debris.length) {
    const m = fx(new THREE.MeshStandardMaterial({ color: '#7a756c', roughness: 0.95 }));
    for (let i = 0; i < 14; i++) { const g = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12 + hash(i) * 0.18, 0), m); g.castShadow = true; scene.add(g); X.debris.push(g); }
  }
  const a = t - t0;
  X.debris.forEach((d, i) => {
    d.visible = a > 0 && i < n && a < 3; if (!d.visible) return;
    const dir = V(hash(i * 3) - 0.5, 0.6 + hash(i * 5) * 0.8, hash(i * 7) - 0.3).normalize(), sp = power * (0.6 + hash(i) * 0.6);
    d.position.set(at.x + dir.x * sp * a, Math.max(at.y - 0.6, at.y + dir.y * sp * a - 4.9 * a * a), at.z + dir.z * sp * a);
    d.rotation.set(a * 7 + i, a * 5, 0);
  });
}

// ------------------------------------------------------------------ the company walking west (along -x on the road)
const roadZ = (x) => -3.0 * Math.sin(x * 0.045);
function company(t, x0, { set = X.sets.road, freq = 0.95, spacing = 1.0 } = {}) {
  const yaw = -PI / 2; const W = X.rigs.wukong, M = X.rigs.monk, Pg = X.rigs.pig, R = X.rigs.river, H = X.horse;
  const dx = -4 * 0.3 * freq * t;          // all keep the same pace
  const at = (off, side) => { const x = x0 + dx + off; return V(x, groundY(set, x, roadZ(x) + side), roadZ(x) + side); };
  const pw = at(-1.6 * spacing, 0.3); place(W, pw.x, pw.y, pw.z, yaw);
  pose(W, breathe(addPose(walkPose(t * freq * 1.1, { stride: 0.3 * 0.9, arm: 0.12 }), { hR: [0.03, 0.55, -0.3] , eR: [0.2, 0.4, 0.3]}), t)); const pW = mixPose(walkPose(t * freq * 1.1, { stride: 0.27 }), STAFF_SHOULDER, 0.75);
  pose(W, addPose(pW, { hips: [0, -Math.abs(Math.cos(t * freq * 1.1 * PI * 2)) * 0.03, 0] })); hold(W, X.props.staff, pW, 'R', 0.0);
  const ph = at(0.4 * spacing, -0.2); placeHorse(H, ph.x, ph.y, ph.z, yaw); horsePose(H, t, { freq: freq * 0.9, amp: 0.3 }); rideMonk(t, H);
  const pp = at(2.5 * spacing, 0.45); place(Pg, pp.x, pp.y, pp.z, yaw); const wp = widen(mixPose(walkPose(t * freq + 0.3, { stride: 0.3 }), SHOULDER_TOOL('R'), 0.8), 0.12);
  pose(Pg, wp); hold(Pg, X.props.rake, wp, 'R', 0.0);
  const pr = at(3.8 * spacing, -0.35); place(R, pr.x, pr.y, pr.z, yaw); const rp = mixPose(walkPose(t * freq * 0.92 + 0.6, { stride: 0.3 }), STAFF_WALK, 0.9);
  pose(R, rp); hold(R, X.props.spade, rp, 'R', 0.0);
  M.root.visible = true;
  return { W: pw, H: ph, Pg: pp, R: pr };
}

// =================================================================== shots
export const SHOTS = {
  // ---------------------------------------------------------------- 0 title: Wukong surfs a golden cloud toward the lens
  title: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.cloud, X.props.staff); applyLook(LK.heaven, V(0, 6, -10), 20, { sun: [0.25, 0.22, -1.0] }); },
    update(u, t) {
      const r = X.rigs.wukong, k = ease.out(clamp01(u / 2.2));
      const c = V(lerp(-5, 0.4, k), 7.0 + Math.sin(u * 3) * 0.12, lerp(-34, -6.5, k));
      placeProp(X.props.cloud, c, V(0, 1, 0), V(0, 0, 1), 1.4); X.props.cloud.rotation.y = PI / 2 + 0.25;
      place(r, c.x, c.y + 0.12, c.z, 0.15); pose(r, breathe(SURF, t, 2)); hold(r, X.props.staff, SURF, 'R', 0.0); r.face('sly', 'grin');
    },
    fx(u, t) { mistAt(t, { center: V(0, 0, -20), radius: 40, y: 2.5, height: 3, w: 30, opacity: 0.15, color: '#ffe2c0', n: 14, drift: 2 }); },
    cam(u) { const r = X.rigs.wukong, p = r.root.position; return { pos: V(p.x + 1.4, p.y + 0.55, p.z + 4.2 - u * 0.4), look: V(p.x - 0.1, p.y + 1.15, p.z), fov: 38, focus: 4.2, ap: 0.0016, roll: 0.06 * Math.sin(u * 2) }; },
    rigs: ['wukong'], wind: V(0, 0, -6), noFlash: true,
  },
  // ---------------------------------------------------------------- 1 the Buddha, vast and golden, holds out his hand
  buddha: {
    stage() { hideAll(); show(X.sets.heaven); placeHand(HAND_POS, qPalmUp, { up: 0, curl: [0.15, 0.1, 0.08], spread: 0.04 }); placeBuddha(); applyLook(LK.palm, V(0, 40, -40), 120, { dens: 0.0005, haze: 0.0001, sun: [0.75, 0.4, 0.35], rays: 0.15, flare: 0.1, exp: 0.9 }); bloom.strength = 0.35; },
    update(u, t) {},
    fx(u, t) { mistAt(t, { center: V(0, 18, -40), radius: 90, y: 0, height: 10, w: 90, opacity: 0.18, color: '#ffe0c0', n: 16, drift: 1 }); },
    cam(u, D) { const k = ease.io(smooth(0, D, u)), B = X.buddha.getObjectByName('BHead').getWorldPosition(new THREE.Vector3());
      const mid = V(B.x * 0.5, lerp(50, 56, k), B.z * 0.45); return { pos: mid.clone().add(V(lerp(-70, -60, k), lerp(-8, 4, k), lerp(170, 150, k))), look: mid, fov: 44, focus: 180, ap: 0.0001 }; },
    noFlash: false,
  },
  // ---------------------------------------------------------------- 2 Wukong on the open palm, looking up at the Buddha
  palm: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 0, curl: [0.15, 0.1, 0.08], spread: 0.04 }); placeBuddha();
      applyLook(LK.palm, PALM_C(), 14, { dens: 0.0008, sun: [0.7, 0.45, 0.3], rays: 0.2 }); bloom.strength = 0.35; },
    update(u, t) {
      const r = X.rigs.wukong, c = PALM_C(); r.root.scale.setScalar(0.9);
      place(r, c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5, PI + 0.1);
      const p = track(u, [[0, addPose(STAFF_SHOULDER, HAND_HIP)], [1.2, addPose(addPose(STAFF_SHOULDER, HAND_HIP), LOOK_UP), ease.io]]);
      pose(r, breathe(p, t)); hold(r, X.props.staff, p, 'R'); r.face(u < 1.3 ? 'open' : 'sly', u < 1.6 ? 'flat' : 'smile');
    },
    fx(u, t) { mistAt(t, { center: PALM_C().add(V(0, -6, -20)), radius: 40, y: 0, height: 6, w: 40, opacity: 0.12, color: '#ffe0c0', n: 12 }); },
    cam(u, D) { const r = X.rigs.wukong, p = r.root.position, k = ease.io(smooth(0, D, u)), B = X.buddha.getObjectByName('BHead').getWorldPosition(new THREE.Vector3());
      const head = p.clone().add(V(0, 1.3, 0)), dir = B.clone().sub(head).normalize(), flat = dir.clone().setY(0).normalize();
      const pos = head.clone().addScaledVector(flat, -lerp(3.4, 2.8, k)).add(V(0.5, -0.7, 0));
      return { pos, look: pos.clone().addScaledVector(B.clone().sub(pos).normalize(), 10).lerp(head, 0.25), fov: 54, focus: 3.2, ap: 0.0014 }; },
    rigs: ['wukong'], wind: V(0.4, 0, 0.6),
  },
  // ---------------------------------------------------------------- 3 the monkey laughs (close-up), twirls the staff
  grin: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); placeBuddha(); applyLook(LK.palm, PALM_C(), 14); bloom.strength = 0.35; },
    update(u, t) {
      const r = X.rigs.wukong, c = PALM_C();
      place(r, c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5, PI + 0.1);
      const bounce = u > 0.7 && u < 1.9 ? Math.abs(Math.sin((u - 0.7) * 11)) * 0.05 : 0;
      let p = track(u, [[0, addPose(STAFF_SHOULDER, HAND_HIP)], [0.6, LAUGH, ease.outBack], [1.8, LAUGH], [2.1, SPIN(0), ease.io]]);
      if (u > 2.0) p = SPIN((u - 2.0) * 14);
      p = addPose(p, { hips: [0, bounce, 0], ch: [-bounce * 2, 0, 0] });
      pose(r, breathe(p, t)); hold(r, X.props.staff, p, 'R'); r.face(u < 0.5 ? 'sly' : 'grin', u < 0.5 ? 'smile' : 'grin');
    },
    fx() {},
    cam(u, D) { const r = X.rigs.wukong, h = toWorld(r, [0, 1.45, 0]); const k = ease.io(smooth(0, D, u));
      return { pos: toWorld(r, [lerp(-0.3, -0.1, k), lerp(1.5, 1.45, k), lerp(1.5, 1.2, k)]), look: h.add(V(0, 0.0, 0)), fov: 38, focus: lerp(1.25, 1.0, k), ap: 0.003 }; },
    rigs: ['wukong'], wind: V(0.4, 0, 0.6),
  },
  // ---------------------------------------------------------------- 4 one leap: flip onto the cloud and rocket across the sea of clouds
  leap: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.cloud, X.props.staff); applyLook(LK.heaven, V(0, 6, 0), 20, { sun: [-0.5, 0.25, -1.0] }); },
    update(u, t) {
      const r = X.rigs.wukong, a = u;
      const cPos = V(lerp(6, -60, ease.in(clamp01((a - 0.8) / 1.8))), 6.5 + Math.sin(a * 4) * 0.1, lerp(-2, -40, ease.in(clamp01((a - 0.8) / 1.8))));
      placeProp(X.props.cloud, cPos, V(0, 1, 0), V(0, 0, 1), 1.4); X.props.cloud.rotation.y = Math.atan2(-66, -38) + PI / 2 + PI;
      const yaw = Math.atan2(-66, -38);
      if (a < 0.8) {   // somersault down out of the sky onto the cloud
        const k = a / 0.8, hipsW = V(lerp(9, cPos.x, k), lerp(12, cPos.y + 0.95, ease.in(k)) + Math.sin(k * PI) * 0.8, lerp(1, cPos.z, k));
        pose(r, mixPose(TUCK, SURF, smooth(0.7, 1, k))); flipAt(r, hipsW, -k * PI * 2, yaw); r.face('grin', 'grin');
      } else { place(r, cPos.x, cPos.y + 0.12, cPos.z, yaw); pose(r, breathe(SURF, t, 2)); r.face('fierce', 'grin'); }
      hold(r, X.props.staff, a < 0.8 ? TUCK : SURF, 'R');
    },
    fx(u, t) { mistAt(t, { center: V(-10, 0, -20), radius: 40, y: 3, height: 3, w: 30, opacity: 0.3, color: '#ffe2c0', n: 14, drift: 3 });
      const c = X.props.cloud.position; const tr = []; for (let k = 0; k < 6; k++) { const t0 = Math.floor(u * 8) / 8 - k / 8; if (t0 > 0.8) tr.push({ at: [c.x + 1.6 * (u - t0) * 20, c.y - 0.1, c.z + (u - t0) * 12], t0: window.__shotT0 + t0, n: 8, r: 0.6, up: 0.0, s: 1.4, life: 1.0 }); }
      puffsAt(smoke, t, tr); smoke.material.color.set('#fff4e4'); smoke.material.opacity = 0.6; },
    cam(u, D) { const c = X.props.cloud.position; const k = smooth(0.6, 2.6, u);
      const hw = toWorld(X.rigs.wukong, [0, 0.9, 0]); return { pos: V(lerp(3, 3, k), 7.6, lerp(6, 3.5, k)), look: lerpV(hw, c.clone().add(V(0, 1, 0)), smooth(0.6, 1.2, u)), fov: 40, focus: Math.max(3, c.distanceTo(camera.position)), ap: 0.0012 }; },
    rigs: ['wukong'], wind: V(4, 0, 2),
  },
  // ---------------------------------------------------------------- 5 five great pillars rise out of the mist
  pillars: {
    stage() { hideAll(); show(X.rigs.wukong, X.props.cloud, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); applyLook(LK.palm, FINGER_BASE(1), 40, { sun: [0.2, 0.25, 1.0], dens: 0.006, base: 46, fall: 0.25 }); bloom.strength = 0.38; },
    update(u, t) {
      const r = X.rigs.wukong, f = FINGER_BASE(1), k = ease.out(clamp01(u / 2.2));
      const c = V(f.x + lerp(-4, 0.5, k), HAND_POS.y + 6.5 + Math.sin(u * 3) * 0.15, f.z - lerp(42, 15, k));
      placeProp(X.props.cloud, c, V(0, 1, 0), V(0, 0, 1), 1.4); X.props.cloud.rotation.y = -PI / 2;
      place(r, c.x, c.y + 0.12, c.z, 0); pose(r, breathe(mixPose(SURF, addPose(SURF, LOOK_UP), smooth(1.2, 2.0, u)), t, 2)); hold(r, X.props.staff, SURF, 'R'); r.face(u < 1.4 ? 'fierce' : 'wide', u < 1.4 ? 'grin' : 'o');
    },
    fx(u, t) { const f = FINGER_BASE(1); mistAt(t, { center: V(f.x, HAND_POS.y, f.z - 8), radius: 28, y: -2, height: 8, w: 30, opacity: 0.75, color: '#ffe0c8', n: 18, drift: 0.6 });
      shaftsAt(t, { list: [[f.x - 6, f.y + 22, f.z + 2, 3, 30], [f.x + 7, f.y + 22, f.z + 3, 2.5, 30], [f.x + 1, f.y + 22, f.z + 4, 2, 26]], color: '#ffe0b0', opacity: 0.1, dir: V(-0.2, -1, -0.4) }); },
    cam(u, D) { const r = X.rigs.wukong, p = r.root.position, k = ease.io(smooth(0, D, u));
      return { pos: V(p.x - 1.6, p.y + lerp(0.6, 0.3, k), p.z - lerp(4.6, 4.0, k)), look: V(p.x + 0.6, p.y + lerp(5, 8, k), p.z + 14), fov: 50, focus: 4, ap: 0.0012 }; },
    rigs: ['wukong'], wind: V(0, 0, -3),
  },
  // ---------------------------------------------------------------- 6 he signs his name on the middle pillar
  sign: {
    stage() { hideAll(); show(X.rigs.wukong, X.props.cloud, X.props.brush); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); applyLook(LK.palm, FINGER_BASE(1), 20, { sun: [-0.5, 0.35, 1.0], dens: 0.006, base: 46, fall: 0.25 }); bloom.strength = 0.35; },
    update(u, t, D) {
      const r = X.rigs.wukong, f = FINGER_BASE(1), toPalm = PALM_C().sub(f).setY(0).normalize();
      const n = clamp01((u - 0.3) / 2.1) * 8, row = Math.min(7, Math.floor(n)), wy = 9.2 - Math.min(7.5, n) * 0.62;
      const side = V(toPalm.z, 0, -toPalm.x);
      const c = f.clone().addScaledVector(toPalm, 3.9 + 0.05 * wy).addScaledVector(side, 0.7); c.y = HAND_POS.y + wy - 1.35 + Math.sin(u * 2.5) * 0.04;
      placeProp(X.props.cloud, c, V(0, 1, 0), V(0, 0, 1), 1.2);
      place(r, c.x, c.y + 0.1, c.z, Math.atan2(-toPalm.x, -toPalm.z));
      const stroke = Math.sin(n * PI * 2) * 0.08, down = (n % 1) * 0.1;
      const p = P({ hips: [0, -0.05, 0], ch: [0.05, 0.25, 0], nk: [0, 0.1, 0], fL: [0.14, 0.09, 0.1], fR: [-0.14, 0.09, -0.1], hR: [-0.02 + stroke, 1.28 - down, 0.52], eR: [-0.9, -0.3, -0.2], hL: [0.3, 0.95, 0.1], wR: [0.4, 0, 0] });
      pose(r, breathe(p, t)); r.face('sly', 'grin');
      const g = gripWorld(r, 'R'); placeProp(X.props.brush, g, dirWorld(r, [0, 0.5, 1]).negate(), V(0, 1, 0), 1.4);
      inkAt(1, n);
    },
    fx(u, t) { const f = FINGER_BASE(1); mistAt(t, { center: V(f.x, HAND_POS.y, f.z + 14), radius: 14, y: -4, height: 4, w: 24, opacity: 0.3, color: '#ffe0c8', n: 8, drift: 0.5 }); },
    cam(u, D) { const f = FINGER_BASE(1), toPalm = PALM_C().sub(f).setY(0).normalize(), side = V(toPalm.z, 0, -toPalm.x), k = ease.io(smooth(0, D, u));
      const tgt = f.clone().addScaledVector(toPalm, 2.7).add(V(0, lerp(8.2, 6.0, k), 0));
      return { pos: tgt.clone().addScaledVector(toPalm, 7.6).addScaledVector(side, -2.6).add(V(0, -0.6, 0)), look: tgt.clone().addScaledVector(side, 0.5).add(V(0, -0.5, 0)), fov: 42, focus: 7.8, ap: 0.0012 }; },
    rigs: ['wukong'], wind: V(0.3, 0, 0.3),
  },
  // ---------------------------------------------------------------- 7 he jumps back and lands on the palm, triumphant
  back: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.cloud, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); placeBuddha(); applyLook(LK.palm, PALM_C(), 16); bloom.strength = 0.35; inkAt(1, 8); },
    update(u, t) {
      const r = X.rigs.wukong, c = PALM_C(), land = V(c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5);
      if (u < 0.7) { const k = u / 0.7, cp = V(lerp(4, land.x + 1, k), land.y + lerp(9, 3, ease.out(k)), lerp(land.z + 30, land.z + 4, ease.out(k)));
        placeProp(X.props.cloud, cp, V(0, 1, 0), V(0, 0, 1), 1.4); place(r, cp.x, cp.y + 0.12, cp.z, PI); pose(r, SURF); r.face('grin', 'grin'); X.props.cloud.visible = true; }
      else if (u < 1.25) { const k = (u - 0.7) / 0.55, cp0 = V(land.x + 1, land.y + 3, land.z + 4);
        X.props.cloud.visible = true; placeProp(X.props.cloud, cp0.clone().add(V(4 * k, 2 * k, 6 * k)), V(0, 1, 0), V(0, 0, 1), 1.4 * (1 - k));
        const hw = V(lerp(cp0.x, land.x, k), lerp(cp0.y + 1, land.y + 0.97 * 0.9, k) + Math.sin(k * PI) * 1.6, lerp(cp0.z, land.z, k));
        pose(r, mixPose(TUCK, CROUCH, smooth(0.75, 1, k))); flipAt(r, hw, k * PI * 2, PI); }
      else { X.props.cloud.visible = false; place(r, land.x, land.y, land.z, PI + 0.2);
        const p = track(u - 1.25, [[0, CROUCH], [0.3, TRIUMPH, ease.outBack], [0.95, TRIUMPH]]); pose(r, breathe(p, t)); r.face('grin', 'grin'); }
      hold(r, X.props.staff, u < 1.25 ? (u < 0.7 ? SURF : TUCK) : TRIUMPH, 'R');
    },
    fx(u, t) { const c = PALM_C(); puffsAt(dust, t, [{ at: [c.x + 0.4, palmY(c.x, c.z) + 0.05, c.z + 1.5], t0: window.__shotT0 + 1.25, n: 22, r: 1.2, up: 0.3, s: 0.8, life: 1.4 }]); dust.material.color.set('#ffe8c0'); },
    cam(u, D) { const c = PALM_C(), land = V(c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5), k = ease.io(smooth(0, D, u));
      return { pos: V(land.x - 2.6, land.y + 1.0, land.z - 4.0), look: lerpV(V(land.x + 1, land.y + 3, land.z + 6), land.clone().add(V(0, 1.2, 0)), smooth(0.2, 1.3, u)), fov: 44, focus: 4.6, ap: 0.0016 }; },
    rigs: ['wukong'], wind: V(0.3, 0, -2),
  },
  // ---------------------------------------------------------------- 8 the reveal: pull back — the pillars are the Buddha's fingers
  reveal: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); placeBuddha(); applyLook(LK.shock, PALM_C(), 60, { dens: 0.0015 }); bloom.strength = 0.6; inkAt(1, 8); },
    update(u, t) {
      const r = X.rigs.wukong, c = PALM_C(); place(r, c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5, PI + 0.2);
      pose(r, breathe(mixPose(TRIUMPH, SHOCK, smooth(0.0, 0.5, u)), t)); hold(r, X.props.staff, SHOCK, 'R'); r.face('wide', 'o');
    },
    fx(u, t) { mistAt(t, { center: V(0, 20, -40), radius: 90, y: 0, height: 10, w: 90, opacity: 0.35, color: '#f0c0a0', n: 16, drift: 1 }); },
    cam(u, D) { const c0 = PALM_C(), c = V(c0.x + 0.4, palmY(c0.x + 0.4, c0.z + 1.5), c0.z + 1.5), a = slowmo(u, 0.9, 0.5, 0.6), k = ease.out(clamp01(a / 1.6));
      const from = V(c.x + 2.5, c.y + 3, c.z - 7), to = V(c.x + 26, c.y + 46, c.z - 52);
      return { pos: lerpV(from, to, k), look: lerpV(c.clone().add(V(0.4, 1, 1.5)), V(0, c.y - 2, c.z + 9), k), fov: lerp(38, 46, k), focus: lerp(8, 60, k), ap: 0.0002 }; },
    rigs: ['wukong'], noFlash: false,
  },
  // ---------------------------------------------------------------- 9 his own writing on the Buddha's finger; Wukong's shock
  finger: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.staff); placeHand(HAND_POS, qPalmUp, { up: 1, spread: 0.06 }); placeBuddha(); applyLook(LK.shock, PALM_C(), 20); bloom.strength = 0.38; inkAt(1, 8); },
    update(u, t) {
      const r = X.rigs.wukong, c = PALM_C(); place(r, c.x + 0.4, palmY(c.x + 0.4, c.z + 1.5), c.z + 1.5, 0.15);
      const turn = smooth(1.0, 1.5, u);
      pose(r, breathe(addPose(SHOCK, { nk: [0, lerp(0, 0.9, turn), 0], hd: [0, lerp(0, 0.4, turn), 0], ch: [0, lerp(0, 0.4, turn), 0] }), t, 2)); hold(r, X.props.staff, SHOCK, 'R');
      r.face('wide', u < 1.2 ? 'flat' : 'o');
    },
    fx() {},
    cam(u, D) { const r = X.rigs.wukong, ink = X.ink[3].position, k = ease.io(smooth(0.6, 1.6, u));
      const head = toWorld(r, [0, 1.5, 0]);
      return { pos: head.clone().add(V(1.1, -0.15, -1.6)), look: lerpV(ink.clone().add(V(0, -0.5, 0)), head.clone().add(V(-0.1, 0, 0)), k), fov: lerp(30, 34, k), focus: lerp(ink.distanceTo(head) + 1.8, 1.5, k), ap: 0.0026 }; },
    rigs: ['wukong'],
  },
  // ---------------------------------------------------------------- 10 the hand turns over; Wukong tumbles; the hand turns to stone
  turn: {
    stage() { hideAll(); show(X.sets.heaven, X.rigs.wukong, X.props.staff); placeBuddha(); X.buddha.visible = false; applyLook(LK.storm, HAND_POS, 80, { cloud: 0.9, dens: 0.004, base: 0, fall: 0.02 }); bloom.strength = 0.4; },
    update(u, t, D) {
      const a = clamp01(u / 1.8), k = ease.io(a);
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), PI * k).multiply(qPalmUp);
      const pos = HAND_POS.clone().add(V(0, -k * 8 - ease.in(clamp01((u - 1.2) / 1)) * 25, 0));
      placeHand(pos, q, { up: 1 - k, spread: 0.06 + 0.1 * k, curl: [0.05, 0.05, 0.05] }); handMat(smooth(0.3, 1.8, u));
      inkAt(1, 0);
      const r = X.rigs.wukong, c0 = HAND_POS.clone().add(V(0.4, 5.1, 14.1));
      const hipsW = c0.clone().add(V(Math.sin(u * 2) * 1.2, -4.9 * Math.max(0, u - 0.3) ** 2 * 1.4 + 1.0, u * 1.2));
      pose(r, FALL); flipAt(r, hipsW, -u * 2.2, PI, Math.sin(u * 3) * 0.6); r.face('wide', 'o'); hold(r, X.props.staff, FALL, 'R');
    },
    fx(u, t) { mistAt(t, { center: HAND_POS.clone().add(V(0, -20, 10)), radius: 50, y: 0, height: 12, w: 50, opacity: 0.4, color: '#8a8a96', n: 14, drift: 2 }); },
    cam(u, D) { const r = X.rigs.wukong, p = toWorld(r, [0, 0.97, 0]);
      return { pos: HAND_POS.clone().add(V(34, -30, 62)), look: lerpV(p, HAND_POS.clone().add(V(0, -6, 10)), 0.6), fov: 48, focus: 70, ap: 0.0002, shake: 0.15 * smooth(1.0, 2.0, u) }; },
    rigs: ['wukong'], wind: V(0, 6, 0),
  },
  // ---------------------------------------------------------------- 11 the mountain slams down
  slam: {
    stage() { hideAll(); show(X.sets.mountain); seasonCovers(0, 0, 0); applyLook(LK.storm, V(0, 20, -30), 90, { dens: 0.0035 }); bloom.strength = 0.45; },
    update(u) { const I = 0.32; X.sets.mountain.position.y = u < I ? lerp(110, 0, ease.in(u / I)) : -0.6 * Math.exp(-(u - I) * 8) * Math.cos((u - I) * 30); },
    fx(u, t) { const I = 0.32, T0 = window.__shotT0 + I;
      puffsAt(dust, t, [{ at: [0, 1, -10], t0: T0, n: 60, r: 40, up: 3, s: 14, life: 3.5, k: 2.5 }, { at: [-30, 1, -25], t0: T0, n: 40, r: 26, up: 2, s: 12, life: 3.5, k: 2.5 },
        { at: [30, 1, -25], t0: T0, n: 40, r: 26, up: 2, s: 12, life: 3.5, k: 2.5 }], { grow: 1.4, life: 3.5 }); dust.material.color.set('#9a9286');
      grade.uniforms.flash.value = 0.7 * Math.exp(-(((u - I) / 0.06) ** 2)) * (u > I - 0.06 ? 1 : 0); },
    cam(u, D) { const I = 0.32; return { pos: V(lerp(8, 4, smooth(0, D, u)), 10, 125), look: V(0, 24, -25), fov: 44, focus: 120, ap: 0.0001, shake: u > I ? 1.2 * Math.exp(-(u - I) * 3) : 0 }; },
  },
  // ---------------------------------------------------------------- 12 only his head sticks out
  trapped: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong); seasonCovers(0, 0, 0); applyLook(LK.storm, HEAD(), 10, { dens: 0.002, haze: 0.0005 }); },
    update(u, t) { trappedWukong(t, { eyes: u < 1.2 ? 'wide' : 'fierce', mouth: u < 1.2 ? 'o' : 'strain', struggle: smooth(0.8, 1.4, u) }); },
    fx(u, t) { const h = HEAD(); puffsAt(dust, t, [{ at: [h.x, h.y + 0.1, h.z], t0: window.__shotT0 - 0.6, n: 18, r: 4, up: 0.4, s: 1.6, life: 3.0, k: 1.5 }], { life: 3.0 }); dust.material.color.set('#a09888'); dust.material.opacity *= 0.5;
      debrisAt(h.clone().add(V(0, 3, -1)), window.__shotT0 - 0.4, t, 6, 1); },
    cam(u, D) { const h = HEAD(), k = ease.io(smooth(0, D, u)); return { pos: V(h.x + lerp(1.8, 0.6, k), h.y + lerp(0.9, 0.45, k), h.z + lerp(4.6, 2.2, k)), look: h.clone().add(V(0, lerp(0.8, 0.35, k), 0)), fov: 38, focus: lerp(4.8, 2.3, k), ap: 0.002 }; },
    rigs: ['wukong'], wind: V(1, 0, 0),
  },
  // ---------------------------------------------------------------- 13-16 five hundred years: snow, blossoms, rain, birds
  winter: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong); seasonCovers(1, 0, 0); applyLook(LK.winter, HEAD(), 12); petals.material.color.set('#ffffff'); petals.material.emissive.set('#c8d8ff'); },
    update(u, t) { trappedWukong(t, { eyes: 'calm', mouth: 'flat', struggle: 0.15, look: [0.15, 0, 0] }); },
    fx(u, t) { petalsAt(t, { amount: 1, wind: V(0.6, 0, 0.2), box: [10, 8, 10], size: 1.1 }); U.time.value = t * 20; },
    cam(u, D) { const h = HEAD(); return { pos: V(h.x + 1.2, h.y + 0.75, h.z + 3.6), look: h.clone().add(V(-0.35, 0.45, 0)), fov: 42, focus: 3.8, ap: 0.0014 }; },
    rigs: ['wukong'], wind: V(1, 0, 0), noFlash: true,
  },
  spring: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong); seasonCovers(0, 0.8, 1); applyLook(LK.spring, HEAD(), 12); },
    update(u, t) { trappedWukong(t, { eyes: 'open', mouth: 'flat', struggle: 0.1, look: [-0.1, 0.25 * Math.sin(u * 2), 0] }); },
    fx(u, t) { petalsAt(t, { amount: 0.8, wind: V(1.2, 0, 0.3), box: [10, 8, 10], size: 1.2 }); U.time.value = t * 20; },
    cam(u, D) { const h = HEAD(); return { pos: V(h.x + 1.2, h.y + 0.75, h.z + 3.6), look: h.clone().add(V(-0.35, 0.45, 0)), fov: 42, focus: 3.8, ap: 0.0014 }; },
    rigs: ['wukong'], wind: V(1, 0, 0), noFlash: true,
  },
  rain: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong); seasonCovers(0, 0.9, 0, '#5a8a3a'); X.seasonTree.traverse((o) => { if (o.isMesh && o.material === X.blossomMat) o.visible = true; }); applyLook(LK.storm, HEAD(), 12); },
    update(u, t) { trappedWukong(t, { eyes: 'calm', mouth: 'flat', struggle: 0.05, look: [0.2, 0, 0] }); },
    fx(u, t) { rainAt(t, 1); grade.uniforms.flash.value = 0.35 * Math.exp(-(((u - 0.9) / 0.05) ** 2)); },
    cam(u, D) { const h = HEAD(); return { pos: V(h.x + 1.2, h.y + 0.75, h.z + 3.6), look: h.clone().add(V(-0.35, 0.45, 0)), fov: 42, focus: 3.8, ap: 0.0014 }; },
    rigs: ['wukong'], wind: V(-1, 0, 0), noFlash: true,
  },
  bird: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong, ...X.birds); seasonCovers(0, 0.5, 1, '#d8782a'); applyLook(LK.autumn, HEAD(), 12); },
    update(u, t) {
      trappedWukong(t, { eyes: u > 0.9 ? 'wide' : 'open', mouth: u > 0.9 ? 'flat' : 'smile', struggle: 0, look: [-0.3 * smooth(0.6, 1.1, u), 0, 0] });
      const r = X.rigs.wukong; r.head.updateMatrixWorld(true); const top = r.head.localToWorld(V(0, 0.36, 0.0));
      X.birds.forEach((b, i) => {
        const land = i === 0 ? top : top.clone().add(V(i === 1 ? 0.9 : -1.1, -0.6 - i * 0.1, 0.3)); const tl = 0.5 + i * 0.25, k = clamp01((u - (tl - 0.5)) / 0.5);
        b.position.copy(land).add(V((1 - k) * (3 - i), (1 - k) * 2.5, (1 - k) * 1.5)); b.scale.setScalar(1.2); b.rotation.set(0, -0.6 + i * 0.8 + (k >= 1 ? Math.sin(t * 3 + i) * 0.3 : 0), 0);
        const flap = k < 1 ? Math.sin(t * 40 + i) * 0.9 : 0.05; b.getObjectByName('Wing-1').rotation.y = -flap; b.getObjectByName('Wing1').rotation.y = flap;
      });
    },
    fx(u, t) { U.time.value = t * 20; },
    cam(u, D) { const h = HEAD(); return { pos: V(h.x + 1.2, h.y + 0.8, h.z + 3.4), look: h.clone().add(V(-0.2, 0.55, 0)), fov: 38, focus: 3.6, ap: 0.002 }; },
    rigs: ['wukong'], wind: V(0.5, 0, 0), noFlash: true,
  },
  // ---------------------------------------------------------------- 17 a young monk climbs up and lifts the golden talisman
  monk: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong, X.rigs.monk, X.talisman, X.props.monkstaff); seasonCovers(0, 0.6, 1, '#f3b9c9'); applyLook(LK.dawn, HEAD(), 12, { sun: [0.4, 0.2, -0.9] }); },
    update(u, t) {
      trappedWukong(t, { eyes: 'open', mouth: u > 1.4 ? 'smile' : 'flat', struggle: 0, look: [-0.25, 0.5, 0] });
      const m = X.rigs.monk, rockC = X.sets.mountain.getObjectByName('ShrineRock').getWorldPosition(new THREE.Vector3());
      const tal = rockC.clone().add(V(-0.2, 0.55, 0.78));
      const goal = V(tal.x - 0.15, 0, tal.z + 0.75), start = V(goal.x + 3.2, 0, goal.z + 1.6), k = ease.out(clamp01(u / 1.1));
      const p0 = lerpV(start, goal, k); p0.y = groundY(X.sets.mountain, p0.x, p0.z);
      place(m, p0.x, p0.y, p0.z, yawTo(p0, tal));
      const wp = walkPose(u * 1.1, { stride: 0.28 });
      const p = track(u, [[0, mixPose(wp, STAND, 0)], [1.1, mixPose(walkPose(1.2, { stride: 0.28 }), STAND, 1), ease.io], [1.5, REACH_UP, ease.io], [2.2, addPose(REACH_UP, { hL: [0, 0.05, -0.2], hR: [0, 0.05, -0.2] })]]);
      pose(m, u < 1.1 ? mixPose(wp, STAND, smooth(0.8, 1.1, u)) : p);
      placeProp(X.props.monkstaff, toWorld(m, [0.5, 0, 0.6]), V(0.05, 1, 0.05).normalize(), V(0, 0, 1)); X.props.monkstaff.position.y = groundY(X.sets.mountain, X.props.monkstaff.position.x, X.props.monkstaff.position.z) - 0.1;
      const lift = smooth(1.5, 2.2, u);
      const hands = gripWorld(m, 'R').add(gripWorld(m, 'L')).multiplyScalar(0.5);
      X.talisman.position.copy(lift > 0 ? lerpV(tal, hands, lift) : tal); X.talisman.lookAt(X.talisman.position.clone().add(V(0, 0, 1)));
      X.talisman.material.emissiveIntensity = 0.6 + 2.5 * lift;
    },
    fx(u, t) { mistAt(t, { center: HEAD().add(V(0, 0, -10)), radius: 20, y: 0.5, height: 2.5, w: 18, opacity: 0.3, color: '#f0d8c8', n: 12 });
      embersAt(t, { at: X.talisman.position, n: Math.floor(80 * smooth(1.5, 2.0, u)), rise: 0.5, spread: 0.6, height: 1.6, color: '#ffd060', size: 0.05 }); },
    cam(u, D) { const h = HEAD(), k = ease.io(smooth(0, D, u)); return { pos: V(h.x + lerp(4.6, 4.0, k), h.y + 2.6, h.z + lerp(10.5, 9.6, k)), look: h.clone().add(V(1.3, 2.4, -1.4)), fov: 48, focus: 7, ap: 0.0012 }; },
    rigs: ['wukong', 'monk'], wind: V(0.6, 0, 0),
  },
  // ---------------------------------------------------------------- 18 rocks burst; Wukong leaps free and bows; the golden circlet appears
  free: {
    stage() { hideAll(); show(X.sets.mountain, X.rigs.wukong, X.rigs.monk, X.talisman, X.props.monkstaff); seasonCovers(0, 0.6, 1, '#f3b9c9'); applyLook(LK.dawn, HEAD(), 12, { sun: [0.4, 0.2, -0.9] }); },
    update(u, t) {
      const r = X.rigs.wukong, h = HEAD(), m = X.rigs.monk;
      const mp = V(h.x + 1.9, 0, h.z + 2.2); mp.y = groundY(X.sets.mountain, mp.x, mp.z); place(m, mp.x, mp.y, mp.z, yawTo(mp, h) + 0.2);
      const pm = track(u, [[0, addPose(STAND, { hL: [-0.1, 1.15, 0.3], hR: [0.0, 0.95, 0.2] })], [0.3, addPose(STAND, { ch: [-0.1, 0, 0], nk: [-0.2, 0, 0], hL: [0.1, 1.3, 0.3], hR: [-0.3, 1.0, 0.1] }), ease.out], [1.4, PRAY, ease.io]]);
      pose(m, breathe(pm, t)); X.talisman.position.copy(gripWorld(m, 'L')); X.talisman.visible = u < 1.3;
      placeProp(X.props.monkstaff, toWorld(m, [0.5, 0, 0.3]), V(0.05, 1, 0.05).normalize(), V(0, 0, 1)); X.props.monkstaff.position.y = mp.y - 0.1;
      const landP = V(h.x + 0.4, 0, h.z + 1.0); landP.y = groundY(X.sets.mountain, landP.x, landP.z); const yaw = yawTo(landP, mp);
      if (u < 0.2) { place(r, h.x, h.y - 1.33 + u * 2, h.z, 0); pose(r, CROUCH); r.face('fierce', 'grin'); }
      else if (u < 1.0) { const k = (u - 0.2) / 0.8, hw = V(lerp(h.x, landP.x, k), lerp(h.y - 0.4, landP.y + 0.6, k) + Math.sin(k * PI) * 3.2, lerp(h.z, landP.z, k));
        pose(r, mixPose(TUCK, CROUCH, smooth(0.8, 1, k))); flipAt(r, hw, -k * PI * 2, yaw); r.face('grin', 'grin'); }
      else { place(r, landP.x, landP.y, landP.z, yaw); pose(r, breathe(track(u - 1.0, [[0, CROUCH], [0.35, KNEEL, ease.out], [1.0, addPose(KNEEL, { ch: [0.15, 0, 0], nk: [-0.25, 0, 0] }), ease.io]]), t));
        r.face(u < 1.5 ? 'open' : 'wide', 'smile'); }
      const g = smooth(1.45, 1.6, u); wkCirclet(u > 1.45, 4 * g * (1 - smooth(1.7, 2.3, u)) + 0.15);
    },
    fx(u, t) { const h = HEAD(), T0 = window.__shotT0 + 0.15;
      puffsAt(dust, t, [{ at: [h.x, h.y + 0.2, h.z], t0: T0, n: 50, r: 3.5, up: 1.2, s: 2.2, life: 2.4 }]); dust.material.color.set('#b0a898');
      debrisAt(h.clone().add(V(0, 0.3, 0)), T0, t, 14, 5);
      grade.uniforms.flash.value = Math.max(0.6 * Math.exp(-(((u - 0.15) / 0.05) ** 2)), 0.45 * Math.exp(-(((u - 1.5) / 0.06) ** 2))); grade.uniforms.flashCol.value.set(u > 1 ? '#ffe9a8' : '#ffffff');
      const r = X.rigs.wukong; r.head.updateMatrixWorld(true);
      embersAt(t, { at: r.head.localToWorld(V(0, 0.2, 0)), n: Math.floor(120 * smooth(1.45, 1.6, u) * (1 - smooth(1.9, 2.4, u))), rise: 0.3, spread: 0.5, height: 0.8, color: '#ffd060', size: 0.04 }); },
    cam(u, D) { const h = HEAD(), r = X.rigs.wukong, k = ease.io(smooth(1.0, D, u)), wp = toWorld(r, [0, 0.9, 0]);
      return { pos: lerpV(V(h.x - 1.5, h.y + 1.2, h.z + 6.5), V(h.x - 0.6, h.y + 0.9, h.z + 3.6), k), look: lerpV(V(h.x + 0.4, h.y + 1.6, h.z), wp.clone().add(V(0.4, 0.2, 0)), smooth(0, 1.2, u)), fov: 42, focus: lerp(6, 3, k), ap: 0.0016, shake: 0.08 * Math.exp(-(((u - 0.2) / 0.25) ** 2)) }; },
    rigs: ['wukong', 'monk'], wind: V(0.6, 0, 0),
  },
  // ---------------------------------------------------------------- 19 together they walk west (golden road)
  walk: {
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.horse, X.props.staff, X.props.rake, X.props.spade); wkCirclet(true, 0.15); applyLook(LK.golden, V(0, 0, 0), 14, { sun: [-0.6, 0.3, 0.75] }); X.rigs.wukong.face('open', 'smile'); },
    update(u, t) { company(u + 1, 2.5); X.rigs.wukong.face('open', 'smile'); },
    fx(u, t) { puffsAt(dust, t, [0, 1, 2, 3].map((k) => { const t0 = Math.floor(u * 3) / 3 - k / 3; const x = 2.5 - 1.14 * (t0 + 1); return { at: [x + 0.4, groundY(X.sets.road, x, roadZ(x)) + 0.05, roadZ(x)], t0: window.__shotT0 + t0, n: 6, r: 0.6, up: 0.15, s: 0.6, life: 1.4 }; })); dust.material.color.set('#d8b88a'); },
    cam(u, D) { const x = 2.5 - 1.14 * (u + 1), k = ease.io(smooth(0, D, u));
      return { pos: V(x - 5.6, groundY(X.sets.road, x - 5.6, roadZ(x - 5.6)) + 0.7, roadZ(x - 5.6) + 1.8), look: V(x - 0.6, groundY(X.sets.road, x, roadZ(x)) + 1.4, roadZ(x)), fov: 40, focus: 5.0, ap: 0.0016 }; },
    rigs: ['wukong', 'monk', 'pig', 'river', 'horse'], wind: V(0.5, 0, 0.3),
  },
  trials: {
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.horse, X.props.staff, X.props.rake, X.props.spade); wkCirclet(true, 0.15); applyLook(LK.golden, V(-30, 0, 0), 16, { sun: [0.3, 0.16, -0.95] }); },
    update(u, t) { company(u + 3, -30, { spacing: 1.1 }); X.rigs.wukong.face('open', 'smile'); },
    fx(u, t) { mistAt(t, { center: V(-40, 0, -40), radius: 40, y: 1, height: 4, w: 40, opacity: 0.3, color: '#ffd8b0', n: 12 }); },
    cam(u, D) { const x = -30 - 1.14 * (u + 3), k = ease.io(smooth(0, D, u)); const cx = x + 2 - 1.5 * k, cz = roadZ(x) + 9; return { pos: V(cx, Math.max(groundY(X.sets.road, cx, cz), groundY(X.sets.road, x, roadZ(x))) + 1.6, cz), look: V(x + 1.5, groundY(X.sets.road, x, roadZ(x)) + 2.2, roadZ(x) - 6), fov: 40, focus: 11, ap: 0.0008 }; },
    rigs: ['wukong', 'monk', 'pig', 'river', 'horse'], wind: V(0.5, 0, 0.3),
  },
  // ---------------------------------------------------------------- 21 a demon leaps out; one swing and it is a harmless rabbit again
  demons: {
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong, X.rigs.demon, X.props.staff); wkCirclet(true, 0.15); applyLook(LK.dawn, V(-60, 0, 0), 10, { sun: [-0.7, 0.25, -0.6], dens: 0.008 }); },
    update(u, t) {
      const x0 = -60, w = X.rigs.wukong, d = X.rigs.demon, I = 0.55, gw = V(x0, groundY(X.sets.road, x0, roadZ(x0)), roadZ(x0));
      place(w, gw.x, gw.y, gw.z, -PI / 2);
      const pw = u < I - 0.2 ? SPIN(u * 18) : track(u, [[I - 0.2, SPIN((I - 0.2) * 18)], [I, SWING_HIT, ease.snap], [I + 0.6, addPose(SWING_HIT, { hips: [0, 0.06, 0] }), ease.out]]);
      pose(w, pw); hold(w, X.props.staff, pw, 'R'); w.face('fierce', u < I ? 'strain' : 'grin');
      const dp = V(x0 - lerp(3.2, 1.3, ease.in(clamp01(u / I))), 0, gw.z - 0.1);
      if (u < I) { dp.y = groundY(X.sets.road, dp.x, dp.z) + Math.sin(clamp01(u / I) * PI) * 0.5; place(d, dp.x, dp.y, dp.z, PI / 2); pose(d, OGRE_LUNGE); d.root.visible = true; X.bunny.visible = false; }
      else { const k = u - I, bx = dp.x - k * 6; d.root.visible = k < 0.12; place(d, bx, groundY(X.sets.road, bx, dp.z) + k * 3, dp.z, PI / 2); d.root.rotation.x = -k * 4; pose(d, OGRE_LUNGE);
        X.bunny.visible = k > 0.12; const hop = Math.abs(Math.sin((k - 0.12) * 9)) * 0.25, bp = V(dp.x - 2.3 - (k - 0.12) * 1.6, 0, dp.z + 0.3);
        X.bunny.position.set(bp.x, groundY(X.sets.road, bp.x, bp.z) + hop, bp.z); X.bunny.rotation.set(0, PI / 2 + PI, 0); X.bunny.scale.setScalar(1.6); }
    },
    fx(u, t) { const I = 0.55, T0 = window.__shotT0 + I + 0.1, x0 = -60; const at = [x0 - 2.4, groundY(X.sets.road, x0 - 2.4, roadZ(x0)) + 0.6, roadZ(x0)];
      puffsAt(smoke, t, [{ at, t0: T0, n: 40, r: 1.0, up: 0.6, s: 1.1, life: 1.2 }]); smoke.material.color.set('#e8e0f0');
      embersAt(t, { at: V(x0 - 0.8, at[1] + 0.6, at[2]), burst: { t0: window.__shotT0 + I }, n: 160, color: '#ffe080', size: 0.06 });
      grade.uniforms.flash.value = 0.4 * Math.exp(-(((u - I) / 0.05) ** 2)); },
    cam(u, D, sh) { const x0 = -60, gy = groundY(X.sets.road, x0, roadZ(x0)); return { pos: V(x0 - 1.4, gy + 1.2, roadZ(x0) + 7.2), look: V(x0 - 1.5, gy + 1.0, roadZ(x0)), fov: 48, focus: 7.2, ap: 0.0014, shake: 0.04 * Math.exp(-(((u - 0.55) / 0.12) ** 2)) }; },
    rigs: ['wukong', 'demon'], wind: V(0.5, 0, 0),
  },
  desert: {
    stage() { hideAll(); show(X.sets.desert, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.horse, X.props.staff, X.props.rake, X.props.spade); wkCirclet(true, 0.15); applyLook(LK.desert, V(0, 0, 0), 20); },
    update(u, t) { company(u + 5, 4, { set: X.sets.desert, spacing: 1.2 }); X.rigs.wukong.face('open', 'flat'); },
    fx(u, t) { puffsAt(dust, t, [{ at: [-10, 0.5, -6], t0: -20, n: 30, r: 6, up: 0.5, s: 4, life: 1e9, loop: 6, k: 0.6 }]); dust.material.color.set('#e8c090'); dust.material.opacity = 0.35; },
    cam(u, D) { const k = ease.io(smooth(0, D, u)); return { pos: V(lerp(-3, -4.5, k), groundY(X.sets.desert, -3, 12) + 0.8, 12), look: V(-2, groundY(X.sets.desert, -2, 0) + 2.2, -2), fov: 44, focus: 13, ap: 0.0008 }; },
    rigs: ['wukong', 'monk', 'pig', 'river', 'horse'], wind: V(1.5, 0, 0.5), raysK: 1.2,
  },
  river: {
    stage() { hideAll(); show(X.sets.river, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.horse, X.props.staff, X.props.rake, X.props.spade); makeWater().visible = true; wkCirclet(true, 0.15); applyLook(LK.river, V(0, 0, 0), 16); },
    update(u, t) {
      const rz = (x) => -(8.4 + 2 * Math.sin(x * 0.05)) * -1;
      company(u + 7, 4, { set: X.sets.river, spacing: 1.1 });
      for (const r of [X.rigs.wukong, X.rigs.pig, X.rigs.river, X.horse]) { r.root.position.y = Math.max(r.root.position.y, -0.35); }
      X.rigs.wukong.face('open', 'smile');
    },
    fx(u, t) { mistAt(t, { center: V(0, 0, -20), radius: 30, y: 0.3, height: 2, w: 30, opacity: 0.25, color: '#e0e8f0', n: 10 }); },
    cam(u, D) { const k = ease.io(smooth(0, D, u)); return { pos: V(lerp(-6, -7.5, k), 0.45, 6.5), look: V(-1.5, 1.2, 0), fov: 42, focus: 7.6, ap: 0.0012 }; },
    rigs: ['wukong', 'monk', 'pig', 'river', 'horse'], wind: V(0.5, 0, 0.3),
  },
  // ---------------------------------------------------------------- 25 sunset rest: the monkey who fought Heaven learns patience
  patience: {
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.horse, X.props.staff, X.props.rake, X.props.spade, X.props.monkstaff); wkCirclet(true, 0.15);
      applyLook(LK.sunset, V(-90, 0, 0), 12, { sun: [-0.9, 0.06, -0.35] }); },
    update(u, t) {
      const x0 = -90, z0 = roadZ(x0) - 3.0, g = (x, z) => groundY(X.sets.road, x, z);
      const m = X.rigs.monk, w = X.rigs.wukong, pg = X.rigs.pig, rv = X.rigs.river, h = X.horse;
      place(m, x0 + 0.7, g(x0 + 0.7, z0), z0, 0.35); pose(m, breathe(addPose(SIT_X, PRAY, 0), t, 0.6)); pose(m, breathe(mixPose(SIT_X, addPose(SIT_X, { hL: [-0.14, 0.75, 0.0], hR: [0.14, 0.75, 0.0], eL: [0.8, -0.6, 0], eR: [-0.8, -0.6, 0] }), 1), t, 0.6));
      place(w, x0 - 0.5, g(x0 - 0.5, z0 + 0.2), z0 + 0.2, 0.2);
      const fidget = 1 - smooth(1.8, 2.8, u);
      const pw = mixPose(addPose(SIT_X, { nk: [0, 0.5 * Math.sin(u * 5) * fidget, 0], hd: [0, 0.2 * Math.sin(u * 7) * fidget, 0], hR: [0.1 * fidget, 0.25 * fidget * Math.abs(Math.sin(u * 6)), 0] }), SIT_X, 1 - fidget);
      pose(w, breathe(pw, t, 0.7)); w.face(u < 2.8 ? (fidget > 0.5 ? 'sly' : 'open') : 'calm', u < 2.8 ? 'flat' : 'smile');
      placeProp(X.props.staff, toWorld(w, [-0.35, 0.05, 0.45]), dirWorld(w, [-1, 0.02, 0.1]), V(0, 1, 0));
      placeProp(X.props.monkstaff, toWorld(m, [0.6, 0, 0.1]), V(0.05, 1, 0.02).normalize(), V(0, 0, 1)); X.props.monkstaff.position.y -= 0.0;
      place(pg, x0 + 4, g(x0 + 4, z0 - 2), z0 - 2, -0.8); pose(pg, widen(breathe(SIT_X, t, 1.6), 0.1)); placeProp(X.props.rake, toWorld(pg, [0.6, 0.05, 0.3]), dirWorld(pg, [0.1, 0.05, 1]), V(0, 1, 0));
      place(rv, x0 + 3.2, g(x0 + 3.2, z0 + 1.2), z0 + 1.2, -1.2); pose(rv, breathe(STAND, t)); hold(rv, X.props.spade, P({ sw: [0, 1, 0.05] }), 'R');
      placeHorse(h, x0 + 6.5, g(x0 + 6.5, z0 - 1), z0 - 1, -0.6); horsePose(h, t, { idle: true, graze: 0.8 });
      { const pr = P({ hR: [-0.22, 1.1, 0.15], eR: [-0.8, -0.6, -0.2], sw: [0, 1, 0.05] }); pose(rv, breathe(pr, t)); hold(rv, X.props.spade, pr, 'R'); }
    },
    fx(u, t) { mistAt(t, { center: V(-110, 0, -30), radius: 40, y: 1, height: 3, w: 40, opacity: 0.3, color: '#ffb890', n: 12 }); embersAt(t, { at: V(-90, 0.6, -4), n: 50, rise: 0.4, spread: 8, height: 3, color: '#ffd080', size: 0.035 }); },
    cam(u, D) { const x0 = -90, z0 = roadZ(x0) - 3.0, gy = groundY(X.sets.road, x0, z0), k = ease.io(smooth(0, D, u));
      return { pos: V(x0 + lerp(-1.2, -0.4, k), gy + lerp(1.3, 0.95, k), z0 + lerp(6.5, 3.3, k)), look: V(x0 + 0.1, gy + 0.7, z0), fov: 38, focus: lerp(6.6, 3.4, k), ap: 0.0018 }; },
    rigs: ['wukong', 'monk', 'pig', 'river', 'horse'], wind: V(0.4, 0, 0.2), noFlash: true,
  },
  // ---------------------------------------------------------------- 26 the temple at the end of the road: light fills the hall
  temple: {
    stage() { hideAll(); show(X.sets.temple, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.props.staff, X.props.rake, X.props.spade); wkCirclet(true, 0.15); applyLook(LK.hall, V(0, 0, -6), 16); bloom.strength = 0.45; bloom.threshold = 0.8;
      fireLight.position.set(0, 4, -15); fireLight.color.set('#ffc070'); fireLight.intensity = 60; fireLight.distance = 40; },
    update(u, t) {
      const W = X.rigs.wukong, M = X.rigs.monk, Pg = X.rigs.pig, R = X.rigs.river, k = u * 0.9;
      const go = (r, x, z, ph, base) => { const p = walkPose(u * 0.85 + ph, { stride: 0.26, arm: 0.1 }); place(r, x, 0, z - k * 1.0, PI); pose(r, base ? mixPose(p, base, 0.8) : p); return base ? mixPose(p, base, 0.8) : p; };
      const pw = go(W, -0.6, 11.5, 0, STAFF_WALK); hold(W, X.props.staff, pw, 'R');
      go(M, 0.6, 11.0, 0.3, PRAY);
      const pp = go(Pg, -1.6, 13.0, 0.5, SHOULDER_TOOL('R')); hold(Pg, X.props.rake, widen(pp, 0.12), 'R'); pose(Pg, widen(pp, 0.12));
      const pr = go(R, 1.7, 13.4, 0.7, STAFF_WALK); hold(R, X.props.spade, pr, 'R');
      W.face('open', 'smile');
    },
    fx(u, t) { shaftsAt(t, { list: [[-3, 7, -6, 2.5, 16], [0, 7, -4, 3.5, 18], [3, 7, -6, 2.5, 16], [-1.5, 7, 2, 2, 14], [2, 7, 3, 2, 14]], color: '#ffd890', opacity: 0.13, dir: V(0, -1, 0.35) });
      embersAt(t, { at: V(0, 0.5, -6), n: 160, rise: 0.4, spread: 9, height: 7, color: '#ffd890', size: 0.04 }); },
    cam(u, D) { const k = ease.io(smooth(0, D, u)); return { pos: V(lerp(0.6, 0.2, k), lerp(1.6, 2.4, k), lerp(16.5, 15.5, k)), look: V(0, lerp(2.4, 3.6, k), -14), fov: 46, focus: 6, ap: 0.0008 }; },
    rigs: ['wukong', 'monk', 'pig', 'river'], wind: V(0, 0, -0.4), raysK: 1.0,
  },
  // ---------------------------------------------------------------- 27 Wukong, calm, is named the Victorious Fighting Buddha
  named: {
    stage() { hideAll(); show(X.sets.temple, X.rigs.wukong, X.props.staff); wkCirclet(true, 0.3); applyLook(LK.hall, V(0, 0, -12), 10, { sun: [0.4, 0.5, 0.8], rays: 0.25 }); bloom.strength = 0.45; bloom.threshold = 0.8;
      fireLight.position.set(0.5, 2.5, -7.0); fireLight.color.set('#ffc070'); fireLight.intensity = 14; fireLight.distance = 30; },
    update(u, t) {
      const W = X.rigs.wukong; place(W, 0, 0, -9.2, PI);
      const p = track(u, [[0, STAND], [1.0, BOW, ease.io], [1.8, addPose(BOW, { hr: [-0.25, 0, 0], ch: [-0.3, 0, 0], nk: [-0.4, 0, 0] }), ease.io], [2.4, addPose(PRAY, { nk: [-0.1, 0, 0] }), ease.io]]);
      pose(W, breathe(addPose(p, PRAY, u > 1.8 ? 0 : 0), t, 0.6)); W.face(u < 1.9 ? 'calm' : 'open', 'smile');
      placeProp(X.props.staff, toWorld(W, [0.45, 0, 0.15]), V(0, 1, 0.02).normalize(), V(0, 0, 1)); X.props.staff.position.y = 0.92;
    },
    fx(u, t) { embersAt(t, { at: V(0, 0.2, -9.2), n: 220, rise: 0.4, spread: 2.5, height: 4, color: '#ffd890', size: 0.035 });
      shaftsAt(t, { list: [[0, 7, -9, 2.6, 16], [-1.5, 7, -10, 1.6, 14], [1.6, 7, -10, 1.6, 14]], color: '#ffe0a0', opacity: 0.12, dir: V(0, -1, 0.3) }); },
    cam(u, D) { const k = ease.io(smooth(0, D, u)); return { pos: V(lerp(0.5, 0.2, k), lerp(1.25, 1.35, k), lerp(-5.6, -6.9, k)), look: V(0, 1.25, -9.6), fov: 38, focus: lerp(3.6, 2.4, k), ap: 0.0022 }; },
    rigs: ['wukong'], wind: V(0, 0.2, 0.2), noFlash: true,
  },
  // ---------------------------------------------------------------- 28 pull back over misty peaks; the closing card
  peaks: {
    stage() { hideAll(); show(X.sets.temple); applyLook(LK.peaks, V(0, 0, -400), 40); bloom.strength = 0.35; },
    update() {},
    fx(u, t) { mistAt(t, { center: V(0, -20, -400), radius: 160, y: 0, height: 14, w: 160, opacity: 0.4, color: '#ffe0c8', n: 18, drift: 1.5 }); },
    cam(u, D) { const k = ease.io(smooth(0, D, u)); return { pos: V(lerp(6, 40, k), lerp(14, 70, k), -400 + lerp(34, 170, k)), look: V(0, lerp(10, 2, k), -400), fov: 42, focus: 100, ap: 0.0001 }; },
    noFlash: true, fade: (u, D) => smooth(D - 0.5, D, u),
  },
  lineup: {   // debug: all characters side by side
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong, X.rigs.monk, X.rigs.pig, X.rigs.river, X.rigs.demon, X.horse, X.bunny); wkCirclet(true, 0.15); applyLook(LK.spring, V(0, 0, 0), 10); },
    update(u, t) { const g = (x) => groundY(X.sets.road, x, roadZ(x)); const L = [['demon', -3.2], ['pig', -1.9], ['wukong', -0.7], ['monk', 0.5], ['river', 1.8]];
      for (const [k, x] of L) { place(X.rigs[k], x, g(x), roadZ(x), (window.__yaw || 0)); pose(X.rigs[k], k === 'pig' || k === 'demon' ? widen(STAND, 0.12) : STAND); }
      placeHorse(X.horse, 4.2, g(4.2), roadZ(4.2) - 0.5, -PI / 2 + 0.4 + (window.__yaw || 0)); horsePose(X.horse, t, { idle: true }); X.bunny.position.set(-2.5, g(-2.5), roadZ(-2.5) + 1); X.bunny.visible = true; },
    fx() {}, cam() { const c = window.__cam || [0.4, 1.2, 13, 0.4, 1.0, 40]; return { pos: V(c[0], groundY(X.sets.road, 0, 0) + c[1], c[2]), look: V(c[3], groundY(X.sets.road, 0, 0) + c[4], 0), fov: c[5], focus: c[2], ap: 0.0002 }; }, noFlash: true,
  },
  wkface: {
    stage() { hideAll(); show(X.sets.road, X.rigs.wukong); applyLook(LK.spring, V(0, 0, 0), 10); },
    update(u, t) { const r = X.rigs.wukong; place(r, 0, groundY(X.sets.road, 0, 0), 0, window.__yaw || 0); pose(r, STAND); r.face(window.__eyes || 'grin', window.__mouth || 'grin'); },
    fx() {}, cam() { const r = X.rigs.wukong; return { pos: toWorld(r, [0, 1.42, 1.3]).setX(0), look: toWorld(r, [0, 1.42, 0]), fov: 30, focus: 1.3, ap: 0.0005 }; }, noFlash: true,
  },
  black: { stage() { hideAll(); }, update() {}, fx() {}, cam() { return { pos: V(0, 10, 0), look: V(0, 10, -1), fov: 40, focus: 10, ap: 0 }; }, noFlash: true },
};
