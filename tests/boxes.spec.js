const { test, expect, month, secondCopy } = require('./support/app');
const { LEAD_CODE } = require('./support/kits');

const NOTE = 'לבקש ארגז חדש במקום הדמה', LEAD = { role: 'q', kits: {} }, DAY = 864e5;
const LIST = [[1, '11-001', 'ALS', 'אתר א', 1], [2, '11-002', 'BLS', 'אתר א', 2], [3, '11-003', 'ALS', 'אתר ב', 0]].map(([n, car, type, loc, box]) => ({ n, car, type, bag: n, loc, ...(box && { box }) }));
const SITES = [{ loc: 'אתר א', pair: [1, 2], now: 2 }, { loc: 'אתר ב', pair: [3, 5], now: 3 }];
/** Moves the company to platoons with a box in 2A and in 2B, none in 3A, and one that is left for the storage room. @param {object} receiver */
function platoons(receiver) {
  receiver.company = { ...receiver.company, cars: { on: true, rev: 1, id: 'other', last: 3, list: structuredClone(LIST), sites: structuredClone(SITES), turns: [] } };
}
/** A daily check as the sheet has it. @param {string} id @param {number} n - The ambulance. @param {object} box @param {number} [ago] - How long ago, in ms. */
const report = (id, n, box, ago = 1000) => ({ id, part: 'daily', kit: 'x', no: n, by: 'אחר/ת', ts: new Date(Date.now() - ago).toISOString(), rows: [],
  daily: { team: n, amb: n, type: LIST[n - 1].type, car: LIST[n - 1].car, of: 6, missing: [], faults: [], also: [], note: '', box } });
/** Starts the daily check of an ambulance and answers everything before the box. @param {object} phone @param {number} n */
async function toBox(phone, n) {
  await phone.tab('daily');
  await phone.page.click(`#cp [data-n="${n}"]`);
  await phone.page.click('#go');
  await phone.page.click('#da');
  for (const b of await phone.page.locator('.must .have [data-v="1"]').all()) await b.click();
  for (const b of await phone.page.locator('.must .ask:visible [data-v="1"]').all()) await b.click();
  for (const f of await phone.page.locator('#dl .left').all()) await f.fill('9');
  if (!await phone.page.locator('#bx').count()) await phone.page.click('#go');
}
/** @param {object} phone @returns {Promise<object>} What the phone knows about the company. */
const company = phone => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company);
/** Finishes a check whose box was answered. @param {object} phone */
async function finish(phone) { await phone.page.click('#go'); await expect(phone.page.locator('#ds')).toBeVisible(); await phone.page.click('#go'); await expect(phone.saved()).toBeVisible(); }

test.beforeEach(({ receiver }) => { receiver.config.kits.tisp.groups[0].closed = NOTE; });

test('a medic checks the box of a BLS ambulance in its daily check', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); await phone.reopen();
  await toBox(phone, 2);
  await expect(phone.page.locator('#bx .bst')).toHaveText(['נמצא וסגור', 'נמסר לצוות אחר', 'נפתח או ניזוק', 'לא נמצא באמבולנס']);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('מה מצב הארגז?');
  await phone.page.click('#bx [data-s="yes"]');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('חסר תוקף לארגז');
  await phone.page.fill('#bxe', month(24));
  await finish(phone);
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily).toMatchObject({ amb: 2, type: 'BLS', box: { state: 'yes', exp: month(24) } });
});

test('a box that is not there is something to complete, and says what to do', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); await phone.reopen();
  await toBox(phone, 1);
  await phone.page.click('#bx [data-s="given"]');
  await expect(phone.page.locator('#bx .note:visible')).toHaveText(`${NOTE}. עד אז הארגז רשום כחסר.`);
  await expect(phone.page.locator('#bxe')).toBeHidden();
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('ארגז תספוקתנמסר לצוות אחר');
  await phone.page.click('#go');
  await expect(phone.page.locator('main')).toContainText('דבר אחד להשלמה');
  await expect.poll(() => receiver.log[0]?.daily.box).toEqual({ state: 'given', exp: '' });
});

test('the expiry starts from the last check, also from an earlier day and with no reception', async ({ phone, receiver }) => {
  receiver.log.push(report('old', 1, { state: 'yes', exp: month(10) }, 2 * DAY));
  await phone.start(); platoons(receiver); await phone.reopen();
  await phone.tab('daily');
  await expect.poll(async () => (await phone.stored()).boxes[1]?.exp).toBe(month(10));
  await phone.readyForOffline(); await phone.airplane(true);
  await toBox(phone, 1);
  await phone.page.click('#bx [data-s="yes"]');
  await expect(phone.page.locator('#bxe')).toHaveValue(month(10));
  await expect(phone.page.locator('#bxf')).toBeVisible();
  await phone.page.fill('#bxe', month(12));
  await expect(phone.page.locator('#bxf')).toBeHidden();
  await finish(phone);
  await phone.airplane(false);
  await expect.poll(() => receiver.log.at(-1).daily.box).toEqual({ state: 'yes', exp: month(12) });
});

test('an answer about the box survives closing the app', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); await phone.reopen();
  await toBox(phone, 1);
  await phone.page.click('#bx [data-s="yes"]'); await phone.page.fill('#bxe', month(8));
  await phone.reopen(); await phone.tab('daily');
  await expect(phone.page.locator('#bx [data-s="yes"]')).toHaveClass(/on/);
  await expect(phone.page.locator('#bxe')).toHaveValue(month(8));
});

test('an ambulance without a box is not asked about one', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); await phone.reopen();
  await toBox(phone, 3);
  await expect(phone.page.locator('#ds')).toBeVisible();
  await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily.box).toBeUndefined();
});

test('a senior medic no longer carries a box, but finishes a count that began with one', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', ma: '1', mt: '3' } });
  await phone.page.click('.kit[data-kit="tisp"] .bst[data-s="yes"]');
  await expect.poll(async () => Object.keys((await phone.stored()).draft)).toContain('tisp-3');
  platoons(receiver); await phone.reopen();
  await expect(phone.page.locator('.kit[data-kit="tisp"]')).toBeVisible();
  await phone.page.fill('.kit[data-kit="tisp"] .sexp', month(9));
  for (const all of await phone.page.locator('.kit .all').all()) await all.click();
  await phone.page.click('.sy');
  for (const exp of await phone.page.locator('.kit input[type="month"]:visible').all()) await exp.fill(month(24));
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await expect(phone.page.locator('.kit')).toHaveCount(2);
  await expect(phone.page.locator('main')).toContainText('ארגזי התספוקת נבדקים בבדיקה היומית של האמבולנס.');
  expect((await phone.stored()).mine).toMatchObject({ vest: '1', aran: '1', tisp: '' });
  await phone.tab('setup');
  await expect(phone.page.locator('#mt')).toHaveCount(0);
  await phone.page.click('#un [data-u="2"]');
  await phone.save();
  await expect(phone.page.locator('.kit')).toHaveCount(2);
});

test('the lead sees each box, and one that is not in order above everything', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.log.push(report('a', 1, { state: 'yes', exp: month(20) }), report('b', 2, { state: 'no', exp: '' }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('main > *').first().locator('.alarm')).toContainText('ארגז תספוקת נפתח או ניזוק: 2B');
  await expect(phone.page.locator('#bxs')).toContainText('1 מתוך 2 נמצאו סגורים');
  await expect(phone.page.locator('#bxs .row')).toHaveCount(2);
  await expect(phone.page.locator('#bxs')).toContainText('ארגז אחד. נספר בספירת המחסן.');
  await expect(phone.page.locator('#tl')).toContainText('2 מהבדיקה היומית של האמבולנסים');
  await expect(phone.page.locator('#tl .bad', { hasText: '2B' })).toContainText('התוכן לא נכנס לסך הכול');
  await expect(phone.page.locator('#dy')).toContainText('ארגז תספוקת');
  await phone.page.click('[data-hv="no"]');
  await expect(phone.page.locator('#hr h3')).toHaveCount(3);
});

test('a box that was not checked is counted under its ambulance, and its contents never enter the total when it is open', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.log.push(report('b', 2, { state: 'no', exp: '' }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('#tl-v .rec', { hasText: 'אמבולנס 2A' })).toContainText('דמה 3');
  const data = await phone.page.evaluate(() => sheetData().kits.find(k => k.mkt === 'TEST-3').groups[0].rows[0]);
  expect(data).toMatchObject({ std: 69, count: 0 });
  expect(data.note).toContain('2B: ');
  expect(data.note).toContain('1 מהבדיקה היומית של האמבולנסים');
});

test('in the storage room only boxes that are in no ambulance are counted', async ({ phone, receiver }) => {
  receiver.config.kits.tisp.n = 4; platoons(receiver);
  await phone.start(LEAD);
  await expect(phone.page.locator('[data-of="tisp"]')).toContainText('2 אמורים להיות במחסן'); await phone.page.click('[data-k="tisp"]');
  await phone.page.click('#ss'); await phone.page.fill('#qn', '2'); await phone.page.fill('#se', month(12)); await phone.page.click('#go');
  await expect.poll(() => receiver.log.map(x => x.no).sort()).toEqual([3, 4]);
});

test('the lead gives each ambulance its box, once', async ({ phone, receiver }) => {
  platoons(receiver);
  await phone.start(LEAD); await phone.tab('company');
  await phone.page.click('#ce');
  const box = i => phone.page.locator(`.fcar[data-i="${i}"] [data-f="box"]`);
  await expect(box(0)).toHaveValue('1');
  await box(2).selectOption('1');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('אותו ארגז מופיע בשני אמבולנסים');
  await box(2).selectOption('3');
  await phone.page.click('#nx');
  await expect.poll(() => receiver.company.cars.list.map(a => a.box)).toEqual([1, 2, 3]);
});

test('by teams, or with a list that counts what is in the box, nothing changes', async ({ phone, receiver }) => {
  delete receiver.config.kits.tisp.groups[0].closed; platoons(receiver);
  receiver.company.cars.on = false;
  await phone.start({ role: 'mtb', kits: { mv: '1', mt: '3' } });
  await expect(phone.page.locator('.kit[data-kit="tisp"]')).toBeVisible();
  platoons(receiver); await phone.reopen();
  await expect(phone.page.locator('.kit[data-kit="tisp"]')).toBeVisible();
});

test('a count from before the move is not said to be from a daily check', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.log.push({ id: 'mine', kit: 'ערכת דמה 3', no: 1, by: 'אחר/ת', loc: 'אתר א', ts: new Date(Date.now() - 1000).toISOString(), rows: [{ sub: '', drug: 'פריט ג', tak: 23, count: 23, status: 'תקין' }] });
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('#tl .tally')).toContainText('1 מתוך');
  await expect(phone.page.locator('#tl')).not.toContainText('מהבדיקה היומית');
});

test('a box that the lead adds while the summary is open is asked about before sending', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); await phone.reopen();
  await toBox(phone, 3);
  await expect(phone.page.locator('#ds')).toBeVisible();
  const { cars } = receiver.company; receiver.company = { ...receiver.company, cars: { ...cars, rev: 2, list: cars.list.map(a => (a.n === 3 ? { ...a, box: 3 } : a)) } };
  const asks = receiver.companyAsks;
  await phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => receiver.companyAsks).toBeGreaterThan(asks);
  await expect.poll(async () => (await company(phone)).cars.list.some(a => a.box === 3)).toBe(true);
  await phone.page.click('#go');
  await expect(phone.page.locator('#bx')).toBeVisible();
  expect(receiver.log).toHaveLength(0);
});

test('a count with a box in one open copy keeps the box in the other', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', ma: '1', mt: '3' } });
  const other = await secondCopy(phone);
  await expect(other.page.locator('.kit')).toHaveCount(3);
  await phone.page.click('.kit[data-kit="tisp"] .bst[data-s="yes"]');
  await expect.poll(async () => Object.keys((await phone.stored()).draft)).toContain('tisp-3');
  platoons(receiver);
  await other.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(async () => (await company(other)).cars.on).toBe(true);
  expect((await phone.stored()).mine.tisp).toBe('3');
});

test('a new activation keeps the numbers of the boxes while their quantity is corrected, and sends only those it has', async ({ phone, receiver }) => {
  platoons(receiver);
  await phone.start(LEAD); await phone.tab('settings');
  await phone.page.click('#ns');
  const quantity = phone.page.locator('.line', { hasText: 'דמה 3' }).locator('input'), box = phone.page.locator('.fcar[data-i="1"] [data-f="box"]');
  await quantity.fill('1'); await phone.page.click('#nx');
  await expect(box).toHaveValue('');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).not.toContainText('ארגז 2');
  await phone.page.click('#up'); await phone.page.click('#up');
  await quantity.fill('2'); await phone.page.click('#nx');
  await expect(box).toHaveValue('2');
  await phone.page.click('#nx'); await phone.page.fill('#ac', LEAD_CODE); await phone.page.click('#nx');
  await expect.poll(() => receiver.company.activation.id).not.toBe('');
  expect(receiver.company.cars.list.map(a => a.box)).toEqual([1, 2, undefined]);
});

test('a tap on an ambulance shows what became of its box, also in the checks of yesterday', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.log.push(report('before', 1, { state: 'given', exp: '' }, DAY), report('now', 1, { state: 'yes', exp: month(12) }));
  await phone.start(LEAD); await phone.tab('company');
  const tile = phone.page.locator('#dy [data-crew="1"]'), box = phone.page.locator('#dy .daybox');
  await tile.click();
  await expect(box).toContainText('הכול נמצא.');
  await phone.page.click('#dy [data-back="1"]');
  await expect(tile).toContainText('1 לטיפול');
  await tile.click();
  await expect(box.locator('.rec')).toHaveCount(1);
  await expect(box.locator('.rec')).toContainText('ארגז תספוקת');
});

test('an ambulance with no box is offered one, and the lead sees it before it is saved', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.freeBoxes = { 1: 3, 3: 3 };
  await phone.start(LEAD); await phone.tab('company');
  const box = i => phone.page.locator(`.fcar[data-i="${i}"] [data-f="box"]`);
  await expect(async () => {
    await phone.page.click('#ce');
    if (await box(2).inputValue() !== '3') { await phone.page.click('#up'); throw new Error('not offered yet'); }
  }).toPass();
  await expect(box(0)).toHaveValue('1');
  expect(receiver.company.cars.list.map(a => a.box)).toEqual([1, 2, undefined]);
  await phone.page.click('#nx');
  await expect.poll(() => receiver.company.cars.list.map(a => a.box)).toEqual([1, 2, 3]);
});

/** Adds another kind of closed box to the lists, as the box of ambulance 3 and with one more that is free. @param {object} receiver */
function otherKind(receiver) {
  receiver.config.kits.other = { name: 'ערכת דמה 6', label: 'דמה 6', mkt: 'TEST-6', n: 2, groups: [{ sub: '', label: 'ארגז סגור', closed: NOTE, sealed: true, units: 1, unitName: 'ארגז', rows: [{ drug: 'פריט א', pk: 7 }] }] };
  platoons(receiver);
  Object.assign(receiver.company.cars.list[2], { box: 1, boxKit: 'other' });
}

test('another kind of box is checked by its own name, and counted with its own contents', async ({ phone, receiver }) => {
  await phone.start(); otherKind(receiver);
  receiver.log.push(report('old', 3, { state: 'yes', exp: month(20) }, DAY)); // of the exchange box it had before
  await phone.reopen();
  await toBox(phone, 3);
  await expect(phone.page.locator('main')).toContainText('דמה 6');
  await expect(phone.page.locator('main')).not.toContainText('ארגז תספוקת');
  await phone.page.click('#bx [data-s="yes"]');
  await expect(phone.page.locator('#bxe')).toHaveValue('');
  await phone.page.fill('#bxe', month(9));
  await finish(phone);
  await expect.poll(() => receiver.log.at(-1).daily.box).toEqual({ state: 'yes', exp: month(9), kit: 'other' });
});

test('the lead sees the other kind of box by its name, and in the summary with its own drugs', async ({ phone, receiver }) => {
  otherKind(receiver);
  receiver.log.push(report('a', 1, { state: 'yes', exp: month(9) }), report('b', 3, { state: 'given', exp: '', kit: 'other' }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('#bxr')).toContainText('דמה 6 נמסר לצוות אחר: 3A');
  await expect(phone.page.locator('#bxs .row').nth(2)).toContainText('3A · דמה 6');
});

test('a second ALS ambulance starts with a free box of the other kind, and the lead can change it', async ({ phone, receiver }) => {
  otherKind(receiver);
  await phone.start(LEAD); await phone.tab('company');
  await phone.page.click('#ce');
  const box = i => phone.page.locator(`.fcar[data-i="${i}"] [data-f="box"]`);
  await expect(box(2)).toHaveValue('other|1');
  await phone.page.click('[data-l="אתר א"]');
  await expect(box(3)).toHaveValue('other|2');
  await box(3).selectOption('דמה 6 1');
  await phone.page.fill('#fcar3', '11-004');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('אותו ארגז');
  await box(3).selectOption('דמה 6 2');
  await box(2).selectOption('1');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('אותו ארגז');
  await box(2).selectOption('3');
  await phone.page.click('#nx');
  await expect.poll(() => receiver.company.cars.list.map(a => [a.box, a.boxKit])).toEqual([[1, ''], [2, ''], [3, ''], [2, 'other']]);
});

test('a box that the lead changed during the check is asked about again, never kept for the other kind', async ({ phone, receiver }) => {
  await phone.start(); otherKind(receiver); delete receiver.company.cars.list[2].boxKit; await phone.reopen();
  await toBox(phone, 3);
  await expect(phone.page.locator('main')).toContainText('ארגז תספוקת');
  await phone.page.click('#bx [data-s="yes"]');
  receiver.company.cars.list[2].boxKit = 'other'; receiver.company.cars.rev++;
  await phone.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(async () => (await company(phone)).cars.list[2].boxKit).toBe('other');
  await phone.page.fill('#bxe', month(9));
  await expect(phone.page.locator('main')).toContainText('דמה 6');
  await expect(phone.page.locator('#bxe')).toHaveValue('');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('מה מצב הארגז?');
  await phone.page.click('#bx [data-s="given"]');
  await finish(phone);
  await expect.poll(() => receiver.log.at(-1)?.daily.box).toEqual({ state: 'given', exp: '', kit: 'other' });
});

test('a name with markup is shown as text, and its box is still the one that was chosen', async ({ phone, receiver }) => {
  otherKind(receiver); receiver.config.kits.other.label = 'א  <b>ב</b>';
  delete receiver.company.cars.list[1].box; receiver.freeBoxes = { 2: { box: 2, boxKit: 'other' } };
  await phone.start(LEAD); await phone.tab('company');
  await phone.page.click('#ce');
  const box = phone.page.locator('.fcar[data-i="1"] [data-f="box"]');
  await expect(box.locator('option[value="other|2"]')).toContainText('<b>ב</b>');
  await expect(box).toHaveValue('other|2'); // offered
  await box.selectOption('2'); await box.selectOption('other|2');
  await phone.page.click('#nx');
  await expect.poll(() => receiver.company.cars.list[1]).toMatchObject({ box: 2, boxKit: 'other' });
});

test('a new activation can give an ambulance the other kind of box when there were none of it before', async ({ phone, receiver }) => {
  otherKind(receiver); receiver.config.kits.other.n = 0;
  Object.assign(receiver.company.cars.list[2], { box: undefined, boxKit: undefined });
  await phone.start(LEAD); await phone.tab('settings');
  await phone.page.click('#ns');
  await phone.page.locator('.line', { hasText: 'דמה 6' }).locator('input').fill('1');
  await phone.page.click('#nx');
  await phone.page.locator('.fcar[data-i="2"] [data-f="box"]').selectOption('other|1');
  await phone.page.click('#nx'); await phone.page.fill('#ac', LEAD_CODE); await phone.page.click('#nx');
  await expect.poll(() => receiver.company.activation.id).not.toBe('');
  expect(receiver.company.cars.list.map(a => [a.box, a.boxKit])).toEqual([[1, ''], [2, ''], [1, 'other']]);
});
