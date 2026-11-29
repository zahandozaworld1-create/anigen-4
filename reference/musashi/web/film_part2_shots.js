// MUSASHI Part 2 — shot staging, animation and cameras.  Each shot: stage() once, update(u, t, D) per (sub)step, cam(u, D).
// u = seconds since the shot started, t = absolute time, D = shot length.  Everything is a pure function of time.
export default function (X) {
  const { THREE, SHOTS, G, C, P, LOOKS, applyLook, setRim, show, place, ik, grip2, orientProp, toW, dirW, setRot, gait, breathe, seiza, stance, look,
    setFootprints, sprayAt, dustAt, shaft, flicker, beachLife, crowdAt, sandH, smooth, ease, lerp, V, lerpV, hash, clamp01,
    candleL, glowL, fill, sun, bloom, skyMat, hemi } = X;
  const M = C.musashi, K = C.kojiro, O = C.old, B = C.boatman;
  const nd = (v) => v.clone().normalize();
  const slerpDir = (a, b, k) => nd(a.clone().multiplyScalar(1 - k).add(b.clone().multiplyScalar(k)));
  const gy = (x, z) => sandH(x, z);
  const sunTo = (dir) => { skyMat.uniforms.sunDir.value.copy(nd(dir)); X.sea.material.uniforms.sunDir.value.copy(nd(dir)); };
  const setSunLight = (center, dir, ext = 14) => { const d = nd(dir); sun.target.position.copy(center); sun.position.copy(center).addScaledVector(d, 150);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); };
  const bandVisible = (r, on) => { ['Band', 'BandTail0', 'BandTail1'].forEach((n) => { const o = r.root.getObjectByName(n); if (o) o.visible = on; }); };
  // Kojiro's long sword sheathed on his back
  const sayaOnBack = (k, withSword = true) => {
    const mouth = toW(k, -0.16, 1.62, -0.2), d = dirW(k, 0.42, -0.88, -0.12);
    orientProp(P.saya, mouth, d, dirW(k, 0, 0, -1));
    if (withSword) orientProp(P.nodachi, mouth.clone().addScaledVector(d, -0.01), d, dirW(k, 0, 0, -1));
  };
  // flying headband ribbon (cut in the duel) — a simple strip
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.42), new THREE.MeshStandardMaterial({ color: '#d9d2c0', roughness: 0.85, side: THREE.DoubleSide }));
  ribbon.castShadow = true; X.scene.add(ribbon); ribbon.visible = false;
  // paper covers that reveal ink as the brush moves (paper-coloured plane shrinking away from the brush)
  const coverMat = new THREE.MeshStandardMaterial({ color: '#ece2c8', roughness: 0.9 });
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), coverMat); cover.rotation.x = -Math.PI / 2; X.scene.add(cover); cover.visible = false;
  const scrollGlow = []; G.set_cave.traverse((o) => { if (o.isMesh && /ScrollPaper/.test(o.name)) { o.material = o.material.clone(); scrollGlow.push(o); } });
  const roomPaint = G.set_room.getObjectByName('Painting'), roomCalli = G.set_room.getObjectByName('CalliSheet');
  const deskRoom = G.set_room.getObjectByName('Desk'), deskCave = G.set_cave.getObjectByName('CaveDesk');
  // hold a brush in the right hand, tip at world point p
  const brushAt = (r, p, tilt = 0.25) => { const tip = p.clone(); orientProp(P.brush, tip, V(0, 1, 0).add(dirW(r, 0.1, 0, -tilt)).normalize(), dirW(r, 0, 0, 1));
    P.brush.rotation.x += 0; P.brush.position.copy(tip); ik(r, 'R', tip.clone().add(V(0, 0.12, 0)).add(dirW(r, 0.02, 0, -0.05)), dirW(r, -1, -0.6, -0.3)); };
  // orient brush: brush local +Y is the stem (tip at origin)
  const brushPose = (r, tip) => { P.brush.visible = true; P.brush.position.copy(tip); P.brush.quaternion.setFromUnitVectors(V(0, 1, 0), nd(V(0, 1, 0).add(dirW(r, 0.12, 0, -0.35))));
    P.brush.updateMatrixWorld(true); ik(r, 'R', tip.clone().addScaledVector(nd(V(0, 1, 0).add(dirW(r, 0.12, 0, -0.35))), 0.13), dirW(r, -1, -0.5, -0.5)); };

  // ============================================================== 1. waves + title
  SHOTS.waves = {
    stage() { show(G.beach); applyLook(LOOKS.sunrise, V(0, 0, -6), 20); X.sea.material.uniforms.glint.value = 1.3; },
    update(u, t) { beachLife(t);
      const e = []; for (let k = 0; k < 3; k++) e.push({ p: V(-1.5 + k * 1.6, 0.05, -0.2 - k * 0.4), t0: 0.05 + k * 0.32, n: 160, spd: 1.6, up: 3.2, life: 1.3, spread: 1, dz: 1.2 });
      e.push({ p: V(0.5, 0.0, -1.2), t0: 1.7, n: 220, spd: 2.0, up: 3.8, life: 1.4, spread: 1, dz: 1.0 });
      sprayAt(u, e); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(1.2, 0.42, 3.2), V(0.4, 0.62, 1.6), k), look: lerpV(V(-3, 1.4, -40), V(-4, 2.6, -40), k), fov: 42, focus: 6, ap: 0.0006, shake: 0.006 * (1 - k) }; },
  };
  // ============================================================== 2. aerial: the tiny island
  SHOTS.island = {
    stage() { show(G.beach, K); applyLook(LOOKS.golden, V(0, 0, 8), 34); place(K, 1.8, gy(1.8, 5.2), 5.2, Math.PI); sayaOnBack(K); },
    update(u, t) { beachLife(t + 20); crowdAt(t, 0.3); C.crowd.forEach((r) => (r.root.visible = true)); breathe(K, t); place(K, 1.8, gy(1.8, 5.2), 5.2, Math.PI); breathe(K, t); sayaOnBack(K); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(-34, 26, -40), V(-22, 15, -27), k), look: lerpV(V(2, 1, 10), V(1, 1.5, 8), k), fov: 40, focus: 34, ap: 0.0001 }; },
  };
  // ============================================================== 3. Kojiro waits, wind in his hair and coat
  SHOTS.kojiro = {
    stage() { show(G.beach, K); applyLook(LOOKS.golden, V(1.8, 0, 5.2), 10); setRim(V(-0.3, 0.4, 1), '#ffe0b0', 2.2, V(1.8, 1.5, 5.2)); },
    update(u, t) { beachLife(t); crowdAt(t, 0.45); C.crowd.forEach((r) => (r.root.visible = true));
      place(K, 1.8, gy(1.8, 5.2), 5.2, Math.PI - 0.15); stance(K, 0.25, 0.12); breathe(K, t);
      look(K, -0.05, 0.1 * Math.sin(t * 0.7)); K.chest.rotation.y = 0.08;
      sayaOnBack(K);
      // arms folded, impatient fingers tapping
      const tap = Math.max(0, Math.sin(t * 7)) * 0.02;
      ik(K, 'R', toW(K, 0.13, 1.18 + tap, 0.2), dirW(K, -1, -0.5, 0.15)); ik(K, 'L', toW(K, -0.13, 1.14, 0.17), dirW(K, 1, -0.5, 0.15)); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(0.9, 0.55, 1.9), V(1.15, 0.8, 2.75), k), look: lerpV(V(1.7, 1.45, 5.0), V(1.75, 1.55, 5.0), k), fov: 36, focus: lerp(3.5, 2.5, k), ap: 0.0016 }; },
  };
  // ============================================================== 4. the blade "longer than anyone's" — camera travels along it
  SHOTS.blade = {
    stage() { show(G.beach, K); applyLook(LOOKS.golden, V(1.8, 0, 5.2), 8); setRim(V(-0.2, 0.3, 1), '#ffe6c0', 2.4, V(1.8, 1.5, 5.2)); },
    update(u, t, D) { beachLife(t); crowdAt(t, 0.5);
      place(K, 1.8, gy(1.8, 5.2), 5.2, Math.PI - 0.6); stance(K, 0.6, 0.2); breathe(K, t);
      const mouth = toW(K, -0.16, 1.62, -0.2), d = dirW(K, 0.42, -0.88, -0.12);
      orientProp(P.saya, mouth, d, dirW(K, 0, 0, -1));
      // draw: from the back, over the shoulder, to a level guard pointing out to his left side
      const k = ease(0.0, 0.9, u);
      const g0 = mouth.clone().addScaledVector(d, -0.22), g1 = toW(K, 0.1, 1.38, 0.42);
      const grip = lerpV(g0, g1, k).add(V(0, Math.sin(k * Math.PI) * 0.25, 0));
      const dir = slerpDir(d.clone().negate(), nd(V(0.95, gy(0.95, 4.0) + 1.45, 4.05).sub(g1)), k);
      grip2(K, P.nodachi, grip, dir, V(0, 1, 0), dirW(K, -1, -0.6, 0.2), dirW(K, 1, -1, 0), 0.9 + 0.1 * k);
      look(K, -0.08, 0.35 * k); },
    cam(u, D) { const k = ease(0.8, D, u);
      // from his face, pan along the blade to the tip (camera in front of the blade plane)
      const g = V(1.8, 0, 5.2).add(V(0, gy(1.8, 5.2), 0)); const face = g.clone().add(V(0.05, 1.62, -0.05));
      const tip = V(0.95, gy(0.95, 4.0) + 1.45, 4.05);
      const at = lerpV(face, tip, k); const pos = at.clone().add(V(-0.25, 0.05, -1.75)).add(V(0.15 * k, 0, 0.25 * k));
      return { pos, look: at, fov: 36, focus: pos.distanceTo(at), ap: 0.0016, flare: 0.8 }; },
  };
  // ============================================================== 5. he waits, and waits — time-lapse pacing, sun climbs, crowd restless
  SHOTS.waiting = {
    stage() { show(G.beach, K); applyLook(LOOKS.golden, V(2, 0, 7), 16); },
    update(u, t, D) { const k = u / D; beachLife(t * 3);
      const sd = slerpDir(V(0.3, 0.28, -0.9), V(-0.25, 0.85, -0.45), k); sunTo(sd); setSunLight(V(2, 0, 7), sd, 16);
      skyMat.uniforms.time.value = t * 60;
      crowdAt(t * 2.5, 1.0); C.crowd.forEach((r) => (r.root.visible = true));
      // pacing back and forth along x (fast)
      const per = 1.6, ph = (u % per) / per, leg = Math.floor(u / per) % 2;
      const x = leg === 0 ? lerp(0.3, 3.6, ph) : lerp(3.6, 0.3, ph);
      const turning = smooth(0.85, 1.0, ph);
      const ry = (leg === 0 ? Math.PI / 2 : -Math.PI / 2) + turning * Math.PI * (leg === 0 ? 1 : -1);
      place(K, x, gy(x, 6.2), 6.2, ry); gait(K, u * 2.4, 0.5);
      sayaOnBack(K); setRot(K.shL, -0.2, 0, 0.3); setRot(K.elL, -1.5, 0, 0); setRot(K.shR, -0.1, 0, -0.3); setRot(K.elR, -1.5, 0, 0);
      look(K, 0.05, Math.sin(u * 3) * 0.3); },
    cam(u, D) { const per = 1.6, ph = (u % per) / per, leg = Math.floor(u / per) % 2; const x = leg === 0 ? lerp(0.3, 3.6, ph) : lerp(3.6, 0.3, ph);
      const lx = 1.95 + (x - 1.95) * 0.55; return { pos: V(1.9, 1.15, -0.9), look: V(lx, 1.3, 8), fov: 40, focus: 7.1, ap: 0.0009 }; },
  };
  // ============================================================== 6. Musashi in the boat, approaching
  const BOAT0 = V(-5, 0, -26);
  const boatPose = (t, pos, yaw) => { P.boat.visible = true; P.boat.position.copy(pos).add(V(0, -0.24 + Math.sin(t * 1.6) * 0.035, 0));
    P.boat.rotation.set(Math.sin(t * 1.3) * 0.03, yaw, Math.sin(t * 1.1 + 1) * 0.04); P.boat.updateMatrixWorld(true);
    const ro = P.boat.getObjectByName('Ro'); ro.rotation.set(0, Math.sin(t * 1.4) * 0.35, Math.sin(t * 1.4 + 1.2) * 0.1); };
  const boatman = (t) => { const p = P.boat.localToWorld(V(0.05, 0.2, -1.32)); place(B, p.x, p.y, p.z, P.boat.rotation.y + Math.PI + 0.3);
    stance(B, 0.5, 0.15); const s = Math.sin(t * 1.4); B.hips.rotation.y = s * 0.15; B.chest.rotation.x = 0.2 + s * 0.08;
    const ro = P.boat.getObjectByName('Ro'); ro.updateMatrixWorld(true); const h = ro.localToWorld(V(0, 0.55, 0.0));
    ik(B, 'R', h.clone().add(V(0, 0.03, 0)), dirW(B, -1, -1, 0)); ik(B, 'L', ro.localToWorld(V(0, 0.95, 0.15)), dirW(B, 1, -1, 0)); };
  const musashiCarving = (t, r, inBoat = true) => {
    if (inBoat) { const p = P.boat.localToWorld(V(0, 0.0, 0.1)); place(r, p.x, p.y + 0.02, p.z, P.boat.rotation.y); }
    seiza(r); r.chest.rotation.x = 0.28; r.spine.rotation.x = 0.12; look(r, 0.5, 0.0);
    const s = (t * 1.25) % 1, stroke = smooth(0.15, 0.6, s) * (1 - smooth(0.75, 1.0, s));
    const along = dirW(r, 0.25, 0.08, 1), base = toW(r, -0.05, 0.62, 0.38);
    orientProp(P.oar_sword, base, along, V(0, 1, 0));
    ik(r, 'L', base.clone().addScaledVector(along, 0.05).add(V(0, 0.04, 0)), dirW(r, 1, -1, -0.3));
    const kp = base.clone().addScaledVector(along, lerp(0.3, 0.65, stroke)).add(V(0, 0.05, 0));
    orientProp(P.knife, kp, slerpDir(along, V(0, -1, 0), 0.3), dirW(r, -1, 0, 0));
    ik(r, 'R', kp.clone().add(V(0, 0.03, 0)).addScaledVector(along, -0.05), dirW(r, -1, -1, 0));
    return { kp, stroke, s };
  };
  SHOTS.boat = {
    stage() { show(G.beach, M, B); applyLook(LOOKS.golden, BOAT0, 10); setRim(V(0.3, 0.3, -1), '#ffd8a0', 1.6, BOAT0.clone().add(V(0, 1, 0))); },
    update(u, t) { beachLife(t); const pos = BOAT0.clone().add(V(0, 0, u * 0.9)); boatPose(t, pos, 0.25); boatman(t); musashiCarving(t, M);
      sprayAt(t, [{ p: P.boat.localToWorld(V(0, 0.15, 1.8)), t0: Math.floor(t * 2) / 2, n: 60, spd: 0.6, up: 0.6, life: 0.6, spread: 1 }]); },
    cam(u, D) { const k = ease(0, D, u), b = BOAT0.clone().add(V(0, 0, u * 0.9));
      return { pos: b.clone().add(lerpV(V(4.6, 0.8, 3.4), V(3.6, 1.0, 2.2), k)), look: b.clone().add(V(0, 0.9, 0.2)), fov: 38, focus: lerp(5.8, 4.3, k), ap: 0.0012 }; },
  };
  // ============================================================== 7. close: carving the oar into a sword; he looks up
  SHOTS.carve = {
    stage() { show(G.beach, M, B); applyLook(LOOKS.golden, BOAT0, 6); setRim(V(0.2, 0.4, -1), '#ffd8a0', 2.4, BOAT0.clone().add(V(0, 1, 0))); },
    update(u, t, D) { beachLife(t); const pos = BOAT0.clone().add(V(0, 0, 1.9 + u * 0.9)); boatPose(t, pos, 0.25); boatman(t);
      const lift = ease(D - 1.0, D - 0.3, u);
      const r = musashiCarving(t, M);
      if (lift > 0) {  // raises the finished wooden sword, eyes up
        const g = lerpV(toW(M, -0.05, 0.62, 0.38), toW(M, -0.12, 1.12, 0.4), lift), d = slerpDir(dirW(M, 0.25, 0.08, 1), dirW(M, 0.1, 0.95, 0.25), lift);
        orientProp(P.oar_sword, g, d, dirW(M, 0, 0, 1)); ik(M, 'R', g.clone().add(V(0, 0.03, 0)), dirW(M, -1, -1, 0)); ik(M, 'L', g.clone().addScaledVector(d, -0.14).add(V(0, 0.03, 0)), dirW(M, 1, -1, 0));
        P.knife.visible = lift < 0.3; M.neck.rotation.x = lerp(0.2, -0.1, lift); M.head.rotation.x = lerp(0.3, -0.05, lift); M.chest.rotation.x = lerp(0.28, 0.05, lift);
      }
      sprayAt(t, [{ p: r.kp, t0: Math.floor(t * 1.25) / 1.25 + 0.2, n: 18, spd: 0.5, up: 0.7, life: 0.5, spread: 1 }]); },
    cam(u, D) { const b = BOAT0.clone().add(V(0, 0, 1.9 + u * 0.9)); const k = ease(0, D, u);
      return { pos: b.clone().add(lerpV(V(0.75, 1.0, 1.45), V(0.55, 1.05, 1.15), k)), look: b.clone().add(lerpV(V(0.0, 0.62, 0.05), V(0.0, 0.92, 0.0), ease(D - 1.2, D - 0.3, u))), fov: 36, focus: lerp(1.6, 1.25, k), ap: 0.0026 }; },
  };
  // ============================================================== 8. arrival: he steps into the shallows
  const LAND = V(-1.6, 0, -3.4);
  SHOTS.arrival = {
    stage() { show(G.beach, M, B); applyLook(LOOKS.golden, V(-1, 0, -2), 10); setRim(V(0.2, 0.35, -1), '#ffd8a0', 2.2, V(-1.4, 1.2, -2.4)); bandVisible(M, true); },
    update(u, t, D) { beachLife(t); boatPose(t, LAND.clone().add(V(-0.4, 0.0, -1.0)), 0.35); boatman(t);
      // jump from the gunwale (0..0.45), land in shin-deep water, then stride forward
      const j = ease(0.0, 0.45, u);
      const from = P.boat.localToWorld(V(0.62, 0.42, 0.4)), to = V(-1.2, 0, -2.3); to.y = Math.max(gy(to.x, to.z), -0.25);
      const p = lerpV(from, to, j); p.y += Math.sin(j * Math.PI) * 0.35;
      const walkK = smooth(0.5, 0.7, u), z = to.z + Math.max(0, u - 0.55) * 1.3; const pw = V(to.x + Math.max(0, u - 0.55) * 0.35, 0, z); pw.y = Math.max(gy(pw.x, pw.z), -0.28);
      const base = u < 0.5 ? p : pw;
      place(M, base.x, base.y, base.z, 0.25);
      if (u < 0.5) { const crouch = 1 - Math.abs(j - 0.5) * 2; stance(M, 0.6 + 0.5 * smooth(0.38, 0.5, u), 0.15); M.hips.position.y -= 0.12 * smooth(0.4, 0.5, u); setRot(M.knL, 0.6 + 0.5 * crouch, 0, 0); }
      else { gait(M, (u - 0.5) * 1.2, 0.45); M.hips.position.y -= 0.05 * (1 - walkK); }
      M.root.updateMatrixWorld(true);
      // oar sword held low in the right hand, trailing
      const g = toW(M, -0.32, 0.86, 0.12), d = dirW(M, -0.15, -0.55, -0.82); orientProp(P.oar_sword, g, d, dirW(M, -1, 0, 0)); ik(M, 'R', g.clone().add(V(0, 0.04, 0)), dirW(M, -1, -0.2, -0.5));
      look(M, -0.05, 0.05);
      sprayAt(u, [{ p: to.clone().setY(0.0), t0: 0.45, n: 300, spd: 1.8, up: 2.6, life: 1.2, spread: 1 }, { p: V(pw.x, 0, pw.z + 0.2), t0: 0.95, n: 120, spd: 0.9, up: 1.6, life: 0.8, spread: 1, dz: 0.6 }]); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(-0.1, 0.35, 0.9), V(-0.35, 0.45, 0.75), k), look: lerpV(V(-1.25, 0.75, -2.4), V(-1.0, 1.15, -1.7), k), fov: 40, focus: lerp(3.3, 2.6, k), ap: 0.0016, shake: 0.004 * smooth(0.45, 0.5, u) * (1 - smooth(0.5, 0.9, u)) }; },
  };
  // ============================================================== 9. Kojiro throws away his sheath in anger
  const sayaFlight = (u) => { const t0 = 0.36, T = 0.55, k = clamp01((u - t0) / T); const from = toW(K, 0.45, 1.45, 0.25), to = V(-1.6, -0.1, 0.4);
    const p = lerpV(from, to, k); p.y += Math.sin(k * Math.PI) * 1.1; return { p, k }; };
  SHOTS.sheath = {
    stage() { show(G.beach, K); applyLook(LOOKS.golden, V(1.2, 0, 4.5), 8); setRim(V(0, 0.3, 1), '#ffe0b0', 2.6, V(1.2, 1.5, 5)); },
    update(u, t, D) { beachLife(t); crowdAt(t, 1.0);
      place(K, 1.2, gy(1.2, 5.0), 5.0, Math.PI - 0.3); stance(K, 0.7, 0.2); breathe(K, t, 2);
      // nodachi in the right hand at his side, left hand hurls the scabbard
      const g = toW(K, -0.3, 0.95, 0.22), d = dirW(K, -0.2, -0.35, 0.92); orientProp(P.nodachi, g, d, dirW(K, 0, 1, 0)); ik(K, 'R', g.clone().add(V(0, 0.04, 0)), dirW(K, -1, -0.5, -0.3));
      const wind = ease(0.0, 0.3, u), thr = ease(0.3, 0.45, u);
      K.chest.rotation.y = lerp(0, -0.6, wind) + thr * 1.1; K.spine.rotation.y = lerp(0, -0.25, wind) + thr * 0.45;
      const hand = lerpV(lerpV(toW(K, 0.35, 1.25, 0.1), toW(K, 0.55, 1.55, -0.35), wind), toW(K, -0.1, 1.55, 0.55), thr);
      ik(K, 'L', hand, dirW(K, 1, -0.3, -0.5));
      const f = sayaFlight(u);
      if (u < 0.36) orientProp(P.saya, hand.clone().add(V(0, -0.04, 0)), slerpDir(dirW(K, 0.3, -0.9, 0.2), dirW(K, 0.9, 0.3, -0.2), wind), V(0, 1, 0));
      else { orientProp(P.saya, f.p, V(Math.cos(u * 16), Math.sin(u * 16) * 0.5, Math.sin(u * 16)), V(0, 1, 0)); if (f.k >= 1) P.saya.position.y = -0.05; }
      look(K, -0.1, -0.1 - thr * 0.3); K.neck.rotation.z = Math.sin(t * 9) * 0.02 * (1 - thr);
      if (u > 0.9) sprayAt(u, [{ p: V(-1.6, 0.0, 0.4), t0: 0.91, n: 200, spd: 1.2, up: 2.4, life: 0.9, spread: 1 }]); else X.sprayPts.visible = false; },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(0.15, 1.25, 2.55), V(0.05, 1.3, 2.25), k), look: lerpV(V(1.05, 1.42, 5.0), V(0.4, 1.2, 4.0), smooth(0.35, 1.0, u)), fov: 40, focus: 2.6, ap: 0.0015 }; },
  };
  // ============================================================== 10. the charge — ultra slow motion, the sun behind Musashi
  const SLOW = 0.28;
  SHOTS.charge = {
    stage() { show(G.beach, M, K); applyLook(LOOKS.duel, V(0.6, 0, 2.5), 10); bandVisible(M, true);
      const camP = V(2.8, 1.1, 9.0), mh = V(0.35, 2.55, 1.6); sunTo(mh.clone().sub(camP).add(V(0, 0.02, 0))); setSunLight(V(0.6, 0, 2.5), mh.clone().sub(camP).multiplyScalar(-1).setY(0.3).negate().setY(0.25).normalize().negate(), 10);
      sun.position.copy(V(0.6, 0, 2.5)).addScaledVector(nd(mh.clone().sub(camP).setY(0.12)).negate().negate(), 150); setRim(nd(V(0, 0.15, -1)), '#ffc890', 3.2, V(0.3, 1.2, 0.6)); },
    update(u, t, D) { beachLife(21.3 + u * SLOW); const tt = u * SLOW;
      // Musashi runs out of the shallows toward camera; leaps at the end
      const z = 0.2 + u * 1.75, x = 0.35; const leap = ease(D - 0.75, D, u);
      place(M, x, Math.max(gy(x, z), -0.2) + Math.sin(leap * Math.PI * 0.5) * 0.6, z, 0.05); gait(M, 0.3 + tt * 1.4, 0.55, 1);
      if (leap > 0) { setRot(M.hipL, -1.2 * leap, 0, 0.05); setRot(M.knL, 1.6 * leap, 0, 0); setRot(M.hipR, 0.4 * leap, 0, 0); setRot(M.knR, 1.2 * leap, 0, 0); }
      M.root.updateMatrixWorld(true);
      { const hd = toW(M, 0, 1.75, 0), cp = X.camera.position; const sd = hd.add(V(0, 0.42, 0)).sub(cp); sunTo(sd); }
      // oar sword trailing low behind (waki), rising overhead in the leap
      const g = lerpV(toW(M, -0.12, 0.98, 0.12), toW(M, 0.0, 2.05, -0.05), leap), d = slerpDir(dirW(M, -0.3, -0.35, -0.88), dirW(M, 0.0, 0.25, -1), leap);
      grip2(M, P.oar_sword, g, d, V(0, 1, 0), dirW(M, -1, -0.8, -0.2), dirW(M, 1, -0.8, -0.2), 1.1);
      look(M, -0.12, 0);
      // Kojiro (foreground, back to camera) raises the long sword
      const kz = 5.7 - u * 0.3; place(K, 2.95, gy(2.95, kz), kz, Math.PI + 0.32); stance(K, 0.8, 0.22); K.hips.position.y -= 0.05;
      const rise = ease(0.2, 1.6, u); const kg = lerpV(toW(K, -0.05, 1.15, 0.35), toW(K, 0.18, 1.95, -0.05), rise), kd = slerpDir(dirW(K, 0.0, 0.3, 1), dirW(K, 0.75, 0.55, -0.4), rise);
      grip2(K, P.nodachi, kg, kd, V(0, 1, 0), dirW(K, -1, -0.6, 0), dirW(K, 1, -0.6, 0), 1.2);
      // slow droplets from his feet in the shallows
      sprayAt(u, [0, 0.45, 0.9].map((t0, i) => ({ p: V(x + (i % 2 ? 0.12 : -0.12), gy(x, 0.3 + t0 * 1.75) + 0.02, 0.3 + t0 * 1.75), t0, n: 120, spd: 0.9, up: 1.6, life: 3.0, spread: 1, dz: 0.4, slow: SLOW }))); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(2.8, 1.1, 9.0), V(2.75, 1.0, 8.6), k), look: lerpV(V(1.5, 1.75, 1.0), V(1.55, 1.95, 2.0), k), fov: 40, focus: lerp(8.4, 5.9, k), ap: 0.0014, bloom: 0.32, rays: 0.5, flare: 0.65 }; },
  };
  // ============================================================== 11. one strike (side view) — the headband is cut, Kojiro falls; bloodless
  const IMPACT = 0.35;
  SHOTS.strike = {
    stage() { show(G.beach, M, K); applyLook(LOOKS.duel, V(0.6, 0, 3.0), 8); bandVisible(M, true); ribbon.visible = false;
      setRim(V(-1, 0.25, -0.6), '#ffc890', 3.0, V(0.6, 1.4, 3.0)); },
    update(u, t, D) { beachLife(23 + u);
      // time ramp: fast descent, hit, then slow-motion aftermath
      const tt = u < IMPACT ? u : IMPACT + (u - IMPACT) * 0.55;
      // --- Musashi: comes down from the leap onto the sand, strike lands at IMPACT, follow-through into a deep crouch
      const fall = ease(0, IMPACT, tt), mz = lerp(1.45, 2.0, fall);
      place(M, 0.55, gy(0.55, mz) + (1 - fall) * 0.55, mz, 0.0);
      const crouch = ease(IMPACT - 0.05, IMPACT + 0.25, tt), rise = ease(1.0, 1.7, tt);
      stance(M, 0.6 + 0.6 * crouch - 0.6 * rise, 0.28); M.hips.position.y -= 0.18 * crouch * (1 - rise);
      setRot(M.hipL, -0.9 * crouch * (1 - rise) - 0.3, 0, 0.1); setRot(M.knL, 1.3 * crouch * (1 - rise) + 0.3, 0, 0); setRot(M.hipR, 0.55 * crouch * (1 - rise), 0, -0.1); setRot(M.knR, 0.9 * crouch * (1 - rise) + 0.2, 0, 0);
      M.spine.rotation.x = 0.35 * crouch * (1 - rise); M.chest.rotation.x = 0.25 * crouch * (1 - rise);
      M.root.updateMatrixWorld(true);
      const sw = ease(0.05, IMPACT, tt);
      const g = lerpV(toW(M, 0.0, 2.05, -0.05), toW(M, 0.12, 0.95, 0.5), sw), d = slerpDir(slerpDir(dirW(M, 0, 0.25, -1), dirW(M, 0, 1, 0.35), clamp01(sw * 1.6)), dirW(M, 0.25, -0.8, 0.55), clamp01(sw * 1.6 - 0.6));
      const gEnd = lerpV(g, toW(M, 0.1, 0.95, 0.4), rise), dEnd = slerpDir(d, dirW(M, 0.45, -0.85, 0.25), rise);
      grip2(M, P.oar_sword, gEnd, dEnd, dirW(M, 0, 0, 1), dirW(M, -1, -0.8, -0.2), dirW(M, 1, -0.8, -0.2), 1.1);
      look(M, 0.1 + 0.15 * crouch, 0);
      // headband cut by Kojiro's sweep at ~0.22: ribbon flutters away
      const cut = 0.22;
      bandVisible(M, tt < cut);
      if (tt >= cut) { ribbon.visible = true; const a = tt - cut; M.head.updateMatrixWorld(true);
        const h0 = toW(M, 0, 1.8, -0.05); ribbon.position.copy(h0).add(V(-a * 1.2, a * 0.6 - a * a * 0.5, -a * 0.6)); ribbon.rotation.set(a * 5, a * 3, Math.sin(a * 9) * 0.8); }
      // --- Kojiro: horizontal sweep (misses above the ducking head), then struck: staggers, knees, falls forward onto the sand
      const kz = 3.6; place(K, 0.62, gy(0.62, kz), kz, Math.PI + 0.05);
      const swp = ease(0.02, 0.28, tt), hit = smooth(IMPACT, IMPACT + 0.1, tt), down = ease(IMPACT + 0.15, 1.15, tt), flat = ease(0.95, 1.55, tt);
      stance(K, 0.8 - 0.4 * hit, 0.22);
      K.spine.rotation.y = lerp(0.6, -0.7, swp) * (1 - hit * 0.5); K.chest.rotation.y = lerp(0.4, -0.5, swp) * (1 - hit * 0.5);
      K.neck.rotation.x = hit * 0.4; K.spine.rotation.x = -0.15 * hit + 0.5 * down;
      // collapse: knees to the sand then the whole body tips forward (toward -z) onto the beach
      K.hips.position.y -= 0.42 * down; setRot(K.hipL, -1.1 * down, 0, 0.1); setRot(K.hipR, -0.9 * down, 0, -0.1); setRot(K.knL, 2.0 * down, 0, 0); setRot(K.knR, 2.1 * down, 0, 0);
      if (flat > 0) { K.root.rotation.x = -1.25 * flat; K.root.position.y = gy(0.62, kz) + 0.08 * flat; K.root.position.z = kz - 0.35 * flat; setRot(K.hipL, -1.1 * down * (1 - flat), 0, 0.1); setRot(K.knL, 2.0 * (1 - flat) * down + 0.4 * flat, 0, 0); }
      K.root.updateMatrixWorld(true);
      const kg = lerpV(toW(K, 0.18, 1.95, -0.05), toW(K, -0.45, 1.75, 0.35), swp), kd = slerpDir(dirW(K, 0.75, 0.55, -0.4), dirW(K, -1, 0.15, 0.35), swp);
      if (tt < IMPACT + 0.1) grip2(K, P.nodachi, kg, kd, V(0, 1, 0), dirW(K, -1, -0.5, 0), dirW(K, 1, -0.5, 0), 1.2);
      else { // the long sword drops from his hands onto the sand
        const a = clamp01((tt - IMPACT - 0.1) / 0.45); const p = lerpV(kg, V(-0.6, gy(-0.6, 3.6) + 0.03, 3.6), ease(0, 1, a)); p.y += Math.sin(a * Math.PI) * 0.2;
        orientProp(P.nodachi, p, slerpDir(kd, V(-1, 0, 0.1), a), V(0, 1, 0)); setRot(K.shR, -0.8 * (1 - flat) + 0.2, 0, -0.3); setRot(K.shL, -0.8 * (1 - flat) + 0.2, 0, 0.3); }
      sprayAt(tt, [{ p: V(0.6, gy(0.6, 2.4) + 0.05, 2.4), t0: IMPACT, n: 260, spd: 1.6, up: 1.4, life: 1.0, spread: 1, slow: 0.6 },
        { p: V(0.62, gy(0.62, 3.0) + 0.05, 3.0), t0: 1.22, n: 220, spd: 1.0, up: 0.9, life: 1.0, spread: 1 }]); },
    cam(u, D) { const tt = u < IMPACT ? u : IMPACT + (u - IMPACT) * 0.55; const k = ease(IMPACT, D, u);
      const flash = 0.95 * Math.exp(-Math.max(0, u - IMPACT) * 9) * (u >= IMPACT ? 1 : 0);
      return { pos: lerpV(V(5.6, 1.2, 2.6), V(5.2, 0.85, 2.7), k), look: lerpV(V(0.6, 1.45, 2.8), V(0.6, 0.95, 2.8), k), fov: 36, focus: 4.1, ap: 0.0012,
        shake: (u > IMPACT ? 0.03 * Math.exp(-(u - IMPACT) * 6) : 0), flash, bloom: 0.45, rays: 0.5, flare: 0.5 }; },
  };
  // ============================================================== 12. the tide washes the footprints away
  const PRINTS = []; for (let i = 0; i < 12; i++) { const k = i / 11, x = lerp(-1.7, -6.2, k), z = lerp(1.9, 0.75, k), sx = (i % 2 ? 0.13 : -0.13); PRINTS.push([x + sx * 0.3, z + sx, 0.9 + 0.1 * hash(i)]); }
  SHOTS.footprints = {
    stage() { show(G.beach, M); applyLook(LOOKS.golden, V(-3, 0, 1), 10); bandVisible(M, false); },
    update(u, t, D) { const tw = 18.5 + u; beachLife(tw);
      // a bigger wash rolls up the beach at u~0.8 and erases the prints as it passes
      const wash = ease(0.5, 1.3, u) * (1 - ease(1.6, 2.3, u));
      X.sea.material.uniforms.time.value = tw; if (X.sand.material.userData.sh) X.sand.material.userData.sh.uniforms.time.value = tw;
      X.sea.position.y = wash * 0.13; X.sand.material.userData.extra = wash;
      const front = 0.0 + wash * 1.9;
      setFootprints(PRINTS.map(([x, z, r]) => { const erased = smooth(-0.2, 0.1, front - (z - 0.0) + 0.3 * Math.sin(x)) * 1; const gone = u > 1.0 ? erased : 0;
        return [x, z, r, 0.55 * (1 - Math.max(gone, smooth(1.0, 2.0, u) * erased))]; }), t);
      // Musashi walks away toward the boat, far and soft
      const z = 0.75 - u * 0.25, x = -7.6 - u * 0.95; place(M, x, Math.max(gy(x, z), -0.15), z, -Math.PI / 2 - 0.3); gait(M, u * 1.0, 0.45);
      const g = toW(M, -0.3, 0.85, 0.1); orientProp(P.oar_sword, g, dirW(M, -0.1, -0.6, -0.8), dirW(M, -1, 0, 0)); ik(M, 'R', g.clone().add(V(0, 0.04, 0)), dirW(M, -1, -0.2, -0.5)); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(-0.6, 0.42, 2.35), V(-0.75, 0.6, 2.4), k), look: lerpV(V(-3.4, 0.05, 1.3), V(-5.5, 0.7, 0.9), k), fov: 40, focus: lerp(2.9, 4.0, k), ap: 0.0016 }; },
  };
  // ============================================================== 13. after that, Musashi changes — quiet close-up
  SHOTS.changes = {
    stage() { show(G.beach, M); applyLook(LOOKS.high, V(-4, 0, 0), 8); bandVisible(M, false); setRim(V(0.6, 0.4, -1), '#fff0d0', 2.4, V(-4, 1.6, 0)); X.sea.position.y = 0; },
    update(u, t, D) { beachLife(t);
      place(M, -4, gy(-4, 0.6), 0.6, Math.PI * 0.75); breathe(M, t); setRot(M.chest, 0.05, 0, 0);
      const lower = ease(0.5, D, u);
      const g = lerpV(toW(M, -0.05, 1.25, 0.32), toW(M, -0.25, 0.92, 0.2), lower), d = slerpDir(dirW(M, 0.25, 0.85, 0.3), dirW(M, 0.05, -0.5, 0.8), lower);
      orientProp(P.oar_sword, g, d, dirW(M, 0, 0, 1)); ik(M, 'R', g.clone().add(V(0, 0.03, 0)), dirW(M, -1, -1, 0));
      look(M, 0.45 - 0.3 * lower, -0.08); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(-2.35, 1.55, 0.2), V(-2.5, 1.6, 0.3), k), look: V(-3.98, 1.45, 0.62), fov: 32, focus: 1.6, ap: 0.0028, rays: 0, flare: 0 }; },
  };
  // ============================================================== 14. he teaches — two-sword style in the dojo
  SHOTS.teach = {
    stage() { show(G.set_dojo, M, C.student0, C.student1); applyLook(LOOKS.dojo, V(0, 0, 0), 7); bandVisible(M, false); X.sea && (X.sea.position.y = 0);
      fill.intensity = 0.0; setRim(V(-0.5, 0.6, -1), '#ffd9a8', 1.6, V(0, 1.5, 1.8)); },
    update(u, t, D) {
      for (let i = 0; i < 4; i++) shaft(i, V(-3.0 + i * 0.1, 2.0, -3.4 + i * 1.7), -0.95, Math.PI / 2, 1.1, 6.5, 0.12);
      dustAt(t, V(-2.5, 1.6, -1.5), [2, 1.4, 2.5]);
      const ph = Math.floor(u / 0.65) % 2, k = ease(0, 0.25, u % 0.65);   // snapping between two stances (time-lapse feel)
      place(M, 0, 0, -2.2, 0); stance(M, 0.9, 0.3); M.chest.rotation.y = ph ? 0.3 : -0.3;
      const pose = (r, mir, kk) => {
        const a0 = [toW(r, -0.28, 1.6, 0.35), dirW(r, -0.2, 0.75, 0.6)], a1 = [toW(r, -0.35, 1.25, 0.5), dirW(r, -0.15, 0.1, 1)];
        const b0 = [toW(r, 0.3, 1.15, 0.45), dirW(r, 0.25, 0.3, 1)], b1 = [toW(r, 0.25, 1.4, 0.4), dirW(r, -0.35, 0.5, 0.8)];
        const A = ph ? a1 : a0, Bq = ph ? b1 : b0, Ap = ph ? a0 : a1, Bp = ph ? b0 : b1;
        return { lg: lerpV(Ap[0], A[0], kk), ld: slerpDir(Ap[1], A[1], kk), sg: lerpV(Bp[0], Bq[0], kk), sd: slerpDir(Bp[1], Bq[1], kk) };
      };
      M.root.updateMatrixWorld(true); const pm = pose(M, 0, k);
      orientProp(P.bokken, pm.lg, pm.ld, V(0, 1, 0)); ik(M, 'R', pm.lg.clone().add(V(0, 0.03, 0)), dirW(M, -1, -0.8, -0.3));
      orientProp(P.bokken_short, pm.sg, pm.sd, V(0, 1, 0)); ik(M, 'L', pm.sg.clone().add(V(0, 0.03, 0)), dirW(M, 1, -0.8, -0.3));
      [[C.student0, -0.6, P.bokken2, P.bokkenS2], [C.student1, 0.6, P.bokken3, P.bokkenS3]].forEach(([s, x, lb, sb], i) => {
        place(s, x, 0, -0.2, Math.PI); stance(s, 0.8, 0.28); s.chest.rotation.y = ph ? -0.3 : 0.3; s.root.updateMatrixWorld(true);
        const lag = ease(0.08 + i * 0.04, 0.4 + i * 0.04, u % 0.65); const ps = pose(s, 1, lag);
        orientProp(lb, ps.lg, ps.ld, V(0, 1, 0)); ik(s, 'R', ps.lg.clone().add(V(0, 0.03, 0)), dirW(s, -1, -0.8, -0.3));
        orientProp(sb, ps.sg, ps.sd, V(0, 1, 0)); ik(s, 'L', ps.sg.clone().add(V(0, 0.03, 0)), dirW(s, 1, -0.8, -0.3)); });
      look(M, -0.05, 0); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(0.15, 1.7, 2.9), V(0.05, 1.65, 2.4), k), look: V(0.0, 1.2, -2.2), fov: 38, focus: lerp(5.1, 4.6, k), ap: 0.0011 }; },
  };
  // ============================================================== 15/16. he paints, he writes poetry — candlelight, ink revealed by the brush
  const roomStage = (who) => { show(G.set_room, who, P.candle); applyLook(LOOKS.candle, V(0, 0, 0), 4); bandVisible(M, false);
    deskRoom.position.set(0, 0, 0.0); deskRoom.rotation.y = Math.PI; P.candle.position.set(0.48, 0.34, -0.08); P.candle.scale.setScalar(0.8); P.candle.updateMatrixWorld(true);
    candleL.position.set(0.48, 0.34 + 0.34, -0.08); };
  const roomLight = (t) => { candleL.intensity = 4.5 * flicker(t); candleL.position.x = 0.48 + Math.sin(t * 9) * 0.004; shaft(0, V(0, 1.2, 3.2), 0, 0, 5.6, 2.4, 0.05, '#7f90c0'); };
  const writer = (r, t, reveal, sheet, kind) => {
    place(r, 0, 0, -0.62, 0); seiza(r); r.spine.rotation.x = 0.18; r.chest.rotation.x = 0.22; look(r, 0.55, 0); breathe(r, t, 0.5);
    r.root.updateMatrixWorld(true); sheet.updateMatrixWorld(true);
    // brush path over the sheet (sheet local coordinates in metres, sheet ~0.36-0.39 wide)
    const w = kind === 'paint' ? 0.39 : 0.36, h = kind === 'paint' ? 0.52 : 0.36;
    let lx, ly; if (kind === 'paint') { lx = Math.sin(reveal * 9) * 0.06 + 0.02; ly = h / 2 - reveal * h; } else { lx = Math.sin(reveal * 14) * 0.09; ly = h / 2 - reveal * h * 0.95; }
    const tip = sheet.localToWorld(V(lx, ly, 0.004 + 0.012 * Math.max(0, Math.sin(reveal * 40))));
    brushPose(r, tip);
    ik(r, 'L', toW(r, 0.22, 0.48, 0.3), dirW(r, 1, -0.5, -0.4));
    // cover the not-yet-painted part of the sheet
    cover.visible = true; const ch = h * (1 - reveal); const c = sheet.localToWorld(V(0, -h / 2 + ch / 2, 0.0015)); cover.position.copy(c); cover.scale.set(w * 1.02, ch + 0.001, 1);
    cover.quaternion.copy(sheet.getWorldQuaternion(new THREE.Quaternion())); };
  SHOTS.paint = {
    stage() { roomStage(M); roomPaint.visible = true; roomCalli.visible = false; },
    update(u, t, D) { roomLight(t); writer(M, t, ease(0.0, D + 0.1, u) * 0.85 + 0.12, roomPaint, 'paint'); dustAt(t, V(0, 1.0, 0), [1.2, 0.8, 1.2]); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(-0.68, 1.08, -0.2), V(-0.6, 1.0, -0.12), k), look: V(0.0, 0.35, 0.03), fov: 34, focus: lerp(1.0, 0.9, k), ap: 0.003 }; },
  };
  SHOTS.poetry = {
    stage() { roomStage(M); roomPaint.visible = false; roomCalli.visible = true; },
    update(u, t, D) { roomLight(t); writer(M, t, ease(0.0, D, u) * 0.9 + 0.08, roomCalli, 'calli'); dustAt(t, V(0, 1.0, 0), [1.2, 0.8, 1.2]); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(-1.2, 0.62, 1.15), V(-1.05, 0.6, 0.98), k), look: lerpV(V(0.0, 0.66, -0.3), V(0.0, 0.68, -0.35), k), fov: 32, focus: lerp(1.75, 1.55, k), ap: 0.0024 }; },
  };
  // ============================================================== 17. he realises the sword is more than fighting — sets it down, kneels
  SHOTS.realise = {
    stage() { show(G.set_dojo, M); const L = Object.assign({}, LOOKS.dojo, { sunC: '#ffb070', sunI: 2.4, sun: [-0.85, 0.3, 0.2], gain: [1.1, 0.98, 0.85] }); applyLook(L, V(0, 0, 0), 7); bandVisible(M, false);
      setRim(V(-1, 0.4, -0.4), '#ffb070', 2.0, V(0, 1.2, 1.5)); },
    update(u, t, D) {
      for (let i = 0; i < 5; i++) shaft(i, V(-3.0, 1.3, -3.4 + i * 1.3), -1.2, Math.PI / 2, 1.0, 7.5, 0.14, '#ffb070');
      dustAt(t, V(-1.5, 1.2, -1.5), [2, 1.2, 2]);
      const kneel = ease(1.0, 2.0, u), setDown = ease(0.0, 1.0, u);
      place(M, 0.0, 0, -1.4, 0); breathe(M, t);
      if (kneel > 0) { seiza(M); M.hips.position.y = lerp(M.hips0.y - 0.05, 0.36, kneel);
        setRot(M.hipL, -0.95 * kneel, 0, 0.06); setRot(M.hipR, -0.95 * kneel, 0, -0.06); setRot(M.knL, 2.45 * kneel, 0, 0); setRot(M.knR, 2.45 * kneel, 0, 0); }
      M.root.updateMatrixWorld(true);
      // places the sheathed katana on the floor in front of him, then rests hands on thighs, eyes closing
      const g = lerpV(toW(M, -0.1, 1.15, 0.35), toW(M, 0.0, 0.05, 0.62), setDown), d = slerpDir(dirW(M, 0.3, 0.2, 1), dirW(M, 1, 0, 0), setDown);
      orientProp(P.katana, g.clone().add(V(0, 0.012, 0)), d, V(0, 1, 0));
      if (u < 1.2) { ik(M, 'R', g.clone().add(V(0, 0.04, 0)), dirW(M, -1, -0.6, 0)); ik(M, 'L', g.clone().addScaledVector(d, 0.3).add(V(0, 0.04, 0)), dirW(M, 1, -0.6, 0)); }
      else { const hk = ease(1.2, 2.2, u); ik(M, 'R', lerpV(g.clone().add(V(0, 0.04, 0)), toW(M, -0.17, 0.42, 0.32), hk), dirW(M, -1, -0.4, 0)); ik(M, 'L', lerpV(g.clone().addScaledVector(d, 0.3), toW(M, 0.17, 0.42, 0.32), hk), dirW(M, 1, -0.4, 0)); }
      look(M, 0.25 * (1 - kneel) + 0.05, 0); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(0.9, 1.1, 1.6), V(0.5, 0.95, 0.55), k), look: lerpV(V(0, 1.1, -1.4), V(0, 0.82, -1.4), k), fov: 36, focus: lerp(3.1, 2.0, k), ap: 0.0018 }; },
  };
  // ============================================================== 18. a way of life — older Musashi, slow kata at sunrise on the mountain ledge
  SHOTS.wayoflife = {
    stage() { show(G.mountain, O); const L = Object.assign({}, LOOKS.dawn, { sun: [0.12, 0.07, 1], ink: 0.12, sat: 1.05, rays: 0.8, flare: 0.7, sunC: '#ffc890' }); applyLook(L, V(0, 0, 4), 10);
      setRim(V(0, 0.2, 1), '#ffd2a0', 3.0, V(0, 1.5, 5)); G.set_cave.visible = true; },
    update(u, t, D) { X.mistLayers.forEach((m) => { if (m.userData.ring) m.rotation.y = t * 0.002 * (1 + m.userData.L); else m.position.x = m.userData.x0 + t * (1.5 + m.userData.L * 0.5); });
      place(O, 0.2, 0, 6.2, 0.1); const k = ease(0, D, u);
      stance(O, 0.5 + 0.4 * k, 0.28); O.chest.rotation.y = lerp(-0.2, 0.25, k);
      const g = lerpV(toW(O, 0.0, 1.0, 0.45), toW(O, 0.0, 1.95, 0.15), k), d = slerpDir(dirW(O, 0, 0.1, 1), dirW(O, 0, 0.9, -0.3), k);
      grip2(O, P.bokken, g, d, V(0, 1, 0), dirW(O, -1, -0.8, -0.2), dirW(O, 1, -0.8, -0.2), 1.0); look(O, -0.1 - 0.2 * k, 0); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(1.3, 0.9, 2.6), V(1.0, 1.1, 3.4), k), look: lerpV(V(-0.6, 1.6, 12), V(-0.5, 1.9, 12), k), fov: 40, focus: lerp(4.1, 3.3, k), ap: 0.0012 }; },
  };
  // ============================================================== 19-21. the cave: The Book of Five Rings
  const caveStage = () => { show(G.mountain, O, P.candle); G.set_cave.visible = true; applyLook(LOOKS.candle, V(0, 0, 0), 4);
    deskCave.rotation.y = Math.PI / 2; P.candle.position.set(0.05, 0.3, -0.42); P.candle.scale.setScalar(0.8); P.candle.updateMatrixWorld(true); candleL.position.set(0.05, 0.3 + 0.33, -0.42);
    fill.color.set('#9fb0d8'); fill.intensity = 0.25; fill.position.set(0, 3, 12); fill.target.position.set(0, 0.5, 0); };
  const scrollPaper = scrollGlow[0];
  const oldWriter = (t, reveal) => {
    place(O, 0.62, 0, 0, -Math.PI / 2); seiza(O); O.spine.rotation.x = 0.16; O.chest.rotation.x = 0.2; look(O, 0.5, 0); breathe(O, t, 0.5);
    O.root.updateMatrixWorld(true); scrollPaper.updateMatrixWorld(true);
    // horizontal scroll, writing left->right in the scroll's frame as seen by the writer (paper local x: -0.31..0.31)
    const lx = lerp(-0.3, 0.3, reveal), ly = Math.sin(reveal * 30) * 0.035;
    const tip = scrollPaper.localToWorld(V(lx, ly, 0.004 + 0.01 * Math.max(0, Math.sin(reveal * 50))));
    brushPose(O, tip); ik(O, 'L', toW(O, 0.24, 0.46, 0.3), dirW(O, 1, -0.5, -0.4));
    cover.visible = reveal < 0.999; const cw = 0.62 * (1 - reveal); const c = scrollPaper.localToWorld(V(0.31 - cw / 2, 0, 0.0015));
    cover.position.copy(c); cover.scale.set(cw + 0.001, 0.225, 1); cover.quaternion.copy(scrollPaper.getWorldQuaternion(new THREE.Quaternion())); };
  SHOTS.cave_wide = {
    stage() { caveStage(); },
    update(u, t, D) { candleL.intensity = 5.0 * flicker(t); oldWriter(t, ease(0, D + 3, u) * 0.4); dustAt(t, V(0, 1.2, 1.2), [2, 1.2, 2]);
      shaft(0, V(0, 1.6, 4.4), -0.0, 0, 3.6, 4.0, 0.06, '#c9d4ff'); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(-0.4, 1.5, 7.8), V(-0.2, 1.1, 2.9), k), look: lerpV(V(0.3, 0.9, 0), V(0.3, 0.72, 0), k), fov: 36, focus: lerp(7.8, 2.9, k), ap: 0.0012 }; },
  };
  SHOTS.cave_write = {
    stage() { caveStage(); },
    update(u, t, D) { candleL.intensity = 5.0 * flicker(t); oldWriter(t, 0.4 + ease(0, D - 0.3, u) * 0.6); dustAt(t, V(0, 0.8, 0.5), [1, 0.8, 1]); },
    cam(u, D) { const k = ease(0, D, u); return { pos: lerpV(V(0.38, 1.12, -1.1), V(0.3, 1.0, -0.95), k), look: lerpV(V(0.05, 0.36, 0.0), V(0.0, 0.31, 0.0), k), fov: 36, focus: lerp(1.4, 1.2, k), ap: 0.0026 }; },
  };
  SHOTS.scroll = {
    stage() { caveStage(); cover.visible = false; },
    update(u, t, D) { const glow = ease(0.3, D, u); candleL.intensity = 5.0 * flicker(t) * (1 - 0.3 * glow);
      place(O, 0.62, 0, 0, -Math.PI / 2); seiza(O); O.spine.rotation.x = 0.1; O.chest.rotation.x = 0.08; look(O, 0.2 + 0.1 * (1 - glow), 0); breathe(O, t, 0.6);
      O.root.updateMatrixWorld(true); P.brush.visible = true; orientProp(P.brush, toW(O, 0.32, 0.31, -0.32), dirW(O, 1, 0.02, 0), V(0, 1, 0));
      ik(O, 'R', toW(O, -0.17, 0.44, 0.33), dirW(O, -1, -0.4, 0)); ik(O, 'L', toW(O, 0.17, 0.44, 0.33), dirW(O, 1, -0.4, 0));
      scrollPaper.material.emissive = scrollPaper.material.emissive || new THREE.Color(); scrollPaper.material.emissive.set('#ffe0a0'); scrollPaper.material.emissiveIntensity = 0.4 * glow;
      scrollPaper.material.emissiveMap = scrollPaper.material.map; scrollPaper.material.needsUpdate = u < 0.05;
      glowL.position.copy(X.wpos(scrollPaper).add(V(-0.1, 0.35, 0))); glowL.intensity = 0.5 * glow;
      dustAt(t, V(0, 0.8, 0.2), [0.9, 0.7, 0.9]); },
    cam(u, D) { const k = ease(0, D, u);
      return { pos: lerpV(V(-0.6, 1.05, -0.75), V(-0.75, 0.95, 0.55), k), look: V(0.05, 0.31, 0.0), fov: 34, focus: lerp(1.15, 1.1, k), ap: 0.0022, bloom: 0.3 + 0.15 * ease(0.3, D, u) }; },
  };
  // ============================================================== 22. pull back to the misty mountain at dawn; memorial card + follow card
  SHOTS.dawn = {
    stage() { show(G.mountain, O, P.candle); G.set_cave.visible = true; applyLook(LOOKS.dawn, V(0, 0, 0), 14);
      deskCave.rotation.y = Math.PI / 2; P.candle.position.set(0.05, 0.3, -0.42); P.candle.scale.setScalar(0.8); P.candle.updateMatrixWorld(true); candleL.position.set(0.05, 0.63, -0.42); cover.visible = false; },
    update(u, t, D) { X.mistLayers.forEach((m) => { if (m.userData.ring) m.rotation.y = t * 0.002 * (1 + m.userData.L); else m.position.x = m.userData.x0 + t * (1.2 + m.userData.L * 0.4); });
      candleL.intensity = 3.0 * flicker(t); glowL.position.copy(X.wpos(scrollPaper).add(V(0, 0.25, 0))); glowL.intensity = 1.6 * (1 - ease(0, 3, u));
      scrollPaper.material.emissiveIntensity = 0.55 * (1 - ease(0, 4, u));
      place(O, 0.62, 0, 0, -Math.PI / 2); seiza(O); O.spine.rotation.x = 0.08; look(O, 0.15, 0); breathe(O, t, 0.6);
      O.root.updateMatrixWorld(true); ik(O, 'R', toW(O, -0.17, 0.44, 0.33), dirW(O, -1, -0.4, 0)); ik(O, 'L', toW(O, 0.17, 0.44, 0.33), dirW(O, 1, -0.4, 0));
      P.brush.visible = true; orientProp(P.brush, toW(O, 0.32, 0.31, -0.32), dirW(O, 1, 0.02, 0), V(0, 1, 0)); },
    cam(u, D) {
      // inside (glowing scroll) -> out through the mouth -> up and back to the whole misty range
      const a = ease(0, 4.0, u), b = ease(3.0, 10.5, u);
      const p0 = V(0.45, 1.25, 0.45), p1 = V(0.0, 1.6, 7.5), p2 = V(-45, 48, 240);
      const pos = u < 4.0 ? lerpV(p0, p1, a) : lerpV(p1, p2, b);
      const look = u < 4.0 ? lerpV(V(0, 0.31, 0), V(0, 1.0, -2), a) : lerpV(V(0, 1.0, -2), V(-70, 22, -160), b);
      const end = smooth(D - 3.4, D - 2.6, u);
      return { pos, look, fov: lerp(40, 46, b), focus: u < 4.0 ? lerp(1.0, 7, a) : 80, ap: u < 4 ? 0.002 : 0.0002, flash: 0.35 * (1 - ease(0, 1.2, u)), fade: 0.55 * end, bloom: 0.35 }; },
  };
}
