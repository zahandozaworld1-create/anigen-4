// MONKEY KING Part 1 effects: reflective animated water, scrolling waterfall, light beams, glow sprites, bubbles,
// speed streaks. Every function is a pure function of time.
import * as THREE from 'three';
import { scene, camera, V, hash, smooth, clamp01, fx, U, skyEnv } from './engine.js';

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- water (vertex waves + analytic normals, sky reflections)
const WAVE = `
  float wv(vec2 p, float t){ return sin(p.x*0.35 + t*1.3)*0.16 + sin(p.y*0.5 - t*1.1 + p.x*0.2)*0.12 + sin((p.x+p.y)*1.3 + t*2.3)*0.04 + sin((p.x*0.7-p.y)*2.6 - t*3.1)*0.018; }
`;
export function makeWater(size = 400, seg = 200, color = '#1d5a6a', amp = 1) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6, transparent: false });
  fx(m);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh); sh.uniforms.amp = { value: amp }; m.userData.sh = sh;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float time; uniform float amp;\n' + WAVE + '\nvoid main() {')
      .replace('#include <beginnormal_vertex>', `vec2 wp = (modelMatrix * vec4(position,1.)).xz; float e = 0.05;
        float h0 = wv(wp, time)*amp; float hx = wv(wp+vec2(e,0.), time)*amp; float hz = wv(wp+vec2(0.,e), time)*amp;
        vec3 objectNormal = normalize(vec3(-(hx-h0)/e, 1.0, -(hz-h0)/e));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += h0;');
  };
  m.customProgramCacheKey = () => 'water1';
  const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.visible = false; scene.add(w); w.userData.noDepth = false;
  w.setAmp = (a) => { if (m.userData.sh) m.userData.sh.uniforms.amp.value = a; };
  w.refreshEnv = () => { m.envMap = skyEnv(); m.needsUpdate = true; };
  return w;
}

// ---------------------------------------------------------------- waterfall: scrolling streak texture on a curved sheet
const fallTex = canvasTex(256, 512, (x, w, h) => {
  x.fillStyle = 'rgba(225,240,248,0.55)'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const px = hash(i) * w, len = 40 + hash(i + 3) * 220, py = hash(i + 7) * h, a = 0.25 + hash(i + 9) * 0.6, lw = 1 + hash(i + 11) * 5;
    x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = lw; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (hash(i + 13) - 0.5) * 6, py + len); x.stroke();
    x.beginPath(); x.moveTo(px, py - h); x.lineTo(px, py - h + len); x.stroke(); }
});
fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
export function makeFall(w = 6, h = 22) {
  const g = new THREE.PlaneGeometry(w, h, 12, 24); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = (h / 2 - y) / h; p.setZ(i, Math.sin(k * Math.PI * 0.5) * 0.0 + (1 - k) ** 3 * 1.4 - Math.abs(p.getX(i)) * 0.08); }
  g.computeVertexNormals();
  const m = new THREE.MeshBasicMaterial({ map: fallTex, color: '#eaf6ff', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.userData.noDepth = true; mesh.visible = false; scene.add(mesh);
  mesh.at = (t, speed = 1.2) => { fallTex.offset.y = (t * speed) % 1; fallTex.repeat.set(1.5, 1.0); };
  return mesh;
}

// ---------------------------------------------------------------- light beams (additive tapered cylinders with soft edges)
const beamTex = canvasTex(64, 8, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
export function makeBeams(n = 6) {
  const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1); g.translate(0, 0.5, 0);
    const m = new THREE.MeshBasicMaterial({ map: beamTex, color: '#ffd27a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const b = new THREE.Mesh(g, m); b.userData.noDepth = true; grp.add(b);
  }
  // list: [{from:V, to:V, w, col, a}]  — billboarded around the beam axis
  grp.set = (list) => {
    grp.visible = list.length > 0;
    grp.children.forEach((b, i) => { const s = list[i]; b.visible = !!s; if (!s) return;
      const d = s.to.clone().sub(s.from), L = d.length(); const y = d.normalize(); const toCam = camera.position.clone().sub(s.from);
      const xA = new THREE.Vector3().crossVectors(y, toCam).normalize(), zA = new THREE.Vector3().crossVectors(xA, y);
      b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, y, zA)); b.position.copy(s.from); b.scale.set(s.w, L, 1);
      b.material.color.set(s.col || '#ffd27a'); b.material.opacity = s.a ?? 0.9; });
  };
  return grp;
}

// ---------------------------------------------------------------- glow sprites (flashes, sun discs, magic sparkles)
const glowTex = canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
export function makeGlows(n = 8) {
  const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd27a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false })); s.userData.noDepth = true; grp.add(s); }
  grp.set = (list) => { grp.visible = list.length > 0; grp.children.forEach((s, i) => { const g = list[i]; s.visible = !!g; if (!g) return; s.position.copy(g.at); s.scale.setScalar(g.s); s.material.color.set(g.col || '#ffd27a'); s.material.opacity = g.a ?? 1; s.material.depthTest = g.depth !== false; }); };
  return grp;
}

// ---------------------------------------------------------------- sparkles / bubbles (points)
const SN = 600; const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
export const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ map: glowTex, size: 0.08, color: '#ffe8a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
sparks.frustumCulled = false; sparks.visible = false; scene.add(sparks);
// mode 'rise' (bubbles/motes in a box), 'burst' (radial explosion at t0), 'orbit' (swirl around a point)
export function sparksAt(t, { mode = 'rise', at = V(0, 0, 0), n = 200, box = [8, 6, 8], speed = 0.6, t0 = 0, power = 5, size = 0.08, color = '#ffe8a0', life = 1.2 } = {}) {
  sparks.visible = n > 0; sparks.material.size = size; sparks.material.color.set(color); const p = spGeo.attributes.position.array;
  for (let i = 0; i < SN; i++) {
    if (i >= n) { p[i * 3 + 1] = -9999; continue; }
    if (mode === 'burst') {
      const a = t - t0; const d = V(hash(i) - 0.5, hash(i + 3) - 0.35, hash(i + 7) - 0.5).normalize(); const sp = power * (0.4 + hash(i + 11) * 0.8);
      const k = 1 - Math.exp(-a * 3); const ok = a >= 0 && a < life;
      p[i * 3] = at.x + d.x * sp * k / 3 * 3; p[i * 3 + 1] = ok ? at.y + d.y * sp * k - 1.2 * a * a : -9999; p[i * 3 + 2] = at.z + d.z * sp * k;
    } else if (mode === 'orbit') {
      const r = 0.4 + hash(i) * 1.4, ang = hash(i + 2) * 6.28 + t * (2 + hash(i + 5) * 2), y = (hash(i + 9) - 0.2) * 2.2;
      p[i * 3] = at.x + Math.cos(ang) * r; p[i * 3 + 1] = at.y + y + Math.sin(t * 3 + i) * 0.1; p[i * 3 + 2] = at.z + Math.sin(ang) * r;
    } else {
      const y = (((hash(i * 0.9) * box[1] + t * speed * (0.6 + hash(i) * 0.8)) % box[1]) + box[1]) % box[1];
      p[i * 3] = at.x + (hash(i * 1.3) - 0.5) * box[0] + Math.sin(t * 1.5 + i) * 0.1; p[i * 3 + 1] = at.y + y; p[i * 3 + 2] = at.z + (hash(i * 3.7) - 0.5) * box[2];
    }
  }
  spGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- speed streaks (thin additive lines streaming past the camera)
const LN = 160; const lnGeo = new THREE.BufferGeometry(); lnGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LN * 6), 3));
export const streaks = new THREE.LineSegments(lnGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
streaks.frustumCulled = false; streaks.visible = false; scene.add(streaks);
export function streaksAt(t, dir, { amount = 1, len = 3, spread = 6, speed = 40, opacity = 0.5, color = '#ffffff' } = {}) {
  streaks.visible = amount > 0; streaks.material.opacity = opacity; streaks.material.color.set(color);
  const p = lnGeo.attributes.position.array, f = camera.getWorldDirection(new THREE.Vector3()), c = camera.position.clone().addScaledVector(f, 6);
  const d = dir.clone().normalize(), a = new THREE.Vector3().crossVectors(d, V(0, 1, 0.01)).normalize(), b = new THREE.Vector3().crossVectors(d, a).normalize();
  for (let i = 0; i < LN; i++) {
    const on = i < LN * amount; const box = 40;
    const s = ((hash(i * 2.3) * box + t * speed * (0.7 + hash(i) * 0.6)) % box) - box / 2;
    const o = c.clone().addScaledVector(a, (hash(i * 1.7) - 0.5) * spread * 2).addScaledVector(b, (hash(i * 3.1) - 0.5) * spread * 2).addScaledVector(d, -s);
    const e = o.clone().addScaledVector(d, -len * (0.5 + hash(i * 5.1)));
    p.set([o.x, on ? o.y : -9999, o.z, e.x, on ? e.y : -9999, e.z], i * 6);
  }
  lnGeo.attributes.position.needsUpdate = true;
}
