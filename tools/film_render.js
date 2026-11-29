// node film_render.js stills <t1,t2,...> <outdir> [sub]      |  FSTART/FEND env + node film_render.js frames <outdir> [sub]
const { chromium } = require('playwright'); const fs = require('fs');
const [mode, a1, a2, a3] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(0);
  p.on('console', (m) => { if (!/GPU stall|THREE.WebGLRenderer|Shader Error/.test(m.text())) console.log('page:', m.text().slice(0, 300)); });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  const sub = mode === 'stills' ? (a3 || 1) : (a2 || 1);
  await p.goto(`http://127.0.0.1:8765/web/${process.env.PAGE || 'film.html'}?sub=${sub}&tl=${encodeURIComponent(process.env.TL || "/parts/part-1/timeline.json")}`);
  await p.waitForFunction('window.ready || window.setupError');
  const err = await p.evaluate('window.setupError'); if (err) { console.log(err); process.exit(1); }
  if (mode === 'stills') {
    fs.mkdirSync(a2, { recursive: true });
    for (const t of a1.split(',').map(Number)) { const t0 = Date.now(); const s = await p.evaluate(`renderFrame(${t}, 0)`);
      await p.screenshot({ path: `${a2}/t${t.toFixed(2)}.png` }); console.log(`still t=${t} ${s} ${Date.now() - t0}ms`); }
  } else {
    fs.mkdirSync(a1, { recursive: true });
    const total = await p.evaluate('window.TL.total'), n = Math.ceil(total * 30);
    const f0 = +(process.env.FSTART || 0), f1 = Math.min(n, +(process.env.FEND || n)); const t0 = Date.now();
    for (let f = f0; f < f1; f++) {
      const path = `${a1}/${String(f).padStart(5, '0')}.png`; if (fs.existsSync(path)) continue;
      await p.evaluate(`renderFrame(${f / 30}, ${f})`); await p.screenshot({ path: path + '.tmp.png' }); fs.renameSync(path + '.tmp.png', path);
      if (f % 25 === 0) console.log(`frame ${f}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s elapsed`);
    }
  }
  await b.close();
})();
