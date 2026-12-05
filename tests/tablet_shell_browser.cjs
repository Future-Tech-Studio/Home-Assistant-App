const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.FHT_PLAYWRIGHT || 'playwright');

// The tablet dashboard shell: the layout mode follows the CSS viewport,
// every card stays inside the screen without overlapping, portrait uses a
// drawer with the same navigation, and the page and room survive rotation.
const web = path.join(__dirname, '..', 'future_homes_tech_app', 'web');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const index = {
  ok: true,
  floors: [
    { name: 'Main Floor', rooms: [{ name: 'Great Room' }, { name: 'Kitchen' }, { name: 'Dining Room' }] },
    { name: 'Upstairs', rooms: [{ name: 'Bonus Room' }, { name: 'Primary Suite' }] },
  ],
};

const SIZES = [
  // [width, height, expected layout, expected flow, expected columns]
  [1440, 900, 'expanded', 'fit', '3'],
  [1280, 800, 'expanded', 'fit', '3'],
  [1180, 820, 'expanded', 'fit', '3'],
  [1024, 768, 'compact', 'fit', '3'],
  [900, 640, 'compact', 'scroll', '2'],
  [820, 1180, 'portrait', 'scroll', '2'],
  [744, 1133, 'portrait', 'scroll', '2'],
  [390, 844, 'portrait', 'scroll', '1'],
];

(async () => {
  const shots = process.env.FHT_SCREENSHOT_DIR;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/home-configurator/index') return route.fulfill({ json: index });
      if (url.pathname === '/api/weather/temperature') return route.fulfill({ json: { ok: true, temperature: 72.4, unit: '°F' } });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { ok: true } });
      const file = url.pathname === '/tablet' ? 'tablet.html' : url.pathname.slice(1);
      const full = path.join(web, file);
      if (!full.startsWith(web) || !fs.existsSync(full)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: types[path.extname(full)] || 'application/octet-stream', body: fs.readFileSync(full) });
    });
    await page.goto('http://fht.test/tablet');
    await page.waitForSelector('.dash [data-card="schedule"]');
    await page.waitForFunction(() => document.querySelectorAll('#roomList button').length || document.getElementById('roomName').textContent);
    assert.equal(await page.textContent('#roomName'), 'Kitchen', 'a new tablet starts on Kitchen');
    await page.waitForFunction(() => document.getElementById('outsideTemp').textContent.includes('72'));
    assert.equal(await page.evaluate(() => document.getElementById('hostActions').hidden), true, 'no Exit button outside Home Assistant');

    for (const [width, height, layout, flow, columns] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(350);
      const result = await page.evaluate(() => {
        const root = document.documentElement;
        const cards = [...document.querySelectorAll('.dash .card')].map((card) => {
          const box = card.getBoundingClientRect();
          return { id: card.dataset.card, left: box.left, top: box.top, right: box.right, bottom: box.bottom };
        });
        return {
          layout: root.dataset.layout,
          flow: root.dataset.flow,
          columns: root.dataset.columns,
          scrollWidth: root.scrollWidth,
          scrollHeight: document.body.scrollHeight,
          sidebarVisible: getComputedStyle(document.getElementById('sidebar')).visibility === 'visible',
          menuVisible: getComputedStyle(document.getElementById('menuButton')).display !== 'none',
          order: cards.map((card) => card.id),
          cards,
          small: [...document.querySelectorAll('.rc-tile, .ov-stat, .nav-link, .room-btn')]
            .filter((node) => node.offsetParent && getComputedStyle(node).visibility === 'visible')
            .map((node) => ({ text: node.textContent.trim(), h: node.getBoundingClientRect().height }))
            .filter((node) => node.h < 32),
        };
      });
      const label = `${width}×${height}`;
      assert.equal(result.layout, layout, `${label} layout`);
      assert.equal(result.flow, flow, `${label} flow`);
      assert.equal(result.columns, columns, `${label} columns`);
      assert.ok(result.scrollWidth <= width, `${label} scrolls sideways (${result.scrollWidth})`);
      assert.deepEqual(result.order, ['now-playing', 'tv', 'scenes', 'cameras', 'room-controls', 'overview', 'schedule'], `${label} card order`);
      assert.equal(result.sidebarVisible, layout !== 'portrait', `${label} sidebar`);
      assert.equal(result.menuVisible, layout === 'portrait', `${label} menu button`);
      assert.deepEqual(result.small, [], `${label} touch targets under 32px`);
      for (const [i, a] of result.cards.entries()) {
        assert.ok(a.left >= -0.5 && a.right <= width + 0.5, `${label} ${a.id} leaves the screen sideways`);
        if (flow === 'fit') assert.ok(a.bottom <= height + 0.5, `${label} ${a.id} is below the screen (${a.bottom})`);
        for (const b of result.cards.slice(i + 1)) {
          const overlap = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          assert.ok(!overlap, `${label} ${a.id} overlaps ${b.id}`);
        }
      }
      if (flow === 'fit') assert.ok(result.scrollHeight <= height + 1, `${label} page scrolls in fit mode`);
      if (shots) await page.screenshot({ path: `${shots}/tablet-${width}x${height}.png`, fullPage: flow === 'scroll' });
    }

    // Portrait drawer: same navigation, opens and closes, keeps the page.
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(120);
    await page.click('#menuButton');
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.drawer), 'open');
    const labels = await page.$$eval('#nav .nav-link', (links) => links.map((link) => link.textContent.trim()));
    assert.deepEqual(labels, ['Dashboard', 'Scenes', 'Rooms', 'Security', 'Cameras', 'Arm / Disarm', 'Schedules', 'Automation', 'User & Access', 'Settings']);
    if (shots) await page.screenshot({ path: `${shots}/tablet-820x1180-drawer.png` });
    await page.click('#nav [data-page="schedules"]');
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.drawer), 'closed');
    assert.equal(await page.evaluate(() => location.hash), '#/schedules');

    // Room picker remembers the choice; rotating keeps page and room.
    await page.click('#roomButton');
    await page.click('#roomList [data-room="Dining Room"]');
    assert.equal(await page.textContent('#roomName'), 'Dining Room');
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.layout), 'expanded');
    assert.equal(await page.evaluate(() => document.querySelector('#nav .nav-link.active').dataset.page), 'schedules');
    assert.equal(await page.textContent('#roomName'), 'Dining Room');
    await page.reload();
    await page.waitForSelector('#nav .nav-link.active');
    assert.equal(await page.evaluate(() => document.querySelector('#nav .nav-link.active').dataset.page), 'schedules');
    await page.waitForTimeout(200);
    assert.equal(await page.textContent('#roomName'), 'Dining Room', 'the picked room survives a reload');

    // Escape closes the room list and hands focus back to its button.
    await page.click('#nav [data-page="dashboard"]');
    await page.click('#roomButton');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('roomList').hidden), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'roomButton');

    // Pop-ups: a floating glass overlay in landscape, a bottom sheet in
    // portrait, kept open through rotation, closed by Escape and by Back.
    const popupBox = () => page.evaluate(() => {
      const dialog = document.querySelector('dialog.popup');
      const box = dialog.getBoundingClientRect();
      return { open: dialog.open, id: dialog.dataset.popup, title: document.getElementById('popupTitle').textContent, left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: innerWidth, height: innerHeight, focus: document.activeElement.className };
    });
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForTimeout(200);
    await page.click('[data-control="lights"]');
    let box = await popupBox();
    assert.equal(box.open, true);
    assert.equal(box.id, 'control:lights');
    assert.match(box.title, /^Lights · Dining Room/);
    assert.ok(box.left > 0 && box.top > 0 && box.right < box.width && box.bottom < box.height, 'landscape pop-up floats inside the screen');
    if (shots) await page.screenshot({ path: `${shots}/tablet-1180x820-popup.png` });
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(350);
    box = await popupBox();
    assert.equal(box.open, true, 'rotation keeps the pop-up open');
    assert.ok(Math.abs(box.bottom - box.height) < 1 && box.left === 0 && box.top > 0, 'portrait pop-up is a bottom sheet inside the screen');
    if (shots) await page.screenshot({ path: `${shots}/tablet-820x1180-popup.png` });
    await page.keyboard.press('Escape');
    box = await popupBox();
    assert.equal(box.open, false);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.control), 'lights', 'focus returns to the tile');
    await page.click('[data-overview="lights"]');
    assert.match((await popupBox()).title, /^Lights/);
    await page.goBack();
    await page.waitForTimeout(150);
    assert.equal((await popupBox()).open, false, 'Back closes the pop-up');
    assert.equal(await page.evaluate(() => location.hash), '#/dashboard', 'Back does not leave the page');

    assert.deepEqual(errors, []);
    console.log('Tablet shell browser checks passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
