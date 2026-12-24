/**
 * Screen smoke test: opens every screen of the web build at phone width and checks that it loads without an uncaught error, does not
 * run sideways off the screen and has no button without a name. Needs Playwright (`npm i -D playwright` or a global install) and a web
 * export:  npx expo export --platform web --output-dir /tmp/web && node tests/screens/smoke.cjs /tmp/web
 * (Share and notification features have no web version; their "not supported in this browser" messages are ignored.)
 */
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright is not installed: npm i -D playwright'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2];
if (!root || !fs.existsSync(root)) { console.error('Give the folder of the web export.'); process.exit(2); }
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, 'index.html'); r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
const ROUTES = ['/', '/steps', '/water', '/screen-time', '/others', '/settings', '/medicines', '/medicine-edit', '/body', '/medical', '/people', '/papers', '/measures', '/habits', '/dashboard', '/walk', '/emergency', '/profile', '/report', '/guide', '/family', '/records', '/labs', '/documents', '/insurance'];
const IGNORED = /not supported in this browser/i;
srv.listen(0, async () => {
  const port = srv.address().port; const browser = await chromium.launch(); const problems = [];
  const day = new Date().toISOString().slice(0, 10);
  const seed = { profile: { displayName: 'Test', gender: 'male', dob: '1990-01-01' }, settings: { welcomed: true }, steps: { goal: 8000, daily: { [day]: 3000 }, heightCm: 170, weightKg: 70 }, water: { goalMl: 2300, glassMl: 250, log: {} }, medicines: { items: [{ id: 'm1', name: 'Metformin', dose: '500 mg', times: ['08:00', '20:00'], startDate: '2026-01-01', active: true, alert: 'alarm', stock: 12, perDose: 1, refillAt: 5 }], log: {} } };
  for (const rt of ROUTES) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } }); const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => { if (!IGNORED.test(e.message)) errors.push(e.message.slice(0, 140)); });
    await page.addInitScript((d) => { if (!localStorage.getItem('MPT_DB_V1')) localStorage.setItem('MPT_DB_V1', JSON.stringify(d)); }, seed);
    await page.goto(`http://localhost:${port}${rt}`); await page.waitForTimeout(2000);
    const m = await page.evaluate(() => {
      const els = [...document.querySelectorAll('[role=button],[role=switch],button,[role=link]')].filter((e) => e.offsetParent !== null);
      return { over: document.documentElement.scrollWidth - window.innerWidth, unnamed: els.filter((e) => !(e.getAttribute('aria-label') || e.innerText || '').trim()).length, text: document.body.innerText.trim().length };
    });
    if (errors.length) problems.push(`${rt}: ${errors[0]}`);
    if (m.over > 0) problems.push(`${rt}: runs ${m.over}px past the screen width`);
    if (m.unnamed) problems.push(`${rt}: ${m.unnamed} control(s) without a name`);
    if (!m.text) problems.push(`${rt}: blank screen`);
    console.log(`${problems.some((p) => p.startsWith(rt + ':')) ? 'FAIL' : 'ok  '} ${rt}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
  if (problems.length) { console.log('\n' + problems.join('\n')); process.exit(1); }
  console.log(`\n${ROUTES.length} screens ok`);
});
