// node tests/cost-ui.cjs [screenshot dir]  (needs playwright). A 12-6 sheet drawn on the spot: match, ECT, price, no match, manual choice.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/js/tarifas.js') return r.writeHead(200, { 'content-type': 'text/javascript' }).end('export const RATES={kraft:{C:{32:0.9,40:0.95,44:1,55:1.1}},blanco:{C:{44:1.2}}}'); const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const run = async (name, opts, scheme) => {
    const c = await b.newContext({ ...opts, colorScheme: scheme }), p = await c.newPage(), errs = [], shot = n => out && p.screenshot({ path: path.join(out, `${name}-${n}.png`), fullPage: true }); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(String(e))); await p.goto(url);
    if (opts.permissions) await c.grantPermissions(['clipboard-read', 'clipboard-write']);
    const jpg = await p.evaluate(async () => {
      const { STRUCTURES: [s] } = await import('/js/structures.js'), { cardPath, CARD } = await import('/js/card.js'), k = 2.4, c = document.createElement('canvas'); c.width = 1100 * k; c.height = 720 * k; const g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#8b98a0'; g.fillRect(0, 0, 1100, 720);
      g.fillStyle = '#c29a68'; g.beginPath(); s.outline.forEach(([x, y]) => g.lineTo(550 + y * 820 / 793, 360 + x * 443 / 432)); g.fill(); g.translate(508, 333); g.fillStyle = '#fff'; g.fillRect(0, 0, CARD.w, CARD.h); g.fillStyle = '#111'; g.fill(new Path2D(cardPath())); return c.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    const ready = () => p.waitForFunction(() => document.getElementById('app').dataset.stage === 'done' && document.getElementById('busy').hidden, null, { timeout: 25000 });
    assert(await p.isDisabled('[data-go="4"]')); await p.setInputFiles('#file', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') }); await p.waitForTimeout(150); await ready();
    await p.click('#next'); await p.click('#toCost'); assert.equal(await p.textContent('#cMatch'), '✓ Coincide'); assert.equal(await p.textContent('#cBig'), '—'); assert.match(await p.textContent('#cAsk'), /peso por caja, cajas de alto.*factor.*incrementables/); await shot('cost-empty');
    for (const [k, v] of [['#cWeight', 6], ['#cHigh', 20], ['#cSafety', 10], ['#cExtras', 0.05]]) await p.fill(k, String(v));
    assert.equal(await p.textContent('#cEct'), '44 · flauta C'); const usd = async () => +(await p.textContent('#cBig')).match(/[\d.]+/)[0], one = await usd(); assert(Math.abs(one - (0.38 + 0.05) / 0.75) < 0.03, String(one)); assert(!/lbf|1\.\d+ USD\/m/.test(await p.locator('#quote').innerText()), 'only ECT and price are in sight');
    await p.fill('#cMargin', '40'); assert(Math.abs(await usd() - one * 0.75 / 0.6) < 0.002); await p.fill('#cMargin', '25'); await p.focus('#cEctTip'); assert.match(await p.textContent('#pop'), /BCT requerido: 1,140 lbf/); await p.keyboard.press('Escape'); assert(!await p.isVisible('#pop')); await shot('cost');
    await p.selectOption('#cUnit', 'kg'); assert.equal(await p.textContent('#cBig'), '—'); assert.match(await p.textContent('#cWarn'), /Ningún grado/); await p.selectOption('#cUnit', 'lb'); await p.selectOption('#cColor', 'blanco'); assert(await usd() > one); await p.fill('#cSafety', '5'); assert.match(await p.textContent('#cWarn'), /sin prueba.*Ninguna combinación/); await p.fill('#cSafety', '10'); await p.selectOption('#cColor', 'kraft');
    await p.click('#cost summary'); await p.fill('#cTarget', '1000'); assert.match(await p.textContent('#cEctMore'), /BCT requerido: 1,000/); await p.fill('#cTarget', ''); await p.fill('#cHeight', '120'); assert.match(await p.textContent('#cWarn'), /altura/); await p.fill('#cHeight', '95');
    if (opts.permissions) { await p.click('#cCopy'); const s = await p.evaluate(() => navigator.clipboard.readText()); assert.match(s, /Estructura: 12-6[\s\S]*ECT: 44[\s\S]*Precio por caja: \$/); console.log(s); }
    for (const w of [320, 390, 1280]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'sideways scroll ' + w); if (w === 320) await shot('cost-320'); }
    // Another photo: values stay, the structure does not match, and it can still be chosen by hand.
    await p.reload(); await p.click('#demo'); await p.waitForTimeout(150); await ready(); await p.click('[data-go="4"]'); assert.equal(await p.inputValue('#cWeight'), '6'); assert.equal(await p.inputValue('#cStruct'), ''); assert.match(await p.textContent('#cAsk'), /estructura/); assert.equal(await p.textContent('#cBig'), '—');
    await p.selectOption('#cStruct', { index: 1 }); assert.match(await p.textContent('#cWarn'), /no coincide/); await shot('cost-manual'); await p.click('#cClear'); assert.equal(await p.inputValue('#cWeight'), ''); assert.equal(await p.inputValue('#cStruct'), ''); assert.deepEqual(errs, []); await c.close();
  };
  await Promise.all([run('desktop', { viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }, 'light'), run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }, 'dark')]);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
