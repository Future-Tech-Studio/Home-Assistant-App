const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.FHT_PLAYWRIGHT || 'playwright');

// Inside Home Assistant the Tablet dashboard covers Home Assistant's sidebar
// and header (like the main App), and Exit brings them back or opens Settings.
const web = path.join(__dirname, '..', 'future_homes_tech_app', 'web');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const hostPage = `<!doctype html><html><head><meta name="theme-color" content="#ffffff"></head>
<body style="margin:0"><home-assistant><nav id="ha-sidebar" style="position:fixed;left:0;top:0;bottom:0;width:250px;background:#fff">HA</nav></home-assistant>
<iframe id="panel" src="/api/hassio_ingress/T/tablet" style="position:absolute;left:250px;top:56px;width:930px;height:764px;border:0"></iframe>
<script>window.navigations = []; window.addEventListener('location-changed', () => window.navigations.push(location.pathname));</script>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/fht-tablet/home') return route.fulfill({ contentType: 'text/html', body: hostPage });
      const isFile = url.pathname.endsWith('/tablet') || /\.(js|css|svg|png)$/.test(url.pathname);
      if (!isFile) return route.fulfill({ json: { ok: true } });
      const file = url.pathname.endsWith('/tablet') ? 'tablet.html' : path.basename(url.pathname);
      const full = path.join(web, file);
      if (!fs.existsSync(full)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: types[path.extname(full)] || 'application/octet-stream', body: fs.readFileSync(full) });
    });
    await page.goto('http://ha.test/fht-tablet/home');
    const frame = page.frameLocator('#panel');
    await frame.locator('#hostButton').waitFor();
    const fullScreen = () => page.evaluate(() => document.getElementById('panel').matches(':popover-open'));
    const frameBox = () => page.evaluate(() => { const box = document.getElementById('panel').getBoundingClientRect(); return [box.left, box.top, box.width, box.height]; });

    assert.equal(await fullScreen(), true, 'opens full screen');
    assert.deepEqual(await frameBox(), [0, 0, 1180, 820], 'covers Home Assistant');
    assert.equal(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), '#01040b');
    assert.equal((await frame.locator('#hostButton').textContent()).trim(), 'Exit');
    if (process.env.FHT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FHT_SCREENSHOT_DIR}/tablet-in-ha-fullscreen.png` });
    await frame.locator('#hostButton').click();
    if (process.env.FHT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FHT_SCREENSHOT_DIR}/tablet-in-ha-exit.png` });
    await page.keyboard.press('Escape');

    // Exit → Home Assistant menu: sidebar back, still on the dashboard.
    await frame.locator('#hostButton').click();
    await frame.locator('[data-exit="menu"]').click();
    assert.equal(await fullScreen(), false);
    assert.deepEqual(await frameBox(), [250, 56, 930, 764]);
    assert.equal(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), '#ffffff');
    assert.equal((await frame.locator('#hostButton').textContent()).trim(), 'Full Screen');
    if (process.env.FHT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FHT_SCREENSHOT_DIR}/tablet-in-ha-menu.png` });
    await frame.locator('#hostButton').click();
    assert.equal(await fullScreen(), true, 'Full Screen goes back in');

    // Exit → Settings: Home Assistant navigates to its Settings page.
    await frame.locator('#hostButton').click();
    await frame.locator('[data-exit="settings"]').click();
    assert.equal(await fullScreen(), false);
    assert.equal(await page.evaluate(() => location.pathname), '/config/dashboard');
    assert.deepEqual(await page.evaluate(() => window.navigations), ['/config/dashboard']);

    // Coming back to the Tablet dashboard (Home Assistant keeps the panel) re-enters full screen.
    await page.evaluate(() => { history.pushState(null, '', '/fht-tablet/home'); window.dispatchEvent(new CustomEvent('location-changed')); });
    assert.equal(await fullScreen(), true);

    assert.deepEqual(errors, []);
    console.log('Tablet full screen browser checks passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
