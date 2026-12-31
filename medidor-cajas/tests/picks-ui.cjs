// node tests/picks-ui.cjs [screenshot dir] [photo X% Y% ...]  Include/exclude in the page (needs playwright, python3 with numpy + opencv-python-headless)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = process.argv[2], types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pick-')), 'p.jpg'); execFileSync('python3', [path.join(__dirname, 'render.py'), f, 1, 1, 10], { env: { ...process.env, OBJECT: '150,60,110' } }); // a purple thing against the box
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US', acceptDownloads: true }), errs = []; p.setDefaultTimeout(25000); p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(() => localStorage.getItem('sco-medidor') || localStorage.setItem('sco-medidor', '{"v":2,"size":[80,50]}')); await p.goto(`http://localhost:${srv.address().port}/`); await p.setInputFiles('#file', f); await p.waitForSelector('[data-stage=done]'); await p.waitForTimeout(400);
  const size = async () => (await p.textContent('#big')).replace(/,/g, '').match(/[\d.]+/g).map(Number), idle = async () => { await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(200); }, is = async (w, h) => { const s = await size(); assert(Math.abs(s[0] - w) < 2.5 && Math.abs(s[1] - h) < 2.5, `${s} instead of ${w},${h}`); };
  const dxf = async () => { await p.click('#next'); await p.click('#opts summary'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#dxf')]); await p.click('[data-go="2"]'); return fs.readFileSync(await d.path(), 'latin1'); };
  const shot = n => out && p.screenshot({ path: path.join(out, n + '.png'), fullPage: true });
  await is(1032, 454); await shot('pick-1'); const box = await p.locator('#cv').boundingBox(), k = Math.min((box.width - 92) / 1032, (box.height - 92) / 454), at = (X, Y) => [box.x + box.width / 2 + (X - 516) * k, box.y + box.height / 2 + (Y - 227) * k];
  // A circle drawn by hand has to survive the clicks.
  await p.click('[data-tool=hole]'); await p.mouse.move(...at(900, 180)); await p.mouse.down(); await p.mouse.move(...at(910, 180)); await p.mouse.move(...at(920, 180)); await p.mouse.up();
  await p.click('[data-tool=exclude]'); await p.mouse.click(...at(470, 420)); await idle(); await is(1032, 384); await shot('pick-2');
  const c = (await dxf()).match(/AcDbCircle\s+10\s+([\d.]+)\s+20\s+([\d.]+)(?:\s+30\s+[\d.]+)?\s+40\s+([\d.]+)/); assert(c && Math.abs(c[1] - 900) < 3 && Math.abs(c[3] - 20) < 1.5 && Math.abs(c[2] - 204) < 3, 'circle moved: ' + (c && c.slice(1)));
  await p.click('[data-tool=undo]'); await p.waitForTimeout(200); await is(1032, 454); await p.click('[data-tool=fit]');
  await p.click('[data-tool=exclude]'); await p.mouse.click(...at(470, 420)); await idle(); await is(1032, 384);
  await p.click('[data-tool=include]'); await p.mouse.click(...at(470, 420)); await idle(); await is(1032, 454); await shot('pick-3');
  await p.mouse.click(...at(300, 410)); await idle(); assert(/piso/.test(await p.textContent('#msg')), await p.textContent('#msg')); await is(1032, 454);
  assert.equal(await p.getAttribute('[data-tool=include]', 'aria-pressed'), 'true'); await p.click('[data-tool=undo]'); await p.click('[data-tool=undo]'); await p.waitForTimeout(200); await is(1032, 454); assert(await p.isHidden('#msg'));
  assert.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
