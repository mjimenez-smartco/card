// node tests/e2e.cjs [screenshot dir]  (needs playwright)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png'), fullPage: true });
const size = async p => (await p.textContent('#big')).replace(/,/g, '').match(/[\d.]+/g).map(Number);
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const run = async (name, ctxOpts, scheme) => {
    const c = await b.newContext({ ...ctxOpts, colorScheme: scheme, acceptDownloads: true }), p = await c.newPage(), errs = []; p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text() + m.location().url) && errs.push(m.text()));
    await p.goto(url); await shot(p, name + '-1'); await p.click('#demo'); await p.waitForSelector('[data-stage=done]', { timeout: 25000 }); await p.waitForTimeout(400); await shot(p, name + '-2');
    const [w, h] = await size(p); console.log(name, w, h, await p.textContent('#est')); assert(Math.abs(w - 1032) < 2.5 && Math.abs(h - 384) < 2.5);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'sideways scroll');
    return { p, c, errs };
  };
  const [A, B] = await Promise.all([run('desktop-light', { viewport: { width: 1280, height: 900 }, locale: 'es-MX' }, 'light'), run('phone-dark', { ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'en-US' }, 'dark')]);
  assert.equal(await A.p.locator('#checks li').count(), 5); console.log(await A.p.locator('#check').innerText());
  const { p, errs } = A, grab = async (sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); return fs.readFileSync(await d.path(), 'latin1'); };
  await p.click('#dxf'); await p.waitForSelector('#ask[open]'); assert.equal(await p.inputValue('#what2'), 'w'); await shot(p, 'desktop-ask');
  await p.click('#askOk'); assert(await p.textContent('#askMsg')); await p.fill('#real2', '103.2'); await p.click('#askOk'); assert(/10/.test(await p.textContent('#askMsg')), 'cm typed as mm must be refused');
  const plain = await grab('#askSkip'); assert(/LWPOLYLINE/.test(plain) && !/^AcDbLine$/m.test(plain), 'outline only is the default');
  assert(await p.isDisabled('[data-tool=crease]')); await p.click('[data-trace=both]'); await shot(p, 'desktop-both'); const dxf = await grab('#dxf');
  await p.click('[data-tool=undo]'); assert(!/^AcDbLine$/m.test(await grab('#dxf'))); await p.click('[data-trace=both]'); assert(/LWPOLYLINE/.test(dxf) && (dxf.match(/^AcDbLine$/gm) || []).length === 12, 'creases ' + (dxf.match(/^AcDbLine$/gm) || []).length); if (out) fs.writeFileSync(path.join(out, 'demo.dxf'), dxf, 'latin1');
  assert((await grab('[data-stl=full]')).length > 5000); assert(/%PDF/.test(await grab('#pdf'))); assert(/^PK/.test(await grab('#mf')));
  // Tap the left panel edge, correct the scale with a tape reading, undo.
  await p.evaluate(() => scrollTo(0, 0)); const box = await p.locator('#cv').boundingBox(), before = await size(p);
  const at = (X, Y) => { const g = 1032 * 0.04 + 10, k = Math.min(box.width / (1032 + 2 * g), box.height / (384 + 2 * g)) * 0.97; return [box.x + box.width / 2 + (X - 516) * k, box.y + box.height / 2 + (Y - 192) * k]; };
  await p.mouse.click(...at(1032, 130)); assert(/384/.test(await p.locator('#what option:checked').textContent())); assert.equal(await p.inputValue('#what'), 'line'); await p.fill('#real', '388'); await p.click('#apply'); const cal = await size(p); assert(Math.abs(cal[1] - 388) < 0.6 && cal[0] > before[0] + 5, String(cal));
  await p.click('[data-tool=undo]'); assert.deepEqual(await size(p), before);
  // Draw a crease, a circle; drag a corner; undo all.
  await p.waitForTimeout(300); await p.click('[data-tool=fit]');
  const drag = async (a, z) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2); await p.mouse.move(...z); await p.mouse.up(); };
  await p.click('[data-tool=hole]'); await drag(at(900, 180), at(920, 180)); await p.click('[data-tool=crease]'); await drag(at(600, 120), at(600, 260));
  const d2 = await grab('#dxf'); assert(/AcDbCircle/.test(d2) && (d2.match(/^AcDbLine$/gm) || []).length === 13); await p.evaluate(() => scrollTo(0, 0)); await p.click('[data-tool=move]'); await drag(at(1032, 384), at(1050, 384)); assert((await size(p))[0] > before[0] + 10); await shot(p, 'desktop-edit'); for (let i = 0; i < 3; i++) await p.click('[data-tool=undo]'); assert.deepEqual(await size(p), before);
  // Measured frame and card type rescale the drawing; the tape check in the dialog corrects and downloads.
  await p.fill('#fw', '84'); await p.press('#fw', 'Tab'); assert(/80 × 50/.test(await p.textContent('#frameP')), 'whole-card size must be refused');
  await p.fill('#fw', '79.6'); await p.fill('#fh', '49.75'); await p.press('#fh', 'Tab'); await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(300); const small = await size(p); assert(small[0] < before[0] - 1.5, String(small));
  await p.selectOption('#thick', '0'); await p.waitForTimeout(200); await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(200); assert((await size(p))[0] < small[0] - 0.4);
  await p.evaluate(() => document.getElementById('redo').click()); await p.waitForFunction(() => document.getElementById('busy').hidden && document.querySelector('[data-tool=undo]').disabled);
  await p.click('#dxf'); await p.fill('#real2', '1032'); await grab('#askOk'); assert.equal((await size(p))[0], 1032); assert(/±1\.2/.test(await p.textContent('#est')), await p.textContent('#est'));
  await p.click('.how:has(#count) summary'); await p.fill('#count', '10'); assert.equal(await p.inputValue('#flute'), 'C'); assert(/Flauta C/.test(await (await p.check('#dims'), grab('#dxf')))); await shot(p, 'desktop-flute');
  // No card: the four-corner fallback appears.
  const blank = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#b98'; g.fillRect(0, 0, 800, 600); return c.toDataURL('image/png').split(',')[1]; });
  await p.setInputFiles('#file2', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(blank, 'base64') }); await p.waitForSelector('[data-stage=corners]'); await shot(p, 'desktop-nocard');
  await p.setInputFiles('#file2', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') }); await p.waitForFunction(() => /JPG/.test(document.getElementById('msg').textContent));
  assert.deepEqual([...errs, ...B.errs], []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
