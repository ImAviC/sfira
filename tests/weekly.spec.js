const { test, expect, month, STORE, secondCopy } = require('./support/app');

const LEAD = { role: 'q', kits: {} };
/** Opens the weekly check and chooses an ambulance. @param {object} phone @param {{type?: string, team?: number}} [o] */
async function openWeekly(phone, { type = 'ALS', team = 2 } = {}) {
  await phone.tab('daily');
  await phone.page.click('#hf [data-v="1"]');
  await phone.page.click(`#dt [data-t="${type}"]`);
  await phone.page.click(`#dm [data-n="${team}"]`);
  await phone.page.fill('#dc', '12-345');
  await phone.page.click('#go');
}
/** @param {object} phone @param {string} key @returns {object} Locator of a kit's line. */
const kit = (phone, key) => phone.page.locator(`#wr [data-kit="${key}"]`);
/** Opens a kit. @param {object} phone @param {string} key */
const openKit = (phone, key) => kit(phone, key).locator('button').click();
/** Checks again a kit that was checked this week. It opens with the summary of that check. */
const openAgain = async (phone, key) => { await openKit(phone, key); await phone.page.click('#ag'); };
/** @param {object} phone @param {string} text @returns {object} Locator of a line on the current step. */
const line = (phone, text) => phone.page.locator('#wp .row').filter({ hasText: text });
/** Writes an expiry. @param {object} phone @param {string} name @param {string} [exp] */
const date = (phone, name, exp = month(12)) => line(phone, name).locator('.bexp').fill(exp);
/** Marks a sealed kit. A closed one gets an expiry. @param {object} phone @param {string} name @param {'closed'|'open'|'gone'} state */
async function seal(phone, name, state) {
  await line(phone, name).locator(`[data-v="${state}"]`).click();
  if (state === 'closed') await date(phone, name);
}
/** Goes on. @param {object} phone */
const next = phone => phone.page.click('#go');
/** Fills the first two steps of the kit "bag" with everything in order. @param {object} phone */
async function toStock(phone) {
  for (const name of ['אריזה א 1', 'אריזה א 2', 'אריזה ב']) await seal(phone, name, 'closed');
  await next(phone);
  await line(phone, 'כלי א').locator('.have button').first().click();
  await line(phone, 'כלי א').locator('.ask button').first().click();
  await line(phone, 'כלי ב').locator('.have button').first().click();
  await date(phone, 'כלי ב');
  await next(phone);
}
/** Checks the kit "bag" with everything in order, up to its summary. @param {object} phone */
async function fullBag(phone) { await openKit(phone, 'bag'); await toStock(phone); await phone.page.click('#wf'); await date(phone, 'מלאי א'); await next(phone); }
/** A weekly report as the sheet has it. @param {string} id @param {object} weekly - What differs. @param {object} [more] */
const report = (id, weekly, more) => ({ id, part: 'weekly', kit: 'בדיקה שבועית', no: 1, by: 'בודק/ת', ts: new Date().toISOString(), rows: [],
  weekly: { team: 1, type: 'ALS', car: '1', kit: 'bag', copy: 1, of: 7, missing: [], faults: [], expiring: [], note: '', ...weekly }, ...more });

test('a kit in order is sent once, does not look like a count, and is marked as checked', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  await fullBag(phone);
  await expect(phone.page.locator('#ds')).toContainText('6 פריטים נמצאו ✓');
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log).toHaveLength(1);
  expect(receiver.log[0]).toMatchObject({ part: 'weekly', no: 2, rows: [] });
  expect(receiver.log[0].weekly).toEqual({ team: 2, type: 'ALS', car: '12-345', kit: 'bag', copy: 1, of: 6, missing: [], faults: [], expiring: [], note: '', marks: expect.any(Object),
    exps: ['אריזה א 1', 'אריזה א 2', 'אריזה ב', 'כלי ב', 'מלאי א'].map(item => ({ item, box: '', exp: month(12) })) });
  await phone.page.click('#back');
  await expect(kit(phone, 'bag')).toContainText('✓ נבדק');
  await expect(kit(phone, 'bag')).toContainText('היום ב-');
});

test('what is missing, open, broken or about to expire reaches the report', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await seal(phone, 'אריזה א 1', 'closed');
  await date(phone, 'אריזה א 1', month(1));
  await expect(line(phone, 'אריזה א 1')).toContainText('יפוג בקרוב');
  await seal(phone, 'אריזה א 2', 'open');
  await seal(phone, 'אריזה ב', 'gone');
  await line(phone, 'אריזה ב').locator('.why').selectOption('אבד');
  await next(phone);
  await expect(phone.page.locator('#wp h2')).toHaveText('אריזה א 2');
  await line(phone, 'מלאי ב').locator('.left').fill('1');
  await line(phone, 'כלי ג').locator('.left').fill('0');
  await line(phone, 'כלי ג').locator('.why').selectOption('בתיקון');
  await next(phone);
  await line(phone, 'כלי א').locator('.have button').first().click();
  await line(phone, 'כלי א').locator('.ask button').nth(1).click();
  await line(phone, 'כלי ב').locator('.have button').nth(1).click();
  await line(phone, 'כלי ב').locator('.left').fill('1');
  await line(phone, 'כלי ב').locator('.noexp').click();
  await line(phone, 'כלי ב').locator('.why').selectOption('לא נמצא, מחפשים');
  await next(phone);
  await line(phone, 'מלאי א').locator('.left').fill('3');
  await phone.page.click('#wf');
  await date(phone, 'מלאי א', month(-1));
  await expect(line(phone, 'מלאי א')).toContainText('פג תוקף');
  await next(phone);
  await phone.page.fill('#dn', 'הערה לדוגמה');
  await phone.send();
  await expect(phone.page.locator('main')).toContainText('9 דברים להשלמה');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly).toEqual({ team: 2, type: 'ALS', car: '12-345', kit: 'bag', copy: 1, of: 8, note: 'הערה לדוגמה', marks: expect.any(Object),
    missing: [
      { item: 'אריזה ב', box: '', n: 0, std: 1, why: 'אבד', gear: true }, { item: 'מלאי ב', box: 'אריזה א 2', n: 1, std: 3, why: '', gear: false },
      { item: 'כלי ג', box: 'אריזה א 2', n: 0, std: 1, why: 'בתיקון', gear: true }, { item: 'כלי ב', box: '', n: 1, std: 2, why: 'לא נמצא, מחפשים', gear: true },
      { item: 'מלאי א', box: '', n: 3, std: 4, why: '', gear: false }],
    faults: [{ item: 'אריזה א 2', text: 'פתוחה, צריך לסגור בפלומבה או בשקית' }, { item: 'כלי א', text: 'לא חד' }],
    expiring: [{ item: 'אריזה א 1', box: '', exp: month(1) }, { item: 'מלאי א', box: '', exp: month(-1) }],
    exps: [{ item: 'אריזה א 1', box: '', exp: month(1) }, { item: 'כלי ב', box: '', exp: '' }, { item: 'מלאי א', box: '', exp: month(-1) }] });
});

test('every open line stops the check, and permanent equipment needs a reason', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  const stops = async text => { await next(phone); await expect(phone.error()).toContainText(text); };
  await stops('לסמן "סגורה", "פתוחה" או "חסרה": אריזה א 1');
  await seal(phone, 'אריזה א 1', 'gone');
  await seal(phone, 'אריזה א 2', 'closed');
  await seal(phone, 'אריזה ב', 'gone');
  await stops('לבחור מה קרה: אריזה ב');
  await line(phone, 'אריזה ב').locator('.why').selectOption('אבד');
  await next(phone);
  await expect(phone.page.locator('#wp')).not.toContainText('השאר לפי התקן');
  await line(phone, 'כלי א').locator('.have button').nth(1).click();
  await stops('לבחור מה קרה: כלי א');
  await line(phone, 'כלי א').locator('.why').selectOption('אבד');
  await stops('לסמן "יש" או "חסר": כלי ב');
  await line(phone, 'כלי ב').locator('.have button').first().click();
  await stops('לכתוב תוקף, או לסמן "לא כתוב": כלי ב');
  await line(phone, 'כלי ב').locator('.noexp').click();
  await next(phone);
  await line(phone, 'מלאי א').locator('.left').fill('1.5');
  await stops('לכתוב כמה יש: מלאי א');
  await line(phone, 'מלאי א').locator('.left').fill('');
  await phone.page.click('#wf');
  await stops('לכתוב תוקף, או לסמן "לא כתוב": מלאי א');
});

test('filling by the standard keeps what was typed, and a low quantity is red', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await toStock(phone);
  await line(phone, 'מלאי א').locator('.mn').click();
  await expect(line(phone, 'מלאי א').locator('.left')).toHaveValue('3');
  await expect(line(phone, 'מלאי א')).toHaveClass(/short/);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי א').locator('.left')).toHaveValue('3');
  await expect(line(phone, 'מלאי ב').locator('.left')).toHaveValue('2');
  await expect(line(phone, 'מלאי ב')).not.toHaveClass(/short/);
});

test('a device that does not work is reported with what is wrong', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'device');
  await line(phone, 'מהבהב?').locator('.yn button').nth(1).click();
  await line(phone, 'מהבהב?').locator('input').fill('חלש');
  await next(phone);
  await expect(phone.error()).toContainText('לענות על השאלה: מצפצף?');
  await line(phone, 'מצפצף?').locator('.yn button').first().click();
  await next(phone);
  await phone.page.click('#wf');
  await next(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly.faults).toEqual([{ item: 'מכשיר דמה', text: 'לא מהבהב: חלש' }]);
});

test('BLS has no ALS kits, and an optional item without a standard may stay empty', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone, { type: 'BLS' });
  await expect(phone.page.locator('#wr .row')).toHaveCount(3);
  await expect(kit(phone, 'extra')).toContainText('לא חובה');
  await openKit(phone, 'extra');
  await phone.page.click('#wf');
  await next(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly).toMatchObject({ of: 0, missing: [] });
});

test('each of several kits has its own number, and the kits show how many were checked', async ({ phone, receiver }) => {
  receiver.log.push(report('x', { team: 2, kit: 'pouch', copy: 1 }));
  await phone.start();
  await openWeekly(phone);
  await expect(kit(phone, 'pouch')).toContainText('1 מתוך 3');
  await openKit(phone, 'pouch');
  await expect(phone.page.locator('#wn [data-n="1"]')).toContainText('✓ נבדק');
  await phone.page.click('#wn [data-n="2"]');
  await phone.page.click('#wf');
  await next(phone);
  await expect(phone.page.locator('#ds')).toContainText('נרתיק דמה 2');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.page.click('#back');
  await expect(kit(phone, 'pouch')).toContainText('2 מתוך 3');
});

test('a kit that someone checked says so and can be checked again, and last week does not count', async ({ phone, receiver }) => {
  receiver.log.push(report('x', { team: 2, faults: [{ item: 'כלי א', text: 'לא חד' }] }));
  await phone.start();
  await openWeekly(phone);
  await expect(kit(phone, 'bag')).toContainText('דבר אחד להשלמה');
  await openAgain(phone, 'bag');
  await expect(phone.page.locator('main')).toContainText('בודק/ת. בדיקה נוספת תחליף אותה.');
  await phone.page.click('#bk');
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 7 * 24 * 3600e3; });
  receiver.log.length = 0;
  await phone.tab('daily');
  await expect(kit(phone, 'bag').locator('button')).toHaveText('לבדיקה');
});

test('with no reception a kit is kept, survives closing the app and arrives once', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await toStock(phone);
  await phone.page.click('#wf');
  await phone.reopen();
  await phone.tab('daily');
  await expect(phone.page.locator('#wp h2')).toHaveText('תא דמה');
  await expect(line(phone, 'מלאי א').locator('.left')).toHaveValue('4');
  await date(phone, 'מלאי א');
  await next(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.reopen();
  expect(await phone.pending()).toHaveLength(1);
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('בדיקה שבועית · צוות 2 · תיק דמה');
  await phone.airplane(false);
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
  expect(receiver.log).toHaveLength(1);
});

test('two kits can be under way, and each opens where it stopped', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await seal(phone, 'אריזה א 1', 'closed');
  await phone.page.click('#bk');
  await openKit(phone, 'device');
  await phone.page.click('#bk');
  await expect(kit(phone, 'bag').locator('button')).toHaveText('המשך');
  await openKit(phone, 'bag');
  await expect(line(phone, 'אריזה א 1').locator('.y')).toHaveText('סגורה');
});

test('a receiver that does not record weekly checks leaves the report waiting', async ({ phone, receiver }) => {
  await phone.start();
  receiver.beforeHandovers = true;
  await openWeekly(phone);
  await fullBag(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  expect(await phone.pending()).toHaveLength(1);
});

test('when the phone cannot save, nothing is kept and the kit can be sent again', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  await fullBag(phone);
  await phone.page.evaluate(() => {
    const real = Storage.prototype.setItem, put = IDBObjectStore.prototype.put;
    Storage.prototype.setItem = () => { throw new Error('full'); };
    IDBObjectStore.prototype.put = () => { throw new Error('full'); };
    window.fixStorage = () => { Storage.prototype.setItem = real; IDBObjectStore.prototype.put = put; };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא הצליח לשמור');
  await phone.page.evaluate(() => window.fixStorage());
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('a kit left open overnight cannot be continued', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await toStock(phone);
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 14 * 3600e3; });
  await phone.page.click('#wf');
  await expect(phone.page.locator('#wr')).toBeVisible();
  expect((await phone.stored()).weekly.open).toEqual({});
});

test('a receiver without a weekly list shows the daily check alone', async ({ phone, receiver }) => {
  delete receiver.config.weekly;
  await phone.start(LEAD);
  await phone.tab('daily');
  await expect(phone.page.locator('#dt')).toBeVisible();
  await expect(phone.page.locator('#hf')).toHaveCount(0);
  await phone.tab('company');
  await expect(phone.page.locator('#st')).toHaveCount(0);
});

test('the lead sees what was checked this week and what to complete', async ({ phone, receiver }) => {
  const low = (n, std) => ({ item: 'מלאי א', box: '', n, std, why: '', gear: false });
  receiver.log.push(report('a', { missing: [low(1, 4)] }), report('b', { team: 3, type: 'BLS', missing: [low(3, 4), { item: 'כלי א', box: '', n: 0, std: 1, why: 'אבד', gear: true }], faults: [{ item: 'כלי ב', text: 'לא חד' }], expiring: [{ item: 'מלאי ב', box: '', exp: month(1) }], exps: [{ item: 'מלאי ב', box: '', exp: month(1) }], note: '<b>שלום</b>' }),
    report('c', { kit: 'pouch', copy: 2 }), report('d', { kit: 'device' }));
  await phone.start(LEAD);
  await phone.tab('company');
  const week = phone.page.locator('#wk'), row = n => week.locator('tbody tr').nth(n).locator('td');
  await expect(row(0)).toHaveText(['1', '✓', '1/3', '·']);
  await expect(row(2)).toHaveText(['4', '', '·', '·']);
  for (const text of ['צוותים 1, 3', 'חסרים 4', 'צוות 3 · תיק דמה · אבד', 'לא חד', month(1).split('-').reverse().join('/'), '<b>שלום</b>']) await expect(week).toContainText(text);
});

test('the lists of what is missing start closed with their number, and what the lead opened stays open', async ({ phone, receiver }) => {
  const low = item => ({ item, box: '', n: 1, std: 4, why: '', gear: false });
  receiver.log.push(report('a', { missing: [low('מלאי א'), low('מלאי ו')] }));
  await phone.start(LEAD);
  await phone.tab('company');
  const order = phone.page.locator('[data-fold="order"]'), item = order.getByText('מלאי א');
  await expect(order.locator('summary')).toHaveText('מה להזמין (2)');
  await expect(item).toBeHidden();
  await order.locator('summary').click();
  await expect(item).toBeVisible();
  // Opening the count draws the whole screen again.
  await phone.page.click('#cl');
  await expect(phone.page.locator('#op')).toBeVisible();
  await expect(item).toBeVisible();
  await order.locator('summary').click();
  await expect(item).toBeHidden();
  await order.locator('summary').click();
  await phone.tab('outbox'); await phone.tab('company');
  await expect(order).toBeVisible();
  await expect(item).toBeHidden();
});

test('the lead sees what is missing for each team, from both checks, one team at a time', async ({ phone, receiver }) => {
  const low = (item, n, std, more) => ({ item, box: '', n, std, why: '', gear: false, ...more });
  const daily = (id, team, missing, ts = new Date().toISOString()) => ({ id, part: 'daily', kit: 'בדיקה יומית', no: team, by: 'בודק/ת', ts, rows: [], daily: { team, type: 'ALS', car: '1', of: 3, missing, faults: [], also: [], note: '' } });
  receiver.log.push(report('a', { missing: [low('מלאי א', 1, 4), low('כלי א', 0, 1, { gear: true })] }), report('b', { kit: 'pouch', copy: 2, missing: [low('מלאי א', 0, 2)] }),
    report('c', { team: 3, missing: [low('<b>מלאי ב</b>', 1, 2, { box: 'אריזה א 1' })] }), report('d', { team: 2 }), daily('e', 1, [low('דבר א', 1, 3)]), daily('f', 4, [low('דבר ב', 0, 1)]));
  await phone.start(LEAD);
  await phone.tab('company');
  const card = phone.page.locator('[data-fold="teams"]'), team = n => card.locator(`[data-fold="team t|${n}"]`);
  await expect(card.locator('summary').first()).toHaveText('חוסרים לפי צוות (3)');
  await expect(team(1)).toBeHidden();
  await card.locator('summary').first().click();
  await expect(card.locator('h3')).toHaveText(['צוות 1 (3)', 'צוות 3 (1)', 'צוות 4 (1)']);
  await expect(team(1).locator('.rec').first()).toBeHidden();
  await team(1).locator('summary').click();
  await expect(team(1).locator('.from')).toHaveText(['מהבדיקה השבועית', 'מהבדיקה היומית של היום']);
  await expect(team(1).locator('.rec')).toHaveText(['מלאי אתיק דמה: 3 · נרתיק דמה 2: 2חסרים 5', 'כלי אציוד קבוע · תיק דמהחסר 1', 'דבר אחסרים 2']);
  await expect(team(3).locator('.rec').first()).toBeHidden();
  await team(3).locator('summary').click();
  await expect(team(3).locator('.rec')).toHaveText('<b>מלאי ב</b>תיק דמה · אריזה א 1חסר 1');
  await expect(team(4).locator('.from')).toHaveText('מהבדיקה היומית של היום');
});

test('weekly checks that the sheet did not send again stay off the screen when the daily ones arrive', async ({ phone, receiver }) => {
  receiver.log.push(report('a', { missing: [{ item: 'מלאי א', box: '', n: 1, std: 4, why: '', gear: false }] }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(phone.page.locator('#wk .weeks')).toBeVisible();
  await phone.tab('outbox');
  let dailyLeft = false;
  await phone.page.route(url => url.port === new URL(receiver.url).port, async route => {
    const body = route.request().postData() || '';
    if (/"action":"weekly"/.test(body)) return route.abort();
    if (/"action":"daily"/.test(body)) { await expect(phone.page.locator('#wk')).toContainText('אין חיבור לגיליון'); dailyLeft = true; }
    return route.continue();
  });
  await phone.tab('company');
  await expect(phone.page.locator('#dy')).toContainText('0 מתוך 4 צוותים בדקו');
  expect(dailyLeft).toBe(true);
  await expect(phone.page.locator('#wk')).toContainText('אין חיבור לגיליון');
  await expect(phone.page.locator('#wk .weeks')).toHaveCount(0);
});

test('daily checks that did not arrive are not taken from an earlier visit, and the list by team says so', async ({ phone, receiver }) => {
  const low = item => [{ item, box: '', n: 1, std: 4, why: '', gear: false }];
  receiver.log.push(report('a', { missing: low('מלאי א') }), { ...report('b'), part: 'daily', weekly: undefined, daily: { team: 1, type: 'ALS', car: '1', of: 3, missing: low('דבר א'), faults: [], also: [], note: '' } });
  await phone.start(LEAD);
  await phone.tab('company');
  const card = phone.page.locator('[data-fold="teams"]');
  await expect(card.locator('h3')).toHaveText('צוות 1 (2)');
  await phone.tab('outbox');
  await phone.page.route(url => url.port === new URL(receiver.url).port, route => /"action":"daily"/.test(route.request().postData() || '') ? route.abort() : route.continue());
  await phone.tab('company');
  await expect(card).toContainText('הבדיקות היומיות לא הגיעו מהגיליון.');
  await expect(card.locator('h3')).toHaveText('צוות 1 (1)');
  await expect(card).not.toContainText('דבר א');
});

test('the lead changes standards after seeing what changes, and the checks use them', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await phone.page.click('#st');
  const sent = () => receiver.lead.filter(x => x.action === 'leadStandards'), item = text => phone.page.locator('#sl .row').filter({ hasText: text });
  await expect(phone.page.locator('#go')).toBeDisabled();
  await item('דבר ב').locator('.pl').click();
  await item('דבר ב').locator('.mn').click();
  await expect(phone.page.locator('#go')).toBeDisabled();
  await item('דבר ו').locator('.pl').click();
  await item('דבר ו').locator('.switch').click();
  await phone.page.click('#sc [data-v="weekly"]');
  await phone.page.fill('#sq', 'מלאי א');
  await expect(phone.page.locator('#sl .row')).toHaveCount(2);
  await item('תיק דמה').first().locator('.left').fill('6');
  await phone.page.click('#go');
  await expect(phone.page.locator('#sr')).toContainText('שינוי של 2 פריטים');
  await expect(phone.page.locator('#sr')).toContainText('חובה, תקן 2');
  await expect(phone.page.locator('#sr')).toContainText('לא חובה, תקן 1');
  expect(sent()).toHaveLength(0);
  await phone.page.click('#go');
  await expect(phone.page.locator('#wk')).toBeVisible();
  expect(sent()[0]).toMatchObject({ action: 'leadStandards', changes: [{ check: 'daily', kit: '', item: 'דבר ו', n: 2, optional: false }, { check: 'weekly', kit: 'תיק דמה', item: 'מלאי א', n: 6, optional: false }] });
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await toStock(phone);
  await expect(line(phone, 'מלאי א')).toContainText('תקן 6');
});

test('a mandatory item needs a standard, cancelling changes nothing, and no reception is said', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await phone.page.click('#st');
  const first = phone.page.locator('#sl .row').first();
  await first.locator('.left').fill('');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('פריט חובה צריך תקן');
  await first.locator('.left').fill('5');
  await phone.page.click('#go');
  await phone.airplane(true);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('אין חיבור לגיליון');
  await phone.airplane(false);
  await phone.page.click('#cn');
  await expect(first.locator('.left')).toHaveValue('3');
  expect(receiver.lead.filter(x => x.action === 'leadStandards')).toHaveLength(0);
});

test('a new activation forgets unfinished kits and does not show earlier checks', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  await fullBag(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  receiver.log.length = 0;
  receiver.company.activation = { id: 'new', at: Date.now() + 1 };
  await phone.reopen();
  await expect.poll(async () => (await phone.stored()).crew).toBeNull();
  expect(await phone.stored()).toMatchObject({ weekly: { on: false, at: '', open: {} }, weekExps: {} });
});

test('permanent equipment in an open sealed kit is not filled in by the standard', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  for (const [name, state] of [['אריזה א 1', 'open'], ['אריזה א 2', 'closed'], ['אריזה ב', 'closed']]) await seal(phone, name, state);
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי ב').locator('.left')).toHaveValue('3');
  await expect(line(phone, 'כלי ג').locator('.left')).toHaveValue('');
});

/** Goes through the kit "bag" with the dates of the check before. @param {object} phone */
async function bagAgain(phone) {
  await openAgain(phone, 'bag');
  await expect(phone.page.locator('.fromlast')).toBeVisible();
  for (const name of ['אריזה א 1', 'אריזה א 2', 'אריזה ב']) await line(phone, name).locator('[data-v="closed"]').click();
  await expect(line(phone, 'אריזה א 1').locator('.bexp')).toHaveValue(month(12));
  await next(phone);
  for (const name of ['כלי א', 'כלי ב']) await line(phone, name).locator('.have button').first().click();
  await line(phone, 'כלי א').locator('.ask button').first().click();
  await next(phone);
}

test('expiry dates are filled in from the last check on this phone, also with no reception, and quantities are not', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await openWeekly(phone);
  await fullBag(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.reopen();
  await phone.tab('daily');
  await bagAgain(phone);
  await expect(line(phone, 'מלאי א').locator('.left')).toHaveValue('');
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי א').locator('.bexp')).toHaveValue(month(12));
  await date(phone, 'מלאי א', month(20));
  await next(phone);
  await phone.send();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log.at(-1).weekly.exps.map(x => x.exp)).toEqual([month(12), month(12), month(12), month(12), month(20)]);
});

test('dates from weeks ago on another phone are filled in, also when they arrive after the kit was opened', async ({ phone, receiver }) => {
  const exps = ['אריזה א 1', 'אריזה א 2', 'אריזה ב', 'כלי ב', 'מלאי א'].map(item => ({ item, box: '', exp: item === 'מלאי א' ? '' : month(12) }));
  receiver.log.push(report('x', { team: 2, exps }, { ts: new Date(Date.now() - 20 * 24 * 3600e3).toISOString() }));
  await phone.start();
  let release;
  await phone.page.route(url => url.port === new URL(receiver.url).port, async route => { if (/"weekly"/.test(route.request().postData()||'')) await new Promise(go => { release = go; }); await route.continue(); });
  await openWeekly(phone);
  await expect(kit(phone, 'bag').locator('button')).toHaveText('לבדיקה');
  await openKit(phone, 'bag');
  await line(phone, 'אריזה א 1').locator('[data-v="closed"]').click();
  await date(phone, 'אריזה א 1', month(5));
  await line(phone, 'אריזה א 2').locator('[data-v="closed"]').click();
  await expect(phone.page.locator('.fromlast')).toBeHidden();
  await line(phone, 'אריזה א 2').locator('.bexp').focus();
  release();
  await expect(phone.page.locator('.fromlast')).toBeVisible();
  await expect(line(phone, 'אריזה א 2').locator('.bexp')).toHaveValue(month(12));
  await expect(line(phone, 'אריזה א 1').locator('.bexp')).toHaveValue(month(5));
  await seal(phone, 'אריזה ב', 'closed');
  await next(phone);
  await line(phone, 'כלי א').locator('.have button').first().click();
  await line(phone, 'כלי א').locator('.ask button').first().click();
  await line(phone, 'כלי ב').locator('.have button').first().click();
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי א').locator('.noexp')).toHaveAttribute('aria-pressed', 'true');
  await next(phone);
  await expect(phone.page.locator('#ds')).toBeVisible();
});

test('a newer date from another phone replaces the remembered one, but not in a step already passed', async ({ phone, receiver }) => {
  const from = (id, ago, exp) => report(id, { team: 2, exps: ['אריזה א 1', 'אריזה א 2', 'אריזה ב', 'כלי ב', 'מלאי א'].map(item => ({ item, box: '', exp })) }, { ts: new Date(Date.now() - ago * 60e3).toISOString() });
  receiver.log.push(from('x', 60, month(3)));
  await phone.start();
  await openWeekly(phone);
  await expect.poll(async () => Object.keys((await phone.stored()).weekExps)).toHaveLength(1);
  await openAgain(phone, 'bag');
  for (const name of ['אריזה א 1', 'אריזה א 2', 'אריזה ב']) await line(phone, name).locator('[data-v="closed"]').click();
  await next(phone);
  await line(phone, 'כלי ב').locator('.have button').first().click();
  await expect(line(phone, 'כלי ב').locator('.bexp')).toHaveValue(month(3));
  receiver.log.push(from('y', 30, month(30)));
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(line(phone, 'כלי ב').locator('.bexp')).toHaveValue(month(30));
  await phone.page.click('#bk');
  await expect(line(phone, 'אריזה א 1').locator('.bexp')).toHaveValue(month(3));
});

test('dates that arrive in one open copy do not erase a check under way in another', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  const other = await secondCopy(phone);
  await openKit(phone, 'bag');
  await seal(phone, 'אריזה א 1', 'closed');
  receiver.log.push(report('x', { team: 2, exps: [{ item: 'מלאי א', box: '', exp: month(12) }] }));
  await other.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(async () => Object.keys((await phone.stored()).weekExps)).toHaveLength(1);
  expect(Object.keys((await phone.stored()).weekly.open)).toHaveLength(1);
});

test('a date cleared before version 21 is asked for again', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await seal(phone, 'אריזה א 1', 'closed');
  await phone.page.evaluate(key => {
    const s = JSON.parse(localStorage.getItem(key)), c = Object.values(s.weekly.open)[0];
    delete c.last; Object.values(c.marks)[0]['אריזה א 1'].exp = ''; delete s.weekExps; localStorage.setItem(key, JSON.stringify(s));
  }, STORE);
  await phone.reopen();
  await phone.tab('daily');
  await next(phone);
  await expect(phone.error()).toContainText('לכתוב תוקף, או לסמן "לא כתוב": אריזה א 1');
});

test('a new activation starts with no expiry dates', async ({ phone, receiver }) => {
  receiver.log.push(report('x', { team: 2, exps: [{ item: 'אריזה א 1', box: '', exp: month(12) }] }, { ts: new Date(Date.now() - 3600e3).toISOString() }));
  receiver.company.activation = { id: 'new', at: Date.now() - 60e3 };
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await line(phone, 'אריזה א 1').locator('[data-v="closed"]').click();
  await expect(line(phone, 'אריזה א 1').locator('.bexp')).toHaveValue('');
});

test('a receiver that keeps no expiry dates changes nothing in the check', async ({ phone, receiver }) => {
  receiver.beforeExps = true;
  await phone.start();
  await openWeekly(phone);
  await fullBag(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.page.click('#back');
  await bagAgain(phone);
});

test('the lead sees what is about to expire also from a check of an earlier week', async ({ phone, receiver }) => {
  receiver.log.push(report('x', { exps: [{ item: 'מלאי א', box: '', exp: month(1) }, { item: 'מלאי ב', box: '', exp: month(12) }] }, { ts: new Date(Date.now() - 20 * 24 * 3600e3).toISOString() }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(phone.page.locator('#wk')).toContainText('פג תוקף או יפוג בקרוב');
  await expect(phone.page.locator('#wk')).toContainText('מלאי א');
  await expect(phone.page.locator('#wk')).not.toContainText('מלאי ב');
});

test('opening a kit only to look does not mark it as started', async ({ phone }) => {
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await phone.page.click('#bk');
  await expect(kit(phone, 'bag').locator('button')).toHaveText('לבדיקה');
});

test('a standard that changes during a check needs a new mark, and a return to the old one is taken', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await openWeekly(phone);
  await openKit(phone, 'bag');
  for (const name of ['אריזה א 1', 'אריזה א 2', 'אריזה ב']) await seal(phone, name, 'closed');
  await next(phone);
  await line(phone, 'כלי ב').locator('.have button').first().click();
  const before = structuredClone(receiver.config);
  await phone.tab('company');
  await phone.page.click('#st');
  await phone.page.click('#sc [data-v="weekly"]');
  await phone.page.fill('#sq', 'כלי ב');
  await phone.page.locator('#sl .pl').click();
  await phone.page.click('#go');
  await phone.page.click('#go');
  await expect(phone.page.locator('#wk')).toBeVisible();
  await phone.tab('daily');
  await expect(line(phone, 'כלי ב')).toContainText('צריך 3');
  await expect(line(phone, 'כלי ב').locator('.y')).toHaveCount(0);
  receiver.config = before;
  await phone.reopen();
  await expect.poll(async () => (await phone.stored()).cfg.weekly.kits[0].parts[1].items[1].n).toBe(2);
});

test('an item that another one can stand in for is missing only when there are not enough of both', async ({ phone, receiver }) => {
  await phone.start();
  await openWeekly(phone);
  const count = async (single, reusable, open = openAgain) => {
    await open(phone, 'device');
    for (const q of ['מהבהב?', 'מצפצף?']) await line(phone, q).locator('[data-v="1"]').click();
    await next(phone);
    await line(phone, 'חלף א').locator('.left').fill('1');
    await line(phone, 'חלף רב פעמי').locator('.left').fill(String(reusable));
    await line(phone, 'תקן 2').locator('.left').fill(String(single));
  };
  await count(2, 0, openKit);
  await expect(line(phone, 'חלף רב פעמי')).toHaveClass(/short/);
  await line(phone, 'תקן 2').locator('.left').fill('3');
  await expect(line(phone, 'חלף רב פעמי')).not.toHaveClass(/short/);
  await next(phone);
  await phone.send();
  for (const [single, reusable] of [[2, 1], [2, 0], [1, 1]]) {
    await phone.page.click('#back');
    await count(single, reusable);
    await next(phone);
    await phone.send();
  }
  await expect.poll(() => receiver.log.length).toBe(4);
  expect(receiver.log.map(r => r.weekly.missing.map(m => [m.item, m.n, m.std]))).toEqual([[], [], [['חלף רב פעמי', 0, 1]], [['חלף חד פעמי', 1, 2]]]);
});

test('an item that only an ALS ambulance needs is not asked about in a BLS one', async ({ phone, receiver }) => {
  const c = structuredClone(receiver.config), item = c.weekly.kits.find(k => k.key === 'bag').parts.flatMap(p => p.items || []).find(g => g.item === 'מלאי א');
  item.als = true; receiver.config = c;
  await phone.start();
  await openWeekly(phone, { type: 'BLS' });
  await openKit(phone, 'bag');
  await toStock(phone);
  await expect(line(phone, 'מלאי א')).toHaveCount(0);
  await phone.page.click('#wf');
  await next(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly).toMatchObject({ type: 'BLS', of: 5, missing: [] });
});

test('an item that only an ALS ambulance needs is asked about in one', async ({ phone, receiver }) => {
  const c = structuredClone(receiver.config);
  c.weekly.kits.find(k => k.key === 'bag').parts.flatMap(p => p.items || []).find(g => g.item === 'מלאי א').als = true; receiver.config = c;
  await phone.start();
  await openWeekly(phone);
  await openKit(phone, 'bag');
  await toStock(phone);
  await expect(line(phone, 'מלאי א')).toHaveCount(1);
});
