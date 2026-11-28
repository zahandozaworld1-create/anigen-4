import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
const W = 1080, H = 1920, SUB = +(Q.get('sub') || 1), SHUTTER = 0.5 / 30;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, t) => a.clone().lerp(b, t);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------------------------------------------------------------- renderer + post (same look as the sample)
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 2500);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3;

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: V(0, 1, 0) }, top: { value: new THREE.Color() }, mid: { value: new THREE.Color() },
    hor: { value: new THREE.Color() }, sunCol: { value: new THREE.Color('#fff0c8') }, sunAmt: { value: 1 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix*vec4(position,1.)).xyz - cameraPosition);
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 top,mid,hor,sunCol,sunDir; uniform float sunAmt; varying vec3 vDir;
    void main(){ float y = clamp(vDir.y,-0.2,1.0);
      vec3 c = mix(hor, mid, smoothstep(0.0,0.28,y)); c = mix(c, top, smoothstep(0.25,0.85,y));
      float s = max(dot(normalize(vDir), sunDir), 0.0);
      c += sunAmt * sunCol * (pow(s, 6.0)*0.35 + pow(s, 64.0)*0.6);
      c = mix(c, hor*1.02, smoothstep(0.05,-0.15,vDir.y));
      gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), skyMat); sky.renderOrder = -1; scene.add(sky);
scene.fog = new THREE.FogExp2(new THREE.Color('#e9b9a6'), 0.006);
const hemi = new THREE.HemisphereLight('#c9b6ea', '#6e5c3e', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd7a8', 3.4);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight('#a9b8ff', 0.45); fill.position.set(30, 20, -40); scene.add(fill);
const lantern = new THREE.PointLight('#ffb35a', 0, 9, 1.6); lantern.position.set(-2.6, 1.3, -0.6); scene.add(lantern);

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.renderToScreen = false;
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W, H);
gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 10 }); gtao.blendIntensity = 0.85;
composer.addPass(gtao);
const bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0012, maxblur: 0.008 }); composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.55, 0.88); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(W, H) }, cool: { value: 0 }, flash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float cool, flash; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, 1.12 - 0.25*cool);
      vec3 warmT = c*vec3(1.03,1.0,0.96) + vec3(0.018,0.008,0.03)*(1.0-l);
      vec3 coolT = c*vec3(0.94,1.0,1.08) + vec3(0.0,0.01,0.035)*(1.0-l);
      c = mix(warmT, coolT, cool); c = (c-0.5)*1.05+0.5;
      vec2 q = vUv-0.5; q.x *= res.x/res.y; c *= mix(1.0, 0.72, smoothstep(0.32, 0.95, length(q)*1.25));
      c = mix(c, vec3(1.0), flash);
      gl_FragColor = vec4(clamp(c,0.,1.),1.); }`
});
composer.addPass(grade);
const accum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const addMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
const addScene = new THREE.Scene(); addScene.add(new THREE.Mesh(fsGeo, addMat));
const outMat = new THREE.ShaderMaterial({
  uniforms: { tAcc: { value: accum.texture }, seed: { value: 0 }, res: { value: new THREE.Vector2(W, H) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D tAcc; uniform float seed; uniform vec2 res; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+seed)*43758.5453); }
    void main(){ vec3 c = texture2D(tAcc, vUv).rgb; c += (h(floor(vUv*res/1.5)) - 0.5)*0.035; gl_FragColor = vec4(c,1.); }`,
  depthTest: false, depthWrite: false, toneMapped: false
});
const outScene = new THREE.Scene(); outScene.add(new THREE.Mesh(fsGeo, outMat));

// ---------------------------------------------------------------- loading
const loader = new GLTFLoader();
const load = (u) => new Promise((res, rej) => loader.load(u, (g) => res(g.scene), undefined, rej));
function prep(root, { cast = true } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast; o.receiveShadow = true;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      m.envMapIntensity = 1;
      if (/Face/.test(m.name)) { m.transparent = true; m.alphaTest = 0.4; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; o.castShadow = false; }
      if (m.name === 'FlagFI') { m.side = THREE.DoubleSide; m.transparent = false; m.alphaTest = 0; }
      if (m.name === 'red_cloth') m.side = THREE.DoubleSide;
      if (m.name === 'water' || m.name === 'ice') { o.castShadow = false; m.roughness = m.name === 'ice' ? 0.2 : 0.12; m.metalness = 0.25; }
      if (m.name === 'cloud') { m.fog = false; m.emissive = new THREE.Color('#ffe9de'); m.emissiveIntensity = 0.55; o.castShadow = false; o.receiveShadow = false; }
      if (m.name === 'gold') { m.metalness = 1; m.roughness = 0.22; m.envMapIntensity = 2.2; }
      if (/winglow|lanflame/.test(m.name)) { m.emissiveIntensity = 2.5; o.castShadow = false; }
    }
  });
  return root;
}
const R = {};
function rig(root) {
  const g = (n) => root.getObjectByName(n);
  return { root, hips: g('Hips'), neck: g('Neck'), shL: g('ShoulderL'), shR: g('ShoulderR'), hipL: g('HipL'), hipR: g('HipR'), mask: g('Mask') };
}
function resetRig(r) {
  for (const k of ['hips', 'neck', 'shL', 'shR', 'hipL', 'hipR']) if (r[k]) r[k].rotation.set(0, 0, 0), r[k].quaternion.identity();
  if (r.hips) r.hips.position.set(0, 1.0, 0);
}
const DOWN = V(0, -1, 0);
function pointArm(sh, worldTarget) {
  sh.parent.updateWorldMatrix(true, false);
  const dir = sh.parent.worldToLocal(worldTarget.clone()).sub(sh.position).normalize();
  sh.quaternion.setFromUnitVectors(DOWN, dir);
}
function walk(r, t, speed = 1.0, amp = 0.55) {
  const p = t * Math.PI * 2 * speed;
  r.hipL.rotation.set(Math.sin(p) * amp, 0, 0); r.hipR.rotation.set(-Math.sin(p) * amp, 0, 0);
  r.shL.rotation.set(-Math.sin(p) * amp * 0.8, 0, 0.04); r.shR.rotation.set(Math.sin(p) * amp * 0.8, 0, -0.04);
  r.hips.position.y = 1.0 + Math.abs(Math.cos(p)) * 0.06; r.hips.rotation.set(0.04, Math.sin(p) * 0.06, 0);
}
function breathe(r, t, k = 1) { r.hips.position.y = 1.0 + Math.sin(t * 2.2) * 0.012 * k; r.shL.rotation.z = -0.03 - Math.sin(t * 2.2) * 0.01; r.shR.rotation.z = 0.03 + Math.sin(t * 2.2) * 0.01; }
function orientBasis(obj, from, to, side) {   // y axis along from->to, x roughly along side
  const y = to.clone().sub(from).normalize(), x = side.clone().sub(y.clone().multiplyScalar(side.dot(y))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

// ---------------------------------------------------------------- world construction
const G = {};       // sets
const C = {};       // characters / props
let snow, rays = [], stormClouds = [], flagFI = null, flagBase = null, redFlags = [], tanks = [], smoke = [], baby;
async function setup() {
  const TL = await (await fetch(Q.get('tl') || '/parts/part-1/timeline.json')).json(); window.TL = TL;
  const sets = { farm: 'farm', forest: 'set_forest', cabin: 'set_cabin', parade: 'set_parade', border: 'set_border' };
  for (const [k, f] of Object.entries(sets)) { G[k] = prep(await load(`/assets/${f}.glb`)); scene.add(G[k]); }
  const chars = ['simo', 'father', 'mother', 'sib_boy', 'sib_girl', 'simo_guard', 'simo_soldier', 'simo_winter', 'soldier0', 'soldier1', 'soldier2', 'soldier3', 'deer', 'rake', 'rifle'];
  const raw = {};
  for (const c of chars) raw[c] = prep(await load(`/assets/${c}.glb`));
  for (const c of ['simo', 'father', 'mother', 'sib_boy', 'sib_girl', 'simo_guard', 'simo_soldier', 'simo_winter']) { C[c] = rig(raw[c]); scene.add(raw[c]); }
  C.soldiers = [];
  for (let i = 0; i < 6; i++) { const s = rig(raw[`soldier${i % 4}`].clone(true)); scene.add(s.root); C.soldiers.push(s); }
  C.deer = raw.deer; scene.add(C.deer);
  C.rake = raw.rake; scene.add(C.rake);
  C.rifles = []; for (let i = 0; i < 8; i++) { const r = raw.rifle.clone(true); scene.add(r); C.rifles.push(r); }
  // trophy held in the cabin shot: clone one from the shelf
  const tr = G.cabin.getObjectByName('Trophies').children[3].clone(true); tr.position.set(0, 0, 0); scene.add(tr); C.trophy = tr;
  // baby bundle for the birth shot
  baby = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.9 });
  const b1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 6, 12), cloth); b1.rotation.z = Math.PI / 2; baby.add(b1);
  const bh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: '#f1c79c', roughness: 0.6 })); bh.position.set(0.24, 0.05, 0.02); baby.add(bh);
  baby.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); scene.add(baby);
  // cabin: extra right wall + ceiling so the interior is closed off-camera
  const logMat = G.cabin.getObjectByName('BackLog1').material;
  const rw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.2, 9), logMat); rw.position.set(4.5, 2.0, 0); G.cabin.add(rw);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.2, 9), G.cabin.getObjectByName('Beam').material); ceil.position.set(0, 4.05, 0); G.cabin.add(ceil);
  // flag
  flagFI = G.parade.getObjectByName('FlagFI'); flagBase = flagFI.geometry.attributes.position.array.slice();
  G.border.traverse((o) => { if (/^RedFlag/.test(o.name) && o.children.length) redFlags.push(o); if (/^Tank\d/.test(o.name)) tanks.push(o); });
  tanks.forEach((t) => (t.userData.z0 = t.position.z)); redFlags.forEach((f) => (f.userData.r0 = f.rotation.y));
  // snow particles (positions are a pure function of time, so every frame renders deterministically)
  const N = 7000, pos = new Float32Array(N * 3); const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.07, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, color: '#ffffff' }));
  snow.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); snow.frustumCulled = false; scene.add(snow);
  // god rays in the forest
  const rc = document.createElement('canvas'); rc.width = 32; rc.height = 256; const rx = rc.getContext('2d');
  const lg = rx.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, 'rgba(255,240,200,0.9)'); lg.addColorStop(1, 'rgba(255,240,200,0)'); rx.fillStyle = lg; rx.fillRect(0, 0, 32, 256);
  const hg = rx.createLinearGradient(0, 0, 32, 0); hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(0.5, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)');
  rx.globalCompositeOperation = 'destination-out'; rx.fillStyle = hg; rx.fillRect(0, 0, 32, 256);
  const rayMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.16, fog: false, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + hash(i) * 2, 16), rayMat); m.position.set(-5 + i * 2.2, 6.5, -6 - i * 2.2); m.rotation.z = -0.35; m.userData.ph = i; G.forest.add(m); rays.push(m); }
  // storm clouds over the border
  const sm = new THREE.MeshStandardMaterial({ color: '#3f4757', roughness: 1, flatShading: true, fog: false });
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(9 + hash(i * 9 + k) * 8, 1), sm); m.scale.set(1.6, 0.7, 1.1); m.position.set(k * 12 - 30 + hash(k + i) * 6, hash(k * 3 + i) * 5, hash(k * 7 + i) * 8); g.add(m); }
    g.position.set(-120 + (i % 8) * 34 + hash(i) * 10, 48 + hash(i * 3) * 18, -110 - Math.floor(i / 8) * 60 - hash(i * 5) * 20); G.border.add(g); stormClouds.push(g); g.userData.z0 = g.position.z;
  }
  // chimney smoke
  const smMat = new THREE.MeshStandardMaterial({ color: '#d9d2d8', roughness: 1, transparent: true, opacity: 0.5, flatShading: true });
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), smMat.clone()); m.userData.k = i / 9; G.farm.add(m); smoke.push(m); }
  await document.fonts.ready;
  window.ready = true;
}

// ---------------------------------------------------------------- look presets
const LOOKS = {
  dusk:     { top: '#4f4fa3', mid: '#b886b4', hor: '#f7c39a', fog: '#e9b9a6', dens: 0.0062, sun: [-0.62, 0.22, 0.55], sunC: '#ffd7a8', sunI: 3.4, hs: '#c9b6ea', hg: '#6e5c3e', hI: 1.25, exp: 1.05, cool: 0, sunAmt: 1 },
  golden:   { top: '#6d84c4', mid: '#d7b3a3', hor: '#ffdcab', fog: '#cdbf86', dens: 0.022, sun: [-0.35, 0.62, -0.45], sunC: '#ffe2a8', sunI: 3.2, hs: '#d8e2b0', hg: '#4a3a22', hI: 1.0, exp: 1.08, cool: 0, sunAmt: 1 },
  interior: { top: '#2a1e16', mid: '#2a1e16', hor: '#2a1e16', fog: '#2a1e16', dens: 0.0, sun: [-0.85, 0.5, 0.25], sunC: '#ffe2bc', sunI: 2.6, hs: '#ffdcb0', hg: '#3a2a1a', hI: 0.45, exp: 1.15, cool: 0, sunAmt: 0 },
  parade:   { top: '#6f93d4', mid: '#c4c8de', hor: '#f2e3cf', fog: '#e8ddcc', dens: 0.0055, sun: [0.45, 0.55, 0.6], sunC: '#fff1dc', sunI: 2.9, hs: '#cfdcff', hg: '#7a6a4a', hI: 1.15, exp: 1.02, cool: 0, sunAmt: 0.6 },
  storm:    { top: '#262e40', mid: '#465065', hor: '#8b95a5', fog: '#8f99a8', dens: 0.0105, sun: [-0.25, 0.35, -0.55], sunC: '#c9d6ff', sunI: 1.5, hs: '#a6b6d2', hg: '#5a5f66', hI: 1.2, exp: 0.98, cool: 1, sunAmt: 0.25 },
  blizzard: { top: '#344158', mid: '#65718b', hor: '#a3adbf', fog: '#a6afbf', dens: 0.03, sun: [0.3, 0.4, 0.6], sunC: '#d6e2ff', sunI: 1.35, hs: '#b4c2dc', hg: '#6a7078', hI: 1.25, exp: 1.0, cool: 1, sunAmt: 0.2 },
};
function applyLook(L, center, extent = 34) {
  const u = skyMat.uniforms; u.top.value.set(L.top); u.mid.value.set(L.mid); u.hor.value.set(L.hor); u.sunAmt.value = L.sunAmt;
  const sd = V(...L.sun).normalize(); u.sunDir.value.copy(sd);
  scene.fog.color.set(L.fog); scene.fog.density = L.dens; sky.visible = L !== LOOKS.interior;
  scene.background = L === LOOKS.interior ? new THREE.Color(L.top) : null;
  sun.color.set(L.sunC); sun.intensity = L.sunI; hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hI;
  renderer.toneMappingExposure = L.exp; grade.uniforms.cool.value = L.cool;
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(sd, 120);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -extent; sc.right = sc.top = extent; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix();
  fill.intensity = L === LOOKS.interior ? 0.0 : 0.45; lantern.intensity = L === LOOKS.interior ? 9 : 0;
}

// ---------------------------------------------------------------- per-shot staging
function hideAll() {
  for (const g of Object.values(G)) g.visible = false;
  for (const k of ['simo', 'father', 'mother', 'sib_boy', 'sib_girl', 'simo_guard', 'simo_soldier', 'simo_winter']) C[k].root.visible = false;
  C.soldiers.forEach((s) => (s.root.visible = false)); C.rifles.forEach((r) => (r.visible = false));
  C.deer.visible = C.rake.visible = C.trophy.visible = baby.visible = snow.visible = false;
}
function show(...objs) { for (const o of objs) (o.root || o).visible = true; }
function place(r, x, y, z, ry = 0, s = 1) { resetRig(r); r.root.position.set(x, y, z); r.root.rotation.set(0, ry, 0); r.root.scale.setScalar(s); r.root.updateMatrixWorld(true); }

function rakePose(simo, t, rest = 0) {           // the raking cycle from the sample
  const ph = (t / 1.6) * Math.PI * 2, pull = 0.5 - 0.5 * Math.cos(ph), lift = Math.max(0, Math.sin(ph)) ** 2;
  simo.hips.position.set(0, 1.0 - 0.05 * (1 - pull) * (1 - rest), 0);
  simo.hips.rotation.set((0.10 + 0.14 * (1 - pull)) * (1 - 0.7 * rest), 0.10 * Math.sin(ph) * (1 - rest), 0);
  simo.hipL.rotation.set(lerp(-0.28 - 0.06 * (1 - pull), -0.08, rest), 0, -0.04); simo.hipR.rotation.set(lerp(0.22 + 0.05 * (1 - pull), 0.06, rest), 0, 0.04);
  simo.neck.rotation.set(0.18 * (1 - rest), -0.1 * Math.sin(ph) * (1 - rest), 0);
  simo.root.updateMatrixWorld(true);
  const headL = V(lerp(0.62, 0.95, rest), lerp(0.05 + lift * 0.2, 0, rest), lerp(lerp(2.35, 1.65, pull), 0.55, rest));
  const gripL = V(lerp(0.5, 0.86, rest), lerp(lerp(0.98, 1.1, pull), 1.12, rest), lerp(lerp(1.08, 0.82, pull), 0.42, rest));
  const head = simo.root.localToWorld(headL), grip = simo.root.localToWorld(gripL);
  const dir = grip.clone().sub(head).normalize();
  const fwd = simo.root.localToWorld(V(0, 0, 1)).sub(simo.root.position).normalize();
  const x = new THREE.Vector3().crossVectors(dir, fwd).normalize(), z = new THREE.Vector3().crossVectors(x, dir).normalize();
  C.rake.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z)); C.rake.position.copy(head).addScaledVector(dir, 0.2 * simo.root.scale.x);
  C.rake.scale.setScalar(simo.root.scale.x);
  pointArm(simo.shR, grip.clone());
  simo.hips.updateWorldMatrix(true, false);
  pointArm(simo.shL, grip.clone().addScaledVector(dir, 0.48 * simo.root.scale.x).lerp(simo.hips.localToWorld(V(-0.82, -0.05, 0.12)), rest));
}
function farmLife(t) {                             // background life on the farm
  for (const m of smoke) {
    const u = (m.userData.k + t * 0.12) % 1;
    m.position.set(-5.25 + u * 3.2 + Math.sin(u * 9) * 0.3, 7.4 + u * 6.5, -22.6 - u * 0.8);
    m.scale.setScalar(0.25 + u * 1.0); m.material.opacity = 0.42 * (1 - u) * smooth(0, 0.08, u); m.rotation.set(u * 2, u * 3, 0);
  }
}
function orientRifle(obj, muzzleDir, upHint) {   // rifle model: muzzle along local +Z, butt along -Z (Blender +Y -> three -Z)
  const z = muzzleDir.clone().normalize(), x = new THREE.Vector3().crossVectors(upHint, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
function holdRifle(r, rifleObj, shoulderPt, aimTo) {   // butt in the shoulder, hands on grip and fore-end
  const dir = aimTo.clone().sub(shoulderPt).normalize();
  orientRifle(rifleObj, dir, V(0, 1, 0)); rifleObj.position.copy(shoulderPt).addScaledVector(dir, 0.62); rifleObj.visible = true;
  rifleObj.scale.setScalar(r.root.scale.x); rifleObj.updateMatrixWorld(true);
  pointArm(r.shR, rifleObj.localToWorld(V(0.06, -0.06, -0.3)));
  pointArm(r.shL, rifleObj.localToWorld(V(-0.04, -0.04, 0.28)));
}

const SHOTS = {
  title: {
    stage() { hideAll(); show(G.farm, C.simo, C.father, C.mother, C.rake); applyLook(LOOKS.dusk, V(0, 0, -8)); scene.fog.density = 0.0026;
      place(C.simo, 0, 0.04, 0, -0.72); place(C.father, 6, 0.04, -9.5, -Math.PI / 2); place(C.mother, -6.5, 0.04, -12.5, 0.5); },
    update(u, t) { rakePose(C.simo, t); C.father.root.position.x = 9 - u * 1.4; walk(C.father, t, 0.9, 0.5);
      C.mother.shR.rotation.set(0, 0, -2.4 + 0.35 * Math.sin(t * 5)); farmLife(t); },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(70, 52, 95), V(16, 9, 26), k), look: lerpV(V(-4, 1, -24), V(-1, 2.5, -10), k), fov: 40, focus: 30, ap: 0.0002 }; },
  },
  birth: {
    stage() { hideAll(); show(G.farm, C.father, C.mother, baby); applyLook(LOOKS.dusk, V(-2, 0, -18), 26);
      place(C.mother, -0.6, 0.53, -17.2, 0.12); place(C.father, 1.3, 0.53, -17.0, -0.18); },
    update(u, t) {
      const m = C.mother; m.neck.rotation.set(0.28, 0, 0); m.hips.rotation.set(0.04, 0, 0); breathe(m, t);
      m.root.updateMatrixWorld(true);
      const cradle = m.root.localToWorld(V(0.05, 1.45 + Math.sin(t * 3) * 0.02, 0.55));
      pointArm(m.shR, cradle.clone().add(V(0.2, -0.05, 0))); pointArm(m.shL, cradle.clone().add(V(-0.25, 0, 0)));
      baby.position.copy(cradle).add(V(0, 0.12, 0.08)); baby.rotation.set(0, 0.1, Math.sin(t * 3) * 0.06);
      const f = C.father; breathe(f, t); f.neck.rotation.set(0.25, -0.35, 0); f.shR.rotation.set(0, 0, 0.35); f.shL.rotation.set(-0.15, 0, -0.1);
      f.root.updateMatrixWorld(true); pointArm(f.shL, m.root.localToWorld(V(0.85, 1.55, 0.1)));       // hand on her shoulder
      farmLife(t);
    },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(9, 15, 4), V(2.4, 2.6, -8.6), k), look: lerpV(V(-3, 4.5, -22), V(0.2, 1.75, -17.3), k), fov: 38, focus: lerp(22, 8.8, k), ap: 0.001 }; },
  },
  family: {
    stage() { hideAll(); show(G.farm, C.simo, C.sib_boy, C.sib_girl, C.father, C.mother, C.rake); applyLook(LOOKS.dusk, V(0, 0, -4), 24);
      place(C.simo, 0, 0.04, 0, -0.72, 0.88); place(C.sib_boy, -2.3, 0.04, 0.5, 0.95, 0.74); place(C.sib_girl, -3.5, 0.04, 0.2, -0.95 + Math.PI, 0.7);
      C.sib_girl.root.rotation.y = 2.2; place(C.father, 4, 0.04, -9.5, -Math.PI / 2); place(C.mother, -6.5, 0.04, -12.5, 0.5); },
    update(u, t) {
      rakePose(C.simo, t * 0.9);
      for (const [s, ph] of [[C.sib_boy, 0], [C.sib_girl, 1.7]]) {        // the chatty siblings
        s.hips.position.y = 1.0 + Math.abs(Math.sin(t * 6 + ph)) * 0.035; s.neck.rotation.set(Math.sin(t * 7 + ph) * 0.12, Math.sin(t * 2 + ph) * 0.25, 0);
        s.shR.rotation.set(-0.6 - Math.sin(t * 8 + ph) * 0.5, 0, -0.2); s.shL.rotation.set(-0.3 + Math.sin(t * 6 + ph) * 0.4, 0, 0.3);
      }
      C.father.root.position.x = 6 - u * 1.2; walk(C.father, t, 0.9, 0.5); C.mother.shR.rotation.set(0, 0, -2.4 + 0.35 * Math.sin(t * 5)); farmLife(t);
    },
    cam(u, D) { const k = smooth(0.3, D - 0.6, u);
      return { pos: lerpV(V(-5.2, 1.7, 9.6), V(0.6, 1.75, 8.6), k), look: lerpV(V(-2.9, 1.2, 0.2), V(-0.4, 1.25, -0.2), k), fov: 36, focus: lerp(9.6, 8.7, k), ap: 0.0012 }; },
  },
  forest: {
    stage() { hideAll(); show(G.forest, C.simo, C.deer); applyLook(LOOKS.golden, V(0, 0, -6), 22);
      { const ht = G.forest.getObjectByName('HeroTree'); ht.position.set(1.45, ht.position.y, 0.15); ht.scale.setScalar(1.12); }
      place(C.simo, -0.1, 0.0, 0.3, Math.PI - 0.12, 0.92); C.deer.position.set(-1.6, 0.05, -13.5); C.deer.rotation.set(0, 0.5, 0); C.deer.scale.setScalar(1.05); },
    update(u, t) {
      const s = C.simo;                                                  // kneeling, rifle ready, perfectly still
      s.hips.position.set(0, 0.62 + Math.sin(t * 1.6) * 0.006, 0.05); s.hips.rotation.set(0.32, 0.05, 0);
      s.hipL.rotation.set(-1.5, 0, -0.05); s.hipR.rotation.set(0.15, 0, 0.08);
      s.neck.rotation.set(-0.12, 0.08, 0);
      s.root.updateMatrixWorld(true); s.hips.updateMatrixWorld(true);
      const from = s.root.localToWorld(V(0.38, 1.5, 0.25)), to = C.deer.position.clone().add(V(0, 1.15, 0));
      holdRifle(s, C.rifles[0], from, to);
      // deer grazes, then lifts its head and looks around
      const up = smooth(3.2, 3.8, u), d = C.deer.getObjectByName('Neck'), h = C.deer.getObjectByName('Head');
      d.rotation.set(lerp(0.95, 0.0, up) + Math.sin(t * 3) * 0.03 * (1 - up), 0, 0); h.rotation.set(lerp(0.4, -0.1, up), Math.sin(u * 1.4) * 0.35 * up, 0);
      C.deer.getObjectByName('Leg0').rotation.x = Math.sin(t * 1.2) * 0.04;
      rays.forEach((r) => (r.material.opacity = 0.14 + 0.03 * Math.sin(t * 0.8 + r.userData.ph)));
    },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(-1.0, 2.25, 5.0), V(-0.75, 1.95, 3.7), k), look: lerpV(V(-1.0, 0.75, -12), V(-1.45, 1.0, -13.5), k), fov: 36,
               focus: lerp(4.4, 16.5, smooth(2.6, 3.6, u)), ap: 0.0014 }; },
  },
  cabin: {
    stage() { hideAll(); show(G.cabin, C.simo_guard); applyLook(LOOKS.interior, V(0, 0, -1), 8);
      place(C.simo_guard, 1.35, 0.1, -0.5, -0.12); C.trophy.visible = true; C.trophy.scale.setScalar(1.0); },
    update(u, t, D) {
      const s = C.simo_guard; breathe(s, t); const lift = smooth(D - 2.6, D - 1.9, u);
      s.neck.rotation.set(lerp(0.02, -0.1, lift), lerp(-0.25, 0.0, smooth(1.5, 3.0, u)), 0);
      s.root.updateMatrixWorld(true);
      const hand = s.root.localToWorld(V(0.55 + 0.1 * lift, lerp(0.95, 2.35, lift), lerp(0.35, 0.3, lift)));
      pointArm(s.shR, hand); s.shL.rotation.set(0, 0, 0.06);
      C.trophy.position.copy(hand).add(V(0, lerp(-0.08, 0.05, lift), 0.05)); C.trophy.rotation.set(0, t * 0.3, 0);
      bloom.strength = 0.28 + 0.25 * lift;
    },
    cam(u, D) { const k = smooth(0.2, D - 2.4, u);
      return { pos: lerpV(V(-1.5, 2.0, 2.9), V(1.6, 1.85, 6.2), k), look: lerpV(V(-1.6, 1.85, -2.8), V(0.7, 1.7, -0.6), k), fov: 40,
               focus: lerp(5.7, 6.8, k), ap: 0.0012 }; },
  },
  parade: {
    stage() { hideAll(); show(G.parade, C.simo_soldier); applyLook(LOOKS.parade, V(0, 0, 0), 22);
      const xs = [-12.0, -9.6, -7.2, -4.8, -2.4, 0.0];
      C.soldiers.forEach((s, i) => { place(s, xs[i], 0, 0, 0, [1.08, 1.12, 1.04, 1.1, 1.06, 1.12][i]); s.root.visible = true; });
      place(C.simo_soldier, 2.3, 0, 0, 0, 0.88);
    },
    update(u, t, D) {
      const all = [...C.soldiers, C.simo_soldier];
      all.forEach((s, i) => {
        breathe(s, t + i); s.root.updateMatrixWorld(true);
        const r = C.rifles[i]; r.visible = true; r.scale.setScalar(s.root.scale.x);
        const hand = s.root.localToWorld(V(-0.8, 0.12, 0.12));
        orientRifle(r, V(0, 1, 0), V(0, 0, 1)); r.position.copy(hand).add(V(0, 0.42 * s.root.scale.x, 0.1));
        s.shL.rotation.set(0, 0, 0.0);
      });
      const sal = smooth(D - 2.4, D - 1.9, u), s = C.simo_soldier;           // Simo snaps a salute at "locked in"
      s.root.updateMatrixWorld(true); pointArm(s.shR, s.root.localToWorld(V(0.25, lerp(0.15, 2.45, sal), lerp(0.1, 0.45, sal))));
      s.neck.rotation.set(0, lerp(0, -0.12, sal), 0);
      const pa = flagFI.geometry.attributes.position;                        // waving flag
      for (let i = 0; i < pa.count; i++) { const x = flagBase[i * 3]; pa.array[i * 3 + 2] = flagBase[i * 3 + 2] + Math.sin(x * 2.2 - t * 6) * 0.12 * (x / 3); }
      pa.needsUpdate = true; flagFI.geometry.computeVertexNormals();
    },
    cam(u, D) { const k = smooth(0.1, D - 2.3, u);
      return { pos: lerpV(V(-14.5, 1.5, 6.6), V(3.6, 1.55, 6.9), k), look: lerpV(V(-11.0, 1.55, 0), V(2.0, 1.6, 0), k), fov: 36, focus: lerp(7.4, 7.0, k), ap: 0.0012 }; },
  },
  border: {
    stage() { hideAll(); show(G.border, snow); applyLook(LOOKS.storm, V(0, 0, -10), 30); scene.fog.density = 0.0045; },
    update(u, t) {
      stormClouds.forEach((g, i) => { g.position.z = g.userData.z0 + u * 5.5; g.position.x += 0; g.rotation.y = Math.sin(t * 0.05 + i) * 0.05; });
      tanks.forEach((tk) => (tk.position.z = tk.userData.z0 + u * 0.9));
      redFlags.forEach((f, i) => (f.rotation.y = f.userData.r0 + Math.sin(t * 4 + i) * 0.25));
      snowAt(t, 0.6);
    },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(3.0, 2.0, 14), V(2.2, 2.3, 9.5), k), look: lerpV(V(4, 3.5, -150), V(-2, 4.5, -150), k), fov: lerp(17, 13, k), focus: 150, ap: 0.00005, shake: 0.004 }; },
  },
  legend: {
    stage() { hideAll(); show(G.border, C.simo_winter, snow); applyLook(LOOKS.blizzard, V(0, 0, 0), 14); place(C.simo_winter, 0, 0.02, 2.0, Math.PI); },
    update(u, t, D) {
      const s = C.simo_winter; breathe(s, t, 1.6); s.mask.position.y = -0.22;
      const turn = smooth(D - 1.9, D - 0.9, u); s.neck.rotation.set(-0.05, lerp(0, -0.95, turn), 0); s.hips.rotation.set(0, lerp(0, -0.25, turn), 0);
      s.shL.rotation.set(0, 0, 0.05); s.shR.rotation.set(0, 0, -0.05);
      stormClouds.forEach((g) => (g.position.z = g.userData.z0 + 40)); snowAt(t, 1.0);
    },
    cam(u, D) { const k = smooth(0, D, u);
      return { pos: lerpV(V(-0.7, 1.5, 10.2), V(-0.5, 1.6, 7.6), k), look: lerpV(V(0.15, 1.75, -30), V(0.05, 1.8, -10), k), fov: 36, focus: lerp(8.2, 5.6, k), ap: 0.0012 }; },
  },
  cliff: {
    stage() { hideAll(); show(G.border, C.simo_winter, snow); applyLook(LOOKS.blizzard, V(0, 0, 0), 14); place(C.simo_winter, 0, 0.02, 2.0, 0); },
    update(u, t) {
      const s = C.simo_winter; breathe(s, t, 1.4);
      const m = smooth(0.7, 2.0, u); s.mask.position.y = lerp(-0.22, 0.02, m);       // pulls the scarf over his face
      s.root.updateMatrixWorld(true);
      const hand = s.root.localToWorld(V(-0.15, lerp(1.0, 1.9, smooth(0.5, 1.0, u)) - 0.9 * smooth(2.0, 2.5, u), lerp(0.2, 0.55, smooth(0.5, 1.0, u))));
      pointArm(s.shR, hand); s.shL.rotation.set(0, 0, 0.05); s.neck.rotation.set(lerp(0.0, 0.06, m), 0, 0);
      stormClouds.forEach((g) => (g.position.z = g.userData.z0 + 40)); snowAt(t, 1.5);
    },
    cam(u, D) { const k = smooth(0, 5.4, u);
      return { pos: lerpV(V(0.5, 1.95, 6.0), V(0.03, 2.33, 3.05), k), look: lerpV(V(0, 2.15, 2), V(0, 2.33, 2), k), fov: lerp(36, 30, k),
               focus: lerp(4.0, 1.05, k), ap: 0.0014, shake: 0.002 }; },
  },
};

function snowAt(t, amount) {
  snow.visible = true; const p = snow.geometry.attributes.position.array, n = p.length / 3, c = camera.position;
  const active = Math.floor(n * Math.min(1, amount / 1.5));
  for (let i = 0; i < n; i++) {
    if (i >= active) { p[i * 3 + 1] = -999; continue; }
    const fall = 1.4 + hash(i * 3.1) * 1.4, sway = Math.sin(t * (0.8 + hash(i) * 1.2) + i) * 0.4;
    const bx = 36, by = 16, bz = 36;
    const x = ((hash(i * 1.7) * bx + t * 2.2 * amount) % bx) - bx / 2, z = (hash(i * 2.3) * bz) - bz / 2;
    const y = (((hash(i * 0.7) * by - t * fall) % by) + by) % by;
    p[i * 3] = c.x + x + sway; p[i * 3 + 1] = Math.max(0.0, c.y - 4 + y); p[i * 3 + 2] = c.z + z - 6;
  }
  snow.geometry.attributes.position.needsUpdate = true; snow.material.size = 0.06 + 0.02 * amount;
}

// ---------------------------------------------------------------- overlays
const $ = (id) => document.getElementById(id);
const capEl = $('cap'), titleEl = $('title'), chipEl = $('chip'), endEl = $('endtxt'), blackEl = $('black'), nextEl = $('next'), p2El = $('part2');
const bubs = [$('bub0'), $('bub1'), $('bub2')];
const popScale = (a) => (a < 1 ? lerp(0.7, 1.08, a) : lerp(1.08, 1.0, Math.min(1, (a - 1) / 0.6)));
function overlays(t, shot, u) {
  const TL = window.TL;
  const w = TL.captions.find((c) => t >= c.t0 && t < c.t1);
  if (w) { capEl.style.display = 'block'; capEl.textContent = w.text; capEl.className = 'o' + (w.hl ? ' hl' : '');
    capEl.style.transform = `scale(${popScale((t - w.t0) / 0.13) * (w.hl ? 1.06 : 1)}) rotate(${w.tilt}deg)`; } else capEl.style.display = 'none';
  const card = (k) => TL.cards.filter((c) => c.kind === k).find((c) => t >= c.t0 && t < c.t1);
  const ti = card('title');
  if (ti) { const a = t - ti.t0, s = a < 0.22 ? lerp(2.4, 0.92, a / 0.22) : lerp(0.92, 1.0, Math.min(1, (a - 0.22) / 0.2));
    const sh = Math.max(0, 1 - a / 0.6) * 14, out = smooth(ti.t1 - 0.35, ti.t1, t);
    titleEl.style.display = 'block'; titleEl.style.opacity = 1 - out;
    titleEl.style.transform = `translate(${Math.sin(a * 70) * sh}px, ${Math.cos(a * 53) * sh - out * 60}px) scale(${s})`; } else titleEl.style.display = 'none';
  const ch = card('chip');
  if (ch) { const a = smooth(ch.t0, ch.t0 + 0.25, t) * (1 - smooth(ch.t1 - 0.25, ch.t1, t));
    chipEl.style.display = 'block'; chipEl.firstChild.textContent = ch.text; chipEl.style.opacity = a; chipEl.style.transform = `translateY(${(1 - a) * -40}px)`; } else chipEl.style.display = 'none';
  const en = card('end');
  if (en) { const a = smooth(en.t0, en.t0 + 0.4, t) * (1 - smooth(en.t1 - 0.3, en.t1, t)); endEl.style.display = 'block'; endEl.textContent = en.text; endEl.style.opacity = a; } else endEl.style.display = 'none';
  const bl = card('black'); blackEl.style.display = bl ? 'block' : 'none';
  const nx = card('next');
  if (nx) { const a = t - nx.t0; nextEl.style.display = 'block'; nextEl.textContent = nx.text; nextEl.style.opacity = smooth(0, 0.3, a); nextEl.style.transform = `scale(${lerp(1.15, 1.0, smooth(0, 0.5, a))})`; } else nextEl.style.display = 'none';
  const p2 = card('part2');
  if (p2) { const a = (t - p2.t0) / 0.14; p2El.style.display = 'block'; p2El.style.transform = `scale(${popScale(a)})`; } else p2El.style.display = 'none';
  // speech bubbles anchored to heads
  const anchors = { simo: C.simo, sib1: C.sib_boy, sib2: C.sib_girl };
  TL.bubbles.forEach((b, i) => {
    const el = bubs[i];
    if (shot !== 'family' || t < b.t0 || t >= b.t1) { el.style.display = 'none'; return; }
    const r = anchors[b.who]; r.neck.updateWorldMatrix(true, false);
    const p = r.neck.localToWorld(V(0, 1.15, 0)).project(camera);
    const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
    el.style.display = 'block'; el.textContent = b.text;
    const a = (t - b.t0) / 0.14, wob = Math.sin((t - b.t0) * 9) * 2;
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    el.style.transform = `translate(-50%,-100%) scale(${popScale(a)}) rotate(${wob}deg)`;
  });
}

// ---------------------------------------------------------------- frame render
let currentShot = null;
const tmpLook = new THREE.Vector3();
window.renderFrame = (t, frameIndex = 0) => {
  const TL = window.TL;
  const sh = TL.shots.find((s) => t >= s.t0 && t < s.t1) || TL.shots[TL.shots.length - 1];
  const S = SHOTS[sh.name], D = sh.t1 - sh.t0;
  if (currentShot !== sh.name) { S.stage(); currentShot = sh.name; }
  renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 0); renderer.clear();
  for (let i = 0; i < SUB; i++) {
    const ts = t + (SUB > 1 ? (i / (SUB - 1) - 0.5) * SHUTTER : 0), u = Math.max(0, ts - sh.t0);
    S.update(u, ts, D);
    const c = S.cam(u, D);
    const punch = 1 + 0.07 * (1 - smooth(0, 0.32, u));                     // zoom punch on every cut
    camera.fov = c.fov * punch; camera.position.copy(c.pos);
    if (c.shake) camera.position.add(V(Math.sin(ts * 23) * c.shake * 20, Math.sin(ts * 31) * c.shake * 14, 0));
    camera.lookAt(c.look); camera.updateProjectionMatrix();
    bokeh.uniforms.focus.value = c.focus; bokeh.uniforms.aperture.value = c.ap;
    grade.uniforms.flash.value = sh.name === 'title' ? 0 : 0.35 * (1 - smooth(0, 0.12, u));
    if (sh.name !== 'cabin') bloom.strength = 0.22;
    composer.render();
    addMat.map = composer.readBuffer.texture; addMat.opacity = 1 / SUB; addMat.needsUpdate = true;
    renderer.setRenderTarget(accum); renderer.autoClear = false; renderer.render(addScene, fsCam); renderer.autoClear = true;
  }
  renderer.setRenderTarget(null); outMat.uniforms.seed.value = (frameIndex * 7.13) % 100; renderer.render(outScene, fsCam);
  overlays(t, sh.name, t - sh.t0);
  return sh.name;
};
setup().catch((e) => { console.error('setup failed', e.stack || e); window.setupError = String(e.stack || e); });
