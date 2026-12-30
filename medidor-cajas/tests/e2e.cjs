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
    await p.goto(url); assert.equal(await p.getAttribute('html', 'lang'), 'es-MX'); assert(await p.isDisabled('[data-go="3"]')); await shot(p, name + '-1'); await p.click('#demo'); await p.waitForSelector('[data-stage=done]', { timeout: 25000 }); await p.waitForTimeout(400); await shot(p, name + '-2');
    const [w, h] = await size(p); console.log(name, w, h, await p.textContent('#est')); assert(Math.abs(w - 1032) < 2.5 && Math.abs(h - 384) < 2.5);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'sideways scroll');
    return { p, c, errs };
  };
  const [A, B] = await Promise.all([run('desktop-light', { viewport: { width: 1280, height: 900 }, locale: 'es-MX' }, 'light'), run('phone-dark', { ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'en-US' }, 'dark')]);
  assert.equal(await A.p.locator('#checks li').count(), 5); console.log(await A.p.locator('#check').innerText());
  const { p, errs } = A, grab = async (sel) => { const step = sel === '#dxf' ? 3 : 0, card = /stl|pdf|mf/.test(sel); if (step) await p.click('[data-go="3"]'); if (card) { await p.click('#cardB'); if (/stl/.test(sel)) await p.click('#cardD summary'); } const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); if (step) await p.click('[data-go="2"]'); if (card) await p.click('#cardD [data-close]'); return fs.readFileSync(await d.path(), 'latin1'); };
  assert(!await p.isVisible('#real') && !await p.isVisible('#fw'), 'card and tape stay inside the closed settings');
  const plain = await grab('#dxf'); assert(/LWPOLYLINE/.test(plain) && !/^AcDbLine$/m.test(plain), 'outline only is the default');
  assert(await p.isDisabled('[data-tool=crease]')); await p.click('[data-trace=both]'); await shot(p, 'desktop-both'); const dxf = await grab('#dxf');
  await p.click('[data-tool=undo]'); assert(!/^AcDbLine$/m.test(await grab('#dxf'))); await p.click('[data-trace=both]'); assert(/LWPOLYLINE/.test(dxf) && (dxf.match(/^AcDbLine$/gm) || []).length === 12, 'creases ' + (dxf.match(/^AcDbLine$/gm) || []).length); if (out) fs.writeFileSync(path.join(out, 'demo.dxf'), dxf, 'latin1');
  assert((await grab('[data-stl=full]')).length > 5000); assert(/%PDF/.test(await grab('#pdf'))); assert(/^PK/.test(await grab('#mf')));
  // The photo can be hidden, and stays hidden after a reload; the drawing and its overall dimensions remain.
  { const px = () => p.evaluate(() => { const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, k = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3]) n++; if (d[i] === 31 && d[i + 1] === 33 && d[i + 2] === 35) k++; } return [n / d.length * 4, k]; }), a = await px(); await p.uncheck('#showPhoto'); await p.waitForTimeout(100); const z = await px(); assert(a[0] > 0.5 && z[0] < 0.2 && z[1] > 1500, `${a} ${z}`); await shot(p, 'desktop-nophoto'); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('sco-medidor')).photo), false); await p.check('#showPhoto'); }
  // Tap the left panel edge, correct the scale with a tape reading, undo.
  await p.evaluate(() => scrollTo(0, 0)); const box = await p.locator('#cv').boundingBox(), before = await size(p);
  const at = (X, Y) => { const k = Math.min((box.width - 92) / 1032, (box.height - 92) / 384); return [box.x + box.width / 2 + (X - 516) * k, box.y + box.height / 2 + (Y - 192) * k]; };
  await p.mouse.click(...at(1032, 130)); await p.click('[data-tool=settings]'); assert(/384/.test(await p.locator('#what option:checked').textContent())); assert.equal(await p.inputValue('#what'), 'line'); await p.fill('#real', '388'); await p.click('#apply'); const cal = await size(p); await p.keyboard.press('Escape'); assert(Math.abs(cal[1] - 388) < 0.6 && cal[0] > before[0] + 5, String(cal));
  await p.click('[data-tool=undo]'); assert.deepEqual(await size(p), before);
  // Draw a crease, a circle; drag a corner; undo all.
  await p.waitForTimeout(300); await p.click('[data-tool=fit]');
  const drag = async (a, z) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2); await p.mouse.move(...z); await p.mouse.up(); };
  await p.click('[data-tool=hole]'); await drag(at(900, 180), at(920, 180)); await p.click('[data-tool=crease]'); await drag(at(600, 120), at(600, 260));
  const d2 = await grab('#dxf'); assert(/AcDbCircle/.test(d2) && (d2.match(/^AcDbLine$/gm) || []).length === 13); await p.evaluate(() => scrollTo(0, 0)); await p.click('[data-tool=move]'); await drag(at(1032, 384), at(1050, 384)); assert((await size(p))[0] > before[0] + 10); await shot(p, 'desktop-edit'); for (let i = 0; i < 3; i++) await p.click('[data-tool=undo]'); assert.deepEqual(await size(p), before);
  // Measured frame and card type rescale the drawing; the tape check in the dialog corrects and downloads.
  await p.click('#cardB'); assert.equal(await p.getAttribute('#fw', 'placeholder'), '80', 'the example has an exact card'); await p.fill('#fw', '84'); await p.press('#fw', 'Tab'); assert(/80 × 50/.test(await p.textContent('#frameP')), 'whole-card size must be refused');
  await p.fill('#fw', '79.6'); await p.fill('#fh', '49.75'); await p.press('#fh', 'Tab'); await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(300); const small = await size(p); assert(small[0] < before[0] - 1.5, String(small));
  await p.selectOption('#thick', '0'); await p.waitForTimeout(200); await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(200); assert((await size(p))[0] < small[0] - 0.4);
  await p.evaluate(() => document.getElementById('redo').click()); await p.waitForFunction(() => document.getElementById('busy').hidden && document.querySelector('[data-tool=undo]').disabled);
  await p.keyboard.press('Escape'); await p.click('[data-tool=settings]'); await p.selectOption('#what', 'w'); await p.fill('#real', '1032'); await p.click('#apply'); assert.equal((await size(p))[0], 1032); assert(/±1\.2/.test(await p.textContent('#est')), await p.textContent('#est'));
  await p.keyboard.press('Escape'); await p.click('#next'); assert.equal(await p.getAttribute('#app', 'data-step'), '3'); await p.selectOption('#flute', 'C'); await p.check('#dims'); await shot(p, 'desktop-3'); assert(/Flauta C/.test(await grab('#dxf')));
  // A photo of one's own: the usual printed card, 79 x 49, is assumed; paper is 80 x 50. Edits survive the change.
  { const q = B.p, own = path.join(root, 'assets/demo.jpg'), done = () => q.waitForFunction(() => document.getElementById('app').dataset.stage === 'done' && document.getElementById('busy').hidden); await q.setInputFiles('#file', own); await q.waitForTimeout(100); await done(); const a = await size(q); assert(Math.abs(a[0] - 1032 * 0.9875) < 5 && Math.abs(a[1] - 384 * 0.98) < 2.5, String(a)); await q.click('#cardB'); assert.equal(await q.getAttribute('#fw', 'placeholder'), '79'); await shot(q, 'phone-card'); await q.hover('#cardD .dh .tip'); assert(await q.isVisible('#pop')); await q.keyboard.press('Escape');
    await q.selectOption('#sym', 'none'); await q.waitForTimeout(100); await done(); await q.click('#cardB'); await q.selectOption('#thick', '0'); await done(); await q.waitForTimeout(200); const z = await size(q); assert(Math.abs(z[0] - 1031) < 4 && Math.abs(z[1] - 384) < 2.5, String(z)); console.log('own photo', a, 'as paper', z); }
  { const q = B.p; if (await q.locator('dialog[open]').count()) await q.keyboard.press('Escape'); await q.click('#next'); await q.waitForTimeout(300); await shot(q, 'phone-3'); assert(!await q.isVisible('#tools')); assert.equal(await q.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'sideways scroll'); await q.focus('.total .tip'); assert.match(await q.textContent('#pop'), /Error estimado/); await q.click('[data-go="2"]'); await q.click('[data-tool=settings]'); await shot(q, 'phone-settings'); await q.click('#setD [data-close]'); }
  // No card: the four-corner fallback appears.
  const blank = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#b98'; g.fillRect(0, 0, 800, 600); return c.toDataURL('image/png').split(',')[1]; });
  await p.setInputFiles('#file', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(blank, 'base64') }); await p.waitForSelector('[data-stage=corners]'); await shot(p, 'desktop-nocard');
  await p.setInputFiles('#file', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') }); await p.waitForFunction(() => /JPG/.test(document.getElementById('msg').textContent));
  assert.deepEqual([...errs, ...B.errs], []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
