// Character rig runtime: joint lookup, two-bone IK for arms/legs, keyframed pose blending with easing,
// procedural walk/run cycles and pendulum secondary motion (sleeves, hakama panels, hair locks, headband tails).
import * as THREE from 'three';
import { V, lerp, clamp01 } from './engine.js';

const DOWN = V(0, -1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

export const ease = {
  lin: (x) => x,
  io: (x) => x * x * (3 - 2 * x),
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  outBack: (x) => { const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; },     // overshoot = follow-through
  inBack: (x) => { const c = 1.6; return (c + 1) * x ** 3 - c * x * x; },                    // pull back first = anticipation
  snap: (x) => 1 - (1 - x) ** 5,
};

export function makeRig(root) {
  const g = (n) => root.getObjectByName(n);
  const r = { root, hips: g('Hips'), chest: g('Chest'), neck: g('Neck'), head: g('Head'), sh: {}, el: {}, wr: {}, grip: {}, hip: {}, kn: {}, an: {}, sleeve: {},
    hakF: g('HakamaF'), hakB: g('HakamaB'), strands: [], hilt: { K: g('HiltK'), W: g('HiltW') }, band: g('BandTail') };
  for (const s of ['L', 'R']) {
    r.sh[s] = g('Shoulder' + s); r.el[s] = g('Elbow' + s); r.wr[s] = g('Wrist' + s); r.grip[s] = g('Grip' + s);
    r.hip[s] = g('Hip' + s); r.kn[s] = g('Knee' + s); r.an[s] = g('Ankle' + s); r.sleeve[s] = g('Sleeve' + s);
  }
  for (let i = 0; i < 8; i++) { const a = g(`HairStrand${i}a`); if (a) r.strands.push([a, g(`HairStrand${i}b`)]); }
  r.joints = [r.hips, r.chest, r.neck, r.head, ...Object.values(r.sh), ...Object.values(r.el), ...Object.values(r.wr), ...Object.values(r.hip), ...Object.values(r.kn), ...Object.values(r.an)];
  r.rest = new Map(); for (const j of r.joints) r.rest.set(j, j.position.clone());
  r.hipsY = r.hips.position.y;
  r.len = { arm: [r.el.L.position.length(), r.wr.L.position.length()], leg: [r.kn.L.position.length(), r.an.L.position.length()] };
  // pendulum pieces: [obj, length, stiffness, damping, gravity, inertia, maxAngle, kind]
  r.pend = [];
  for (const s of ['L', 'R']) if (r.sleeve[s]) r.pend.push({ o: r.sleeve[s], len: 0.24, k: 6, c: 4.5, g: 9, inert: 1.0, max: 1.9, kind: 'sleeve', side: s });
  if (r.hakF) r.pend.push({ o: r.hakF, len: 0.8, k: 60, c: 14, g: 3, inert: 0.4, max: 1.2, kind: 'hakF' });
  if (r.hakB) r.pend.push({ o: r.hakB, len: 0.8, k: 50, c: 12, g: 3, inert: 0.5, max: 1.2, kind: 'hakB' });
  r.strands.forEach(([a, b], i) => { r.pend.push({ o: a, len: 0.1, k: 25, c: 5, g: 6, inert: 1.2, max: 1.6, kind: 'hair' });
    if (b) r.pend.push({ o: b, len: 0.12, k: 12, c: 3.5, g: 7, inert: 1.2, max: 1.4, kind: 'hair', parentP: r.pend[r.pend.length - 1] }); });
  if (r.band) r.pend.push({ o: r.band, len: 0.18, k: 3, c: 2.5, g: 5, inert: 1.2, max: 2.2, kind: 'band' });
  for (const nm of ['ScarfA', 'ScarfB']) { const a = g(nm + '0'), b = g(nm + '1');
    if (a) { r.pend.push({ o: a, len: 0.16, k: 5, c: 2.6, g: 6, inert: 1.5, max: 2.3, kind: 'scarf' });
      if (b) r.pend.push({ o: b, len: 0.16, k: 3, c: 2.0, g: 6, inert: 1.5, max: 2.0, kind: 'scarf' }); } }
  r.tail = []; for (let i = 0; i < 8; i++) { const t = g('Tail' + i); if (t) r.tail.push(t); }
  r.tailRest = r.tail.map((t) => t.quaternion.clone());
  r.faces = {}; root.traverse((o) => { const m = /^Face_(\w+?)(_\d+)?$/.exec(o.name); if (m && o.isMesh) r.faces[m[1]] = o; else if (m && !r.faces[m[1]]) r.faces[m[1]] = o; });
  for (const p of r.pend) p.q0 = p.o.quaternion.clone();
  return r;
}

export function setFace(r, name) { for (const [k, o] of Object.entries(r.faces || {})) o.visible = k === name; }
// tail: curl (0 straight back/down .. 1 big upward curl), wave phase t, sway amplitude
export function tailPose(r, t, { curl = 0.6, wave = 1, sway = 0.25, lift = 0 } = {}) {
  if (!r.tail || !r.tail.length) return;
  r.tail.forEach((j, i) => { const k = i / (r.tail.length - 1);
    const ax = (i === 0 ? lift : 0) + curl * (0.18 + 0.12 * k) + 0.12 * wave * Math.sin(t * 3.1 - i * 0.7);
    const az = sway * Math.sin(t * 2.3 - i * 0.55) * (0.3 + k);
    j.quaternion.copy(r.tailRest[i]).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(ax, 0, az))); });
}
export function resetRig(r) {
  for (const j of r.joints) { j.quaternion.identity(); j.position.copy(r.rest.get(j)); }
  for (const p of r.pend) p.o.quaternion.copy(p.q0);
}

export function place(r, x, y, z, ry = 0) { r.root.position.set(x, y, z); r.root.rotation.set(0, ry, 0); r.root.visible = true; }

// --- IK --------------------------------------------------------------------------------------
function setWorldQuat(obj, qWorld) {
  obj.parent.getWorldQuaternion(_q2); obj.quaternion.copy(_q2.invert().multiply(qWorld)); obj.updateMatrixWorld(true);
}
function basisQuat(yAxis, zHint, out) {   // world quaternion whose local +Y = yAxis and +Z ~ zHint
  const y = yAxis.clone().normalize(), z = zHint.clone().addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1).addScaledVector(y, -y.z); z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.setFromRotationMatrix(_m.makeBasis(x, y, z));
}
export function solveLimb(upper, lower, end, target, pole, scale, zSign = 1) {
  upper.parent.updateMatrixWorld(true);
  const A = upper.getWorldPosition(new THREE.Vector3());
  const L1 = lower.position.length() * scale, L2 = end.position.length() * scale;
  const d = target.clone().sub(A); let dist = d.length(); d.normalize();
  dist = Math.min(Math.max(dist, Math.abs(L1 - L2) + 1e-3), (L1 + L2) * 0.9995);
  const ca = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const pd = pole.clone().addScaledVector(d, -pole.dot(d)); if (pd.lengthSq() < 1e-8) pd.set(0, 0, 1); pd.normalize();
  const B = A.clone().addScaledVector(d, L1 * ca).addScaledVector(pd, L1 * sa);
  const T = A.clone().addScaledVector(d, dist);
  basisQuat(A.clone().sub(B), pd.clone().multiplyScalar(zSign), _q); setWorldQuat(upper, _q);
  basisQuat(B.clone().sub(T), pd.clone().multiplyScalar(zSign), _q); setWorldQuat(lower, _q);
}

// --- poses -------------------------------------------------------------------------------------
// Pose fields (character-local, metres at scale 1, character faces +Z, its left is +X):
//  hips:[dx,dy,dz] offset, hr:[rx,ry,rz] hips rotation, ch:[..] chest, nk:[..] neck, hd:[..] head,
//  hL/hR:[x,y,z] wrist targets, eL/eR: elbow pole dir, fL/fR:[x,y,z] ankle targets, kL/kR: knee pole dir,
//  wL/wR: wrist euler, tL/tR: foot pitch, body:[rx,ry,rz] whole-body tilt about the feet (falls), lift: root y offset
export const REST = {
  hips: [0, 0, 0], hr: [0, 0, 0], ch: [0, 0, 0], nk: [0, 0, 0], hd: [0, 0, 0],
  hL: [0.24, 0.93, 0.02], hR: [-0.24, 0.93, 0.02], eL: [0.6, 0, -1], eR: [-0.6, 0, -1],
  fL: [0.1, 0.09, 0], fR: [-0.1, 0.09, 0], kL: [0.15, 0, 1], kR: [-0.15, 0, 1],
  wL: [0, 0, 0], wR: [0, 0, 0], tL: 0, tR: 0, body: [0, 0, 0], lift: 0,
};
export function P(over = {}) { const p = {}; for (const k in REST) p[k] = Array.isArray(REST[k]) ? REST[k].slice() : REST[k]; return Object.assign(p, over); }
export function mixPose(a, b, t) {
  const o = {};
  for (const k in REST) { const x = a[k] ?? REST[k], y = b[k] ?? REST[k]; o[k] = Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : lerp(x, y, t); }
  return o;
}
export function addPose(a, d, w = 1) {   // additive layer (offsets only)
  const o = {};
  for (const k in REST) { const x = a[k] ?? REST[k], y = d[k]; o[k] = y === undefined ? x : Array.isArray(x) ? x.map((v, i) => v + y[i] * w) : x + y * w; }
  return o;
}
// keys: [[time, pose, easeIntoThisKey], ...]
export function track(u, keys) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1, e] = keys[i], [t0, p0] = keys[i - 1];
    if (u < t1) return mixPose(p0, p1, (e || ease.io)(clamp01((u - t0) / (t1 - t0))));
  }
  return keys[keys.length - 1][1];
}

const E = (a) => new THREE.Euler(a[0], a[1], a[2], 'YXZ');
export function pose(r, p) {
  resetRig(r);
  const s = r.root.scale.x;
  r.hips.position.set(p.hips[0], r.hipsY + p.hips[1], p.hips[2]);
  r.hips.quaternion.setFromEuler(E(p.hr)); r.chest.quaternion.setFromEuler(E(p.ch));
  r.neck.quaternion.setFromEuler(E(p.nk)); r.head.quaternion.setFromEuler(E(p.hd));
  r.root.updateMatrixWorld(true);
  // whole-body tilt (falling/leaning) is applied on the root via a pivot at the feet: emulate by rotating root around origin
  const L = (v) => r.root.localToWorld(V(v[0], v[1], v[2]));
  const Ld = (v) => r.root.localToWorld(V(v[0], v[1], v[2])).sub(r.root.localToWorld(V(0, 0, 0))).normalize();
  for (const sd of ['L', 'R']) {
    solveLimb(r.hip[sd], r.kn[sd], r.an[sd], L(p['f' + sd]), Ld(p['k' + sd]), s, 1);
    // feet: stay aligned with the body yaw, optional pitch
    r.root.getWorldQuaternion(_q); _q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p['t' + sd], 0, 0))); setWorldQuat(r.an[sd], _q);
    solveLimb(r.sh[sd], r.el[sd], r.wr[sd], L(p['h' + sd]), Ld(p['e' + sd]), s, -1);
    r.wr[sd].quaternion.setFromEuler(E(p['w' + sd])); r.wr[sd].updateMatrixWorld(true);
  }
}

// --- cycles -------------------------------------------------------------------------------------
export function walkPose(t, { speed = 1.0, stride = 0.32, lift = 0.12, bob = 0.035, arm = 0.18, lean = 0.06, run = 0 } = {}) {
  const ph = t * Math.PI * 2 * speed, s = Math.sin(ph), c = Math.cos(ph);
  const st = stride * (1 + run * 0.6), lf = lift * (1 + run * 1.2);
  const fz = (x) => x * st, fy = (x) => 0.09 + Math.max(0, x) * lf;
  return P({
    hips: [0, -Math.abs(c) * bob * (1 + run) - run * 0.06 + bob * 0.5, 0], hr: [lean + run * 0.18, s * 0.08, 0], ch: [run * 0.12, -s * 0.12, 0], nk: [-lean - run * 0.2, s * 0.06, 0],
    fL: [0.1, fy(-c), fz(s)], fR: [-0.1, fy(c), fz(-s)], tL: -Math.max(0, -c) * 0.4, tR: -Math.max(0, c) * 0.4,
    hL: [0.25, 0.94 + run * 0.12, -s * arm * (1 + run)], hR: [-0.25, 0.94 + run * 0.12, s * arm * (1 + run)],
    eL: [0.5, -0.3 * run, -1], eR: [-0.5, -0.3 * run, -1],
  });
}
export function breathe(p, t, k = 1) {
  return addPose(p, { hips: [0, Math.sin(t * 2.1) * 0.006 * k, 0], ch: [Math.sin(t * 2.1) * 0.015 * k, 0, 0], hL: [0, Math.sin(t * 2.1) * 0.008 * k, 0], hR: [0, Math.sin(t * 2.1) * 0.008 * k, 0] });
}

// --- secondary motion --------------------------------------------------------------------------
// Each frame is a pure function of time: the caller re-poses the scene at a few look-back samples and hands us
// the per-piece attach positions/rest directions; we integrate vector pendulums over that window.
export function samplePend(r) {
  const out = [];
  for (const p of r.pend) {
    p.o.parent.updateMatrixWorld(true);
    const pos = p.o.getWorldPosition(new THREE.Vector3());
    const pq = p.o.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(p.q0);
    let rest = DOWN.clone().applyQuaternion(pq);
    if (p.kind === 'hakF' || p.kind === 'hakB') {     // follow the knees: front panel tracks the forward knee, back the rear one
      const kL = r.kn.L.getWorldPosition(new THREE.Vector3()), kR = r.kn.R.getWorldPosition(new THREE.Vector3());
      const fwd = V(0, 0, 1).applyQuaternion(r.hips.getWorldQuaternion(new THREE.Quaternion()));
      const sel = (p.kind === 'hakF') === (kL.clone().sub(kR).dot(fwd) > 0) ? kL : kR;
      const mid = kL.clone().add(kR).multiplyScalar(0.5).lerp(sel, 0.6);
      rest = mid.sub(pos).normalize();
    }
    out.push({ pos, rest, pq });
  }
  return out;
}
export function simulatePend(r, hist, dt, wind = V(0, 0, 0)) {
  // hist: array (oldest..newest) of samplePend() results
  const n = hist.length, G = V(0, -1, 0);
  r.pend.forEach((p, i) => {
    let d = hist[0][i].rest.clone(), v = new THREE.Vector3();
    const att = (j) => hist[j][i].pos;
    for (let j = 1; j < n; j++) {
      const acc = j >= 2 ? att(j).clone().sub(att(j - 1)).sub(att(j - 1).clone().sub(att(j - 2))).divideScalar(dt * dt) : new THREE.Vector3();
      if (acc.length() > 60) acc.setLength(60);        // cuts / teleports
      const rest = hist[j][i].rest;
      const f = G.clone().multiplyScalar(p.g).addScaledVector(rest.clone().sub(d), p.k).addScaledVector(acc, -p.inert / p.len * 0.25)
        .addScaledVector(wind, p.kind === 'hakF' || p.kind === 'hakB' ? 0.3 : 1).addScaledVector(v, -p.c);
      for (let s = 0; s < 3; s++) {                    // 3 sub-steps per sample for stability
        const h = dt / 3; v.addScaledVector(f, h); v.addScaledVector(d, -v.dot(d)); d.addScaledVector(v, h).normalize();
      }
      const ang = d.angleTo(rest);
      if (ang > p.max) { const axis = new THREE.Vector3().crossVectors(rest, d).normalize(); if (axis.lengthSq() > 0.5) d.copy(rest).applyAxisAngle(axis, p.max); }
    }
    p.dir = d;
  });
  // apply: orient each piece so its local -Y points along d, keeping twist close to the parent frame
  for (const p of r.pend) {
    p.o.parent.updateMatrixWorld(true);
    const pq = p.o.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(p.q0);
    const curDown = DOWN.clone().applyQuaternion(pq);
    const qd = new THREE.Quaternion().setFromUnitVectors(curDown, p.dir);
    setWorldQuat(p.o, qd.multiply(pq));
  }
}

// --- props -------------------------------------------------------------------------------------
// prop: blade/pole along local +Y, grip at origin. Place by world grip position and blade direction.
export function placeProp(prop, gripW, dirW, upHint = V(0, 0, 1), scale = 1) {
  basisQuat(dirW, upHint, _q); prop.quaternion.copy(_q); prop.position.copy(gripW); prop.scale.setScalar(scale); prop.visible = true; prop.updateMatrixWorld(true);
}
export function gripWorld(r, side) { r.grip[side].updateMatrixWorld(true); return r.grip[side].getWorldPosition(new THREE.Vector3()); }
export function toWorld(r, v) { return r.root.localToWorld(V(v[0], v[1], v[2])); }
export function dirWorld(r, v) { return toWorld(r, v).sub(r.root.localToWorld(V(0, 0, 0))).normalize(); }
