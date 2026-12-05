const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.FHT_PLAYWRIGHT || 'playwright');

// The panel card Home Assistant loads for the Tablet dashboard: it opens an
// Ingress session, sets the cookie and frames the App's tablet page.
const script = execFileSync('python3', ['-c', `
import importlib.util, sys
spec = importlib.util.spec_from_file_location("t", "future_homes_tech_app/fht_tablet.py")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
sys.stdout.write(m.PANEL_SCRIPT)`]).toString();

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/panel.js') return route.fulfill({ contentType: 'text/javascript', body: script });
      if (url.pathname.startsWith('/api/hassio_ingress/')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>tablet</title>' });
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body><script src="/panel.js"></script></body>' });
    });
    await page.goto('http://ha.test/fht-tablet/home');
    await page.evaluate(() => {
      window.calls = [];
      const card = document.createElement('fht-tablet-panel');
      card.setConfig({ addon: 'abc_future_homes_tech_app' });
      document.body.append(card);
      card.hass = { callWS: async (message) => {
        window.calls.push(message);
        if (message.endpoint === '/addons/abc_future_homes_tech_app/info') return { ingress_url: '/api/hassio_ingress/TOKEN/' };
        if (message.endpoint === '/ingress/session') return { session: 'S1' };
        throw new Error('unexpected');
      } };
    });
    await page.waitForFunction(() => document.querySelector('fht-tablet-panel').shadowRoot.querySelector('iframe'));
    const frame = await page.evaluate(() => document.querySelector('fht-tablet-panel').shadowRoot.querySelector('iframe').getAttribute('src'));
    assert.equal(frame, '/api/hassio_ingress/TOKEN/tablet');
    // Once the page loads nothing may sit over it, or taps never reach it.
    await page.waitForFunction(() => !document.querySelector('fht-tablet-panel').shadowRoot.querySelector('.note'));
    assert.equal(await page.evaluate(() => {
      const card = document.querySelector('fht-tablet-panel');
      card.style.display = 'block';
      const box = card.getBoundingClientRect();
      return card.shadowRoot.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.tagName;
    }), 'IFRAME');
    const cookies = await page.context().cookies('http://ha.test/api/hassio_ingress/TOKEN/');
    assert.equal(cookies.find((cookie) => cookie.name === 'ingress_session')?.value, 'S1');
    assert.deepEqual(await page.evaluate(() => window.calls.map((call) => call.endpoint)), ['/addons/abc_future_homes_tech_app/info', '/ingress/session']);

    // Without access, the card explains instead of showing a blank frame.
    await page.evaluate(() => {
      const card = document.createElement('fht-tablet-panel');
      card.id = 'denied';
      card.setConfig({ addon: 'abc_future_homes_tech_app' });
      document.body.append(card);
      card.hass = { callWS: async () => { throw { code: 'unauthorized', message: 'Unauthorized' }; } };
    });
    await page.waitForFunction(() => /can't open/.test(document.getElementById('denied').shadowRoot.querySelector('.note').textContent));
    assert.deepEqual(errors, []);
    console.log('Tablet panel browser checks passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
