const { test, expect, month } = require('./support/app');
const { personal } = require('./support/kits');

const LEAD = { role: 'q', kits: {} }, DAY = 24 * 3600e3;
const shown = exp => exp.split('-').reverse().join('/');
const low = (item, n, std, more) => ({ item, box: '', n, std, why: '', gear: false, ...more });
/** A weekly check as the sheet has it. @param {string} id @param {object} [weekly] - What differs from a perfect one. @param {number} [days] - How long ago. */
const report = (id, weekly = {}, days = 0) => ({ id, part: 'weekly', kit: 'x', no: 1, by: 'בודק/ת', ts: new Date(Date.now() - days * DAY - 1000).toISOString(), rows: [],
  weekly: { team: 1, type: 'ALS', car: '1', kit: 'bag', copy: 1, of: 6, missing: [], faults: [], expiring: [], exps: [], note: '', ...weekly } });
/** The day of a check, as the app writes it. @param {number} days @returns {string} */
const dayText = days => new Date(Date.now() - days * DAY - 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').slice(1).map(Number).reverse().join('.');
const card = phone => phone.page.locator('#lk'), list = phone => phone.page.locator('#lkl');
const rec = (phone, text) => list(phone).locator('.fold .rec').filter({ hasText: text });
/** Opens the lead's screen, and then the list. @param {object} phone */
async function openList(phone) { await phone.start(LEAD); await phone.tab('lacks'); await phone.page.click('#lk [data-go="list"]'); }
/** Opens a group of the list. @param {object} phone @param {string} name */
const unfold = (phone, name) => list(phone).locator('summary').filter({ hasText: name }).click();

test('the card counts what is open in each state, and what expired, also from an earlier week', async ({ phone, receiver }) => {
  const past = [{ item: 'מלאי א', box: '', exp: month(-1) }, { item: 'מלאי ב', box: '', exp: month(12) }];
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)], exps: past, expiring: [past[0]] }, 20), report('b', { team: 3, faults: [{ item: 'כלי א', text: 'לא חד' }] }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(card(phone).locator('.past')).toHaveText('פריט אחד שפג תוקפו');
  await expect(card(phone).locator('.tiles div')).toHaveText(['3עוד לא טופל', '0הוזמן', '0מוכן לניפוק', '0הושלם']);
  await expect(phone.page.locator('#wk tbody td').first()).toHaveText('·'); // the table is only of this week
});

test('what is missing goes by team, since when, and what expired is on top', async ({ phone, receiver }) => {
  receiver.log.push(report('old', { missing: [low('מלאי א', 2, 4)] }, 9), report('a', { missing: [low('מלאי א', 1, 4), low('כלי א', 0, 1, { gear: true, why: 'אבד' })] }, 2),
    report('p', { kit: 'pouch', copy: 2, exps: [{ item: 'מלאי א', box: '', exp: month(-1) }, { item: 'מלאי ג', box: '', exp: month(1) }] }, 2), report('c', { team: 3, missing: [low('<b>מלאי ב</b>', 1, 2, { box: 'אריזה א 1' })] }));
  await openList(phone);
  await expect(list(phone).locator('.alarm')).toContainText('פג תוקף (1)');
  await expect(list(phone).locator('.alarm .rec')).toContainText(`צוות 1 · נרתיק דמה 2 · תוקף ${shown(month(-1))}`);
  await expect(list(phone).locator('h3')).toHaveText(['צוות 1 (4)', 'צוות 3 (1)']);
  await expect(rec(phone, 'כלי א')).toBeHidden();
  await unfold(phone, 'צוות 1');
  await expect(rec(phone, 'חסרים 3')).toContainText(`חסר מ-${dayText(9)} · 9 ימים`);
  await expect(rec(phone, 'כלי א')).toContainText('תיק דמה · ציוד קבוע · אבד');
  await expect(rec(phone, 'כלי א')).toContainText(`חסר מ-${dayText(2)} · יומיים`);
  await expect(rec(phone, 'מלאי ג')).toContainText('יפוג בקרוב');
  await unfold(phone, 'צוות 3');
  await expect(rec(phone, '<b>מלאי ב</b>')).toContainText('תיק דמה · אריזה א 1');
});

test('the lead says what is being done, and the list stays open where it was', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4), low('מלאי ב', 0, 2)] }));
  await openList(phone);
  await unfold(phone, 'צוות 1');
  await rec(phone, 'מלאי א').locator('.st').click();
  await expect(phone.page.locator('.way')).toHaveCount(4);
  await expect(phone.page.locator('.way.on')).toContainText('עוד לא טופל');
  await phone.page.click('[data-st="ordered"]');
  await expect(rec(phone, 'מלאי א').locator('.st')).toHaveText('הוזמן ▾');
  await expect(rec(phone, 'מלאי ב').locator('.st')).toHaveText('עוד לא טופל ▾');
  expect(receiver.lead.at(-1)).toMatchObject({ action: 'leadLackSet', state: 'ordered', by: 'בודק', list: [{ check: 'a', key: 'missing||מלאי א|' }] });
  await rec(phone, 'מלאי א').locator('.st').click();
  await expect(phone.page.locator('main')).toContainText('על ידי בודק');
  await phone.page.click('#up'); await phone.page.click('#up');
  await expect(card(phone).locator('.tiles .ordered')).toHaveText('1הוזמן');
});

test('completed stays until the next check, which closes it or brings it back', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4), low('מלאי ב', 0, 2)] }, 8));
  await openList(phone);
  await unfold(phone, 'צוות 1');
  for (const item of ['מלאי א', 'מלאי ב']) { await rec(phone, item).locator('.st').click(); await phone.page.click('[data-st="done"]'); await expect(rec(phone, item).locator('.st')).toHaveText('הושלם ▾'); }
  receiver.log.push(report('b', { missing: [low('מלאי ב', 0, 2)] }, -1 / 1440)); // a check from before the choice would not count
  await phone.page.click('#up'); await expect(card(phone).locator('.tiles .new')).toHaveText('1עוד לא טופל');
  await phone.page.click('#lk [data-go="list"]');
  await expect(rec(phone, 'מלאי א')).toHaveCount(0);
  await expect(rec(phone, 'מלאי ב')).toContainText(`סומן "הושלם" ב-${dayText(0)}, ועדיין חסר בבדיקה של ${dayText(0)}.`);
});

test('a search finds an item in every ambulance, and changes all of it at once', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4), low('כלי א', 0, 1)] }), report('b', { team: 3, missing: [low('מלאי א', 3, 4)] }), report('c', { team: 2, missing: [low('מלאי ב', 0, 2)] }));
  await openList(phone);
  await phone.page.click('[data-lv="item"]');
  await expect(list(phone).locator('h3')).toHaveText(['כלי א (1) · חסר 1', 'מלאי א (2) · חסרים 4', 'מלאי ב (1) · חסרים 2']);
  await phone.page.fill('#lf', 'מלאי א');
  await expect(phone.page.locator('#lf')).toBeFocused();
  await expect(list(phone).locator('.rec')).toHaveCount(2);
  await expect(list(phone).locator('.rec').first()).toContainText('צוות 1');
  await list(phone).locator('[data-all]').click();
  await expect(phone.page.locator('main')).toContainText('2 שורות: צוות 1, צוות 3');
  await phone.page.click('[data-st="ordered"]');
  await expect(list(phone).locator('.st')).toHaveText(['הוזמן ▾', 'הוזמן ▾']);
  await phone.page.fill('#lf', 'אין כזה');
  await expect(list(phone)).toContainText('אין פריט כזה ברשימה.');
  await phone.page.fill('#lf', '');
  await phone.page.click('[data-ls="new"]');
  await expect(list(phone).locator('h3')).toHaveText(['כלי א (1) · חסר 1', 'מלאי ב (1) · חסרים 2']);
});

test('a state that the sheet did not take is not shown as saved', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)] }, 1));
  await openList(phone);
  await unfold(phone, 'צוות 1');
  await rec(phone, 'מלאי א').locator('.st').click();
  await phone.airplane(true);
  await phone.page.click('[data-st="done"]');
  await expect(phone.error()).toBeVisible();
  await expect(phone.page.locator('.way.on')).toContainText('עוד לא טופל');
  await phone.airplane(false);
  receiver.log.push(report('b', { missing: [low('מלאי א', 2, 4)] }));
  await phone.page.click('[data-st="done"]');
  await expect(phone.page.locator('#toast, .toast').first()).toContainText('שורה אחת לא עודכנה');
  await expect(rec(phone, 'מלאי א')).toContainText('חסרים 2');
  await expect(rec(phone, 'מלאי א').locator('.st')).toHaveText('עוד לא טופל ▾');
});

test('a tap on a team opens all its results, and a kit that was not checked this week says so', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)], note: '<b>שלום</b>' }), report('v', { kit: 'device', of: 3 }, 8), report('other', { team: 2, missing: [low('מלאי ב', 1, 4)] }));
  await phone.start(LEAD); await phone.tab('company');
  await phone.page.click('#wk [data-crew="1"]');
  await expect(list(phone).locator('h2')).toHaveText('צוות 1');
  await expect(list(phone).locator('h3')).toHaveText(['תיק דמה · דבר אחד להשלמה', 'מכשיר דמה · עוד לא נבדק השבוע']);
  await expect(list(phone).locator('.row')).toHaveText(['נרתיק דמה 1עוד לא נבדק השבוע', 'נרתיק דמה 2עוד לא נבדק השבוע', 'נרתיק דמה 3עוד לא נבדק השבוע', 'תוספת דמהלא חובה']);
  await unfold(phone, 'תיק דמה');
  await expect(list(phone)).toContainText('5 פריטים נמצאו ✓');
  await expect(list(phone)).toContainText('<b>שלום</b>');
  await unfold(phone, 'מכשיר דמה');
  await expect(list(phone)).toContainText(`בבדיקה הקודמת, ${dayText(8)}: תקין ✓`);
  await rec(phone, 'מלאי א').locator('.st').click();
  await phone.page.click('[data-st="ready"]');
  await expect(rec(phone, 'מלאי א').locator('.st')).toHaveText('מוכן לניפוק ▾');
  await phone.page.click('#up');
  await expect(phone.page.locator('#wk .weeks')).toBeVisible();
});

test('the page says how many kits of ambulances were not checked this week', async ({ phone, receiver }) => {
  const car = (n, type) => ({ n, loc: 'אתר א', type, car: String(n), no: String(n), box: '' });
  receiver.company.cars = { on: true, rev: 1, id: 'x', last: 2, list: [car(1, 'ALS'), car(2, 'BLS')], sites: [{ loc: 'אתר א', pair: [1, 2], now: 2 }], turns: [] };
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)] }));
  await phone.start(LEAD); await phone.tab('lacks');
  await phone.page.evaluate(() => { const write = CanvasRenderingContext2D.prototype.fillText; window.written = []; CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { window.written.push(text); return write.call(this, text, ...at); }; });
  await phone.page.click('#lk [data-go="sheet"]');
  await expect(phone.page.locator('.paper').first()).toBeVisible();
  const { written, left } = await phone.page.evaluate(() => ({ written: window.written, left: notChecked() }));
  expect(left).toBeGreaterThan(1);
  expect(written.filter(t => t.includes('עוד לא נבדקו השבוע'))).toEqual([`${left} ערכות באמבולנסים עוד לא נבדקו השבוע.`]);
});

test('the page puts what expired first, and goes on to more pages when it is long', async ({ phone, receiver }) => {
  const past = [{ item: 'מלאי א', box: '', exp: month(-1) }];
  receiver.log.push(report('a', { missing: Array.from({ length: 60 }, (_, i) => low(`פריט ${i}`, 0, 1)), exps: past, faults: [{ item: 'כלי א', text: 'לא חד' }] }));
  await phone.start(LEAD); await phone.tab('lacks');
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="sheet"]');
  await expect(phone.page.locator('.paper')).toHaveCount(2);
  const [download] = await Promise.all([phone.page.waitForEvent('download'), phone.page.click('#dl')]);
  const file = require('fs').readFileSync(await download.path(), 'latin1');
  expect(file).toContain('/Count 2');
  expect(file.match(/\/Type\/Page\//g)).toHaveLength(2);
  const at = file.match(/xref\n0 \d+\n[\s\S]*?trailer/)[0].match(/^\d{10} 00000 n/gm).map(l => +l.slice(0, 10));
  at.forEach((n, i) => expect(file.slice(n, n + 10)).toContain(`${i + 1} 0 obj`));
  expect(await phone.page.evaluate(() => lackParts().map(p => p.title))).toEqual(['פג תוקף, להחליף עכשיו (1)', 'חוסרים (60)', 'לא תקין (1)']);
  await phone.page.click('#up');
  await expect(card(phone)).toBeVisible();
});

test('with no answer, or from an older receiver, nothing old is shown', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)] }));
  await phone.start(LEAD); await phone.tab('lacks');
  await expect(card(phone).locator('.tiles')).toBeVisible();
  await phone.tab('outbox');
  await phone.airplane(true);
  await phone.tab('lacks');
  await expect(card(phone)).toContainText('אין חיבור לגיליון');
  await expect(card(phone).locator('.tiles')).toHaveCount(0);
  await phone.airplane(false);
  await phone.page.route(url => url.port === new URL(receiver.url).port, route => (/"leadLacks"/.test(route.request().postData() || '') ? route.fulfill({ json: { ok: false, error: 'פעולה לא מוכרת' }, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.continue()));
  await phone.tab('outbox'); await phone.tab('lacks');
  await expect(card(phone)).toContainText('הגיליון עוד לא מכיר את רשימת החוסרים');
});

test('a personal kit is under its number and who has it now', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  receiver.holds = [{ kit: 'ערכת דמה 4', no: 2, part: 'drugs', by: 'נועם', phone: 'x', loc: 'אתר א', at: 1 }];
  receiver.log.push(report('a', { team: 0, type: '', car: '', kit: 'medic', copy: 2, person: true, whose: 'דנה', missing: [low('מלאי ו', 1, 2)] }, 8),
    report('b', { team: 0, type: '', car: '', kit: 'medic', copy: 3, person: true, whose: 'גיל', missing: [low('מלאי ו', 1, 2)] }, 8));
  await openList(phone);
  await expect(list(phone).locator('h3')).toHaveText(['ווסט דמה ב, מספר 2 · נועם (1)', 'ווסט דמה ב, מספר 3 · לא רשום לאף אחד (1)']);
});

test('a group that was opened stays open while the screen is drawn again, and closes on leaving it', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { note: 'הערה לדוגמה' }));
  await phone.start(LEAD); await phone.tab('company');
  const notes = phone.page.locator('[data-fold="notes"]'), note = notes.getByText('הערה לדוגמה');
  await expect(note).toBeHidden();
  await notes.locator('summary').click();
  await phone.page.click('#cl'); await phone.page.click('#cl-y'); // draws the whole screen again
  await expect(phone.page.locator('#op')).toBeVisible();
  await expect(note).toBeVisible();
  await phone.tab('outbox'); await phone.tab('company');
  await expect(notes).toBeVisible();
  await expect(note).toBeHidden();
});

test('the page and the list say where each shortage is, also in a kit of a person', async ({ phone, receiver }) => {
  const amb = (n, car, type, loc) => ({ n, car, type, bag: n, loc });
  receiver.company.cars = { on: true, rev: 1, id: 'x', last: 2, list: [amb(1, '1', 'ALS', 'אתר א'), amb(2, '2', 'BLS', 'אתר א')], sites: [{ loc: 'אתר א', pair: [1, 2], now: 2 }], turns: [] };
  receiver.config.weekly.kits.push(...structuredClone(personal));
  const has = (no, by, more) => ({ kit: 'ערכת דמה 4', no, part: 'drugs', by, phone: by, loc: 'אתר ב', at: 1, ...more });
  receiver.holds = [has(1, 'נועם', { unit: 3 }), has(2, 'גיל')];
  const own = (id, copy) => report(id, { team: 0, type: '', car: '', kit: 'medic', copy, person: true, whose: 'דנה', missing: [low('מלאי ו', 1, 2)] });
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4)] }), own('b', 1), own('c', 2), own('d', 3));
  // The answer about people comes last. The list waits for it, so that nothing moves later.
  let free; const gate = new Promise(done => { free = done; });
  await phone.start(LEAD);
  await phone.page.route(url => url.port === new URL(receiver.url).port, async route => { if (/"lead(Holders|People)"/.test(route.request().postData() || '')) await gate; return route.continue(); });
  await phone.tab('company');
  await expect(phone.page.locator('#wk .weeks')).toBeVisible();
  await expect(card(phone)).toContainText('בודק…');
  free();
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="sheet"]');
  const rows = () => phone.page.evaluate(() => lackParts()[0].rows.map(r => r.slice(1, 3)));
  await expect(phone.page.locator('.paper')).toBeVisible();
  expect(await rows()).toEqual([['לבנה 2 · אתר א', '2A · תיק דמה'], ['לבנה 3 · אתר ב', 'ווסט דמה ב, מספר 1 · נועם'], ['אתר ב', 'ווסט דמה ב, מספר 2 · גיל'], ['—', 'ווסט דמה ב, מספר 3 · לא רשום לאף אחד']]);
  await phone.page.click('#up');
  await phone.page.click('#lk [data-go="list"]');
  await unfold(phone, 'נועם');
  await expect(rec(phone, 'לבנה 3 · אתר ב')).toBeVisible();
  // An answer of an earlier visit never says where someone is now.
  Object.assign(receiver.holds[0], { unit: 5, loc: 'אתר ג' });
  await phone.tab('outbox'); await phone.tab('lacks');
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="sheet"]');
  expect((await rows())[1][0]).toBe('לבנה 5 · אתר ג');
});
