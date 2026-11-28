// Usage:
//   node render.js still <shot> <t> <out.png> [sub]
//   node render.js frames <shot> <seconds> <outdir> [sub] [captions.json]
const { chromium } = require('playwright');
const fs = require('fs');
const [mode, shot, tArg, out, subArg, capFile] = process.argv.slice(2);
const sub = subArg || (mode === 'still' ? 6 : 4);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(0);
  p.on('console', (m) => { if (!/GPU stall/.test(m.text())) console.log('page:', m.text()); });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  await p.goto(`http://127.0.0.1:8765/web/scene.html?shot=${shot}&sub=${sub}`);
  await p.waitForFunction('window.ready || window.setupError', null, { timeout: 120000 });
  const err = await p.evaluate('window.setupError'); if (err) { console.log(err); process.exit(1); }
  if (capFile) await p.evaluate((c) => { window.CAPTIONS = c; }, JSON.parse(fs.readFileSync(capFile, 'utf8')));
  if (mode === 'still') {
    const t0 = Date.now(); await p.evaluate(`renderFrame(${+tArg}, 0)`);
    await p.screenshot({ path: out }); console.log('still', out, (Date.now() - t0) + 'ms');
  } else {
    fs.mkdirSync(out, { recursive: true });
    const n = Math.round(+tArg * 30), t0 = Date.now();
    const fs0 = +(process.env.FSTART || 0), fs1 = +(process.env.FEND || n);
    for (let f = fs0; f < fs1; f++) {
      await p.evaluate(`renderFrame(${f / 30}, ${f})`);
      await p.screenshot({ path: `${out}/${String(f).padStart(4, '0')}.png` });
      if (f % 10 === 0) console.log(`frame ${f}/${n} ${((Date.now() - t0) / (f - fs0 + 1) / 1000).toFixed(2)}s/frame`);
    }
  }
  await b.close();
})();
