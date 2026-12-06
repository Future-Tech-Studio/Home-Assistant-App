const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.FHT_PLAYWRIGHT || 'playwright');

(async () => {
  const html = fs.readFileSync('future_homes_tech_app/web/index.html', 'utf8');
  const catalog = { bedroom: [{ id: 'sleep', label: 'Sleep' }, { id: 'quiet', label: 'Quiet' }, { id: 'toddler', label: 'Toddler' }, { id: 'wake_up', label: 'Wake Up' }] };
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      let enabled = ['sleep'];
      const posts = { modes: [], bedroom: [], scenes: [], wake: [] };
      await page.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
        if (/\.(png|webp|jpg)$/.test(url.pathname)) return route.fulfill({ status: 404, body: '' });
        if (url.pathname === '/api/home-configurator/index') {
          return route.fulfill({ json: { ok: true, room_count: 1, house_settings: {}, floors: [{ name: 'Upstairs', floor_id: 'upstairs', rooms: [{ name: 'Bedroom 3', display_name: "Maverick's Bedroom", mode_type: 'bedroom', current_mode: 'Day' }] }] } });
        }
        if (url.pathname === '/api/room-modes') {
          if (request.method() === 'POST') {
            const body = request.postDataJSON();
            posts.modes.push(body);
            enabled = body.enabled_modes;
            return route.fulfill({ json: { ok: true, settings: { 'Bedroom 3': enabled } } });
          }
          return route.fulfill({ json: { ok: true, rooms: [{ name: 'Bedroom 3', display_name: "Maverick's Bedroom", mode_type: 'bedroom', current_mode: 'Day' }], catalog, settings: { 'Bedroom 3': enabled }, current_modes: { 'Bedroom 3': 'Day' }, house_settings: {} } });
        }
        if (url.pathname === '/api/bedroom-modes') {
          if (request.method() === 'POST') { posts.bedroom.push(request.postDataJSON()); return route.fulfill({ json: { ok: true, saved: true, settings: {} } }); }
          return route.fulfill({ json: { ok: true, settings: { 'Bedroom 3': { toddler_enabled: false, toddler_brightness: 35 } }, current_modes: { 'Bedroom 3': 'Day' }, house_mode: 'Day', armed_status: {},
            door_sensors: [{ entity_id: 'binary_sensor.bedroom_3_door', friendly_name: 'Bedroom 3 Door', area: 'Bedroom 3' }, { entity_id: 'binary_sensor.kitchen_door', friendly_name: 'Kitchen Door', area: 'Kitchen' }],
            toddler_entities: { lights: [{ entity_id: 'light.bedroom_3_lamp', friendly_name: 'Bedroom 3 Lamp', area: 'Bedroom 3' }], chimes: [{ entity_id: 'button.hall_chime_play', friendly_name: 'Hall Chime' }], sirens: [{ entity_id: 'siren.hallway_siren', friendly_name: 'Hallway Siren' }],
              inovelli_switches: [{ device_id: 'dev1', name: 'Kitchen Dimmer', effect_entity: 'select.kitchen_dimmer_led_strip_effect_effect', options: ['Off', 'Solid', 'Chase', 'Pulse'] }, { device_id: 'dev2', name: 'Hall Switch', effect_entity: 'select.hall_switch_led_strip_effect_effect', options: ['Off', 'Solid', 'Pulse'] }],
              indicator_effects: [], indicator_colors: [], indicator_brightness: [] },
            webhooks: { armed_away: false, armed_stay_kids: false } } });
        }
        if (url.pathname === '/api/room-scenes') {
          if (request.method() === 'POST') { posts.scenes.push(request.postDataJSON()); return route.fulfill({ json: { ok: true, settings: {} } }); }
          return route.fulfill({ json: { ok: true, catalog_revision: 1, scenes: enabled.map(mode => ({ area: 'Bedroom 3', mode, display_name: "Maverick's Bedroom", label: catalog.bedroom.find(item => item.id === mode)?.label || mode, settings: { targets: [], brightness_pct: 100 }, configured: false })) } });
        }
        if (url.pathname === '/api/wake-routines') {
          if (request.method() === 'POST') { posts.wake.push(request.postDataJSON()); return route.fulfill({ json: { ok: true, saved: true, activated: true, settings: {} } }); }
          return route.fulfill({ json: { ok: true, settings: {}, days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
            lights: [{ entity_id: 'light.bedroom_3_lamp', friendly_name: 'Bedroom 3 Lamp', area: 'Bedroom 3' }],
            light_groups: [{ entity_id: 'light.fht_bedroom_3_all_lights', friendly_name: 'FHT - Bedroom 3 All Lights', area: 'Bedroom 3' }],
            media_players: [], room_mode_catalog: catalog, room_mode_settings: { 'Bedroom 3': enabled }, override_targets: {} } });
        }
        if (url.pathname === '/api/home-configurator/catalog') return route.fulfill({ json: { ok: true, revision: 1, action_catalog: { light_groups: [{ entity_id: 'light.fht_bedroom_3_all_lights', friendly_name: 'FHT - Bedroom 3 All Lights', area: 'Bedroom 3' }], individual_lights: [], entity_targets: [], room_modes: [], wake_overrides: [] }, wake_catalog: {}, toddler_entities: {}, alarm_targets: [] } });
        return route.fulfill({ json: { ok: true, entities: [], floors: [], rooms: [], settings: {} } });
      });
      await page.goto('http://fht.test/');
      await page.waitForTimeout(800);
      if (width < 800) await page.locator('#mobile-nav-toggle').click();
      await page.locator('#settings-toggle').click();
      await page.locator('[data-view="room-config"]').click();
      const card = page.locator('#room-config-list [data-room-mode-card][data-area="Bedroom 3"]');
      await card.waitFor();
      const dialog = page.locator('#room-mode-dialog');
      const toddler = card.locator('[data-room-mode="toddler"]');
      assert.equal(await card.locator('[data-room-mode-configure="toddler"]').isVisible(), false, 'Gear hidden while the mode is off');
      assert.equal(await card.locator('[data-room-mode-configure="sleep"]').isVisible(), true, 'Gear shown for an enabled mode');

      // Turning a mode on saves it and opens its settings.
      await toddler.check();
      await page.waitForSelector('#room-mode-dialog[open]');
      assert.deepEqual(posts.modes.at(-1), { area: 'Bedroom 3', enabled_modes: ['sleep', 'toddler'], mode_scope: 'room' });
      assert.equal(await page.locator('#room-mode-dialog-title').innerText(), "Maverick's Bedroom · Toddler");
      await dialog.locator('[data-bedroom-mode-panel="toddler_enabled"]').waitFor({ state: 'visible' });
      assert.equal(await dialog.locator('[data-bedroom-mode-panel]:not([hidden])').count(), 1, 'Only the chosen mode panel shows');
      assert.equal(await dialog.locator('[data-bedroom-field="toddler_enabled"]').isChecked(), true);
      assert.equal(await dialog.locator('[data-bedroom-field="toddler_enabled"]').isVisible(), false, 'The mode is already on, so the pop-up has no Enabled box');
      assert.equal(await dialog.locator('.bedroom-mode-save').isVisible(), false, 'The pop-up saves on its own');
      assert.equal(await dialog.locator('.room-mode-card-header').isVisible(), false);
      assert.deepEqual(await dialog.locator('[data-bedroom-field="toddler_door_sensor"] option').evaluateAll(options => options.map(option => option.value).filter(Boolean)), ['binary_sensor.bedroom_3_door'], 'Only this bedroom\'s doors are offered');
      assert.equal(await dialog.locator('[data-bedroom-field="toddler_door_sensor"]').inputValue(), 'binary_sensor.bedroom_3_door', 'The bedroom door is monitored by default');
      for (const reveal of ['inovelli', 'chime', 'siren']) {
        assert.equal(await dialog.locator(`[data-toddler-reveal-body="${reveal}"]`).isVisible(), false, `${reveal} choices wait for their box`);
      }
      await dialog.locator('[data-bedroom-field="toddler_inovelli_enabled"]').check();
      assert.match(await dialog.locator('[data-toddler-reveal-body="inovelli"]').innerText(), /2 found/);
      assert.deepEqual(await dialog.locator('[data-bedroom-field="toddler_inovelli_effect"] option').allInnerTexts(), ['Solid', 'Chase', 'Pulse'], 'Effects come from the switches, without Off');
      await dialog.locator('[data-bedroom-field="toddler_inovelli_color"]').selectOption({ label: 'Purple' });
      await dialog.locator('[data-bedroom-field="toddler_inovelli_effect"]').selectOption('Chase');
      await dialog.locator('[data-bedroom-field="toddler_chime_enabled"]').check();
      await dialog.locator('[data-bedroom-list-field="toddler_chime_entities"]').check();
      await dialog.locator('[data-bedroom-field="toddler_siren_enabled"]').check();
      await dialog.locator('[data-bedroom-list-field="toddler_siren_entities"]').check();
      await dialog.locator('[data-bedroom-list-field="toddler_light_entities"]').first().check();
      await page.waitForFunction(() => document.querySelector('#room-mode-dialog .room-mode-enabled-count')?.textContent === 'Bedroom settings saved');
      await page.waitForTimeout(700);
      const saved = posts.bedroom.at(-1);
      assert.ok(posts.bedroom.length <= 3, `Quick edits share a save (${posts.bedroom.length} saves)`);
      assert.equal(saved.area, 'Bedroom 3');
      assert.equal(saved.settings.toddler_enabled, true);
      assert.equal(saved.settings.toddler_door_sensor, 'binary_sensor.bedroom_3_door');
      assert.deepEqual(saved.settings.toddler_light_entities, ['light.bedroom_3_lamp']);
      assert.equal(saved.settings.toddler_inovelli_enabled, true);
      assert.equal(saved.settings.toddler_inovelli_color, 191);
      assert.equal(saved.settings.toddler_inovelli_effect, 'Chase');
      assert.equal(saved.settings.toddler_chime_enabled, true);
      assert.deepEqual(saved.settings.toddler_chime_entities, ['button.hall_chime_play']);
      assert.equal(saved.settings.toddler_siren_enabled, true);
      assert.deepEqual(saved.settings.toddler_siren_entities, ['siren.hallway_siren']);
      if (process.env.FHT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FHT_SCREENSHOT_DIR}/room-mode-dialog-${width}.png` });
      await page.locator('#room-mode-dialog-close').click();
      await page.waitForFunction(() => !document.getElementById('room-mode-dialog').open);
      assert.equal(await page.locator('#room-mode-dialog-body').innerHTML(), '');
      assert.equal(await card.locator('[data-room-mode-configure="toddler"]').isVisible(), true, 'Gear shows once the mode is on');

      // The gear on an ordinary mode opens its Room Scene without toggling the checkbox.
      const modeSaves = posts.modes.length;
      await card.locator('[data-room-mode-configure="sleep"]').click();
      await page.waitForSelector('#room-mode-dialog[open]');
      assert.equal(await page.locator('#room-mode-dialog-title').innerText(), "Maverick's Bedroom · Sleep");
      await dialog.locator('.room-scene-save').waitFor();
      assert.equal(await card.locator('[data-room-mode="sleep"]').isChecked(), true);
      assert.equal(posts.modes.length, modeSaves, 'Opening settings does not re-save the modes');
      await dialog.locator('[data-schedule-field="brightness"]').evaluate(input => { input.value = '40'; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); });
      await dialog.locator('.room-scene-save').click();
      await page.waitForFunction(() => document.querySelector('#room-mode-dialog .room-scene-save')?.textContent === 'Saved');
      assert.equal(posts.scenes.at(-1).area, 'Bedroom 3');
      assert.equal(posts.scenes.at(-1).mode, 'sleep');
      assert.equal(posts.scenes.at(-1).settings.brightness_pct, 40);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('room-mode-dialog').open);

      // Turning on Wake Up opens the room's wake routine; Save posts the schedule and its actions.
      await card.locator('[data-room-mode="wake_up"]').check();
      await page.waitForSelector('#room-mode-dialog[open]');
      assert.deepEqual(posts.modes.at(-1), { area: 'Bedroom 3', enabled_modes: ['sleep', 'toddler', 'wake_up'], mode_scope: 'room' });
      assert.equal(await page.locator('#room-mode-dialog-title').innerText(), "Maverick's Bedroom · Wake Up");
      const wake = dialog.locator('[data-wake-routine][data-area="Bedroom 3"]');
      await wake.locator('.wake-routine-save').waitFor({ state: 'visible' });
      assert.equal(await wake.locator('[data-wake-field="enabled"]').isChecked(), true, 'A room without a saved routine starts enabled');
      assert.equal(await wake.locator('[data-wake-day]').count(), 7);
      assert.equal(await wake.locator('[data-wake-day="monday"]').isDisabled(), true, 'Days start off');
      // A tap anywhere in a day's cell (its name, its corners) toggles that day and no other.
      const wakeDays = () => wake.locator('[data-wake-day-enabled]').evaluateAll(boxes => boxes.map(box => box.checked));
      const tuesdayAt = await wake.locator('[data-wake-day-enabled]').evaluateAll(boxes => boxes.findIndex(box => box.dataset.wakeDayEnabled === 'tuesday'));
      const tuesday = await wake.locator('.wake-routine-day', { has: page.locator('[data-wake-day-enabled="tuesday"]') }).boundingBox();
      for (const [fx, fy] of [[0.5, 0.15], [0, 0], [1, 0], [0, 1]]) {
        const x = tuesday.x + Math.min(Math.max(tuesday.width * fx, 1), tuesday.width - 1);
        const y = tuesday.y + Math.min(Math.max(tuesday.height * fy, 1), tuesday.height - 1);
        const before = await wakeDays();
        await page.mouse.click(x, y);
        assert.deepEqual(await wakeDays(), before.map((checked, at) => (at === tuesdayAt ? !checked : checked)), 'A tap in Tuesday toggles only Tuesday');
        await page.mouse.click(x, y);
        assert.deepEqual(await wakeDays(), before);
      }
      await wake.locator('[data-wake-day-enabled="monday"]').check();
      assert.equal(await wake.locator('[data-wake-day="monday"]').isDisabled(), false);
      // The time picker opens on top of the pop-up and hands the time back to the day.
      await wake.locator('[data-wake-day="monday"]').click();
      assert.equal(await wake.locator('[data-wake-day-enabled="monday"]').isChecked(), true, 'Tapping the time leaves the day on');
      await page.waitForSelector('#climate-time-dialog[open]');
      await page.locator('#climate-time-hour').selectOption('6');
      await page.locator('#climate-time-minute').selectOption('45');
      await page.locator('#climate-time-period').selectOption('AM');
      await page.locator('#climate-time-save').click();
      await page.waitForFunction(() => !document.getElementById('climate-time-dialog').open);
      assert.equal(await page.evaluate(() => document.getElementById('room-mode-dialog').open), true, 'The pop-up stays open behind the time picker');
      assert.equal(await wake.locator('[data-wake-day="monday"]').getAttribute('data-time-value'), '06:45');
      await wake.locator('[data-wake-add-action]').selectOption('lights');
      await wake.locator('[data-wake-action-type="lights"] [data-wake-target]').first().check();
      assert.equal(await wake.evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1), true, 'The wake panel fits the pop-up');
      await wake.locator('.wake-routine-save').click();
      await page.waitForFunction(() => document.querySelector('#room-mode-dialog .wake-routine-save')?.textContent === 'Saved');
      const wakeSaved = posts.wake.at(-1);
      assert.equal(wakeSaved.area, 'Bedroom 3');
      assert.equal(wakeSaved.settings.enabled, true);
      assert.equal(wakeSaved.settings.times.monday, '06:45');
      assert.equal(wakeSaved.settings.times.tuesday, '');
      assert.deepEqual(wakeSaved.settings.actions.map(action => [action.type, action.entities]), [['lights', ['light.bedroom_3_lamp']]]);
      assert.deepEqual(wakeSaved.settings.target_entities, ['light.bedroom_3_lamp']);
      assert.equal(wakeSaved.settings.brightness_pct, 100);
      assert.equal(wakeSaved.settings.override_time, '07:00');
      if (process.env.FHT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.FHT_SCREENSHOT_DIR}/room-mode-wake-${width}.png` });
      await page.locator('#room-mode-dialog-close').click();
      await page.waitForFunction(() => !document.getElementById('room-mode-dialog').open);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow');
      assert.deepEqual(errors, []);
      console.log(`Room Modes pop-up passed at ${width}px`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
