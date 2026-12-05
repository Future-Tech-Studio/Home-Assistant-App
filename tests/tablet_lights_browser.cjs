const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.FHT_PLAYWRIGHT || 'playwright');

// Tablet Lights: the Room Controls pop-up for the selected room and the Home
// Overview "Lights On" breakdown, using the App's own lighting endpoints.
const web = path.join(__dirname, '..', 'future_homes_tech_app', 'web');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const light = (entity_id, friendly_name, area, state, brightness, modes = ['brightness']) => ({ entity_id, friendly_name, area, floor: 'Main', state, brightness, supported_color_modes: modes });
const groups = () => [
  light('light.fht_great_room_recessed', 'Great Room Recessed Lights', 'Great Room', 'on', 191),
  light('light.fht_great_room_bookshelf', 'Great Room Bookshelf LEDs', 'Great Room', 'on', 255),
  light('light.fht_great_room_pendant', 'Great Room Pendant Lights', 'Great Room', 'on', 128),
  light('light.fht_great_room_fan', 'Great Room Fan Light', 'Great Room', 'off', null, ['onoff']),
  light('light.fht_kitchen_main', 'Kitchen Main', 'Kitchen', 'on', 200),
  light('light.fht_kitchen_island', 'Kitchen Island', 'Kitchen', 'on', 100),
  light('light.fht_kitchen_cabinet', 'Kitchen Cabinet', 'Kitchen', 'unavailable', null),
  light('light.fht_dining', 'Dining Room Chandelier', 'Dining Room', 'on', 90),
  light('binary_sensor.not_a_light', 'Door', 'Great Room', 'off', null),
];

(async () => {
  const shots = process.env.FHT_SCREENSHOT_DIR;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    const errors = [];
    const actions = [];
    let seen = 0;
    // Wait for the next request the page sends (clicks post asynchronously).
    const nextAction = async () => {
      for (let tries = 0; actions.length <= seen && tries < 100; tries += 1) await new Promise((resolve) => setTimeout(resolve, 20));
      assert.ok(actions.length > seen, 'expected a lighting action');
      return actions[seen++];
    };
    let failNext = false;
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/lighting/status') return route.fulfill({ json: { ok: true, entities: groups() } });
      if (url.pathname === '/api/lighting/action') {
        actions.push(JSON.parse(route.request().postData()));
        if (failNext) { failNext = false; return route.fulfill({ status: 502, json: { ok: false, error: 'Home Assistant is busy' } }); }
        return route.fulfill({ json: { ok: true } });
      }
      if (url.pathname === '/api/live/revision') {
        // Hold like the real long poll so the page doesn't spin.
        await new Promise((resolve) => setTimeout(resolve, url.searchParams.get('after') === '0' ? 10 : 30000));
        return route.fulfill({ json: { ok: true, revision: 7, changed: true, entity_ids: [] } }).catch(() => {});
      }
      if (url.pathname === '/api/home-configurator/index') return route.fulfill({ json: { ok: true, floors: [{ name: 'Main', rooms: [{ name: 'Great Room' }, { name: 'Kitchen' }, { name: 'Dining Room' }] }] } });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { ok: true } });
      const file = url.pathname === '/tablet' ? 'tablet.html' : url.pathname.slice(1);
      const full = path.join(web, file);
      if (!fs.existsSync(full)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: types[path.extname(full)] || 'application/octet-stream', body: fs.readFileSync(full) });
    });
    await page.goto('http://fht.test/tablet#/dashboard');
    await page.waitForFunction(() => document.querySelector('[data-stat="lights"]')?.textContent === '6');

    assert.equal(await page.textContent('#roomName'), 'Kitchen', 'a new tablet starts on Kitchen');
    await page.click('#roomButton');
    await page.click('#roomList [data-room="Great Room"]');
    // Room Controls → Lights for the Great Room.
    await page.click('[data-control="lights"]');
    assert.equal(await page.textContent('#popupTitle'), 'Lights · Great Room (4)');
    const rows = await page.$$eval('.light-row', (list) => list.map((row) => [row.querySelector('.light-name').textContent, row.querySelector('.light-value').textContent, !!row.querySelector('.glass-range')]));
    assert.deepEqual(rows, [['Bookshelf LEDs', '100%', true], ['Fan Light', 'Off', false], ['Pendant Lights', '50%', true], ['Recessed Lights', '75%', true]]);
    if (shots) await page.screenshot({ path: `${shots}/tablet-lights-1180.png` });

    await page.click('[data-id="light.fht_great_room_fan"][data-action="toggle"]');
    assert.equal(await page.getAttribute('[data-id="light.fht_great_room_fan"][data-action="toggle"]', 'aria-checked'), 'true', 'switch flips at once');
    assert.deepEqual((await nextAction()), { action: 'toggle', entity_ids: ['light.fht_great_room_fan'], brightness_pct: null });

    await page.$eval('[data-id="light.fht_great_room_pendant"][data-action="brightness"]', (range) => { range.value = '30'; range.dispatchEvent(new Event('input', { bubbles: true })); range.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(50);
    assert.deepEqual((await nextAction()), { action: 'set_brightness', entity_ids: ['light.fht_great_room_pendant'], brightness_pct: 30 });

    await page.click('[data-action="room-all"]');
    const allOff = (await nextAction());
    assert.equal(allOff.action, 'turn_off');
    assert.deepEqual(allOff.entity_ids.sort(), ['light.fht_great_room_bookshelf', 'light.fht_great_room_fan', 'light.fht_great_room_pendant', 'light.fht_great_room_recessed']);
    assert.equal(await page.textContent('[data-action="room-all"]'), 'All On');
    assert.equal(await page.textContent('[data-stat="lights"]'), '3', 'Home Overview follows');

    // A failed action puts the light back and says so.
    failNext = true;
    await page.click('[data-id="light.fht_great_room_recessed"][data-action="toggle"]');
    await page.waitForFunction(() => document.querySelector('[data-id="light.fht_great_room_recessed"][data-action="toggle"]').getAttribute('aria-checked') === 'false');
    assert.match(await page.textContent('#toast'), /didn't respond/);
    assert.equal((await nextAction()).action, 'toggle');
    await page.keyboard.press('Escape');

    // Home Overview → Lights On: rooms with lights on, room Off and All Off.
    await page.click('[data-overview="lights"]');
    assert.equal(await page.textContent('#popupTitle'), 'Lights (3 On)');
    const rooms = await page.$$eval('.room-light-row', (list) => list.map((row) => [row.querySelector('.light-name').textContent, row.querySelector('.light-count').textContent]));
    assert.deepEqual(rooms, [['Kitchen', '2 On'], ['Dining Room', '1 On']]);
    if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/tablet-lights-overview-1180.png` }); }
    await page.click('[data-action="room-off"][data-room="Dining Room"]');
    assert.deepEqual((await nextAction()), { action: 'turn_off', entity_ids: ['light.fht_dining'], brightness_pct: null });
    await page.click('.room-light-open[data-room="Kitchen"]');
    assert.equal(await page.textContent('#popupTitle'), 'Lights · Kitchen (3)');
    assert.equal(await page.isDisabled('[data-id="light.fht_kitchen_cabinet"][data-action="toggle"]'), true, 'offline light cannot be switched');
    await page.keyboard.press('Escape');
    await page.click('[data-overview="lights"]');
    await page.click('[data-action="house-off"]');
    assert.deepEqual((await nextAction()).entity_ids.sort(), ['light.fht_kitchen_island', 'light.fht_kitchen_main']);
    assert.equal(await page.textContent('.popup-body'), 'All lights are off.');
    await page.keyboard.press('Escape');

    if (shots) {
      for (const [width, height] of [[820, 1180], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        await page.click('[data-control="lights"]');
        await page.waitForTimeout(350); await page.screenshot({ path: `${shots}/tablet-lights-${width}.png` });
        await page.keyboard.press('Escape');
      }
    }
    assert.deepEqual(errors, []);
    console.log('Tablet lights browser checks passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
