// Atmosphere + particle systems. Every system is a pure function of time so frames can render in any order.
import * as THREE from 'three';
import { scene, camera, V, hash, smooth, clamp01, fx, U } from './engine.js';

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const softTex = canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
const puffTex = canvasTex(256, 256, (x, w) => {           // lumpy dust/smoke puff
  for (let i = 0; i < 26; i++) { const a = hash(i) * 6.28, d = hash(i + 9) * 60, r = 40 + hash(i + 4) * 50, cx = 128 + Math.cos(a) * d, cy = 128 + Math.sin(a) * d;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }
  x.globalCompositeOperation = 'destination-in'; const m = x.createRadialGradient(128, 128, 0, 128, 128, 128);   // fade to zero well inside the edges
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,0.85)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, w, w);
});
const mistTex = canvasTex(512, 256, (x, w, h) => {
  for (let i = 0; i < 90; i++) { const cx = 40 + hash(i) * 432, cy = 70 + hash(i + 3) * 120, r = 30 + hash(i + 7) * 90;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  x.globalCompositeOperation = 'destination-in'; const m = x.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.2, 'rgba(0,0,0,1)'); m.addColorStop(0.8, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = m; x.fillRect(0, 0, w, h); const m2 = x.createLinearGradient(0, 0, 0, h); m2.addColorStop(0, 'rgba(0,0,0,0)'); m2.addColorStop(0.3, 'rgba(0,0,0,1)'); m2.addColorStop(0.7, 'rgba(0,0,0,1)'); m2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m2; x.fillRect(0, 0, w, h);
});
const shaftTex = canvasTex(64, 256, (x, w, h) => {
  const lg = x.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, 'rgba(255,255,255,0.0)'); lg.addColorStop(0.15, 'rgba(255,255,255,0.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = lg; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'destination-in'; const hg = x.createLinearGradient(0, 0, w, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.5, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = hg; x.fillRect(0, 0, w, h);
});

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

// ---------------------------------------------------------------- cherry blossom petals
const petalGeo = (() => { const g = new THREE.PlaneGeometry(0.05, 0.035, 2, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.25); g.computeVertexNormals(); return g; })();
const petalMat = fx(new THREE.MeshStandardMaterial({ color: '#ffc4d4', emissive: '#ff9ab8', emissiveIntensity: 0.25, roughness: 0.6, side: THREE.DoubleSide }));
export const petals = new THREE.InstancedMesh(petalGeo, petalMat, 900); petals.frustumCulled = false; petals.userData.noDepth = true; petals.visible = false; scene.add(petals);
// mode: 'drift' (falling around camera) or 'swirl' (vortex burst past the lens around 'center')
export function petalsAt(t, { amount = 1, wind = V(1.2, 0, 0.3), center = null, swirl = 0, box = [14, 8, 14], size = 1 } = {}) {
  petals.visible = amount > 0; const n = Math.floor(petals.count * Math.min(1, amount)); petals.count = 900;
  const c = center || camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(5));
  for (let i = 0; i < 900; i++) {
    if (i >= n) { _m.makeScale(0, 0, 0); petals.setMatrixAt(i, _m); continue; }
    const fall = 0.5 + hash(i * 2.1) * 0.6, ph = hash(i * 5.3) * 100;
    let x = ((hash(i * 1.3) * box[0] + t * wind.x + 1000 * box[0]) % box[0]) - box[0] / 2;
    let z = ((hash(i * 3.7) * box[2] + t * wind.z + 1000 * box[2]) % box[2]) - box[2] / 2;
    let y = ((((hash(i * 0.9) * box[1] - t * fall) % box[1]) + box[1]) % box[1]) - box[1] / 2;
    x += Math.sin(t * 1.3 + ph) * 0.3; z += Math.cos(t * 1.1 + ph) * 0.3;
    if (swirl > 0) {   // vortex around the vertical axis through c
      const r = Math.hypot(x, z), a = Math.atan2(z, x) + swirl * t * (2.5 / (0.6 + r * 0.4)); const rr = r * (1 - 0.15 * swirl);
      x = Math.cos(a) * rr; z = Math.sin(a) * rr; y += Math.sin(a * 2 + t) * 0.3 * swirl;
    }
    _p.set(c.x + x, c.y + y, c.z + z);
    _e.set(t * (1 + hash(i) * 3) + ph, t * (0.7 + hash(i + 1) * 2) + ph, ph); _q.setFromEuler(_e); _s.setScalar((0.8 + hash(i * 7) * 0.7) * size);
    _m.compose(_p, _q, _s); petals.setMatrixAt(i, _m);
  }
  petals.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- rain
const RN = 5000;
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3));
export const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#c8d4e4', transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);
export function rainAt(t, amount = 1, slant = V(-1.5, -14, 0.6)) {
  rain.visible = amount > 0; const p = rainGeo.attributes.position.array, c = camera.position, f = camera.getWorldDirection(new THREE.Vector3());
  const cx = c.x + f.x * 6, cy = c.y, cz = c.z + f.z * 6, L = 0.045;
  for (let i = 0; i < RN; i++) {
    const bx = 16, by = 14, bz = 16, sp = 0.85 + hash(i * 1.9) * 0.3;
    const x = ((hash(i * 1.3) * bx + t * slant.x * sp) % bx + bx) % bx - bx / 2, z = ((hash(i * 2.7) * bz + t * slant.z * sp) % bz + bz) % bz - bz / 2;
    const y = (((hash(i * 0.7) * by + t * slant.y * sp) % by) + by) % by - by / 2;
    const k = i * 6, on = i < RN * amount ? 1 : 0;
    p[k] = cx + x; p[k + 1] = cy + y + (on ? 0 : -999); p[k + 2] = cz + z;
    p[k + 3] = cx + x - slant.x * L; p[k + 4] = cy + y - slant.y * L + (on ? 0 : -999); p[k + 5] = cz + z - slant.z * L;
  }
  rainGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- billboard puffs (dust bursts, battle smoke, mist wisps)
function makePuffs(n, color, opacity, tex = puffTex, blending = THREE.NormalBlending) {
  const m = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending, side: THREE.DoubleSide });
  fx(m); const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n); im.frustumCulled = false; im.userData.noDepth = true; im.visible = false; scene.add(im); return im;
}
export const dust = makePuffs(160, '#c9b08c', 0.85);
export const smoke = makePuffs(140, '#6e6660', 0.75);
// bursts: [{at:[x,y,z], t0, n, r, up, col}]   positions = f(t - t0)
export function puffsAt(im, t, bursts, { grow = 1.0, life = 2.2 } = {}) {
  let k = 0; const cq = camera.quaternion;
  for (const b of bursts) {
    const a = t - b.t0; if (a < 0 || a > (b.life || life)) { _m.makeScale(0, 0, 0); for (let i = 0; i < b.n && k < im.count; i++, k++) im.setMatrixAt(k, _m); continue; }
    const L = b.life || life, a0 = a;
    for (let i = 0; i < b.n && k < im.count; i++, k++) {
      const h1 = hash(i * 3.1 + b.t0), h2 = hash(i * 7.7 + b.t0), h3 = hash(i * 1.9 + b.t0);
      const a = b.loop ? ((a0 + h3 * b.loop) % b.loop) : a0;   // looping columns: each puff has its own age
      const ang = h1 * 6.283, spread = (b.r || 1.2) * (0.35 + 0.65 * h2) * (1 - Math.exp(-a * (b.k || 3.5)));
      _p.set(b.at[0] + Math.cos(ang) * spread, b.at[1] + (b.up || 0.4) * a * (0.5 + h3) + h3 * 0.2, b.at[2] + Math.sin(ang) * spread * (b.flat || 1));
      const s = (0.5 + h3 * 0.7) * (b.s || 1) * (0.5 + a * grow * 0.8);
      _q.copy(cq).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), h1 * 6 + a * 0.4 * (h2 - 0.5)));
      _s.setScalar(s * (1 - 0.0 * a)); _m.compose(_p, _q, _s); im.setMatrixAt(k, _m);
    }
  }
  // fade via per-instance scale is not enough: use global opacity from the youngest burst
  for (; k < im.count; k++) { _m.makeScale(0, 0, 0); im.setMatrixAt(k, _m); }
  im.instanceMatrix.needsUpdate = true; im.visible = bursts.some((b) => t >= b.t0 && t - b.t0 < (b.life || life));
  const ages = bursts.filter((b) => t >= b.t0 && !b.loop).map((b) => (t - b.t0) / (b.life || life)); const youngest = ages.length ? Math.min(...ages) : 1;
  im.material.opacity = bursts.some((b) => b.loop) ? (b0 => b0)(im === dust ? 0.6 : 0.55) : (im === dust ? 0.85 : 0.7) * (1 - smooth(0.45, 1.0, youngest));
}

// ---------------------------------------------------------------- mist cards (soft layers that drift; they catch the fog colour)
const mistMat = new THREE.MeshBasicMaterial({ map: mistTex, color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false, fog: true });
fx(mistMat);
export const mist = new THREE.Group(); scene.add(mist); mist.visible = false;
for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), mistMat); m.userData.i = i; m.userData.noDepth = true; mist.add(m); }
export function mistAt(t, { center = V(0, 0, 0), radius = 30, y = 1.0, height = 3, w = 26, opacity = 0.45, color = '#ffffff', drift = 0.4, n = 18 } = {}) {
  mist.visible = opacity > 0; mistMat.opacity = opacity; mistMat.color.set(color);
  const cy = Math.atan2(camera.position.x - center.x, camera.position.z - center.z);
  mist.children.forEach((m, i) => {
    m.visible = i < n; const a = hash(i * 3.3) * 6.28, d = radius * (0.25 + 0.75 * hash(i * 1.7));
    m.position.set(center.x + Math.cos(a) * d + Math.sin(t * 0.1 + i) * drift * 3 + t * drift, center.y + y + hash(i * 5.1) * height, center.z + Math.sin(a) * d);
    m.scale.set(w * (0.7 + hash(i) * 0.6), w * 0.5 * (0.7 + hash(i) * 0.6), 1);
    m.lookAt(camera.position.x, m.position.y, camera.position.z);
  });
}

// ---------------------------------------------------------------- volumetric light shafts (additive cards)
const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, color: '#ffe0b0', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
export const shafts = new THREE.Group(); scene.add(shafts); shafts.visible = false;
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shaftMat); m.userData.noDepth = true; shafts.add(m); }
export function shaftsAt(t, { list = [], color = '#ffe0b0', opacity = 0.12, dir = V(-0.5, -1, 0.3) } = {}) {
  shafts.visible = list.length > 0; shaftMat.color.set(color); shaftMat.opacity = opacity;
  const d = dir.clone().normalize();
  shafts.children.forEach((m, i) => {
    const s = list[i]; m.visible = !!s; if (!s) return;
    const [x, y, z, w, len] = s; const c = V(x, y, z);
    m.scale.set(w * (1 + 0.08 * Math.sin(t * 0.7 + i)), len, 1); m.position.copy(c);
    // orient: long axis (local Y) along -d, face the camera around that axis
    const yAx = d.clone().negate(), toCam = camera.position.clone().sub(c); const xAx = new THREE.Vector3().crossVectors(yAx, toCam).normalize(); const zAx = new THREE.Vector3().crossVectors(xAx, yAx);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx));
  });
}

// ---------------------------------------------------------------- embers / fireflies / sparks (additive points)
const EN = 400; const emGeo = new THREE.BufferGeometry(); emGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EN * 3), 3));
export const embers = new THREE.Points(emGeo, new THREE.PointsMaterial({ map: softTex, size: 0.06, color: '#ffb060', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
embers.frustumCulled = false; embers.visible = false; scene.add(embers);
export function embersAt(t, { at = V(0, 0, 0), n = 120, rise = 1.2, spread = 0.35, height = 2.5, color = '#ffb060', size = 0.06, burst = null } = {}) {
  embers.visible = n > 0; embers.material.color.set(color); embers.material.size = size; const p = emGeo.attributes.position.array;
  for (let i = 0; i < EN; i++) {
    if (i >= n) { p[i * 3 + 1] = -999; continue; }
    if (burst) {     // sparks flying out from a sword clash at time burst.t0
      const a = t - burst.t0, d = V(hash(i) - 0.5, hash(i + 3) * 0.8 - 0.2, hash(i + 7) - 0.5).normalize();
      const sp = 2 + hash(i + 11) * 4; const ok = a >= 0 && a < 0.5;
      p[i * 3] = at.x + d.x * sp * a; p[i * 3 + 1] = ok ? at.y + d.y * sp * a - 4.9 * a * a : -999; p[i * 3 + 2] = at.z + d.z * sp * a; continue;
    }
    const life = 1.5 + hash(i) * 2, u = ((t + hash(i * 3) * 10) % life) / life;
    p[i * 3] = at.x + (hash(i * 5) - 0.5) * spread + Math.sin(t * 2 + i) * 0.15 * u; p[i * 3 + 1] = at.y + u * height * rise; p[i * 3 + 2] = at.z + (hash(i * 9) - 0.5) * spread + Math.cos(t * 1.7 + i) * 0.15 * u;
  }
  emGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- campfire flame
const flameMat = new THREE.MeshBasicMaterial({ map: softTex, color: '#ff8a2a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
export const flame = new THREE.Group(); scene.add(flame); flame.visible = false;
for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.6), flameMat); m.userData.noDepth = true; flame.add(m); }
export function flameAt(t, at) {
  flame.visible = true; flame.position.copy(at);
  flame.children.forEach((m, i) => { const f = 0.75 + 0.25 * Math.sin(t * (9 + i * 1.3) + i * 2) + 0.1 * Math.sin(t * 23 + i); m.scale.set(0.45 * f, 0.6 * f * (1 - i * 0.07), 1);
    m.position.set((hash(i) - 0.5) * 0.18, 0.25 + i * 0.03, (hash(i + 2) - 0.5) * 0.18); m.lookAt(camera.position.x, m.position.y + at.y, camera.position.z); });
}

// ---------------------------------------------------------------- banners (nobori) — instanced pole + waving cloth with original simple mon
function bannerTex(field, mark, kind) {
  return canvasTex(128, 512, (x, w, h) => { x.fillStyle = field; x.fillRect(0, 0, w, h); x.fillStyle = mark;
    x.fillRect(0, 0, w, 18); if (kind === 0) { x.beginPath(); x.arc(64, 150, 40, 0, 6.28); x.fill(); x.fillStyle = field; x.beginPath(); x.arc(64, 150, 24, 0, 6.28); x.fill(); }
    else if (kind === 1) { for (let i = 0; i < 3; i++) x.fillRect(24, 110 + i * 34, 80, 18); }
    else { x.beginPath(); x.moveTo(64, 100); x.lineTo(104, 150); x.lineTo(64, 200); x.lineTo(24, 150); x.closePath(); x.fill(); }
    x.fillRect(0, 300, w, 10); });
}
export function makeBanners(n, field, mark, kind) {
  const cloth = new THREE.PlaneGeometry(0.7, 2.2, 10, 4); cloth.translate(0.35, 1.1, 0);   // uv.x = 0 at the pole edge
  // vertical banner: the cloth hangs from a cross bar; local x = horizontal out from pole
  const cm = fx(new THREE.MeshStandardMaterial({ map: bannerTex(field, mark, kind), side: THREE.DoubleSide, roughness: 0.85 }), { wave: true });
  const clothI = new THREE.InstancedMesh(cloth, cm, n); clothI.castShadow = true;
  const pole = new THREE.CylinderGeometry(0.025, 0.025, 3.6, 6); pole.translate(0, 1.8, 0);
  const poleI = new THREE.InstancedMesh(pole, fx(new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.8 })), n);
  const g = new THREE.Group(); g.add(clothI, poleI); g.userData = { clothI, poleI, n }; scene.add(g); g.visible = false; return g;
}
export function setBanner(g, i, pos, yaw, s = 1, lean = 0) {
  _q.setFromEuler(new THREE.Euler(lean, yaw, 0, 'YXZ')); _s.setScalar(s);
  _m.compose(pos, _q, _s); g.userData.poleI.setMatrixAt(i, _m);
  const off = V(0, 1.3 * s, 0).applyQuaternion(_q).add(pos); _m.compose(off, _q, _s); g.userData.clothI.setMatrixAt(i, _m);
  g.userData.poleI.instanceMatrix.needsUpdate = g.userData.clothI.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- instanced crowds from a merged statue GLB
export function makeCrowd(statueRoot, n) {
  const meshes = []; statueRoot.updateMatrixWorld(true);
  statueRoot.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const g = new THREE.Group(); g.userData.parts = [];
  for (const m of meshes) {
    const im = new THREE.InstancedMesh(m.geometry, m.material, n); im.castShadow = !/Face/.test(m.material.name); im.receiveShadow = true; im.frustumCulled = false;
    im.userData.base = m.matrixWorld.clone(); g.add(im); g.userData.parts.push(im);
  }
  g.userData.n = n; scene.add(g); g.visible = false; return g;
}
const _mm = new THREE.Matrix4();
export function setCrowd(g, i, pos, yaw, s = 1, tilt = 0, roll = 0) {
  _q.setFromEuler(new THREE.Euler(tilt, yaw, roll, 'YXZ')); _s.setScalar(s); _mm.compose(pos, _q, _s);
  for (const im of g.userData.parts) { _m.multiplyMatrices(_mm, im.userData.base); im.setMatrixAt(i, _m); im.instanceMatrix.needsUpdate = true; }
}
export function hideCrowdFrom(g, i0) { _m.makeScale(0, 0, 0); for (const im of g.userData.parts) { for (let i = i0; i < g.userData.n; i++) im.setMatrixAt(i, _m); im.instanceMatrix.needsUpdate = true; } }
