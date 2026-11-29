// MUSASHI renderer core: cinematic "shader pack" look on top of three.js.
// Soft VSM shadows fitted per shot, GTAO, integrated height fog with sun in-scattering, screen-space god rays,
// fresnel rim light on characters, bloom, bokeh DOF, lens flare, per-look grading, vignette and grain.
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
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const W = 1080, H = 1920;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerpV = (a, b, t) => a.clone().lerp(b, t);
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------------------------------------------------------------- renderer
export const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 3000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;

// ---------------------------------------------------------------- shared shader uniforms (fog + rim), patched into every material
export const U = {
  fogBase: { value: 0 }, fogFalloff: { value: 0.12 }, fogHaze: { value: 0.002 }, fogMax: { value: 0.97 },
  fogSunDir: { value: V(0, 1, 0) }, fogSunCol: { value: new THREE.Color('#ffd9a8') }, fogSunAmt: { value: 0.6 },
  rimCol: { value: new THREE.Color('#ffd7a0') }, rimAmt: { value: 0.0 }, rimDirV: { value: V(0, 0, -1) },
  time: { value: 0 },
};
const FOG_PARS_V = `#ifdef USE_FOG
 varying float vFogDepth; varying vec3 vFogWorld;
#endif`;
const FOG_V = `#ifdef USE_FOG
 vFogDepth = - mvPosition.z;
 vec4 fogWP = vec4( transformed, 1.0 );
 #ifdef USE_INSTANCING
  fogWP = instanceMatrix * fogWP;
 #endif
 vFogWorld = ( modelMatrix * fogWP ).xyz;
#endif`;
const FOG_PARS_F = `#ifdef USE_FOG
 uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; varying vec3 vFogWorld;
 uniform float fogBase, fogFalloff, fogHaze, fogMax, fogSunAmt; uniform vec3 fogSunDir, fogSunCol;
#endif`;
const FOG_F = `#ifdef USE_FOG
 {
  vec3 cp = vFogWorld - cameraPosition; float dist = length(cp);
  float k = fogFalloff; float h0 = max(cameraPosition.y - fogBase, -6.0); float h1 = max(vFogWorld.y - fogBase, -6.0);
  float dh = h1 - h0;
  float avg = abs(dh) > 0.01 ? (exp(-k * h0) - exp(-k * h1)) / (k * dh) : exp(-k * h0);
  float f = 1.0 - exp(-(fogDensity * avg + fogHaze) * dist);
  f = clamp(f, 0.0, fogMax);
  float s = pow(max(dot(cp / max(dist, 1e-3), fogSunDir), 0.0), 7.0);
  vec3 fc = mix(fogColor, fogSunCol, s * fogSunAmt);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, f);
 }
#endif`;
const RIM_PARS = `uniform vec3 rimCol, rimDirV; uniform float rimAmt;`;
const RIM_F = `{
  float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
  float dirw = 0.35 + 0.65 * clamp(dot(normalize(normal), rimDirV) * 0.5 + 0.5, 0.0, 1.0);
  outgoingLight += rimCol * fr * dirw * rimAmt;
}`;
export function fx(m, { rim = false, wave = false } = {}) {
  if (m.userData.fx) return m; m.userData.fx = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <fog_pars_vertex>', FOG_PARS_V).replace('#include <fog_vertex>', FOG_V);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', FOG_PARS_F).replace('#include <fog_fragment>', FOG_F);
    if (rim && sh.fragmentShader.includes('#include <opaque_fragment>')) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '').replace('void main() {', RIM_PARS + '\nvoid main() {')
        .replace('#include <opaque_fragment>', RIM_F + '\n#include <opaque_fragment>');
    }
    if (wave) {   // banner cloth: wave along local x (uv.x = 0 at the pole), phase from instance id
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float time;\nvoid main() {').replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float ph = 0.0;
         #ifdef USE_INSTANCING
           ph = float(gl_InstanceID) * 1.731;
         #endif
         float wx = uv.x; transformed.z += sin(wx * 5.0 - time * 7.0 + ph) * 0.12 * wx + sin(wx * 11.0 - time * 11.0 + ph * 2.0) * 0.03 * wx;`);
    }
  };
  m.customProgramCacheKey = () => (rim ? 'rim' : '') + (wave ? 'wave' : '') + 'fx1';
  return m;
}

// ---------------------------------------------------------------- sky
export const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: V(0, 1, 0) }, top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color('#fff0c8') }, sunAmt: { value: 1 }, sunSize: { value: 1 }, cloudAmt: { value: 0.5 }, cloudCol: { value: new THREE.Color('#ffffff') },
    stars: { value: 0 }, time: U.time },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix*vec4(position,1.)).xyz - cameraPosition);
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 top,mid,hor,sunCol,sunDir,cloudCol; uniform float sunAmt,sunSize,cloudAmt,stars,time; varying vec3 vDir;
    float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=0.5, s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
    void main(){ vec3 d = normalize(vDir); float y = clamp(d.y,-0.2,1.0);
      vec3 c = mix(hor, mid, smoothstep(0.0,0.3,y)); c = mix(c, top, smoothstep(0.25,0.9,y));
      float s = max(dot(d, sunDir), 0.0);
      c += sunAmt * sunCol * (pow(s, 5.0)*0.45 + pow(s, 48.0)*0.8 + smoothstep(0.9993 - 0.0006*sunSize, 0.9997, s)*5.0);
      if (cloudAmt > 0.0 && d.y > 0.0) {
        vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(time*0.01, 0.0);
        float cl = smoothstep(0.48, 0.85, fbm(uv)) * smoothstep(0.0, 0.18, d.y);
        vec3 cc = mix(cloudCol, sunCol*1.4, pow(s, 6.0)*0.8);
        c = mix(c, cc, cl * cloudAmt);
      }
      if (stars > 0.0 && d.y > 0.05) { vec2 g = floor(d.xz/(d.y+0.3)*420.0); float st = step(0.9975, h2(g)); c += vec3(st) * stars * smoothstep(0.05,0.3,d.y); }
      c = mix(c, hor*0.95, smoothstep(0.02,-0.18,d.y));
      gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
    }`
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), skyMat); sky.renderOrder = -1; scene.add(sky);
scene.fog = new THREE.FogExp2(new THREE.Color('#e9b9a6'), 0.006);

// ---------------------------------------------------------------- lights
export const hemi = new THREE.HemisphereLight('#c9b6ea', '#6e5c3e', 1.0); scene.add(hemi);
export const sun = new THREE.DirectionalLight('#ffd7a8', 3.0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
sun.shadow.radius = 7; sun.shadow.blurSamples = 14;
scene.add(sun, sun.target);
export const rimLight = new THREE.DirectionalLight('#9fb8ff', 0.0); scene.add(rimLight, rimLight.target);   // physical back light
export const fireLight = new THREE.PointLight('#ff9a4a', 0, 14, 1.6); scene.add(fireLight);
export const lampLights = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ffb060', 0, 16, 1.8); scene.add(l); return l; });

// ---------------------------------------------------------------- post-processing
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
export const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
export const gtao = new GTAOPass(scene, camera, W / 2, H / 2);
gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 8 }); gtao.blendIntensity = 0.9;
composer.addPass(gtao);

class RaysPass extends Pass {        // screen-space crepuscular rays: bright-pass at 1/4 res, radial blur toward the sun, add back
  constructor() {
    super(); const w = W / 4, h = H / 4;
    this.a = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); this.b = this.a.clone();
    this.u = { sunUV: { value: new THREE.Vector2(0.5, 0.2) }, strength: { value: 0 }, thr: { value: 0.75 }, col: { value: new THREE.Color('#ffe0b0') }, vis: { value: 1 } };
    const vs = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
    this.mask = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, thr: this.u.thr, sunUV: this.u.sunUV }, vertexShader: vs,
      fragmentShader: `uniform sampler2D t; uniform float thr; uniform vec2 sunUV; varying vec2 vUv;
        void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(.3,.59,.11));
          vec2 q = vUv - sunUV; q.x *= ${W / H}; float glow = exp(-dot(q,q)*9.0);
          gl_FragColor = vec4(c * smoothstep(thr, thr*1.6+0.2, l) * (0.35 + glow), 1.); }` }));
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, sunUV: this.u.sunUV }, vertexShader: vs,
      fragmentShader: `uniform sampler2D t; uniform vec2 sunUV; varying vec2 vUv;
        void main(){ vec2 d = (vUv - sunUV) * (1.0/48.0) * 0.92; vec2 p = vUv; vec3 s = vec3(0.); float w = 1.0;
          for (int i=0;i<48;i++){ s += texture2D(t, p).rgb * w; w *= 0.962; p -= d; }
          gl_FragColor = vec4(s/22.0, 1.); }` }));
    this.comp = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, r: { value: null }, strength: this.u.strength, col: this.u.col, vis: this.u.vis }, vertexShader: vs,
      fragmentShader: `uniform sampler2D t, r; uniform float strength, vis; uniform vec3 col; varying vec2 vUv;
        void main(){ vec3 c = texture2D(t, vUv).rgb + texture2D(r, vUv).rgb * col * strength * vis; gl_FragColor = vec4(c, 1.); }` }));
  }
  render(renderer, writeBuffer, readBuffer) {
    if (this.u.strength.value <= 0.001 || this.u.vis.value <= 0.001) {      // passthrough
      this.comp.material.uniforms.t.value = readBuffer.texture; this.comp.material.uniforms.r.value = this.b.texture;
      const s = this.u.strength.value; this.u.strength.value = 0;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.comp.render(renderer); this.u.strength.value = s; return;
    }
    this.mask.material.uniforms.t.value = readBuffer.texture; renderer.setRenderTarget(this.a); this.mask.render(renderer);
    this.blur.material.uniforms.t.value = this.a.texture; renderer.setRenderTarget(this.b); this.blur.render(renderer);
    this.blur.material.uniforms.t.value = this.b.texture; renderer.setRenderTarget(this.a); this.blur.render(renderer);
    this.comp.material.uniforms.t.value = readBuffer.texture; this.comp.material.uniforms.r.value = this.a.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.comp.render(renderer);
  }
}
// GTAO's normal/depth pre-pass and Bokeh's depth pass would treat transparent billboards (dust, smoke, mist, shafts) as
// solid geometry: hide anything flagged userData.noDepth during those passes.
const _vis = new Map();
function hideNoDepth() { _vis.clear(); scene.traverse((o) => { if (o.userData.noDepth || o.isPoints || o.isLine) { _vis.set(o, o.visible); o.visible = false; } }); }
function restoreNoDepth() { for (const [o, v] of _vis) o.visible = v; _vis.clear(); }
gtao.overrideVisibility = hideNoDepth; gtao.restoreVisibility = restoreNoDepth;
export const rays = new RaysPass(); composer.addPass(rays);
export const bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.001, maxblur: 0.009 }); composer.addPass(bokeh);
{ const r0 = bokeh.render.bind(bokeh); bokeh.render = (...args) => { hideNoDepth(); const ov = scene.overrideMaterial;
  // BokehPass renders depth with an override material first, then composites; hiding during the whole call is fine
  // because the colour comes from readBuffer, not a re-render.
  r0(...args); restoreNoDepth(); scene.overrideMaterial = ov; }; }
export const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.35, 0.6, 0.85); composer.addPass(bloom);
composer.addPass(new OutputPass());
export const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(W, H) }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) },
    sat: { value: 1.1 }, con: { value: 1.06 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.35 }, seed: { value: 0 }, grain: { value: 0.045 },
    sunUV: { value: new THREE.Vector2(0.5, 0.2) }, flare: { value: 0 }, flareCol: { value: new THREE.Color('#ffcf8a') }, fade: { value: 0 }, ca: { value: 0.0015 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res, sunUV; uniform vec3 lift, gain, flashCol, flareCol; uniform float sat, con, flash, vig, seed, grain, flare, fade, ca; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+seed)*43758.5453); }
    void main(){
      vec2 q = vUv-0.5; float r2 = dot(q,q);
      vec3 c; c.r = texture2D(tDiffuse, vUv + q*ca*r2*8.0).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - q*ca*r2*8.0).b;
      // lens flare: sun visibility sampled from the image, ghosts along the sun->centre axis
      if (flare > 0.0) {
        float vis = smoothstep(0.75, 0.98, dot(texture2D(tDiffuse, clamp(sunUV,0.001,0.999)).rgb, vec3(.33)));
        vec2 axis = vec2(0.5) - sunUV; vec2 asp = vec2(res.x/res.y, 1.0);
        vec3 fl = vec3(0.);
        for (int i=0;i<5;i++){ float k = float(i); vec2 gp = sunUV + axis * (0.45 + k*0.38); float rad = 0.02 + 0.025*mod(k*1.7,3.0);
          float d = length((vUv-gp)*asp); fl += flareCol * (0.10 + 0.04*k) * smoothstep(rad, rad*0.55, d) * vec3(1.0, 0.85+0.05*k, 0.7+0.08*k); }
        vec2 sq = (vUv - sunUV)*asp; float sd = length(sq);
        fl += flareCol * 0.5 * exp(-sd*9.0) + flareCol * 0.25 * exp(-abs(sq.y)*90.0) * exp(-abs(sq.x)*3.0);
        c += fl * flare * vis;
      }
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, sat);
      c = c * gain + lift * (1.0 - c);
      c = (c - 0.5) * con + 0.5;
      vec2 v = q; v.x *= res.x/res.y; c *= mix(1.0, 1.0 - vig, smoothstep(0.25, 0.95, length(v)*1.3));
      c = mix(c, flashCol, flash);
      c += (h(floor(vUv*res/1.5)) - 0.5) * grain;
      c = mix(c, vec3(0.), fade);
      gl_FragColor = vec4(clamp(c,0.,1.),1.); }`
});
composer.addPass(grade);

// ---------------------------------------------------------------- loading
const loader = new GLTFLoader();
export const load = (u) => new Promise((res, rej) => loader.load(u, (g) => res(g.scene), undefined, rej));
export function prep(root, { cast = true, rim = false, receive = true } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast; o.receiveShadow = receive;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.envMapIntensity = 1;
      if (/Face/.test(m.name)) { m.transparent = true; m.alphaTest = 0.4; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; o.castShadow = false; }
      if (/cloth|blossom|hakama|gravel|forest_floor/.test(m.name)) m.side = THREE.DoubleSide;
      if (/blade_steel|tsuba_metal/.test(m.name)) { m.metalness = 1; m.roughness = 0.16; m.envMapIntensity = 2.5; }
      if (/lacquer|saya|hatl/.test(m.name)) { m.roughness = 0.28; m.envMapIntensity = 1.6; }
      if (/Mountains|Range/.test(m.name)) { o.castShadow = false; o.receiveShadow = false; }
      if (m.name === 'ground_vc') { o.castShadow = false; }
      fx(m, { rim });
    }
  });
  return root;
}

// ---------------------------------------------------------------- looks (lighting + grading presets)
export const LOOKS = {
  dawn:    { top: '#4e6a9c', mid: '#a9aec4', hor: '#f3c9a2', fog: '#c9c4c4', dens: 0.0084, base: 0, fall: 0.09, haze: 0.00080, sun: [-0.6, 0.12, -0.75], sunC: '#ffcf9a', sunI: 2.6, hs: '#b8c4e0', hg: '#5a5040', hI: 0.9, exp: 1.0,
             lift: [0.02, 0.025, 0.05], gain: [1.04, 1.0, 0.96], sat: 1.05, rim: '#ffc890', rimA: 0.35, rays: 0.55, flare: 0.5, cloud: 0.45, env: 0.35 },
  day:     { top: '#4b78c2', mid: '#9fbbe0', hor: '#e8e2d2', fog: '#c8ccd2', dens: 0.0034, base: 0, fall: 0.06, haze: 0.00040, sun: [0.45, 0.6, -0.55], sunC: '#fff0d8', sunI: 3.2, hs: '#cfdcff', hg: '#6a5a40', hI: 0.95, exp: 1.0,
             lift: [0.01, 0.012, 0.03], gain: [1.03, 1.0, 0.97], sat: 1.08, rim: '#fff0d8', rimA: 0.25, rays: 0.25, flare: 0.25, cloud: 0.55, env: 0.4 },
  golden:  { top: '#5a6aa8', mid: '#d6a888', hor: '#ffcf8c', fog: '#e0b088', dens: 0.0050, base: 0, fall: 0.08, haze: 0.00060, sun: [-0.7, 0.16, -0.65], sunC: '#ffc27a', sunI: 3.4, hs: '#d0b8d8', hg: '#5a4028', hI: 0.85, exp: 1.02,
             lift: [0.04, 0.02, 0.05], gain: [1.08, 0.99, 0.9], sat: 1.12, rim: '#ffb060', rimA: 0.55, rays: 0.7, flare: 0.7, cloud: 0.5, env: 0.35 },
  storm:   { top: '#2a3240', mid: '#4a5462', hor: '#7c8794', fog: '#6e7884', dens: 0.0140, base: 0, fall: 0.05, haze: 0.00200, sun: [0.3, 0.45, -0.5], sunC: '#b8c8e0', sunI: 1.0, hs: '#8898b0', hg: '#40464c', hI: 1.1, exp: 1.0,
             lift: [0.02, 0.03, 0.05], gain: [0.94, 1.0, 1.06], sat: 0.8, rim: '#c0d4ff', rimA: 0.4, rays: 0.0, flare: 0.0, cloud: 0.9, env: 0.3 },
  battle:  { top: '#5a5a66', mid: '#9a8a7a', hor: '#d8b088', fog: '#a89480', dens: 0.0112, base: 0, fall: 0.05, haze: 0.00150, sun: [0.55, 0.3, -0.6], sunC: '#ffd0a0', sunI: 2.4, hs: '#b0a8a0', hg: '#5a4a38', hI: 0.9, exp: 1.0,
             lift: [0.035, 0.03, 0.025], gain: [1.06, 0.98, 0.9], sat: 0.85, rim: '#ffcf9a', rimA: 0.45, rays: 0.45, flare: 0.35, cloud: 0.7, env: 0.3 },
  morning: { top: '#5a80b8', mid: '#b4c0d0', hor: '#f0dcc0', fog: '#d8d4cc', dens: 0.0034, base: 0, fall: 0.1, haze: 0.00060, sun: [0.65, 0.35, -0.5], sunC: '#ffe2b8', sunI: 3.0, hs: '#c8d4f0', hg: '#6a5a48', hI: 0.9, exp: 1.0,
             lift: [0.015, 0.02, 0.04], gain: [1.04, 1.0, 0.96], sat: 1.05, rim: '#ffe0b0', rimA: 0.35, rays: 0.4, flare: 0.3, cloud: 0.5, env: 0.4 },
  dusk:    { top: '#3a3a70', mid: '#a06878', hor: '#f0a070', fog: '#b07a70', dens: 0.0056, base: 0, fall: 0.08, haze: 0.00080, sun: [-0.75, 0.08, 0.6], sunC: '#ff9a5a', sunI: 2.6, hs: '#a08ab8', hg: '#4a3428', hI: 0.75, exp: 1.02,
             lift: [0.05, 0.02, 0.06], gain: [1.1, 0.96, 0.88], sat: 1.1, rim: '#ff9a50', rimA: 0.6, rays: 0.5, flare: 0.6, cloud: 0.6, env: 0.3 },
  night:   { top: '#070b18', mid: '#101a30', hor: '#22304a', fog: '#1a2436', dens: 0.0084, base: 0, fall: 0.1, haze: 0.00150, sun: [-0.35, 0.55, -0.6], sunC: '#8fa8e0', sunI: 1.7, hs: '#4a5c88', hg: '#1c2230', hI: 0.95, exp: 1.25,
             lift: [0.0, 0.01, 0.035], gain: [0.9, 1.0, 1.12], sat: 0.85, rim: '#9fc0ff', rimA: 0.7, rays: 0.35, flare: 0.0, cloud: 0.25, env: 0.15, stars: 0.8, moon: true },
  sunrise: { top: '#3e5a98', mid: '#c89a98', hor: '#ffbf7a', fog: '#e8b08a', dens: 0.0062, base: 0, fall: 0.11, haze: 0.00055, sun: [0.0, 0.07, -1.0], sunC: '#ffb868', sunI: 3.2, hs: '#c0b0d8', hg: '#4a3a2a', hI: 0.75, exp: 1.02,
             lift: [0.04, 0.02, 0.05], gain: [1.1, 0.98, 0.88], sat: 1.12, rim: '#ffa850', rimA: 0.7, rays: 0.6, flare: 0.55, cloud: 0.45, env: 0.3 },
};
Object.assign(LOOKS, {
  mountain: { top: '#4f86cf', mid: '#a6c6e6', hor: '#f4e8d2', fog: '#c6d6d4', dens: 0.0060, base: 0, fall: 0.05, haze: 0.0009, sun: [0.55, 0.42, -0.6], sunC: '#fff0d4', sunI: 3.2, hs: '#cfe0ff', hg: '#5a6a3a', hI: 1.0, exp: 1.02,
              lift: [0.01, 0.02, 0.03], gain: [1.04, 1.01, 0.95], sat: 1.14, rim: '#fff0d0', rimA: 0.35, rays: 0.5, flare: 0.4, cloud: 0.55, env: 0.4 },
  heaven:   { top: '#6c96dc', mid: '#d4e2f6', hor: '#fff1d6', fog: '#f6ecd8', dens: 0.0042, base: -4, fall: 0.04, haze: 0.0008, sun: [0.4, 0.38, -0.7], sunC: '#ffe2a6', sunI: 2.8, hs: '#fff4e0', hg: '#d8c8a8', hI: 1.0, exp: 0.92,
              lift: [0.03, 0.025, 0.01], gain: [1.08, 1.02, 0.9], sat: 1.12, rim: '#ffd890', rimA: 0.55, rays: 0.5, flare: 0.4, cloud: 0.6, env: 0.5, raysThr: 0.97, bloomThr: 2.6 },
  under:    { top: '#0c5a7c', mid: '#177488', hor: '#1f7f86', fog: '#16687a', dens: 0.030, base: 30, fall: 0.01, haze: 0.004, sun: [0.15, 1.0, -0.25], sunC: '#bff4ff', sunI: 2.4, hs: '#7fe0e8', hg: '#2a5a50', hI: 1.25, exp: 1.08,
              lift: [0.0, 0.03, 0.05], gain: [0.86, 1.04, 1.06], sat: 1.12, rim: '#9ff0ff', rimA: 0.6, rays: 0.8, flare: 0.0, cloud: 0.0, env: 0.35 },
  cave:     { top: '#1a1a22', mid: '#2a2a30', hor: '#3a3632', fog: '#2c2a2c', dens: 0.010, base: 0, fall: 0.05, haze: 0.002, sun: [0.2, 0.3, 1.0], sunC: '#cfe8ff', sunI: 0.0, hs: '#8a9ab8', hg: '#4a3a2a', hI: 0.9, exp: 1.2,
              lift: [0.02, 0.02, 0.04], gain: [1.06, 0.98, 0.9], sat: 1.05, rim: '#a8d8ff', rimA: 0.7, rays: 0.0, flare: 0.0, cloud: 0.0, env: 0.25 },
  sea:      { top: '#3e74c4', mid: '#94b8e0', hor: '#efe4d2', fog: '#c4d0da', dens: 0.0030, base: 0, fall: 0.04, haze: 0.0006, sun: [0.3, 0.3, -0.9], sunC: '#ffe8c8', sunI: 3.2, hs: '#c8d8f0', hg: '#4a5a6a', hI: 1.0, exp: 1.02,
              lift: [0.01, 0.015, 0.03], gain: [1.04, 1.0, 0.96], sat: 1.1, rim: '#ffe8c8', rimA: 0.35, rays: 0.5, flare: 0.55, cloud: 0.6, env: 0.4 },
  sky:      { top: '#4a6fc8', mid: '#e0b48a', hor: '#ffd49a', fog: '#f0c89a', dens: 0.0035, base: -6, fall: 0.03, haze: 0.0008, sun: [-0.5, 0.2, -0.8], sunC: '#ffc070', sunI: 2.8, hs: '#ffe0c0', hg: '#c09070', hI: 0.9, exp: 0.92,
              lift: [0.04, 0.02, 0.02], gain: [1.1, 1.0, 0.86], sat: 1.15, rim: '#ffb860', rimA: 0.7, rays: 0.4, flare: 0.35, cloud: 0.6, env: 0.45, raysThr: 0.97, bloomThr: 2.6 },
});
// sky-only environment map (for water / lacquer reflections), rebuilt when the look changes
const skyScene = new THREE.Scene(); let skyEnvRT = null;
export function skyEnv() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat); skyScene.clear(); skyScene.add(m);
  if (skyEnvRT) skyEnvRT.dispose(); skyEnvRT = pmrem.fromScene(skyScene, 0.0); return skyEnvRT.texture;
}
export let LOOK = LOOKS.day;
export function applyLook(L, center, extent = 20, over = {}) {
  L = Object.assign({}, L, over); LOOK = L;
  const u = skyMat.uniforms; u.top.value.set(L.top); u.mid.value.set(L.mid); u.hor.value.set(L.hor); u.sunAmt.value = L.sunAmt ?? 1;
  u.cloudAmt.value = L.cloud ?? 0.5; u.stars.value = L.stars || 0; u.sunSize.value = L.moon ? 1.6 : 1; u.cloudCol.value.set(L.cloudC || L.mid).lerp(new THREE.Color(L.hor), 0.3);
  const sd = V(...L.sun).normalize(); u.sunDir.value.copy(sd); u.sunCol.value.set(L.moon ? '#dfe8ff' : L.sunC);
  scene.fog.color.set(L.fog); scene.fog.density = L.dens; U.fogBase.value = L.base; U.fogFalloff.value = L.fall; U.fogHaze.value = L.haze;
  U.fogSunDir.value.copy(sd); U.fogSunCol.value.set(L.sunC); U.fogSunAmt.value = L.moon ? 0.25 : 0.65;
  sun.color.set(L.sunC); sun.intensity = L.sunI; hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hI;
  renderer.toneMappingExposure = L.exp; scene.environmentIntensity = L.env ?? 0.35;
  const g = grade.uniforms; g.lift.value.setRGB(...L.lift); g.gain.value.setRGB(...L.gain); g.sat.value = L.sat; g.flareCol.value.set(L.sunC);
  U.rimCol.value.set(L.rim); U.rimAmt.value = L.rimA;
  rays.u.col.value.set(L.sunC); rays.u.thr.value = L.raysThr ?? 0.75; bloom.threshold = L.bloomThr ?? 0.92;
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(sd, 150);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -extent; sc.right = sc.top = extent; sc.near = 1; sc.far = 320; sc.updateProjectionMatrix();
  rimLight.intensity = 0; fireLight.intensity = 0; lampLights.forEach((l) => (l.intensity = 0));
  return L;
}

// per-frame screen-space parameters that depend on the camera (rays, flare, rim direction)
const _v = new THREE.Vector3();
export function updateCameraFX(raysK = 1, flareK = 1) {
  const sd = skyMat.uniforms.sunDir.value;
  _v.copy(camera.position).addScaledVector(sd, 1000).project(camera);
  const uv = new THREE.Vector2(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5);
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  const facing = smooth(-0.1, 0.5, fwd.dot(sd));
  const inFrame = smooth(1.6, 1.0, Math.max(Math.abs(_v.x), Math.abs(_v.y)));
  rays.u.sunUV.value.copy(uv); rays.u.vis.value = facing; rays.u.strength.value = (LOOK.rays || 0) * raysK;
  grade.uniforms.sunUV.value.copy(uv); grade.uniforms.flare.value = (LOOK.flare || 0) * flareK * facing * inFrame;
  // rim light comes from behind the subject (towards the sun when it is in front of the camera)
  const rimW = sd.clone().transformDirection(camera.matrixWorldInverse);
  U.rimDirV.value.copy(rimW.z > 0 ? rimW.setZ(-Math.abs(rimW.z)).normalize() : rimW.normalize());
}
