// node tests/camera-ui.cjs [screenshot dir]  Taking several photos in a row, the symmetry switch and rounding (needs playwright)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }, demo = path.join(root, 'assets/demo.jpg');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errs = [];
  const page = async (init, scheme = 'light') => { const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'es-MX', acceptDownloads: true, colorScheme: scheme }), p = await c.newPage(); p.setDefaultTimeout(40000); p.on('pageerror', e => errs.push(String(e))); if (init) await p.addInitScript(init); await p.addInitScript(() => localStorage.getItem('sco-medidor') || localStorage.setItem('sco-medidor', '{"v":2,"size":[80,50]}')); await p.goto(url); return p; };
  const idle = p => p.waitForFunction(() => document.getElementById('app').dataset.stage === 'done' && document.getElementById('busy').hidden), snap = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') }), wait = p => p.waitForFunction(() => !document.getElementById('busy').hidden);
  // No camera in the page: photos from the phone's camera and the library pile up until the user is done.
  const A = async () => {
    const p = await page(() => { navigator.mediaDevices && (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))); }); assert.equal(await p.inputValue('#round'), '1');
    await p.click('#shoot'); assert(await p.isVisible('#camL')); assert(!await p.isVisible('#camOk')); await p.setInputFiles('#cam', demo); await p.setInputFiles('#cam', demo); await p.setInputFiles('#lib', [demo, demo]); assert.equal(await p.locator('#strip button').count(), 4); await p.locator('#strip button').nth(1).click(); await p.locator('#strip button').nth(1).click(); assert.equal(await p.locator('#strip button').count(), 2); await snap(p, 'camera-tray');
    assert.match(await p.textContent('#camOk'), /2 fotos/); await p.click('#camOk'); await idle(p); assert.match(await p.textContent('#est'), /2 fotos combinadas/); assert.match(await p.textContent('#big'), /^1,03\d × 38\d mm$/);
    // The example has a glue tab on one side: only top and bottom match. Other choices redraw it, and undo goes back.
    assert.match(await p.locator('#sym option').first().textContent(), /Arriba = abajo/); const big = await p.textContent('#big');
    const pts = async () => { const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('#dxf'); if (await p.locator('#ask[open]').count()) await p.click('#askSkip'); })()]); const t = fs.readFileSync(await d.path(), 'latin1').split(/\r?\n/).map(s => s.trim()), P = []; let i = t.lastIndexOf('AcDbPolyline'); for (i++; t[i] !== '0'; i += 2) { if (t[i] === '10') P.push([+t[i + 1]]); if (t[i] === '20') P.at(-1).push(+t[i + 1]); } return P; };
    const same = (P, k) => { const v = P.map(p => p[k]), s = Math.min(...v) + Math.max(...v); return P.every(p => P.some(q => Math.abs(q[k] + p[k] - s) < 1e-6 && Math.abs(q[1 - k] - p[1 - k]) < 1e-6)); };
    let P = await pts(); assert(same(P, 1) && !same(P, 0), 'top = bottom only'); assert(P.flat().every(v => Number.isInteger(v * 2)), 'whole millimetres');
    await p.selectOption('#sym', 'none'); await wait(p).catch(() => {}); await idle(p); await p.waitForTimeout(200); assert(/ninguna|Automática$/.test(await p.locator('#sym option').first().textContent()));
    await p.selectOption('#sym', 'xy'); await p.waitForTimeout(100); await idle(p); await p.waitForTimeout(200); P = await pts(); assert(same(P, 0) && same(P, 1), 'four quadrants'); await p.evaluate(() => document.getElementById('stage').scrollIntoView()); await snap(p, 'symmetry-phone');
    await p.click('[data-tool=undo]'); await p.click('[data-tool=undo]'); assert.equal(await p.textContent('#big'), big); assert.equal(await p.inputValue('#sym'), 'auto');
    await p.click('#shootMore'); assert.match(await p.textContent('#camHint'), /Foto 3/); await p.click('#camNo'); return big;
  };
  // The page's own camera: several shots without leaving it, and it is switched off afterwards.
  const B = async () => {
    const p = await page(() => { delete window.ImageCapture; navigator.mediaDevices.getUserMedia = async () => { const i = new Image(); i.src = '/assets/demo.jpg'; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); setInterval(() => g.drawImage(i, 0, 0), 100); g.drawImage(i, 0, 0); const s = c.captureStream(10), k = s.getVideoTracks()[0]; k.getSettings = () => ({ width: 4032, height: 3024 }); window.__k = k; return s; }; }, 'dark');
    await p.click('#shoot'); await p.waitForFunction(() => document.getElementById('video').videoWidth > 0); assert(!await p.isVisible('#camL')); for (let i = 1; i < 4; i++) { await p.click('#snap'); await p.waitForFunction(n => document.querySelectorAll('#strip button').length === n, i); } await snap(p, 'camera-live');
    await p.locator('#strip button').first().click(); await p.click('#camOk'); await p.waitForFunction(() => window.__k.readyState === 'ended'); await idle(p); assert.match(await p.textContent('#est'), /2 fotos combinadas/); return p.textContent('#big');
  };
  console.log('ok', ...await Promise.all([A(), B()])); assert.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
