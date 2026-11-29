// MONKEY KING — Part 1: Born from Stone.  Frame renderer: renderFrame(t) is a pure function of time.
import * as THREE from 'three';
import { V, lerp, smooth, clamp01, hash, scene, camera, composer, bokeh, grade, load, prep, updateCameraFX, U, fx } from './film_part1_lib/engine.js';
import { makeRig, samplePend, simulatePend } from './film_part1_lib/rig.js';
import { makeCrowd } from './film_part1_lib/fxsys.js';
import { makeWater, makeFall, makeBeams, makeGlows } from './film_part1_lib/fx_monkey.js';
import { SHOTS, X } from './film_part1_shots.js';

const Q = new URLSearchParams(location.search);
const A = '/assets/monkey1/';

async function setup() {
  const TL = await (await fetch(Q.get('tl') || '/parts/part-1/timeline.json')).json(); window.TL = TL;
  X.sets = {};
  for (const k of ['mountain', 'sea', 'palace', 'heaven']) { const g = prep(await load(A + 'set_' + k + '.glb')); g.name = k; g.visible = false; scene.add(g); X.sets[k] = g; }
  X.rigs = {};
  for (const k of ['wukong', 'master', 'dragonking', 'official']) { const g = prep(await load(A + k + '.glb'), { rim: true }); scene.add(g); X.rigs[k] = makeRig(g); }
  for (const r of Object.values(X.rigs)) r.root.rotation.order = 'YXZ';
  const one = async (f, opt = { rim: true }) => { const g = prep(await load(A + f + '.glb'), opt); g.visible = false; scene.add(g); return g; };
  X.props = {
    staff: await one('staff'), pillar: await one('staff'), egg: await one('egg'), cloud: await one('cloud'), cloud2: await one('cloud'),
    peach: await one('peach'), peach2: await one('peach'), bird: await one('bird'), fish: await one('fish'), tree: await one('tree'), hand: await one('hand'), raft: await one('raft'),
  };
  // the pillar glows faintly; the hand glows
  X.props.pillar.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color('#ffb040'); o.material.emissiveIntensity = 0; X.pillarMats = (X.pillarMats || []).concat(o.material); } });
  X.props.hand.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.material.emissiveIntensity = 0.3; } });
  X.props.egg.traverse((o) => { if (o.isMesh && /Crack/.test(o.name)) { o.material.emissiveIntensity = 3; X.crackMat = o.material; } });
  X.crowds = {};
  for (const [k, f, n] of [['mkAc', 'statue_monkey_a_cheer', 8], ['mkBc', 'statue_monkey_b_cheer', 8], ['mkCc', 'statue_monkey_c_cheer', 8],
                           ['mkAr', 'statue_monkey_a_crouch', 8], ['mkBr', 'statue_monkey_b_crouch', 8], ['mkCr', 'statue_monkey_c_crouch', 8],
                           ['sd0g', 'statue_soldier0_guard', 40], ['sd1g', 'statue_soldier1_guard', 40], ['sd0c', 'statue_soldier0_charge', 30], ['sd1c', 'statue_soldier1_charge', 30],
                           ['emperor', 'statue_emperor', 1], ['courtA', 'statue_court_a', 5], ['courtB', 'statue_court_b', 5],
                           ['horseW', 'statue_horse_w', 3], ['horseB', 'statue_horse_b', 3], ['clone', 'statue_clone', 10]]) {
    X.crowds[k] = makeCrowd(prep(await load(A + f + '.glb'), { rim: true }), n);
  }
  X.sea = makeWater(900, 240, '#1c5466', 1.0);
  X.pool = makeWater(60, 90, '#2a6a6a', 0.25);
  X.fall = makeFall(6.5, 23);
  X.beams = makeBeams(8);
  X.glows = makeGlows(8);
  // simple cloud trail / speed puff texture planes reuse fxsys puffs
  X.sets.mountain.children.forEach((c) => { if (/^K\d+/.test(c.name) && Math.hypot(c.position.x - 80, c.position.z) < 18) c.visible = false; });
  const rc = new THREE.Raycaster(); rc.set(V(0, 50, 0), V(0, -1, 0)); const er = X.sets.mountain.getObjectByName('EggRock');
  X.sets.mountain.visible = true; X.sets.mountain.updateMatrixWorld(true); const hit = rc.intersectObject(er, true)[0]; X.eggTop = hit ? hit.point.y : 0.8; X.sets.mountain.visible = false;
  await document.fonts.ready;
  window.ready = true;
}

// ---------------------------------------------------------------- overlays
const $ = (id) => document.getElementById(id);
const el = { cap: $('cap'), title: $('title'), novel: $('novel'), chip: $('chip'), counter: $('counter'), name: $('name'), end: $('endtxt'), black: $('black'), p2: $('part2') };
const popScale = (a) => (a < 1 ? lerp(0.7, 1.08, a) : lerp(1.08, 1.0, Math.min(1, (a - 1) / 0.6)));
const showEl = (e, on) => { e.style.display = on ? 'block' : 'none'; };
function overlays(t) {
  const TL = window.TL, card = (k) => TL.cards.filter((c) => c.kind === k).find((c) => t >= c.t0 && t < c.t1);
  const endC = card('end'), w = TL.captions.find((c) => t >= c.t0 && t < c.t1), nm = card('name');
  if (w && !endC) { showEl(el.cap, 1); el.cap.textContent = w.text; el.cap.className = 'o' + (w.hl ? ' hl' : '');
    el.cap.style.top = nm ? '64%' : '56%';
    el.cap.style.transform = `scale(${popScale((t - w.t0) / 0.12) * (w.hl ? 1.06 : 1)}) rotate(${w.tilt}deg)`; } else showEl(el.cap, 0);
  const ti = card('title');
  if (ti) { const a = t - ti.t0 - 0.55; const s = a < 0 ? 3 : a < 0.2 ? lerp(2.6, 0.92, a / 0.2) : lerp(0.92, 1.0, Math.min(1, (a - 0.2) / 0.2));
    const sh = a < 0 ? 0 : Math.max(0, 1 - a / 0.6) * 16, out = smooth(ti.t1 - 0.3, ti.t1, t);
    showEl(el.title, a >= 0); el.title.style.opacity = 1 - out; el.title.style.transform = `translate(${Math.sin(a * 70) * sh}px, ${Math.cos(a * 53) * sh - out * 60}px) scale(${s})`; } else showEl(el.title, 0);
  const nv = card('novel');
  if (nv) { const a = smooth(nv.t0, nv.t0 + 0.3, t) * (1 - smooth(nv.t1 - 0.25, nv.t1, t)); showEl(el.novel, 1); el.novel.style.opacity = a; el.novel.style.transform = `translateY(${(1 - a) * -30}px)`;
    el.novel.style.top = card('title') ? '4.2%' : '15.5%'; } else showEl(el.novel, 0);
  const ch = card('chip');
  if (ch) { const a = smooth(ch.t0, ch.t0 + 0.25, t) * (1 - smooth(ch.t1 - 0.2, ch.t1, t)); showEl(el.chip, 1); el.chip.firstChild.textContent = ch.text; el.chip.style.opacity = a; el.chip.style.transform = `translateY(${(1 - a) * -40}px)`; } else showEl(el.chip, 0);
  const co = card('counter');
  if (co) { const k = clamp01((t - co.t0) / (co.t1 - co.t0 - 0.3)); const n = Math.round(lerp(co.from, co.to, k * k * 0.4 + k * 0.6)); const a = smooth(co.t0, co.t0 + 0.2, t) * (1 - smooth(co.t1 - 0.2, co.t1, t));
    showEl(el.counter, 1); el.counter.style.opacity = a; el.counter.lastChild.textContent = n;
    const tick = (k * (co.to - co.from)) % 1; el.counter.lastChild.style.transform = `scale(${1 + 0.18 * Math.max(0, 1 - tick * 5)})`; el.counter.lastChild.style.display = 'block'; el.counter.lastChild.style.transformOrigin = '100% 50%'; } else showEl(el.counter, 0);
  if (nm) { const a = t - nm.t0; showEl(el.name, 1); el.name.style.opacity = smooth(0, 0.35, a) * (1 - smooth(nm.t1 - 0.3, nm.t1, t)); el.name.style.transform = `scale(${a < 0.18 ? lerp(1.6, 0.96, a / 0.18) : lerp(0.96, 1, Math.min(1, (a - 0.18) / 0.3))})`; } else showEl(el.name, 0);
  if (endC) { const a = smooth(endC.t0, endC.t0 + 0.6, t); showEl(el.end, 1); el.end.textContent = endC.text; el.end.style.opacity = a; el.end.style.transform = `translateY(${(1 - a) * 30}px)`; } else showEl(el.end, 0);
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
  if (currentShot !== sh.name) { S.stage(sh); currentShot = sh.name; }
  window.__shotT0 = sh.t0; U.time.value = t;
  grade.uniforms.flash.value = 0; grade.uniforms.flashCol.value.set('#ffffff');
  const rigs = (S.rigs || []).map((k) => X.rigs[k]);
  if (rigs.length) {
    const hist = rigs.map(() => []);
    for (let k = LOOKBACK; k >= 1; k--) {
      const ts = t - k * DT, us = Math.max(0, ts - sh.t0); S.update(us, sh.t0 + us, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); });
    }
    S.update(u, t, D, sh); rigs.forEach((r, i) => { r.root.updateMatrixWorld(true); hist[i].push(samplePend(r)); simulatePend(r, hist[i], DT, (S.wind || V(0, 0, 0)).clone().multiplyScalar(1 + 0.5 * Math.sin(t * 1.7 + i))); });
  } else S.update(u, t, D, sh);
  const c = S.cam(u, D, sh);
  const punch = 1 + 0.06 * (1 - smooth(0, 0.3, u));
  camera.fov = c.fov * (sh.name === 'title' || sh.name === 'black' ? 1 : punch); camera.position.copy(c.pos);
  if (c.shake) camera.position.add(V(Math.sin(t * 37) * c.shake * 20, Math.sin(t * 53) * c.shake * 14, 0));
  camera.up.set(0, 1, 0); if (c.roll) camera.up.set(Math.sin(c.roll), Math.cos(c.roll), 0).normalize();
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
