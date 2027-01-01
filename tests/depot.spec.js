const { test, expect, month, secondCopy } = require('./support/app');

const LEAD = { role: 'q', kits: {} }, DAY = 24 * 3600e3;
/** @param {object} phone @returns {object} Locator of the company's own equipment in הפלוגה. */
const box = phone => phone.page.locator('#dp');
/** @param {object} phone @param {string} key @returns {object} Locator of the button of one of its checks. */
const button = (phone, key) => box(phone).locator(`[data-k="${key}"]`);
/** @param {object} phone @param {string} text @returns {object} Locator of a line on the current step. */
const line = (phone, text) => phone.page.locator('#wp .row').filter({ hasText: text });
/** Marks an item. @param {object} phone @param {string} name @param {boolean} there */
const mark = (phone, name, there) => line(phone, name).locator('.have button').nth(there ? 0 : 1).click();
/** Goes on. @param {object} phone */
const next = phone => phone.page.click('#go');
/** A check of the company's equipment as the sheet has it. @param {string} kit @param {number} days - How long ago. @param {object} [weekly] */
const report = (kit, days, weekly) => ({ id: `${kit}-${days}`, part: 'weekly', kit: 'בדיקה שבועית', no: 0, by: 'בודק/ת', ts: new Date(Date.now() - days * DAY).toISOString(), rows: [],
  weekly: { team: 0, type: '', car: '', kit, copy: 1, of: 4, missing: [], faults: [], expiring: [], exps: [], note: '', ...weekly } });
/** Counts everything, up to the summary. @param {object} phone @param {string} [exp] */
async function countAll(phone, exp) {
  await button(phone, 'store').click();
  for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true);
  await next(phone);
  await phone.page.click('#wf');
  if (exp) await line(phone, 'מלאי ד').locator('.bexp').fill(exp);
  await next(phone);
}

test('the lead counts the equipment of the company with no team, and it is not in the table of the teams', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('עוד לא נספרה בהפעלה הזו');
  await countAll(phone, month(1));
  await expect(phone.page.locator('#ds')).not.toContainText('צוות');
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0].weekly).toEqual({ team: 0, type: '', car: '', kit: 'store', copy: 1, of: 4, missing: [], faults: [], note: '',
    expiring: [{ item: 'מלאי ד', box: '', exp: month(1) }], exps: [{ item: 'מלאי ד', box: '', exp: month(1) }] });
  await phone.page.click('#back');
  await expect(box(phone)).toContainText('הבאה עד');
  await expect(box(phone)).toContainText('פג תוקף או יפוג בקרוב');
  await expect(box(phone)).toContainText('נבדק השבוע ✓');
  await expect(phone.page.locator('#wk')).not.toContainText('מלאי ד');
  await button(phone, 'store').click();
  for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true);
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי ד').locator('.bexp')).toHaveValue(month(1));
});

test('the weekly look takes one screen, and a missing box is shown until it is back', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 20, { missing: [{ item: 'מלאי ה', box: '', n: 3, std: 1000, why: '', gear: false }] }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('השבוע עוד לא נבדק');
  await button(phone, 'storeLook').click();
  await expect(phone.page.locator('#wp')).toContainText('לא פותחים ולא סופרים');
  await mark(phone, 'תיבה א', true);
  await mark(phone, 'תיבה ב', false);
  await next(phone);
  await expect(phone.error()).toContainText('לבחור מה קרה: תיבה ב');
  await line(phone, 'תיבה ב').locator('.why').selectOption('אבד');
  await next(phone);
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(2);
  await phone.page.click('#back');
  await expect(box(phone).locator('.rec').first()).toBeHidden();
  await box(phone).getByText('מה להשלים (2)').click();
  await expect(box(phone).locator('.rec')).toHaveCount(2);
  await expect(box(phone).locator('.rec').first()).toBeVisible();
  for (const text of ['נבדק השבוע ✓', 'תיבה ב', 'אבד', 'מלאי ה']) await expect(box(phone)).toContainText(text);
  await button(phone, 'storeLook').click();
  for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true);
  await next(phone);
  await expect(phone.saved()).toBeVisible();
  await phone.page.click('#back');
  await expect(box(phone)).not.toContainText('תיבה ב');
  await expect(box(phone)).toContainText('מלאי ה');
});

test('after a month a reminder is shown, and nothing is blocked', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 34));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('הגיע הזמן לספור. עברו 34 ימים');
  await phone.tab('count');
  await expect(phone.page.locator('#shut')).toHaveCount(0);
});

test('a full count can wait a day with no reception, and goes on where it stopped', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 5, { exps: [{ item: 'מלאי ד', box: '', exp: month(12) }] }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('האחרונה');
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await phone.tab('company');
  await expect(box(phone)).toContainText('האחרונה');
  await button(phone, 'store').click();
  await mark(phone, 'תיבה א', true);
  await phone.page.click('#up');
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 24 * 3600e3; });
  await phone.tab('daily');
  await phone.tab('company');
  await expect(button(phone, 'store')).toHaveText('המשך');
  await button(phone, 'store').click();
  await expect(line(phone, 'תיבה א').locator('.y')).toHaveCount(1);
  await mark(phone, 'תיבה ב', true);
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי ד').locator('.bexp')).toHaveValue(month(12));
  await next(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.reopen();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(2);
});

test('a count of the company never opens in the tab of the ambulances, and after 3 days it starts again', async ({ phone }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await button(phone, 'store').click();
  await mark(phone, 'תיבה א', true);
  await phone.tab('daily');
  await phone.page.click('#hf [data-v="1"]');
  await expect(phone.page.locator('#dt')).toBeVisible();
  await phone.tab('company');
  await expect(button(phone, 'store')).toHaveText('המשך');
  await button(phone, 'store').click();
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 4 * 24 * 3600e3; });
  await mark(phone, 'תיבה ב', true);
  await expect(button(phone, 'store')).toHaveText('לספירה');
});

test('a new activation forgets the earlier checks, and only the lead sees this equipment', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 5));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('האחרונה');
  receiver.company.activation = { id: 'new', at: Date.now() + 1 };
  await phone.reopen();
  await expect.poll(async () => (await phone.stored()).depot).toEqual({});
});

test('a receiver from before version 23 shows nothing about it', async ({ phone, receiver }) => {
  delete receiver.config.weekly.company;
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(phone.page.locator('#wk')).toBeVisible();
  await expect(box(phone)).toHaveCount(0);
});

test('the lead can set its standards, also above 999', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('settings');
  await phone.page.click('#st');
  await phone.page.click('#sc [data-v="weekly"]');
  await phone.page.fill('#sq', 'מלאי ה');
  await phone.page.locator('#sl .left').fill('1200');
  await phone.page.click('#go');
  await phone.page.click('#go');
  await phone.tab('company');
  await expect(box(phone)).toBeVisible();
  expect(receiver.lead.find(x => x.action === 'leadStandards').changes).toEqual([{ check: 'weekly', kit: 'ציוד דמה פלוגתי', item: 'מלאי ה', n: 1200, optional: false }]);
});

test('a newer date that arrives after the count was opened is used', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 20, { exps: [{ item: 'מלאי ד', box: '', exp: month(12) }] }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('האחרונה');
  receiver.log.push(report('store', 1, { exps: [{ item: 'מלאי ד', box: '', exp: month(6) }] }));
  let release;
  await phone.page.route(url => url.port === new URL(receiver.url).port, async route => { if (/"action":"weekly"/.test(route.request().postData() || '')) await new Promise(go => { release = go; }); await route.continue(); });
  await phone.tab('count');
  await phone.tab('company');
  await button(phone, 'store').click();
  await expect.poll(() => !!release).toBe(true);
  for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true);
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי ד').locator('.bexp')).toHaveValue(month(12));
  release();
  await expect(line(phone, 'מלאי ד').locator('.bexp')).toHaveValue(month(6));
});

test('a paused count survives another open copy, and a finished one does not come back', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  const other = await secondCopy(phone), started = async () => Object.keys((await phone.stored()).weekly.open).length;
  await phone.tab('company');
  await button(phone, 'store').click();
  await mark(phone, 'תיבה א', true);
  await phone.page.click('#up');
  const save = copy => copy.page.evaluate(() => saveLocal());
  await save(other);
  expect(await started()).toBe(1);
  await button(phone, 'store').click();
  await mark(phone, 'תיבה ב', true);
  await next(phone);
  await phone.page.click('#wf');
  await line(phone, 'מלאי ד').locator('.noexp').click();
  await next(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  await save(other);
  expect(await started()).toBe(0);
});

test('cancelling a change of standards works while the sheet is still being asked', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  let release;
  await phone.page.route(url => url.port === new URL(receiver.url).port, async route => { if (/"action":"weekly"/.test(route.request().postData() || '')) await new Promise(go => { release = go; }); await route.continue(); });
  await phone.tab('settings');
  await phone.page.click('#st');
  await phone.page.locator('#sl .pl').first().click();
  await phone.page.click('#go');
  await expect.poll(() => !!release).toBe(true);
  const reply = phone.page.waitForResponse(x => /"action":"weekly"/.test(x.request().postData() || ''));
  release();
  await reply;
  await expect(phone.page.locator('#cn')).not.toContainText('ציוד דמה פלוגתי');
  await phone.page.click('#cn');
  await expect(phone.page.locator('#sl')).toBeVisible();
});

/** Moves the clock of one open copy. @param {object} copy @param {number} ms */
const shift = (copy, ms) => copy.page.evaluate(by => { const now = Date.now; Date.now = () => now() + by; }, ms);

test('a count that expired on one screen does not delete a newer one from another copy', async ({ phone }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await button(phone, 'store').click();
  await mark(phone, 'תיבה א', true);
  const other = await secondCopy(phone);
  await shift(phone, 4 * DAY);
  await shift(other, 4 * DAY);
  await other.tab('company');
  await button(other, 'store').click();
  await mark(other, 'תיבה ב', true);
  await expect.poll(async () => Object.keys((await phone.stored()).weekly.open)).toHaveLength(1);
  await phone.tab('daily');
  await phone.tab('company');
  await expect(button(phone, 'store')).toHaveText('המשך');
  await button(phone, 'store').click();
  await expect(line(phone, 'תיבה ב').locator('.y')).toHaveCount(1);
});

test('a count that went on in another copy is shown on this screen too, and nothing is lost', async ({ phone }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await button(phone, 'store').click();
  await mark(phone, 'תיבה א', true);
  const other = await secondCopy(phone);
  await other.tab('company');
  await mark(other, 'תיבה ב', true);
  await expect(line(phone, 'תיבה ב').locator('.y')).toHaveCount(1);
  await next(other);
  await other.page.click('#wf');
  await expect(line(phone, 'מלאי ד')).toBeVisible();
  await line(phone, 'מלאי ד').locator('.noexp').click();
  await phone.page.click('#up');
  for (const name of ['תיבה א', 'תיבה ב']) await expect(line(phone, name).locator('.y')).toHaveCount(1);
});

test('a count finished in another copy closes on this screen', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  await button(phone, 'storeLook').click();
  await mark(phone, 'תיבה א', true);
  const other = await secondCopy(phone);
  await other.tab('company');
  await mark(other, 'תיבה ב', true);
  await next(other);
  await expect(other.saved()).toBeVisible();
  await expect(box(phone)).toBeVisible();
  await expect(button(phone, 'storeLook')).not.toHaveText('המשך');
  expect(receiver.log).toHaveLength(1);
});

test('a date that only another copy knew is used, also with no reception', async ({ phone, receiver }) => {
  receiver.log.push(report('store', 20, { exps: [{ item: 'מלאי ד', box: '', exp: month(12) }] }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(box(phone)).toContainText('האחרונה');
  await phone.tab('count');
  const other = await secondCopy(phone);
  await other.page.evaluate(exp => { const all = JSON.parse(localStorage.getItem('sfira.v3')); Object.assign(all.weekExps['0|store|1'], { at: new Date().toISOString(), exps: [{ item: 'מלאי ד', box: '', exp }] }); localStorage.setItem('sfira.v3', JSON.stringify(all)); }, month(6));
  await phone.airplane(true);
  await phone.tab('company');
  await button(phone, 'store').click();
  for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true);
  await next(phone);
  await phone.page.click('#wf');
  await expect(line(phone, 'מלאי ד').locator('.bexp')).toHaveValue(month(6));
});

test('a kit opens again after the clock of the phone was moved back', async ({ phone }) => {
  await phone.start(LEAD);
  await phone.tab('company');
  const look = async () => { await button(phone, 'storeLook').click(); for (const name of ['תיבה א', 'תיבה ב']) await mark(phone, name, true); await next(phone); await expect(phone.saved()).toBeVisible(); await phone.page.click('#back'); };
  await look();
  await shift(phone, -2 * 3600e3);
  await look();
});
