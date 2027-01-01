// Counting the storage room by quantity: the lead sees how many should be there, and never a number of a kit.
const { test, expect, month } = require('./support/app');

const MEDIC = 'ערכת דמה 4', VEST = 'ערכת דמה 1', ARAN = 'ערכת דמה 2';
/** @param {string} kit @param {number} no @param {string} by @param {object} [more] @returns {object} Who holds a number, as the stand-in receiver keeps it. */
const hold = (kit, no, by, more) => ({ kit, no, part: 'drugs', by, phone: `phone-${by}`, loc: 'אתר א', at: 1, ...more });
/** @param {object} phone @param {string} k @returns {object} The card of a type of kit. */
const card = (phone, k) => phone.page.locator(`[data-of="${k}"]`);
/** @param {object} phone @returns {Promise<string[]>} The three numbers of a type: expected, counted and left. */
const sums = phone => phone.page.locator('.sums b').allInnerTexts();
/** Opens one type. @param {object} phone @param {string} k */
const open = (phone, k) => phone.page.click(`[data-k="${k}"]`);
/** Counts an open kit that has only one drug. @param {object} phone @param {string} n - How many of the drug. @param {string} [why] - The reason, when it is not as the standard says. */
async function countOpen(phone, n, why) {
  await phone.page.click('#so'); await phone.page.fill('.cnt', n); await phone.page.fill('.exp', month(20));
  if (why) await phone.page.fill('.whyt', why);
  await phone.page.click('#go'); await expect(phone.page.locator('.sums')).toBeVisible();
}
/** Reports closed kits. @param {object} phone @param {string} n @param {string} [exp] */
async function countShut(phone, n, exp = month(24)) {
  await phone.page.click('#ss'); await phone.page.fill('#qn', n); await phone.page.fill('#se', exp); await phone.page.click('#go');
}

test.beforeEach(async ({ phone, receiver }) => {
  receiver.holds.push(hold(MEDIC, 1, 'חובש א'), hold(MEDIC, 4, 'חובש ב'), hold(VEST, 2, 'מט״ב א'));
  await phone.start({ role: 'q', kits: {} });
});

test('the lead sees how many should be in the storage room, without what is registered to people', async ({ phone }) => {
  await expect(card(phone, 'medic')).toContainText('6 בפלוגה · 2 אצל חובשים');
  await expect(card(phone, 'medic')).toContainText('4 אמורים להיות במחסן');
  await expect(card(phone, 'medic')).toContainText('נספרו 0 מתוך 4');
  await expect(card(phone, 'vest')).toContainText('3 בפלוגה · 1 אצל מט״בים');
  await expect(phone.page.locator('#main, main').first()).not.toContainText('מס׳');
});

test('open kits are counted one at a time, and never get the number of a person', async ({ phone, receiver }) => {
  await open(phone, 'medic');
  await expect.poll(() => sums(phone)).toEqual(['4', '0', '4']);
  for (let i = 0; i < 4; i++) await countOpen(phone, '9');
  await expect.poll(() => sums(phone)).toEqual(['4', '4', '0']);
  await expect(phone.page.locator('.okmsg')).toHaveText('נספר הכול ✓');
  await expect(phone.page.locator('#so, #ss')).toHaveCount(0);
  await expect.poll(() => receiver.log.length).toBe(4);
  expect(receiver.log.map(r => r.no).sort()).toEqual([2, 3, 5, 6]);
  expect(receiver.log.every(r => r.loc === 'מחסן פלוגתי')).toBe(true);
});

test('what is missing in an open kit shows in the list', async ({ phone }) => {
  await open(phone, 'medic');
  await countOpen(phone, '9');
  await countOpen(phone, '7', 'נלקח');
  await expect(phone.page.locator('.rec').nth(0)).toContainText('הכול לפי התקן ✓');
  await expect(phone.page.locator('.rec').nth(1)).toContainText('פתוח 2');
  await expect(phone.page.locator('.rec').nth(1).locator('.bad')).toContainText('פריט א: חסר');
});

test('closed kits are reported by quantity and the earliest expiry', async ({ phone, receiver }) => {
  await open(phone, 'medic');
  await countShut(phone, '3', '2031-05');
  await expect.poll(() => sums(phone)).toEqual(['4', '3', '1']);
  await expect(phone.page.locator('.rec')).toContainText('3 סגורים · תוקף 05/2031');
  await expect.poll(() => receiver.log.length).toBe(3);
  expect(receiver.log.every(r => ![1, 4].includes(r.no) && r.rows[0].count === 9 && r.rows[0].reason === 'דיווח מרוכז: סגור בפלומבה או בשקית')).toBe(true);
});

test('a quantity or an expiry that is missing or wrong is not saved', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#ss');
  await phone.page.click('#go'); await expect(phone.error()).toContainText('לכתוב כמה יש');
  await phone.page.fill('#qn', '1.5'); await phone.page.click('#go'); await expect(phone.error()).toContainText('לכתוב כמה יש');
  await phone.page.fill('#qn', '5'); await phone.page.click('#go'); await expect(phone.error()).toContainText('חסר תוקף');
  await phone.page.fill('#se', month(24)); await phone.page.click('#go'); await expect(phone.error()).toContainText('נשארו רק 4');
  expect(receiver.log).toHaveLength(0);
});

test('a smaller quantity in a correction takes the others off the count', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countShut(phone, '3');
  await phone.page.click('[data-fix]'); await phone.page.fill('#qn', '1'); await phone.page.click('#go');
  await expect.poll(() => sums(phone)).toEqual(['4', '1', '3']);
  await expect.poll(() => receiver.log.length).toBe(6);
  expect(receiver.log.slice(3).map(r => r.rows[0].count)).toEqual([9, 0, 0]);
});

test('an open kit that was counted can be counted again, or taken off the count', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countOpen(phone, '9');
  await phone.page.click('[data-again]'); await phone.page.fill('.cnt', '8'); await phone.page.fill('.whyt', 'נשבר'); await phone.page.click('#go');
  await expect.poll(() => sums(phone)).toEqual(['4', '1', '3']);
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[0].no).toBe(receiver.log[1].no);
  await phone.page.click('[data-again]'); await phone.page.click('#gn');
  await expect.poll(() => sums(phone)).toEqual(['4', '0', '4']);
});

test('a new open kit never opens with the batch and expiry of another one', async ({ phone, receiver }) => {
    receiver.last = [2, 3, 5, 6].map(no => ({ kit: MEDIC, no, rows: [{ sub: '', drug: 'פריט א', batch: 'ZZ-1', exp: '2030-01' }] }));
  await phone.reopen(); await open(phone, 'medic'); await phone.page.click('#so');
  await phone.page.waitForTimeout(400);
  await expect(phone.page.locator('.batch')).toHaveValue(''); await expect(phone.page.locator('.exp')).toHaveValue('');
});

test('the storage room is counted with no reception, and sent later', async ({ phone, receiver }) => {
  await expect(card(phone, 'medic')).toBeVisible();
  await phone.readyForOffline(); await phone.airplane(true); await phone.reopen();
  await expect(card(phone, 'medic')).toContainText('4 אמורים להיות במחסן');
  await open(phone, 'medic'); await countOpen(phone, '9'); await countShut(phone, '2');
  await expect(phone.page.locator('.rec').first()).toContainText('עוד לא נשלח');
  await expect.poll(() => sums(phone)).toEqual(['4', '3', '1']);
  await phone.reopen(); await open(phone, 'medic');
  await expect.poll(() => sums(phone)).toEqual(['4', '3', '1']);
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(3);
});

test('an unfinished count goes on after the app was closed', async ({ phone }) => {
  await open(phone, 'medic'); await phone.page.click('#so'); await phone.page.fill('.cnt', '5');
  await phone.reopen();
  await expect(card(phone, 'medic')).toContainText('להמשיך ספירה');
  await open(phone, 'medic'); await expect(phone.page.locator('#so')).toHaveText('להמשיך את הספירה שהתחלת'); await phone.page.click('#so');
  await expect(phone.page.locator('.cnt')).toHaveValue('5');
});

test('a number that someone registered during the count is not used', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#so');
  const no = +(await phone.page.locator('.kit').getAttribute('data-no'));
  receiver.holds.push(hold(MEDIC, no, 'חובש ג'));
  await phone.page.fill('.cnt', '9'); await phone.page.fill('.exp', month(20));
  await phone.reopen(); await expect(card(phone, 'medic')).toContainText('3 אמורים להיות במחסן'); await open(phone, 'medic'); await phone.page.click('#so');
  await phone.page.click('#go'); await expect(phone.page.locator('.sums')).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect([no, 1, 4]).not.toContain(receiver.log[0].no);
  await expect.poll(() => sums(phone)).toEqual(['3', '1', '2']);
});

/** Makes the phone unable to save, until fixStorage() is called in the page. @param {object} phone */
const breakStorage = phone => phone.page.evaluate(() => {
  const real = Storage.prototype.setItem, put = IDBObjectStore.prototype.put;
  Storage.prototype.setItem = () => { throw new Error('full'); }; IDBObjectStore.prototype.put = () => { throw new Error('full'); };
  window.fixStorage = () => { Storage.prototype.setItem = real; IDBObjectStore.prototype.put = put; };
});
/** Makes what the phone last heard look old, so that it asks again. @param {object} phone */
const later = phone => phone.page.evaluate(() => { const real = Date.now; Date.now = () => real() + 40e3; });

test('a number that someone registered while the form was open is not used, for open and closed kits and in a correction', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#so');
  const no = +(await phone.page.locator('.kit').getAttribute('data-no'));
  await phone.page.fill('.cnt', '9'); await phone.page.fill('.exp', month(20));
  receiver.holds.push(hold(MEDIC, no, 'חובש ג')); await later(phone);
  await phone.page.click('#go'); await expect.poll(() => sums(phone)).toEqual(['3', '1', '2']);
  await expect.poll(() => receiver.log.length).toBe(1); expect(receiver.log[0].no).not.toBe(no);
  await phone.page.click('#ss'); await phone.page.fill('#qn', '2'); await phone.page.fill('#se', month(24));
  const next = [2, 3, 5, 6].filter(n => n !== no && n !== receiver.log[0].no).pop(); receiver.holds.push(hold(MEDIC, next, 'חובש ד')); await later(phone);
  await phone.page.click('#go'); await expect(phone.error()).toContainText('נשארו רק 1');
  await phone.page.fill('#qn', '1'); await phone.page.click('#go'); await expect.poll(() => sums(phone)).toEqual(['2', '2', '0']);
  await expect.poll(() => receiver.log.length).toBe(2); expect([no, next]).not.toContain(receiver.log[1].no);
  const taken = receiver.log[1].no; await phone.page.click('[data-fix]'); receiver.holds.push(hold(MEDIC, taken, 'חובש ה')); await later(phone);
  await phone.page.fill('#qn', '0'); await phone.page.click('#go'); await expect.poll(() => sums(phone)).toEqual(['1', '1', '0']);
  expect(receiver.log.filter(r => r.no === taken)).toHaveLength(1); // nothing more is written on what is now a person's
});

test('the place is not asked, because it is the storage room', async ({ phone }) => {
  await open(phone, 'medic'); await phone.page.click('#so');
  await expect(phone.page.locator('.loc')).toBeHidden(); await expect(phone.page.locator('.loc')).toHaveValue('מחסן פלוגתי');
});

test('the only kit of its type keeps the place that was chosen, and counts there', async ({ phone, receiver }) => {
  receiver.config.kits.medic.n = 1; receiver.holds = []; await phone.reopen();
  await open(phone, 'medic'); await phone.page.selectOption('.loc', 'אתר ב'); await phone.page.fill('.cnt', '9');
  await phone.reopen(); await open(phone, 'medic');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב'); await expect(phone.page.locator('.cnt')).toHaveValue('9');
  await phone.page.fill('.exp', month(20)); await phone.page.click('#go');
  await expect(card(phone, 'medic')).toContainText('נספר הכול');
  await expect.poll(() => receiver.log.map(r => r.loc)).toEqual(['אתר ב']);
  await open(phone, 'medic'); await phone.page.click('[data-again]'); await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('counts from before a new activation are not counted again', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countShut(phone, '3'); await expect.poll(() => receiver.log.length).toBe(3);
  receiver.log = []; receiver.holds = []; receiver.company = { ...receiver.company, activation: { id: 'new', at: Date.now() } };
  await phone.reopen();
  await expect(card(phone, 'medic')).toContainText('נספרו 0 מתוך 6');
  const old = await phone.page.evaluate(() => { const o = JSON.parse(localStorage.getItem('sfira.v3')); return o.records.length; });
  expect(old).toBe(3);
});

test('a person who got a number that was counted in the storage room did not count yet', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countShut(phone, '4'); await expect.poll(() => receiver.log.length).toBe(4);
  receiver.holds.push(hold(MEDIC, 2, 'חובש ג')); await phone.reopen();
  await expect(card(phone, 'medic')).toContainText('נספר הכול');
  await expect(card(phone, 'medic')).toContainText('3 אמורים להיות במחסן');
  await open(phone, 'medic'); await phone.page.click('#sx');
  await expect(phone.page.locator('.rec', { hasText: 'חובש ג' })).toContainText('לא ספר/ה');
  while (!await phone.page.locator('#tabs [data-v="company"]').isVisible()) await phone.page.click('#up'); await phone.page.click('#tabs [data-v="company"]');
  await expect(phone.page.locator('#tl-v')).toContainText('חובש ג');
});

test('another phone shows the same quantities after a correction, and does not guess what was open', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countShut(phone, '3'); await phone.page.click('[data-fix]'); await phone.page.fill('#qn', '1'); await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(6);
  // the same phone without its own reports is like another one
  await phone.context.addInitScript(() => { const o = JSON.parse(localStorage.getItem('sfira.v3') || 'null'); if (o) { o.records = []; localStorage.setItem('sfira.v3', JSON.stringify(o)); } });
  await phone.reopen(); await open(phone, 'medic');
  await expect.poll(() => sums(phone)).toEqual(['4', '1', '3']);
  await expect(phone.page.locator('.rec')).toHaveCount(1); await expect(phone.page.locator('.rec')).toContainText('נספר בטלפון אחר');
});

test('a count that was begun by number keeps its number and its place after the update', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#so'); await phone.page.fill('.cnt', '9'); await phone.page.fill('.exp', month(20));
  await phone.page.evaluate(() => { // as version 51 kept a count of a kit that a person has
    const o = JSON.parse(localStorage.getItem('sfira.v3')), [id] = Object.keys(o.draft), d = o.draft[id]; delete d.shelf;
    d.v[0] = 'אתר ב'; o.draft = { 'medic-4': d }; window.oldStore = JSON.stringify(o);
  });
  const old = await phone.page.evaluate(() => window.oldStore);
  await phone.context.addInitScript(text => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('sfira.v3', text); } }, old);
  await phone.reopen(); await open(phone, 'medic'); await phone.page.click('#so');
  await expect(phone.page.locator('.kit h2')).toContainText('מס׳ 4'); await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
  await phone.page.click('#go');
  await expect.poll(() => receiver.log.map(r => [r.no, r.loc])).toEqual([[4, 'אתר ב']]);
});

test('an open kit that was begun and then continued does not replace a closed one', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#so'); await phone.page.fill('.cnt', '9'); await phone.page.fill('.exp', month(20));
  await phone.page.click('#up'); await countShut(phone, '3'); await expect.poll(() => sums(phone)).toEqual(['4', '3', '1']);
  await phone.page.click('#so'); await expect(phone.page.locator('.cnt')).toHaveValue('9'); await expect(phone.page.locator('#gn')).toHaveCount(0);
  await phone.page.click('#go'); await expect.poll(() => sums(phone)).toEqual(['4', '4', '0']);
  await expect.poll(() => receiver.log.map(r => r.no).sort()).toEqual([2, 3, 5, 6]);
});

test('closed kits that take every number leave none for an open one, and nothing is replaced', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#so'); await phone.page.fill('.cnt', '9'); await phone.page.fill('.exp', month(20));
  await phone.page.click('#up'); await countShut(phone, '4'); await expect.poll(() => sums(phone)).toEqual(['4', '4', '0']);
  await phone.page.click('#so'); await phone.page.click('#go'); await expect(phone.error()).toContainText('כבר נספר');
  await expect.poll(() => receiver.log.length).toBe(4);
});

test('leaving the screen while the sheet is slow still saves and sends', async ({ phone, receiver }) => {
  const errors = []; phone.page.on('pageerror', e => errors.push(e.message));
  await open(phone, 'medic'); await phone.page.click('#ss'); await phone.page.fill('#qn', '2'); await phone.page.fill('#se', month(24));
  await later(phone); await phone.page.route('**/*', async (route, req) => { if ((req.postData() || '').includes('leadCount')) await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
  await phone.page.click('#go'); await phone.page.click('#up'); await phone.page.click('#up');
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(errors).toEqual([]);
});

test('when the phone cannot save, nothing is kept and the quantity can be saved again', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await phone.page.click('#ss'); await phone.page.fill('#qn', '2'); await phone.page.fill('#se', month(24));
  await breakStorage(phone); await phone.page.click('#go'); await expect(phone.error()).toContainText('לא הצליח לשמור');
  await phone.page.evaluate(() => window.fixStorage()); await phone.page.click('#go');
  await expect.poll(() => sums(phone)).toEqual(['4', '2', '2']); await expect.poll(() => receiver.log.length).toBe(2);
});

test('when there are more than expected, the lead says who brought one back', async ({ phone, receiver }) => {
  await open(phone, 'medic'); await countShut(phone, '4');
  await expect(phone.page.locator('#ss')).toHaveCount(0);
  await phone.page.click('#sx');
  await expect(phone.page.locator('.rec')).toHaveCount(2);
  await phone.page.click('.rec:has-text("חובש ב") button');
  await expect(phone.page.locator('.note:not(.hidden)')).toContainText('לרשום ש-חובש ב החזיר/ה');
  await phone.page.click('#ry');
  await expect.poll(() => sums(phone)).toEqual(['5', '4', '1']);
  expect(receiver.lead.at(-1)).toMatchObject({ action: 'leadFree', kit: MEDIC, no: 4, parts: ['drugs'], from: 'חובש ב' });
});

test('of an אר״ן bag only the drugs come back, because the bag belongs to the ambulance', async ({ phone, receiver }) => {
  receiver.holds.push(hold(ARAN, 2, 'מט״ב א'), hold(ARAN, 2, 'מט״ב א', { part: 'bag' }), hold(VEST, 2, 'מט״ב א', { part: 'bag' }));
  await open(phone, 'aran'); await phone.page.click('#sx'); await phone.page.click('[data-i="0"]'); await phone.page.click('#ry');
  await expect(phone.page.locator('.sums')).toBeVisible();
  expect(receiver.lead.at(-1).parts).toEqual(['drugs']);
  await phone.page.click('#up'); await open(phone, 'vest'); await phone.page.click('#sx'); await phone.page.click('[data-i="0"]'); await phone.page.click('#ry');
  await expect(phone.page.locator('.sums')).toBeVisible();
  expect(receiver.lead.at(-1).parts.sort()).toEqual(['bag', 'drugs']);
});

test('kits that are always closed are counted by quantity first', async ({ phone, receiver }) => {
  receiver.config.kits.tisp.groups[0].closed = true; await phone.reopen();
  await open(phone, 'tisp');
  await expect(phone.page.locator('.primary')).toHaveId('ss');
});

test('without reception the first time, the screen says so and does not guess', async ({ phone }) => {
  await phone.context.addInitScript(() => { const o = JSON.parse(localStorage.getItem('sfira.v3') || 'null'); if (o) { o.stock = null; localStorage.setItem('sfira.v3', JSON.stringify(o)); } });
  await phone.readyForOffline(); await phone.airplane(true); await phone.reopen();
  await expect(phone.page.locator('#shelf')).toContainText('צריך קליטה בפעם הראשונה');
  await expect(phone.page.locator('[data-of]')).toHaveCount(0);
  await phone.airplane(false); await expect(card(phone, 'medic')).toContainText('4 אמורים להיות במחסן');
});
