// MUSASHI — Part 2: The Way of the Sword.  Deterministic frame renderer: renderFrame(t, frameIndex) draws time t (s).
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
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, t) => a.clone().lerp(b, t);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const DOWN = V(0, -1, 0);

// ================================================================ renderer + post
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, W / H, 0.05, 3000);
const pmrem = new THREE.PMREMGenerator(renderer);
const envRoom = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envRoom; scene.environmentIntensity = 0.35;

// ---- sky: gradient, sun disk + halo, soft cloud bands
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: V(0, 1, 0) }, top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color('#fff0c8') }, sunAmt: { value: 1 }, cloud: { value: 0.5 }, cloudCol: { value: new THREE.Color('#ffd9b0') }, time: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix*vec4(position,1.)).xyz - cameraPosition);
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 top,mid,hor,sunCol,sunDir,cloudCol; uniform float sunAmt,cloud,time; varying vec3 vDir;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){ vec3 d = normalize(vDir); float y = clamp(d.y,-0.2,1.0);
      vec3 c = mix(hor, mid, smoothstep(0.0,0.3,y)); c = mix(c, top, smoothstep(0.25,0.9,y));
      float s = max(dot(d, sunDir), 0.0);
      vec2 cp = d.xz/(d.y+0.12)*1.3 + vec2(time*0.01, 0.);
      float cl = smoothstep(0.48, 0.78, fbm(cp*vec2(0.6,1.6))) * smoothstep(0.0,0.12,d.y) * (1.0-smoothstep(0.5,0.9,d.y));
      vec3 cc = mix(cloudCol*0.75, cloudCol*1.25 + sunCol*0.4*pow(s,4.0), 0.5+0.5*pow(s,2.0));
      c = mix(c, cc, cl*cloud);
      c += sunAmt * sunCol * (pow(s, 5.0)*0.35 + pow(s, 48.0)*0.8 + smoothstep(0.9993, 0.99965, s)*14.0);
      c = mix(c, hor*1.02, smoothstep(0.03,-0.12,d.y));
      gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), skyMat); sky.renderOrder = -2; scene.add(sky);
scene.fog = new THREE.FogExp2(new THREE.Color('#e9b9a6'), 0.006);
const hemi = new THREE.HemisphereLight('#c9b6ea', '#6e5c3e', 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd7a8', 3.0);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
sun.shadow.radius = 5; sun.shadow.blurSamples = 14;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#ffe2b8', 0); scene.add(rim, rim.target);          // rim light from behind the subject
const fill = new THREE.DirectionalLight('#9fb4ff', 0.3); scene.add(fill, fill.target);
const candleL = new THREE.PointLight('#ffa64a', 0, 9, 1.7); candleL.castShadow = true; candleL.shadow.mapSize.set(512, 512);
candleL.shadow.bias = -0.002; candleL.shadow.radius = 6; candleL.shadow.blurSamples = 10; scene.add(candleL);
const glowL = new THREE.PointLight('#ffe7b0', 0, 4, 1.5); scene.add(glowL);                  // the scroll glow

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.renderToScreen = false;
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W, H);
gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.3, thickness: 1.2, scale: 1.0, samples: 10 }); gtao.blendIntensity = 0.9;
composer.addPass(gtao);
// screen-space volumetric light shafts from the sun position (radial accumulation of bright pixels)
const rays = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, sunUV: { value: new THREE.Vector2(0.5, 0.8) }, amt: { value: 0 }, col: { value: new THREE.Color('#ffd7a0') }, thr: { value: 1.1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sunUV; uniform float amt, thr; uniform vec3 col; varying vec2 vUv;
    void main(){ vec3 base = texture2D(tDiffuse, vUv).rgb; if (amt <= 0.001) { gl_FragColor = vec4(base,1.); return; }
      vec2 d = (vUv - sunUV); d.y *= 1.0; vec2 st = d / 48.0 * 0.92; vec2 p = vUv; float acc = 0.0, w = 1.0;
      for (int i = 0; i < 48; i++) { p -= st; vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb;
        float l = max(0.0, dot(s, vec3(.3,.55,.15)) - thr); acc += min(l, 4.0) * w; w *= 0.965; }
      acc /= 48.0; vec2 q = d; q.x *= 0.5625; float fall = 1.0 / (1.0 + dot(q,q)*6.0);
      gl_FragColor = vec4(base + col * acc * amt * fall, 1.0); }`
});
composer.addPass(rays);
const bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0012, maxblur: 0.008 }); composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.3, 0.6, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(W, H) }, flash: { value: 0 }, fade: { value: 0 },
    sat: { value: 1.08 }, con: { value: 1.06 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) },
    ink: { value: 0 }, vig: { value: 0.3 }, sunUV: { value: new THREE.Vector2(0.5, 0.5) }, flare: { value: 0 }, flareCol: { value: new THREE.Color('#ffcf8a') } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res, sunUV; uniform float flash, fade, sat, con, ink, vig, flare; uniform vec3 lift, gain, flareCol; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      // lens flare: halo + ghosts along the sun->centre axis + horizontal streak; dimmed when the sun pixel is occluded
      if (flare > 0.001) { float occ = smoothstep(0.55, 0.92, dot(texture2D(tDiffuse, sunUV).rgb, vec3(.33)));
        vec2 asp = vec2(res.x/res.y, 1.0); vec2 d = (vUv - sunUV)*asp; float r = length(d);
        vec3 f = flareCol * (0.35*exp(-r*7.0) + 0.12*exp(-abs(d.y)*120.0)*exp(-abs(d.x)*2.2));
        f += flareCol * 0.10 * smoothstep(0.012, 0.0, abs(r - 0.16));
        vec2 ax = vec2(0.5) - sunUV;
        for (int i = 1; i <= 4; i++) { float k = float(i)*0.42; vec2 gp = sunUV + ax*k*1.15; float gr = length((vUv-gp)*asp);
          f += mix(vec3(1.,.7,.4), vec3(.5,.8,1.), float(i)/4.) * 0.06 * smoothstep(0.05+0.02*float(i), 0.0, gr); }
        c += f * flare * occ; }
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, sat);
      c = (c - 0.5) * con + 0.5;
      c = c * gain + lift * (1.0 - c);
      vec3 paper = vec3(0.93, 0.87, 0.74); float il = dot(c, vec3(.3,.55,.15));
      c = mix(c, mix(vec3(0.08,0.07,0.07), paper, smoothstep(0.02, 0.85, il)) * (0.75 + 0.25*c/(il+0.001)) , ink*0.55);
      vec2 q = vUv - 0.5; q.x *= res.x/res.y; c *= mix(1.0, 1.0 - vig, smoothstep(0.30, 0.95, length(q)*1.25));
      c = mix(c, vec3(1.0), flash); c *= 1.0 - fade;
      gl_FragColor = vec4(clamp(c,0.,1.),1.); }`
});
composer.addPass(grade);
const accum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const addMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
const addScene = new THREE.Scene(); addScene.add(new THREE.Mesh(fsGeo, addMat));
const outMat = new THREE.ShaderMaterial({
  uniforms: { tAcc: { value: accum.texture }, seed: { value: 0 }, res: { value: new THREE.Vector2(W, H) }, grain: { value: 0.04 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D tAcc; uniform float seed, grain; uniform vec2 res; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+seed)*43758.5453); }
    void main(){ vec3 c = texture2D(tAcc, vUv).rgb; float l = dot(c, vec3(.33)); c += (h(floor(vUv*res/1.6)) - 0.5) * grain * (1.2 - l*0.6); gl_FragColor = vec4(c,1.); }`,
  depthTest: false, depthWrite: false, toneMapped: false
});
const outScene = new THREE.Scene(); outScene.add(new THREE.Mesh(fsGeo, outMat));

// ================================================================ shared GLSL: beach height (matches sandH below)
const SAND_GLSL = `
  float shoreZ(float x){ return 1.8*sin(x*0.045+0.6) + 0.9*sin(x*0.11); }
  float sandH(vec2 p){ float d = p.y - shoreZ(p.x); float h = 0.07*d;
    h += smoothstep(9.0, 22.0, d) * (0.7 + 0.35*sin(p.x*0.21) * sin(p.y*0.17+1.0));
    return max(h, -2.2); }`;
const shoreZ = (x) => 1.8 * Math.sin(x * 0.045 + 0.6) + 0.9 * Math.sin(x * 0.11);
const sandH = (x, z) => { const d = z - shoreZ(x); let h = 0.07 * d; h += smooth(9, 22, d) * (0.7 + 0.35 * Math.sin(x * 0.21) * Math.sin(z * 0.17 + 1.0)); return Math.max(h, -2.2); };
// sea level oscillates (swash) so the water edge runs up and down the beach
const SWASH_GLSL = `float swash(float x, float t){ return 0.07*sin(t*0.85 + x*0.05) + 0.035*sin(t*1.7 + 1.3 + x*0.09) + 0.02; }`;
const swash = (x, t) => 0.07 * Math.sin(t * 0.85 + x * 0.05) + 0.035 * Math.sin(t * 1.7 + 1.3 + x * 0.09) + 0.02;

// ================================================================ loading
const loader = new GLTFLoader();
const load = (u) => new Promise((res, rej) => loader.load(u, (g) => res(g.scene), undefined, rej));
function prep(root, { cast = true } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast; o.receiveShadow = true;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      m.envMapIntensity = 1;
      if (/Face$/.test(m.name)) { m.transparent = true; m.alphaTest = 0.35; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; o.castShadow = false; }
      if (/steel/.test(m.name)) { m.metalness = 1; m.roughness = 0.16; m.envMapIntensity = 2.0; }
      if (/saya_lacquer|desk_lacquer/.test(m.name)) { m.roughness = 0.22; m.envMapIntensity = 1.6; }
      if (/candleflame/.test(m.name)) { m.emissiveIntensity = 6; m.toneMapped = false; o.castShadow = false; }
      if (/Maku|banner|shoji_paper|tail/i.test(m.name)) m.side = THREE.DoubleSide;
      if (/SleeveBag|Panel|HaoriHem/.test(o.name)) m.side = THREE.DoubleSide;
      if (/rock|cave_rock/.test(m.name)) m.roughness = 0.95;
    }
  });
  return root;
}

// ================================================================ rigs: joints, IK, poses, springs
const JN = { hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head', shL: 'ShoulderL', shR: 'ShoulderR', elL: 'ElbowL', elR: 'ElbowR',
  wrL: 'WristL', wrR: 'WristR', hipL: 'HipL', hipR: 'HipR', knL: 'KneeL', knR: 'KneeR', anL: 'AnkleL', anR: 'AnkleR' };
const ALLJ = Object.keys(JN);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();
function makeRig(root) {
  const r = { root, springs: [], sim: true };
  for (const [k, n] of Object.entries(JN)) r[k] = root.getObjectByName(n);
  r.hips0 = r.hips.position.clone();
  const add = (name, o) => { const n = root.getObjectByName(name); if (n) r.springs.push(Object.assign({ node: n, p: new THREE.Vector3(), v: new THREE.Vector3(), rest: V(0, -1, 0) }, o)); };
  add('SleeveL', { len: 0.3, k: 60, c: 7, g: 0.92, wind: 0.25, max: 2.6 }); add('SleeveR', { len: 0.3, k: 60, c: 7, g: 0.92, wind: 0.25, max: 2.6 });
  add('HakamaF', { len: 0.7, k: 90, c: 10, g: 0.55, wind: 0.12, max: 0.75 }); add('HakamaB', { len: 0.7, k: 90, c: 10, g: 0.55, wind: 0.12, max: 0.75 });
  add('HaoriF', { len: 0.25, k: 80, c: 9, g: 0.5, wind: 0.15, max: 0.4 });
  for (let i = 0; i < 9; i++) add(`Strand${i}`, { len: 0.22, k: 70, c: 6, g: 0.45, wind: 0.6, max: 1.2 });
  for (let i = 0; i < 2; i++) add(`BandTail${i}`, { len: 0.22, k: 40, c: 4, g: 0.35, wind: 1.1, max: 2.2 });
  for (let i = 0; i < 3; i++) add(`Pony${i}`, { len: 0.15, k: 70 - i * 15, c: 6, g: 0.75, wind: 0.5, max: 1.4 });
  return r;
}
function resetRig(r) {
  for (const k of ALLJ) r[k].quaternion.identity();
  r.hips.position.copy(r.hips0);
  r.shL.rotation.z = 0.09; r.shR.rotation.z = -0.09; r.elL.rotation.x = -0.12; r.elR.rotation.x = -0.12;
}
function place(r, x, y, z, ry = 0, s = null) { resetRig(r); r.root.position.set(x, y, z); r.root.rotation.set(0, ry, 0); if (s) r.root.scale.setScalar(s); r.root.visible = true; }
const wpos = (o) => o.getWorldPosition(new THREE.Vector3());
// orient joint so its local -Y points along world dir, with local +Z as close as possible to hint
function aim(node, dir, hint) {
  const y = dir.clone().normalize().negate(); let z = hint.clone().sub(y.clone().multiplyScalar(hint.dot(y)));
  if (z.lengthSq() < 1e-6) z = V(0, 0, 1).sub(y.clone().multiplyScalar(y.z)); z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  _q.setFromRotationMatrix(_m.makeBasis(x, y, z));
  node.parent.getWorldQuaternion(_q2); node.quaternion.copy(_q2.invert().multiply(_q)); node.updateMatrixWorld(true);
}
// two-bone IK: put the wrist of `side` at world `target`; pole = world direction the elbow should point to
function ik(r, side, target, pole, hint = null) {
  const sh = r['sh' + side], el = r['el' + side], wr = r['wr' + side];
  r.root.updateMatrixWorld(true);
  const s = r.root.scale.x, a = el.position.length() * s, b = wr.position.length() * s;
  const S = wpos(sh), d = target.clone().sub(S); let L = d.length(); const dir = d.clone().normalize();
  L = Math.min(L, (a + b) * 0.999); L = Math.max(L, Math.abs(a - b) + 0.01);
  const cosA = (a * a + L * L - b * b) / (2 * a * L), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
  const fwd = hint || perp.clone().negate();
  aim(sh, E.clone().sub(S), fwd);
  const T = S.clone().addScaledVector(dir, L);
  aim(el, T.clone().sub(E), fwd);
}
// world helpers in a character's own frame
const toW = (r, x, y, z) => { r.root.updateMatrixWorld(true); return r.root.localToWorld(V(x, y, z)); };
const dirW = (r, x, y, z) => V(x, y, z).applyQuaternion(r.root.getWorldQuaternion(new THREE.Quaternion())).normalize();
function setRot(n, x, y, z) { n.rotation.set(x, y, z); }
// gait cycles (local rotations).  phase in cycles; k = blend 0..1
function gait(r, ph, amp = 0.5, run = 0) {
  const p = ph * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
  const th = amp * (1 + run * 0.5);
  setRot(r.hipL, -s * th - run * 0.25, 0, 0.02); setRot(r.hipR, s * th - run * 0.25, 0, -0.02);
  setRot(r.knL, Math.max(0, c) * (0.5 + run * 1.0) + 0.08, 0, 0); setRot(r.knR, Math.max(0, -c) * (0.5 + run * 1.0) + 0.08, 0, 0);
  setRot(r.anL, -0.15 * s, 0, 0); setRot(r.anR, 0.15 * s, 0, 0);
  r.hips.position.y = r.hips0.y - 0.02 - run * 0.08 + Math.abs(c) * (0.035 + run * 0.05);
  setRot(r.hips, 0.04 + run * 0.12, s * 0.07, 0); setRot(r.spine, 0.03 + run * 0.18, -s * 0.06, 0); setRot(r.chest, run * 0.1, -s * 0.05, 0);
  setRot(r.shL, s * th * 0.7, 0, 0.12); setRot(r.shR, -s * th * 0.7, 0, -0.12);
  setRot(r.elL, -0.3 - run * 1.1, 0, 0); setRot(r.elR, -0.3 - run * 1.1, 0, 0);
}
function breathe(r, t, k = 1) { r.chest.rotation.x += Math.sin(t * 2.0) * 0.012 * k; r.hips.position.y += Math.sin(t * 2.0) * 0.004 * k; }
function seiza(r) {   // kneeling on heels
  r.hips.position.y = 0.36; setRot(r.hipL, -0.95, 0, 0.06); setRot(r.hipR, -0.95, 0, -0.06);
  setRot(r.knL, 2.45, 0, 0); setRot(r.knR, 2.45, 0, 0); setRot(r.anL, 0.55, 0, 0); setRot(r.anR, 0.55, 0, 0);
}
function stance(r, k = 1, wide = 0.25) {  // knees bent, feet apart (fighting stance)
  r.hips.position.y = r.hips0.y - 0.09 * k; setRot(r.hipL, -0.32 * k, 0, wide * k); setRot(r.hipR, 0.18 * k, 0, -wide * k);
  setRot(r.knL, 0.45 * k, 0, 0); setRot(r.knR, 0.32 * k, 0, 0); setRot(r.anL, -0.12 * k, 0, -wide * 0.8 * k); setRot(r.anR, -0.14 * k, 0, wide * 0.8 * k);
}
// springs: simulate a short window ending at time u, re-evaluating the (deterministic) pose at each step
const SIM_WIN = 0.6, SIM_DT = 1 / 60;
let WIND = V(0, 0, 0);
function springStep(r, dt, init, t) {
  for (const s of r.springs) {
    const n = s.node; n.parent.updateMatrixWorld(true);
    const piv = wpos(n); n.parent.getWorldQuaternion(_q2);
    const rd = s.rest.clone().applyQuaternion(_q2);
    const gust = 0.75 + 0.25 * Math.sin(t * 3.1 + piv.x * 2.0) + 0.15 * Math.sin(t * 7.3 + piv.y * 5.0);
    const d = rd.multiplyScalar(1 - s.g).addScaledVector(DOWN, s.g).addScaledVector(WIND, s.wind * gust).normalize();
    const tgt = piv.clone().addScaledVector(d, s.len * r.root.scale.x);
    if (init) { s.p.copy(tgt); s.v.set(0, 0, 0); }
    else {
      const acc = tgt.clone().sub(s.p).multiplyScalar(s.k).addScaledVector(s.v, -s.c);
      s.v.addScaledVector(acc, dt); s.p.addScaledVector(s.v, dt);
      const off = s.p.clone().sub(piv); s.p.copy(piv).addScaledVector(off.normalize(), s.len * r.root.scale.x);
    }
    // orient node: local -Y toward the tip, clamped to `max` radians from rest
    const dl = s.p.clone().sub(piv).normalize().applyQuaternion(_q2.clone().invert());
    const ang = dl.angleTo(s.rest);
    if (ang > s.max) { const ax = new THREE.Vector3().crossVectors(s.rest, dl).normalize(); dl.copy(s.rest).applyAxisAngle(ax, s.max); }
    n.quaternion.setFromUnitVectors(DOWN, dl); n.updateMatrixWorld(true);
  }
}

// ================================================================ world construction
const G = {}, C = {}, P = {};
let sea, sand, seaMist = [], footprints = [], sprayPts, dust, islands, shafts = [], mountains, mistLayers = [];
const RIGS = [];
async function setup() {
  const TL = await (await fetch(Q.get('tl') || '/parts/part-2/timeline.json')).json(); window.TL = TL;
  const A = (f) => `/assets/m2/${f}.glb`;
  const chars = { musashi: 'musashi', old: 'musashi_old', kojiro: 'kojiro', student0: 'student0', student1: 'student1', boatman: 'boatman' };
  for (const [k, f] of Object.entries(chars)) { const g = prep(await load(A(f))); scene.add(g); C[k] = makeRig(g); RIGS.push(C[k]); }
  const crowdSrc = []; for (let i = 0; i < 4; i++) crowdSrc.push(prep(await load(A(`crowd${i}`))));
  C.crowd = [];
  for (let i = 0; i < 12; i++) { const g = crowdSrc[i % 4].clone(true); scene.add(g); const r = makeRig(g); r.sim = false; C.crowd.push(r); RIGS.push(r); }
  for (const f of ['oar_sword', 'raw_oar', 'saya', 'knife', 'brush', 'nodachi', 'katana', 'wakizashi', 'bokken', 'bokken_short', 'boat', 'candle']) { P[f] = prep(await load(A(f))); scene.add(P[f]); }
  P.bokken2 = P.bokken.clone(true); P.bokken3 = P.bokken.clone(true); P.bokkenS2 = P.bokken_short.clone(true); P.bokkenS3 = P.bokken_short.clone(true);
  P.candle2 = P.candle.clone(true); scene.add(P.bokken2, P.bokken3, P.bokkenS2, P.bokkenS3, P.candle2);
  for (const f of ['set_dojo', 'set_room', 'set_cave', 'beach_props', 'islands']) { G[f] = prep(await load(A(f))); scene.add(G[f]); }
  G.islands.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.material = o.material.clone(); o.material.color.set('#7c8a86'); } });
  // ---- beach world: sand, sea, pines, rocks, mist
  G.beach = new THREE.Group(); scene.add(G.beach);
  G.beach.add(G.beach_props); G.beach_props.position.set(0, 0, 0);
  G.beach.add(G.islands);
  const sg = new THREE.PlaneGeometry(260, 160, 260, 160); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, 40);
  const sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = sp.getZ(i); sp.setY(i, sandH(x, z) + 0.02 * Math.sin(x * 3.1 + z * 2.3) * Math.sin(z * 2.7)); }
  sg.computeVertexNormals();
  const sandMat = new THREE.MeshStandardMaterial({ color: '#d8bf94', roughness: 0.92 });
  sandMat.onBeforeCompile = (sh) => {
    sh.uniforms.time = { value: 0 }; sandMat.userData.sh = sh;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float time;\n${SWASH_GLSL}
      float hh(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wl = swash(vWp.x, time); float wet = smoothstep(wl + 0.16, wl + 0.0, vWp.y);
        float grain = hh(floor(vWp.xz*40.0)); diffuseColor.rgb *= mix(0.93, 1.05, grain);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.58,0.55,0.52), wet);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.18, wet);`);
  };
  sand = new THREE.Mesh(sg, sandMat); sand.receiveShadow = true; G.beach.add(sand);
  // sea: animated waves, sky reflection, sun glitter, shallow tint over the sand, foam at the edge
  const wg = new THREE.PlaneGeometry(1400, 900, 280, 180); wg.rotateX(-Math.PI / 2); wg.translate(0, 0, -380);
  const seaMat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, sunDir: { value: V(0, 0.3, -1) }, sunCol: { value: new THREE.Color('#ffe0a8') },
      skyTop: { value: new THREE.Color() }, skyHor: { value: new THREE.Color() }, deep: { value: new THREE.Color('#1d4a5a') }, shallow: { value: new THREE.Color('#5fb0a6') },
      glint: { value: 1.0 } }]),
    vertexShader: `uniform float time; varying vec3 vWp; varying vec3 vN; ${SAND_GLSL} ${SWASH_GLSL}
      #include <fog_pars_vertex>
      vec3 gw(vec2 p, vec2 d, float L, float A, float Q, inout vec3 tb, inout vec3 bt){ float k = 6.2831/L; float c = sqrt(9.8/k); vec2 dn = normalize(d);
        float f = k*(dot(dn,p) - c*time*0.55); float a = A;
        tb += vec3(-dn.x*dn.x*Q*a*k*sin(f), dn.x*a*k*cos(f), -dn.x*dn.y*Q*a*k*sin(f));
        bt += vec3(-dn.x*dn.y*Q*a*k*sin(f), dn.y*a*k*cos(f), -dn.y*dn.y*Q*a*k*sin(f));
        return vec3(dn.x*Q*a*cos(f), a*sin(f), dn.y*Q*a*cos(f)); }
      void main(){ vec3 p = (modelMatrix*vec4(position,1.)).xyz; vec2 xz = p.xz;
        float depth = swash(p.x, time) - sandH(xz); float att = smoothstep(0.0, 1.6, depth) * (1.0 - smoothstep(250.0, 600.0, length(xz)));
        vec3 tb = vec3(1,0,0), bt = vec3(0,0,1), o = vec3(0);
        o += gw(xz, vec2(0.15,1.0), 11.0, 0.16*att, 0.7, tb, bt); o += gw(xz, vec2(-0.4,1.0), 6.3, 0.08*att, 0.8, tb, bt);
        o += gw(xz, vec2(0.6,1.0), 3.7, 0.045*att, 0.8, tb, bt); o += gw(xz, vec2(-0.1,1.0), 1.9, 0.022*att, 0.8, tb, bt);
        p += o; p.y += swash(p.x, time);
        vN = normalize(cross(bt, tb)); vWp = p;
        vec4 mvPosition = viewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time, glint; uniform vec3 sunDir, sunCol, skyTop, skyHor, deep, shallow; varying vec3 vWp; varying vec3 vN; ${SAND_GLSL} ${SWASH_GLSL}
      #include <fog_pars_fragment>
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 V = normalize(cameraPosition - vWp);
        vec2 q = vWp.xz; float e = 0.06;
        float d0 = n2(q*1.7 + vec2(time*0.25, time*0.4)) + 0.5*n2(q*4.1 - vec2(time*0.5, time*0.2));
        float dx = n2((q+vec2(e,0.))*1.7 + vec2(time*0.25, time*0.4)) + 0.5*n2((q+vec2(e,0.))*4.1 - vec2(time*0.5, time*0.2)) - d0;
        float dz = n2((q+vec2(0.,e))*1.7 + vec2(time*0.25, time*0.4)) + 0.5*n2((q+vec2(0.,e))*4.1 - vec2(time*0.5, time*0.2)) - d0;
        float far = smoothstep(30.0, 160.0, length(cameraPosition.xz - q));
        vec3 N = normalize(vN + vec3(-dx, 0., -dz) * (2.2 - 1.6*far));
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 skyc = mix(skyHor, skyTop, smoothstep(0.0, 0.6, R.y));
        float fres = 0.04 + 0.96*pow(1.0 - max(dot(N, V), 0.0), 5.0);
        float depth = vWp.y - sandH(q);
        vec3 body = mix(shallow, deep, smoothstep(0.1, 2.2, depth));
        float sun = pow(max(dot(R, sunDir), 0.0), 220.0) * 9.0 + pow(max(dot(R, sunDir), 0.0), 24.0) * 0.45;
        vec3 c = mix(body * (0.35 + 0.65*max(sunDir.y,0.2)), skyc, fres) + sunCol * sun * glint;
        float edge = 1.0 - smoothstep(0.0, 0.07, depth);
        float fn = n2(q*3.0 + vec2(0., -time*0.6)) * n2(q*7.0 + vec2(time*0.3, 0.));
        float foam = edge * smoothstep(0.15, 0.45, fn + edge*0.35) + smoothstep(0.08, 0.0, abs(depth - 0.12 - 0.05*sin(time*1.7 + q.x*0.3))) * 0.35 * fn;
        c = mix(c, vec3(0.97, 0.95, 0.9) * (0.6 + 0.5*max(sunDir.y, 0.25)), clamp(foam, 0.0, 0.9));
        float alpha = clamp(smoothstep(0.0, 0.5, depth) * 0.88 + 0.12 + foam, 0.0, 1.0) * smoothstep(-0.005, 0.02, depth);
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  sea = new THREE.Mesh(wg, seaMat); sea.frustumCulled = false; G.beach.add(sea);
  // pines and rocks scattered on the island (instancing via clones of merged meshes)
  const pines = [await load(A('pine0')), await load(A('pine1')), await load(A('pine2'))].map((g) => prep(g));
  const pineSpots = [[-14, 18, 1.0], [-9, 21, 1.2], [-3, 24, 1.1], [4, 22, 1.25], [10, 19, 1.05], [15, 23, 1.2], [21, 17, 0.95], [-20, 15, 1.1], [-26, 22, 1.3],
    [27, 24, 1.2], [-6, 30, 1.4], [8, 30, 1.3], [18, 31, 1.5], [-17, 29, 1.4], [0, 34, 1.6], [24, 12, 0.9], [-24, 9, 0.85], [31, 16, 1.1], [-32, 14, 1.2]];
  pineSpots.forEach(([x, z, s], i) => { const p = pines[i % 3].clone(true); p.position.set(x, sandH(x, z) - 0.1, z); p.rotation.y = hash(i) * 6.28; p.scale.setScalar(s); G.beach.add(p); });
  const rocksG = prep(await load(A('rocks')));
  const rockSpots = [[-18, -1.5, 1.6], [-16.5, -2.4, 0.9], [19, -0.6, 1.9], [21, -2.0, 1.1], [-30, 1.0, 2.4], [33, 2.0, 2.2], [9, 13, 0.8], [-11, 12, 0.7], [27, 6, 1.3], [-27, 5, 1.2]];
  rockSpots.forEach(([x, z, s], i) => { const r = rocksG.children[i % rocksG.children.length].clone(true); r.position.set(x, sandH(x, z) - 0.2 * s, z); r.rotation.y = hash(i + 3) * 6; r.scale.setScalar(s); G.beach.add(r); });
  // the maku enclosure faces the sea from the dunes; the officials/crowd stand before it
  G.beach_props.position.set(0, sandH(0, 14.5), 14.5); G.beach_props.rotation.y = Math.PI;
  // mist sprites (soft noise cards)
  const mistTex = softNoiseTex(256, 7);
  const mistMat = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.4, color: '#fff2e0', fog: true });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 14), mistMat.clone()); m.position.set(-120 + i * 18, 2 + hash(i) * 4, -40 - hash(i * 3) * 120); m.userData.x0 = m.position.x; G.beach.add(m); seaMist.push(m); }
  // footprints (dark sand dents) — made per shot
  const fpMat = new THREE.MeshStandardMaterial({ color: '#8a7552', roughness: 1, transparent: true, opacity: 0.0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.07, 14), fpMat.clone()); m.rotation.x = -Math.PI / 2; m.scale.set(1, 2.0, 1); G.beach.add(m); footprints.push(m); }
  // spray / droplets (deterministic particles)
  const N = 1400; const sp2 = new Float32Array(N * 3);
  sprayPts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.05, map: dotTex(), transparent: true, depthWrite: false, color: '#fffaf0', opacity: 0.9 }));
  sprayPts.geometry.setAttribute('position', new THREE.BufferAttribute(sp2, 3)); sprayPts.frustumCulled = false; scene.add(sprayPts);
  // dust motes for interiors
  const ND = 900; const dp = new Float32Array(ND * 3);
  dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.009, map: dotTex(), transparent: true, depthWrite: false, color: '#ffd9a0', opacity: 0.35, blending: THREE.AdditiveBlending }));
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dust.frustumCulled = false; scene.add(dust);
  // light-shaft cards (additive gradient planes)
  const shaftTex = shaftTexture();
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.2, side: THREE.DoubleSide, fog: false, color: '#ffd9a0' })); m.visible = false; scene.add(m); shafts.push(m); }
  // ---- mountain world (dawn): layered ink-wash ridges + a cliff holding the cave
  buildMountains(mistTex);
  // cave sits in the cliff at the origin of the mountain world
  G.mountain.add(G.set_cave); G.set_cave.position.set(0, 0, 0);
  // interiors: candles
  [P.candle, P.candle2].forEach((c) => c.traverse((o) => { if (o.isMesh && /Flame/.test(o.name)) o.userData.flame = true; }));
  hideAll();
  await document.fonts.ready;
}
function softNoiseTex(S, seed) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d');
  const id = cx.createImageData(S, S);
  const nz = (x, y, f) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * (0.5 + 0.5 * Math.sin(x * f * (o + 1) * 1.7 + seed + o * 3.1) * Math.sin(y * f * (o + 1) * 2.3 + seed * 2 + o)); a *= 0.5; } return s; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S; const edge = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    const a = clamp01((nz(u * 6.28, v * 6.28, 1.0) - 0.15) * 1.6) * Math.pow(edge, 1.2);
    const k = (y * S + x) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = 255; id.data[k + 3] = a * 255;
  }
  cx.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dotTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
  const g = cx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}
function shaftTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  const lg = x.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, 'rgba(255,255,255,0.95)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = lg; x.fillRect(0, 0, 64, 256);
  const hg = x.createLinearGradient(0, 0, 64, 0); hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(0.5, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = hg; x.fillRect(0, 0, 64, 256); return new THREE.CanvasTexture(c);
}
function buildMountains(mistTex) {
  G.mountain = new THREE.Group(); scene.add(G.mountain);
  // the cliff: a big displaced cone, hollowed where the cave mouth is (cave mouth faces +Z)
  const CR = 30, CH = 46, CY = CH / 2 - 1.5, CZ = 4.9 - CR * (CH - 1.5) / CH;
  const cg = new THREE.ConeGeometry(CR, CH, 160, 60, true); const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x);
    const n = 1 + 0.07 * Math.sin(a * 7 + y * 0.2) + 0.04 * Math.sin(a * 19 - y * 0.5) + 0.03 * Math.sin(y * 0.9 + a * 3) + 0.015 * Math.sin(a * 53 + y * 1.7) + 0.01 * Math.sin(y * 3.1 - a * 31);
    p.setXYZ(i, x * n, y, z * n);
  }
  // cut a hole where the cave mouth meets the cliff face (cave mouth at x~0, y 0..4.5, z~4.8)
  cg.computeVertexNormals(); const ni = cg.toNonIndexed(); const pa = ni.attributes.position.array, na = ni.attributes.normal.array, keep = [], keepN = [];
  for (let i = 0; i < pa.length; i += 9) {
    const cx = (pa[i] + pa[i + 3] + pa[i + 6]) / 3, cy = (pa[i + 1] + pa[i + 4] + pa[i + 7]) / 3 + CY, cz = (pa[i + 2] + pa[i + 5] + pa[i + 8]) / 3 + CZ;
    if (Math.abs(cx) < 4.6 && cy < 5.6 && cz > -6) continue; for (let k = 0; k < 9; k++) { keep.push(pa[i + k]); keepN.push(na[i + k]); }
  }
  const cg2 = new THREE.BufferGeometry(); cg2.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); cg2.setAttribute('normal', new THREE.Float32BufferAttribute(keepN, 3));
  const cliffMat = new THREE.MeshStandardMaterial({ color: '#5a524c', roughness: 0.96, flatShading: false });
  const cliff = new THREE.Mesh(cg2, cliffMat); cliff.position.set(0, CY, CZ); cliff.receiveShadow = false; cliff.castShadow = false; G.mountain.add(cliff);
  // a rocky ledge in front of the cave + framing boulders
  const ledgeMat = new THREE.MeshStandardMaterial({ color: '#5a5550', roughness: 0.95 });
  const ledge = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 4, 28, 2), ledgeMat); ledge.position.set(0, -2.02, 3); ledge.receiveShadow = true; G.mountain.add(ledge);
  const boul = new THREE.IcosahedronGeometry(1, 2);
  [[-5.2, 1.5, -1.2, 3.4], [5.4, 1.8, -1.0, 3.6], [0, 6.5, -2.4, 5.2], [-8, 3, -6, 5], [8.5, 3.5, -6, 5.5], [-3.6, 4.2, -2.2, 3], [3.8, 4.4, -2.1, 3.1]].forEach(([x, y, z, s]) => {
    const m = new THREE.Mesh(boul, cliffMat); m.position.set(x, y, z); m.scale.set(s, s * 0.9, s * 0.8); m.castShadow = m.receiveShadow = true; G.mountain.add(m); });
  // small pines on the ledges
  // layered ridges (ink wash): far = pale, near = dark
  mountains = new THREE.Group(); G.mountain.add(mountains);
  const cols = ['#e3cfc6', '#c4b2b4', '#9e939f', '#77707f', '#514c5a'];
  for (let L = 0; L < 5; L++) {
    const seg = 360, g = new THREE.BufferGeometry(), pos = [], idx = [];
    const R0 = 560 - L * 100, base = -40, ph = L * 1.7;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, x = Math.sin(a) * R0, z = -Math.cos(a) * R0, u = a * 6;
      const hgt = (58 + 26 * Math.sin(u * 0.9 + ph) + 16 * Math.sin(u * 2.1 + ph * 2) + 5 * Math.sin(u * 4.3 + ph)) * (0.7 + R0 / 700)
        + 40 * Math.exp(-Math.pow(Math.sin((a - (L % 2 ? 0.5 : -0.6)) / 2) / 0.22, 2));
      pos.push(x, base, z, x, base + hgt, z);
      if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cols[L], fog: true, side: THREE.DoubleSide })); mountains.add(m);
    const mg = new THREE.CylinderGeometry(R0 - 30, R0 - 30, 60, 96, 1, true);
    const mt = mistTex.clone(); mt.wrapS = THREE.RepeatWrapping; mt.repeat.set(8, 1); mt.needsUpdate = true;
    const mist = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: mt, transparent: true, depthWrite: false, opacity: 0.85, color: '#f3ece6', fog: false, side: THREE.DoubleSide }));
    mist.position.set(0, -44 + L * 3, 0); mountains.add(mist); mist.userData.L = L; mist.userData.ring = true; mistLayers.push(mist); mist.userData.x0 = 0;
  }
  for (let i = 0; i < 6; i++) { const mist = new THREE.Mesh(new THREE.PlaneGeometry(260, 30), new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.7, color: '#fbf3ea', fog: false }));
    mist.position.set(-200 + i * 80, -14 - hash(i) * 10, 20 - i * 18); G.mountain.add(mist); mistLayers.push(mist); mist.userData.x0 = mist.position.x; mist.userData.L = 5; }
}

// ================================================================ looks (lighting + grade presets)
const LOOKS = {
  sunrise: { top: '#4d63a6', mid: '#d99a86', hor: '#ffc68e', fog: '#f0c09c', dens: 0.0030, sun: [-0.06, 0.075, -1], sunC: '#ffc58a', sunI: 2.6, hs: '#d6b8c4', hg: '#6a5442', hI: 0.9,
    exp: 1.0, cloud: 0.8, cloudCol: '#ffcfa0', sunAmt: 1.2, sat: 1.12, con: 1.06, lift: [0.03, 0.015, 0.03], gain: [1.04, 0.99, 0.94], ink: 0, vig: 0.32, rays: 0.55, flare: 0.6 },
  golden: { top: '#5a7bc0', mid: '#cfb2a2', hor: '#ffdcae', fog: '#ead2b0', dens: 0.0032, sun: [0.3, 0.28, -0.9], sunC: '#ffdca6', sunI: 3.0, hs: '#cfd6e8', hg: '#7a6448', hI: 0.95,
    exp: 1.02, cloud: 0.6, cloudCol: '#ffe0bc', sunAmt: 1.0, sat: 1.1, con: 1.06, lift: [0.02, 0.012, 0.025], gain: [1.03, 1.0, 0.95], ink: 0, vig: 0.3, rays: 0.4, flare: 0.45 },
  high: { top: '#4f78c8', mid: '#a9c0dc', hor: '#f2e6cf', fog: '#e6dccb', dens: 0.003, sun: [0.15, 0.75, -0.6], sunC: '#fff0d6', sunI: 3.3, hs: '#cddcff', hg: '#857154', hI: 1.0,
    exp: 1.0, cloud: 0.5, cloudCol: '#ffffff', sunAmt: 0.8, sat: 1.05, con: 1.08, lift: [0.0, 0.01, 0.02], gain: [1.02, 1.0, 0.98], ink: 0, vig: 0.3, rays: 0.25, flare: 0.3 },
  duel: { top: '#3e4f86', mid: '#c48a78', hor: '#ffb070', fog: '#e7a982', dens: 0.004, sun: [0.0, 0.14, -0.99], sunC: '#ffbe78', sunI: 3.0, hs: '#9fa8d0', hg: '#5a4636', hI: 0.75,
    exp: 1.0, cloud: 0.7, cloudCol: '#ffbe8c', sunAmt: 1.0, sat: 1.05, con: 1.14, lift: [0.01, 0.02, 0.05], gain: [1.06, 0.98, 0.9], ink: 0, vig: 0.42, rays: 0.9, flare: 1.0 },
  dojo: { interior: '#1c1410', sun: [-0.8, 0.45, 0.25], sunC: '#ffd9a8', sunI: 2.8, hs: '#ffd9b0', hg: '#3a2a1a', hI: 0.35, exp: 1.12, sat: 1.0, con: 1.08,
    lift: [0.03, 0.02, 0.01], gain: [1.06, 1.0, 0.9], ink: 0.12, vig: 0.4, rays: 0, flare: 0, fog: '#1c1410', dens: 0 },
  candle: { interior: '#0d0a08', sun: [0.3, 0.8, 0.4], sunC: '#6f7fa8', sunI: 0.25, hs: '#ffcf9a', hg: '#1a120c', hI: 0.12, exp: 1.2, sat: 0.92, con: 1.1,
    lift: [0.03, 0.02, 0.01], gain: [1.08, 0.98, 0.84], ink: 0.3, vig: 0.5, rays: 0, flare: 0, fog: '#0d0a08', dens: 0 },
  dawn: { top: '#5d74ad', mid: '#dcaea6', hor: '#ffd9b0', fog: '#ecd2c4', dens: 0.0030, sun: [-0.3, 0.07, -0.95], sunC: '#ffc890', sunI: 2.4, hs: '#e6cfd6', hg: '#5a4e4a', hI: 1.0,
    exp: 1.05, cloud: 0.6, cloudCol: '#ffd6bc', sunAmt: 1.2, sat: 1.04, con: 1.04, lift: [0.035, 0.03, 0.045], gain: [1.05, 1.0, 0.95], ink: 0.1, vig: 0.32, rays: 0.7, flare: 0.55 },
};
let LOOK = LOOKS.golden;
function applyLook(L, center, extent = 20) {
  LOOK = L; const u = skyMat.uniforms;
  if (L.interior) { sky.visible = false; scene.background = new THREE.Color(L.interior); }
  else { sky.visible = true; scene.background = null; u.top.value.set(L.top); u.mid.value.set(L.mid); u.hor.value.set(L.hor); u.sunAmt.value = L.sunAmt; u.cloud.value = L.cloud; u.cloudCol.value.set(L.cloudCol); u.sunCol.value.set(L.sunC); }
  const sd = V(...L.sun).normalize(); u.sunDir.value.copy(sd);
  scene.fog.color.set(L.fog); scene.fog.density = L.dens;
  sun.color.set(L.sunC); sun.intensity = L.sunI; hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hI;
  renderer.toneMappingExposure = L.exp;
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(sd, 150);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -extent; sc.right = sc.top = extent; sc.near = 1; sc.far = 320; sc.updateProjectionMatrix();
  const g = grade.uniforms; g.sat.value = L.sat; g.con.value = L.con; g.lift.value.setRGB(...L.lift); g.gain.value.setRGB(...L.gain); g.ink.value = L.ink; g.vig.value = L.vig;
  rays.uniforms.amt.value = L.rays; rays.uniforms.col.value.set(L.sunC); g.flare.value = L.flare; g.flareCol.value.set(L.sunC);
  if (sea) { const su = sea.material.uniforms; su.sunDir.value.copy(sd); su.sunCol.value.set(L.sunC); if (!L.interior) { su.skyTop.value.set(L.mid); su.skyHor.value.set(L.hor); } }
  candleL.intensity = 0; glowL.intensity = 0; rim.intensity = 0; fill.intensity = 0.25; fill.color.set('#9fb4ff'); fill.position.set(20, 30, 30); fill.target.position.set(0, 0, 0); if (sea) sea.position.y = 0; scene.environment = envRoom; scene.environmentIntensity = L.interior ? 0.15 : 0.35;
  bloom.strength = 0.3; bloom.threshold = 0.85;
  WIND = L.interior ? V(0, 0, 0) : V(-0.6, 0.05, 0.75);
}
function setRim(dirFromSubject, col = '#ffe0b0', I = 2.0, center = V(0, 1, 0)) { rim.color.set(col); rim.intensity = I; rim.position.copy(center).addScaledVector(dirFromSubject.clone().normalize(), 20); rim.target.position.copy(center); }

// ================================================================ staging helpers
function hideAll() {
  for (const g of Object.values(G)) if (g.parent === scene) g.visible = false;
  for (const r of RIGS) r.root.visible = false;
  for (const p of Object.values(P)) p.visible = false;
  sprayPts.visible = dust.visible = false; shafts.forEach((s) => (s.visible = false)); footprints.forEach((f) => (f.material.opacity = 0));
}
function show(...objs) { for (const o of objs) (o.root || o).visible = true; }
// attach a sword-like prop: grip at world point, blade along dir (prop local +Z), edge/up hint
function orientProp(obj, grip, dir, up = V(0, 1, 0)) {
  const z = dir.clone().normalize(); let x = new THREE.Vector3().crossVectors(up, z); if (x.lengthSq() < 1e-6) x = V(1, 0, 0); x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  obj.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z)); obj.position.copy(grip); obj.visible = true; obj.updateMatrixWorld(true);
}
// hold a sword with both hands (right hand near the guard, left lower on the handle)
function grip2(r, prop, grip, dir, up, poleR, poleL, k = 1.0) {
  orientProp(prop, grip, dir, up); const d = dir.clone().normalize();
  ik(r, 'R', grip.clone().addScaledVector(d, -0.02 * k).addScaledVector(up, 0.06), poleR);
  ik(r, 'L', grip.clone().addScaledVector(d, -0.17 * k).addScaledVector(up, 0.06), poleL);
}
function look(r, x, y) { r.neck.rotation.x += x * 0.4; r.neck.rotation.y += y * 0.5; r.head.rotation.x += x * 0.6; r.head.rotation.y += y * 0.5; }
function setFootprints(list, t) { list.forEach((f, i) => { const m = footprints[i]; m.position.set(f[0], sandH(f[0], f[1]) + 0.012, f[1]); m.rotation.z = f[2] || 0; m.material.opacity = f[3] === undefined ? 0.55 : f[3]; }); }
function sprayAt(t, emitters) {   // emitters: [{p: Vector3, t0, n, spd, up, life, spread, slow}]
  sprayPts.visible = true; const a = sprayPts.geometry.attributes.position.array; const N = a.length / 3; let k = 0;
  for (const e of emitters) {
    for (let i = 0; i < e.n && k < N; i++, k++) {
      const age = (t - e.t0) * (e.slow || 1); const life = e.life * (0.6 + 0.4 * hash(i * 1.3 + k));
      if (age < 0 || age > life) { a[k * 3 + 1] = -999; continue; }
      const th = hash(i * 7.1 + e.t0) * 6.283, sp = e.spd * (0.4 + 0.6 * hash(i * 3.7));
      const vx = Math.cos(th) * sp * e.spread + (e.dx || 0), vz = Math.sin(th) * sp * e.spread + (e.dz || 0), vy = e.up * (0.5 + 0.7 * hash(i * 9.3));
      a[k * 3] = e.p.x + vx * age; a[k * 3 + 1] = e.p.y + vy * age - 4.9 * age * age; a[k * 3 + 2] = e.p.z + vz * age;
    }
  }
  for (; k < N; k++) a[k * 3 + 1] = -999;
  sprayPts.geometry.attributes.position.needsUpdate = true;
}
function dustAt(t, c, box = [3, 2.2, 3]) {
  dust.visible = true; const a = dust.geometry.attributes.position.array, n = a.length / 3;
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.x + (hash(i) - 0.5) * box[0] * 2 + Math.sin(t * 0.3 + i) * 0.1;
    a[i * 3 + 1] = c.y + (((hash(i * 2.1) * box[1] * 2 + t * 0.05 * (0.5 + hash(i))) % (box[1] * 2)) - box[1]);
    a[i * 3 + 2] = c.z + (hash(i * 3.3) - 0.5) * box[2] * 2 + Math.cos(t * 0.27 + i) * 0.1;
  }
  dust.geometry.attributes.position.needsUpdate = true;
}
function shaft(i, pos, rotZ, rotY, w, h, op, col = '#ffd9a0') { const s = shafts[i]; s.visible = true; s.position.copy(pos); s.rotation.set(0, rotY, rotZ); s.scale.set(w, h, 1); s.material.opacity = op; s.material.color.set(col); }
function flicker(t, k = 0) { return 0.85 + 0.08 * Math.sin(t * 13.1 + k) + 0.05 * Math.sin(t * 23.7 + k * 2) + 0.04 * Math.sin(t * 5.3 + k); }
function beachLife(t) {
  sea.material.uniforms.time.value = t; if (sand.material.userData.sh) sand.material.userData.sh.uniforms.time.value = t;
  seaMist.forEach((m, i) => { m.position.x = m.userData.x0 + t * 0.6; m.lookAt(camera.position.x, m.position.y, camera.position.z); });
}
function crowdAt(t, restless = 0, faceZ = -1) {
  const spots = [[-6.5, 12.6], [-5.2, 12.2], [-3.6, 12.8], [-2.0, 12.3], [-0.6, 12.9], [1.0, 12.4], [2.6, 12.9], [4.0, 12.3], [5.5, 12.8], [6.8, 12.4], [-4.4, 13.6], [3.2, 13.6]];
  C.crowd.forEach((r, i) => {
    const [x, z] = spots[i]; place(r, x, sandH(x, z) - 0.02, z, (faceZ < 0 ? Math.PI : 0) + (hash(i) - 0.5) * 0.5, 0.95 + hash(i * 5) * 0.08);
    breathe(r, t + i, 1.5);
    const fid = restless * (0.5 + 0.5 * Math.sin(t * (1.3 + hash(i) * 1.2) + i * 2.1));
    r.neck.rotation.y = Math.sin(t * (0.9 + hash(i * 2) * 0.8) + i) * 0.55 * restless;
    r.hips.rotation.y = Math.sin(t * 0.7 + i * 1.7) * 0.12 * restless;
    if (i % 3 === 0) { setRot(r.shR, -0.4 - fid * 0.9, 0, -0.2); setRot(r.elR, -1.2 * fid, 0, 0); }       // pointing / gesturing
    if (i % 4 === 1) { setRot(r.shL, -0.3, 0, 0.25); setRot(r.shR, -0.3, 0, -0.25); setRot(r.elL, -1.6, 0, 0); setRot(r.elR, -1.6, 0, 0); }   // arms folded
    if (i % 4 === 2) r.hips.position.x = Math.sin(t * 2.2 + i) * 0.04 * restless;                         // shifting weight
  });
}

// ================================================================ shots (filled in below)
const SHOTS = {};
window.SHOTS = SHOTS;
// ---------------------------------------------------------------- frame render
let currentShot = null;
const sunScreen = new THREE.Vector3();
function simulate(S, u, t, D) {
  const active = RIGS.filter((r) => r.root.visible && r.sim && r.springs.length);
  const u0 = Math.max(0, u - SIM_WIN), n = Math.max(1, Math.round((u - u0) / SIM_DT));
  for (let i = 0; i <= n; i++) {
    const us = u0 + ((u - u0) * i) / n, ts = t - (u - us);
    S.update(us, ts, D); for (const r of active) { r.root.updateMatrixWorld(true); springStep(r, (u - u0) / n, i === 0, ts); }
  }
  if (!active.length) S.update(u, t, D);
}
window.renderFrame = (t, frameIndex = 0) => {
  const TL = window.TL;
  const sh = TL.shots.find((s) => t >= s.t0 && t < s.t1) || TL.shots[TL.shots.length - 1];
  const S = SHOTS[sh.name], D = sh.t1 - sh.t0;
  if (currentShot !== sh.name) { hideAll(); S.stage(); currentShot = sh.name; }
  renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 0); renderer.clear();
  for (let i = 0; i < SUB; i++) {
    const ts = t + (SUB > 1 ? (i / (SUB - 1) - 0.5) * SHUTTER : 0), u = Math.max(0, ts - sh.t0);
    const c = S.cam(u, D);
    camera.position.copy(c.pos);
    if (c.shake) camera.position.add(V(Math.sin(ts * 23) * c.shake, Math.sin(ts * 31) * c.shake * 0.7, Math.sin(ts * 17) * c.shake * 0.5));
    const punch = sh.noPunch || c.noPunch ? 1 : 1 + 0.06 * (1 - smooth(0, 0.3, u));
    camera.fov = c.fov * punch; camera.lookAt(c.look); if (c.roll) camera.rotateZ(c.roll); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    simulate(S, u, ts, D);
    bokeh.uniforms.focus.value = c.focus; bokeh.uniforms.aperture.value = c.ap ?? 0.001;
    // sun screen position for shafts + flare
    sunScreen.copy(camera.position).addScaledVector(skyMat.uniforms.sunDir.value, 1000).project(camera);
    const onScreen = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.4 && Math.abs(sunScreen.y) < 1.4;
    rays.uniforms.sunUV.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5); grade.uniforms.sunUV.value.copy(rays.uniforms.sunUV.value);
    const rAmt = (c.rays ?? LOOK.rays) * (onScreen ? 1 : 0), fAmt = (c.flare ?? LOOK.flare) * (onScreen && Math.abs(sunScreen.x) < 1 && Math.abs(sunScreen.y) < 1 ? 1 : 0);
    rays.uniforms.amt.value = rAmt; grade.uniforms.flare.value = fAmt;
    grade.uniforms.flash.value = (c.flash || 0) + (sh.noFlash ? 0 : 0.3 * (1 - smooth(0, 0.12, u)));
    grade.uniforms.fade.value = c.fade || 0;
    if (c.bloom !== undefined) bloom.strength = c.bloom;
    composer.render();
    addMat.map = composer.readBuffer.texture; addMat.opacity = 1 / SUB; addMat.needsUpdate = true;
    renderer.setRenderTarget(accum); renderer.autoClear = false; renderer.render(addScene, fsCam); renderer.autoClear = true;
  }
  renderer.setRenderTarget(null); outMat.uniforms.seed.value = (frameIndex * 7.13) % 100; renderer.render(outScene, fsCam);
  overlays(t, sh.name, t - sh.t0);
  return sh.name;
};

// ================================================================ overlays
const $ = (id) => document.getElementById(id);
const capEl = $('cap'), titleEl = $('title'), chipEl = $('chip'), legEl = $('legend'), bookEl = $('book'), memoEl = $('memo'), blackEl = $('black'), folEl = $('follow');
const popScale = (a) => (a < 1 ? lerp(0.7, 1.08, a) : lerp(1.08, 1.0, Math.min(1, (a - 1) / 0.6)));
function fadeIO(c, t, a = 0.3, b = 0.3) { return smooth(c.t0, c.t0 + a, t) * (1 - smooth(c.t1 - b, c.t1, t)); }
function overlays(t) {
  const TL = window.TL;
  const w = TL.captions.find((c) => t >= c.t0 && t < c.t1);
  if (w) { capEl.style.display = 'block'; capEl.textContent = w.text; capEl.className = 'o' + (w.hl ? ' hl' : '');
    capEl.style.transform = `scale(${popScale((t - w.t0) / 0.13) * (w.hl ? 1.06 : 1)}) rotate(${w.tilt}deg)`; capEl.style.opacity = w.soft ? fadeIO(w, t, 0.12, 0.12) : 1; } else capEl.style.display = 'none';
  const card = (k) => TL.cards.filter((c) => c.kind === k).find((c) => t >= c.t0 && t < c.t1);
  const ti = card('title');
  if (ti) { const a = t - ti.t0, s = a < 0.22 ? lerp(2.4, 0.92, a / 0.22) : lerp(0.92, 1.0, Math.min(1, (a - 0.22) / 0.2));
    const shk = Math.max(0, 1 - a / 0.6) * 14, out = smooth(ti.t1 - 0.35, ti.t1, t);
    titleEl.style.display = 'block'; titleEl.style.opacity = 1 - out;
    titleEl.style.transform = `translate(${Math.sin(a * 70) * shk}px, ${Math.cos(a * 53) * shk - out * 60}px) scale(${s})`; } else titleEl.style.display = 'none';
  const ch = card('chip');
  if (ch) { const a = fadeIO(ch, t, 0.25, 0.25); chipEl.style.display = 'block'; chipEl.firstChild.textContent = ch.text; chipEl.style.opacity = a; chipEl.style.transform = `translateY(${(1 - a) * -40}px)`; } else chipEl.style.display = 'none';
  const lg = card('legend');
  if (lg) { const a = fadeIO(lg, t, 0.2, 0.2); legEl.style.display = 'block'; legEl.style.opacity = a; } else legEl.style.display = 'none';
  const bk = card('book');
  if (bk) { const a = fadeIO(bk, t, 0.5, 0.4); bookEl.style.display = 'block'; bookEl.style.opacity = a; bookEl.style.transform = `scale(${lerp(1.08, 1.0, smooth(bk.t0, bk.t0 + 1.5, t))})`; } else bookEl.style.display = 'none';
  const me = card('memo');
  if (me) { const a = fadeIO(me, t, 0.7, 0.45); memoEl.style.display = 'block'; memoEl.style.opacity = a; memoEl.style.transform = `translateY(${(1 - smooth(me.t0, me.t0 + 1.0, t)) * 30}px)`;
    memoEl.querySelector('.s').style.transform = `scale(${t - me.t0 < 1.2 ? 0.0001 : popScale((t - me.t0 - 1.2) / 0.16)}) rotate(-3deg)`; } else memoEl.style.display = 'none';
  const bl = card('black'); blackEl.style.display = bl ? 'block' : 'none'; if (bl) blackEl.style.opacity = bl.fade ? smooth(bl.t0, bl.t0 + bl.fade, t) : 1;
  const fo = card('follow');
  if (fo) { const a = t - fo.t0; folEl.style.display = 'block'; folEl.style.opacity = smooth(0, 0.3, a); folEl.querySelector('.b').style.transform = `scale(${a < 0.35 ? 0.0001 : popScale((a - 0.35) / 0.15)}) rotate(-3deg)`; } else folEl.style.display = 'none';
}

// ================================================================ the shots
setup().then(() => import('/web/film_part2_shots.js')).then((m) => { m.default({ THREE, SHOTS, G, C, P, LOOKS, applyLook, setRim, show, place, resetRig, ik, aim, grip2, orientProp, toW, dirW, setRot, gait, breathe, seiza, stance, look,
  setFootprints, sprayAt, dustAt, shaft, flicker, beachLife, crowdAt, sandH, shoreZ, swash, smooth, ease, lerp, V, lerpV, hash, clamp01, get sea() { return sea; }, get sand() { return sand; }, get mountains() { return mountains; }, get sprayPts() { return sprayPts; }, footprints, seaMist, mistLayers, candleL, glowL, rim, fill, sun, bloom, grade, rays, camera, scene, skyMat, wpos, hemi });
  window.ready = true; }).catch((e) => { console.error('setup failed', e.stack || e); window.setupError = String(e.stack || e); });
