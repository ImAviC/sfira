const { test, expect, month, secondCopy } = require('./support/app');
const { config } = require('./support/kits');

const LEAD = { role: 'q', kits: {} }, DAY = 24 * 3600e3, ROOM = 'מחסן פלוגתי';
const [VEST, MEDIC] = ['vest', 'medic'].map(k => config.kits[k].name);
const held = (kit, no, by, part = 'drugs') => ({ kit, no, part, by, phone: 'p-' + by, loc: 'אתר א', at: 1 });
/** Vests 1 and 2 and medic kits 1 to 4 are with people. Vest 3 and medic kits 5 and 6 are with nobody. */
const people = () => [held(VEST, 1, 'נועה', 'bag'), held(VEST, 2, 'יואב', 'bag'), held(VEST, 3, 'רון'), ...[1, 2, 3, 4].map(n => held(MEDIC, n, `חובש ${n}`))];
/** A check with no team as the sheet has it. @param {string} kit @param {number} copy @param {number} days - How long ago. @param {object} [weekly] */
const report = (kit, copy, days, weekly) => ({ id: `${kit}-${copy}-${days}`, part: 'weekly', kit: 'בדיקה שבועית', no: 0, by: 'בודק/ת', ts: new Date(Date.now() - days * DAY).toISOString(), rows: [],
  weekly: { team: 0, type: '', car: '', kit, copy, of: 1, missing: [], faults: [], expiring: [], exps: [], note: '', ...weekly } });
const card = phone => phone.page.locator('#rm');
const line = (phone, text) => phone.page.locator('#wp .row').filter({ hasText: text });
const no = (phone, kit, n) => line(phone, kit).locator(`[data-no="${n}"]`);
const kits = phone => phone.page.locator('#rml .row');
/** Opens the lead's screen with the look at the room. */
async function look(phone) { await phone.start(LEAD); await phone.tab('company'); await card(phone).locator('[data-k="room"]').click(); }

test('the lead sees only what nobody holds, and what is there arrives in one report', async ({ phone, receiver }) => {
  receiver.holds = people();
  receiver.log.push({ ...report('device', 1, 0), weekly: { ...report('device', 1, 0).weekly, team: 1, type: 'ALS' } });
  await look(phone);
  await expect(line(phone, 'דמה 1')).toContainText('3 בפלוגה · 2 אצל אנשים · אחד לא רשום על אף אחד');
  await expect(line(phone, 'דמה 1').locator('[data-no]')).toHaveCount(1);
  await expect(line(phone, 'דמה 4').locator('[data-no]')).toHaveText(['5', '6']);
  await expect(line(phone, 'מכשיר דמה')).toContainText('3 בפלוגה · 1 נבדקו השבוע אצל צוותים · 2 לא ידוע אצל מי');
  await phone.page.click('#wa');
  await expect(phone.page.locator('#wp .where:visible')).toHaveCount(0);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לכתוב כמה יש כאן: מכשיר דמה');
  await line(phone, 'מכשיר דמה').locator('.left').fill('2');
  await line(phone, 'תוספת דמה').locator('.pl').click();
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1]).toMatchObject({ loc: ROOM, no: 0 });
  expect(receiver.log[1].weekly).toEqual({ team: 0, type: '', car: '', kit: 'room', copy: 1, of: 6, missing: [], faults: [], expiring: [], exps: [], note: '', held: [],
    here: [{ kit: 'vest', no: 3 }, { kit: 'medic', no: 5 }, { kit: 'medic', no: 6 }, { kit: 'device', n: 2 }, { kit: 'extra', n: 1 }] });
  await phone.page.click('#back');
  await expect(card(phone)).toContainText('נבדק השבוע ✓');
  await expect(card(phone)).toContainText('3 ערכות מחכות');
});

test('something that is not there is a shortage only when nobody knows where it is', async ({ phone, receiver }) => {
  receiver.holds = people();
  await look(phone);
  await no(phone, 'דמה 1', 3).click(); await no(phone, 'דמה 1', 3).click();
  await phone.page.click('#wa');
  await expect(no(phone, 'דמה 1', 3)).toContainText('לא כאן');
  await line(phone, 'תוספת דמה').locator('.left').fill('0');
  await line(phone, 'מכשיר דמה').locator('.left').fill('3');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לבחור איפה הוא: דמה 1 3');
  await line(phone, 'דמה 1').getByText('אצל מישהו').click();
  await line(phone, 'דמה 1').locator('.who').fill('<b>דנה</b>');
  await no(phone, 'דמה 4', 6).click();
  await line(phone, 'דמה 4').getByText('לא יודעים').click();
  await line(phone, 'ארז דמה').locator('.left').fill('1');
  await expect(line(phone, 'ארז דמה')).toContainText('איפה ה-2 שחסרים?');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לבחור איפה הוא: ארז דמה');
  await line(phone, 'ארז דמה').getByText('לא יודעים').click();
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לכתוב כמה לא יודעים איפה, מ-1 עד 2: ארז דמה');
  await line(phone, 'ארז דמה').locator('.lost').fill('1');
  await line(phone, 'מכשיר דמה').locator('.mn').click();
  await line(phone, 'מכשיר דמה').getByText('אצל מישהו').click();
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  const { missing, held: away, here } = receiver.log[0].weekly;
  expect(missing.map(m => [m.item, m.n, m.std])).toEqual([['דמה 4 6', 0, 1], ['ארז דמה', 2, 3]]);
  expect(away).toEqual([{ item: 'דמה 1 3', n: 1, who: '<b>דנה</b>' }, { item: 'מכשיר דמה', n: 1, who: '' }, { item: 'ארז דמה', n: 1, who: '' }]);
  expect(here).toEqual([{ kit: 'medic', no: 5 }, { kit: 'device', n: 2 }]);
  await phone.page.click('#back');
  await expect(card(phone).locator('.rec').first()).toBeHidden();
  await card(phone).getByText('מה להשלים (2)').click();
  await expect(card(phone).locator('.rec').first()).toBeVisible();
  await expect(card(phone)).toContainText('לא יודעים איפה');
  await expect(card(phone)).not.toContainText('דמה 1 3');
  receiver.holds.push(held(MEDIC, 6, 'טל'));
  await phone.tab('count'); await phone.tab('company');
  await expect(card(phone)).not.toContainText('דמה 4 6');
});

test('the contents of each kit there are checked once a month, one after the other', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push({ key: 'medic', label: 'דמה 4', short: 'ד4', n: 1, parts: [{ kind: 'stock', title: 'תא', items: [{ item: 'מלאי ו', n: 2, exp: true }] }] });
  receiver.log.push(report('room', 1, 3, { here: [{ kit: 'medic', no: 1 }, { kit: 'medic', no: 5 }, { kit: 'medic', no: 6 }, { kit: 'pouch', n: 0 }] }),
    report('medic', 5, 34, { exps: [{ item: 'מלאי ו', box: '', exp: month(12) }] }), report('medic', 6, 10));
  receiver.company.activation.at = Date.now() - 60 * DAY; receiver.holds = people();
  await phone.start(LEAD); await phone.tab('company');
  await expect(card(phone)).toContainText('ערכה אחת מחכה');
  await phone.page.click('#rmk');
  await expect(kits(phone)).toHaveCount(2);
  await expect(kits(phone).nth(0)).toContainText('דמה 4 מס׳ 5');
  await expect(kits(phone).nth(0)).toContainText('עברו 34 ימים מהבדיקה האחרונה');
  await expect(kits(phone).nth(1).locator('button')).toHaveText('✓ נבדק');
  await kits(phone).nth(0).locator('button').click();
  await expect(phone.page.locator('#wp')).toContainText('דמה 4 מס׳ 5');
  await line(phone, 'מלאי ו').locator('.left').fill('1');
  await expect(line(phone, 'מלאי ו').locator('.bexp')).toHaveValue(month(12));
  await phone.page.click('#bk');
  await expect(kits(phone).nth(0).locator('button')).toHaveText('המשך');
  await kits(phone).nth(0).locator('button').click();
  await phone.page.click('#go');
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log.at(-1)).toMatchObject({ loc: ROOM, weekly: { team: 0, kit: 'medic', copy: 5, missing: [{ item: 'מלאי ו', n: 1, std: 2 }] } });
  await phone.page.click('#back');
  await expect(phone.page.locator('#rml')).not.toContainText('עברו');
  await phone.page.click('#bk');
  await expect(card(phone)).toContainText('הכול נבדק ✓');
  await expect(card(phone)).toContainText('מלאי ו');
  await expect(phone.page.locator('#wk')).not.toContainText('מלאי ו');
});

test('a kit without a number never gets the expiries of another one', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.find(k => k.key === 'extra').parts[0].items = [{ item: 'מלאי ג', n: 1, exp: true }];
  receiver.log.push(report('room', 1, 1, { here: [{ kit: 'extra', n: 2 }] }), report('extra', 1, 40, { exps: [{ item: 'מלאי ג', box: '', exp: month(12) }] }));
  receiver.company.activation.at = Date.now() - 60 * DAY;
  await phone.start(LEAD); await phone.tab('company'); await phone.page.click('#rmk');
  await expect(kits(phone)).toHaveCount(2);
  await phone.page.locator('#rml [data-n="1"]').click();
  await line(phone, 'מלאי ג').locator('.left').fill('1');
  await expect(line(phone, 'מלאי ג').locator('.bexp')).toHaveValue('');
});

test('after one time with reception the look works without it, and the report arrives once later', async ({ phone, receiver }) => {
  receiver.holds = people();
  await phone.start(LEAD); await phone.tab('company');
  await expect(card(phone).locator('[data-k="room"]')).toBeVisible();
  await phone.readyForOffline(); await phone.airplane(true); await phone.reopen(); await phone.tab('company');
  await card(phone).locator('[data-k="room"]').click();
  await phone.page.click('#wa');
  await phone.page.click('#bk');
  await expect(card(phone).locator('[data-k="room"]')).toHaveText('המשך');
  await card(phone).locator('[data-k="room"]').click();
  await line(phone, 'תוספת דמה').locator('.left').fill('0');
  await line(phone, 'מכשיר דמה').locator('.left').fill('3');
  await phone.page.click('#go');
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.reopen(); await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly.here).toHaveLength(4);
});

test('with no reception the first time the card says so, and a receiver without a room shows no card', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.readyForOffline(); await phone.airplane(true); await phone.tab('company');
  await expect(card(phone)).toContainText('צריך קליטה בפעם הראשונה');
  await phone.airplane(false);
  delete receiver.config.weekly.room;
  await phone.reopen(); await phone.tab('company');
  await expect(card(phone)).toHaveCount(0);
  await expect(phone.page.locator('#dp')).toContainText('ציוד דמה פלוגתי');
});

/** Marks all of the room as there, up to sending. @param {object} phone */
async function markAll(phone) {
  await phone.page.click('#wa');
  await line(phone, 'תוספת דמה').locator('.left').fill('0');
  await line(phone, 'מכשיר דמה').locator('.left').fill('3');
}
/** Opens the lead's screen in a second copy of the app, which asks the sheet again. @param {object} phone @param {number} n - How many numbers are held by now. */
async function askElsewhere(phone, n) {
  const other = await secondCopy(phone);
  await other.tab('count'); await other.tab('company');
  await expect.poll(async () => (await phone.stored()).room.held.length).toBe(n);
}

test('what someone took while the screen was open is not reported as being there', async ({ phone, receiver }) => {
  receiver.holds = people();
  await look(phone); await markAll(phone);
  receiver.holds.push(held(MEDIC, 5, 'טל'));
  await askElsewhere(phone, 7);
  await expect(line(phone, 'דמה 4').locator('[data-no]')).toHaveCount(1);
  await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly.here).not.toContainEqual({ kit: 'medic', no: 5 });
});

test('a number that someone gave back while the screen was open is asked about before sending', async ({ phone, receiver }) => {
  receiver.holds = people();
  await look(phone); await markAll(phone);
  receiver.holds.pop();
  await askElsewhere(phone, 5);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('הרשימה התעדכנה');
  await no(phone, 'דמה 4', 4).click();
  await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly.here).toContainEqual({ kit: 'medic', no: 4 });
});

test('a new activation forgets what was in the room', async ({ phone, receiver }) => {
  receiver.log.push(report('room', 1, 1, { here: [{ kit: 'medic', no: 5 }], missing: [{ item: 'ארז דמה', box: '', n: 1, std: 3, why: '', gear: false }] }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(card(phone)).toContainText('ארז דמה');
  receiver.company.activation = { id: 'next', at: Date.now() };
  await phone.reopen();
  await expect.poll(async () => (await phone.stored()).act).toBe(receiver.company.activation.at);
  if (await phone.page.locator('#tabs button[data-v="company"]').count()) await phone.tab('company');
  await expect(phone.page.locator('body')).not.toContainText('ארז דמה');
});

test('an answer about what is missing is asked again when another number is missing', async ({ phone, receiver }) => {
  for (const team of [1, 2]) receiver.log.push({ ...report('device', 1, 0, { team, type: 'ALS' }), id: `t${team}` });
  receiver.holds = people();
  await look(phone);
  await phone.page.click('#wa');
  await line(phone, 'תוספת דמה').locator('.left').fill('0');
  await line(phone, 'מכשיר דמה').locator('.left').fill('0');
  await line(phone, 'מכשיר דמה').getByText('לא יודעים').click();
  await phone.page.click('#bk');
  receiver.log.length = 0; receiver.holds.push(held(MEDIC, 5, 'טל')); // a new week starts, and someone took number 5
  await phone.tab('count'); await phone.tab('company');
  await expect(card(phone).locator('[data-k="room"]')).toHaveText('המשך');
  await expect.poll(async () => (await phone.stored()).room.teams).toEqual({});
  await card(phone).locator('[data-k="room"]').click();
  await expect(line(phone, 'מכשיר דמה')).toContainText('איפה ה-3 שחסרים?');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לבחור איפה הוא: מכשיר דמה');
  await phone.page.click('#bk');
  receiver.holds.pop();
  await phone.tab('count'); await phone.tab('company');
  await expect.poll(async () => (await phone.stored()).room.held.length).toBe(6);
  await card(phone).locator('[data-k="room"]').click();
  await expect(no(phone, 'דמה 4', 5)).not.toHaveClass('y');
  await expect(no(phone, 'דמה 4', 6)).toHaveClass('y');
});

test("without reception last week's team checks are not taken for this week's", async ({ phone, receiver }) => {
  receiver.log.push({ ...report('device', 1, 0, { team: 1, type: 'ALS' }), id: 't1' });
  await phone.start(LEAD); await phone.tab('company');
  await expect(card(phone).locator('[data-k="room"]')).toBeVisible();
  await phone.readyForOffline(); await phone.airplane(true);
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 7 * 24 * 3600e3; });
  await card(phone).locator('[data-k="room"]').click();
  await expect(line(phone, 'מכשיר דמה')).toContainText('0 נבדקו השבוע אצל צוותים · 3 לא ידוע אצל מי');
});

test('a refusal of the sheet is shown as it is', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  // The code was replaced since.
  await phone.page.evaluate(k => { const o = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...o, leadCode: 'OLD', setAt: Date.now() + 1000 })); }, 'sfira.v3');
  await phone.reopen(); await phone.tab('company');
  await expect(card(phone)).toContainText('קוד אחראי/ת צר״פ שגוי');
});

test('a kit in the room is not asked about what only an ALS ambulance needs', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.find(k => k.key === 'extra').parts[0].items.push({ item: 'מלאי לאמבולנס', n: 2, als: true });
  receiver.log.push(report('room', 1, 1, { here: [{ kit: 'extra', n: 1 }] }));
  receiver.company.activation.at = Date.now() - 60 * DAY;
  await phone.start(LEAD); await phone.tab('company'); await phone.page.click('#rmk');
  await phone.page.locator('#rml [data-n="1"]').click();
  await expect(line(phone, 'מלאי ג')).toHaveCount(1);
  await expect(line(phone, 'מלאי לאמבולנס')).toHaveCount(0);
});
