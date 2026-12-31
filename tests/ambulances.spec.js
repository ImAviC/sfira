const { test, expect, secondCopy, otherPhone } = require('./support/app');
const { LEAD_CODE, personal } = require('./support/kits');

const LEAD = { role: 'q', kits: {} };
const amb = (n, car, type, loc, bag = n) => ({ n, car, type, bag, loc });
const LIST = [amb(1, '11-001', 'ALS', 'אתר א'), amb(2, '11-002', 'BLS', 'אתר א'), amb(3, '11-003', 'ALS', 'אתר ב')];
/** Chooses places, as the lead on another phone would. @param {object} receiver @param {object[]} [list] @param {boolean} [on] */
const byPlace = (receiver, list = LIST, on = true) => { receiver.company = { ...receiver.company, cars: { on, rev: receiver.company.cars.rev + 1, id: `other${Date.now()}`, last: 3, list: structuredClone(list) } }; };
/** Tells the app it is back on the screen, so that it asks what the lead decided. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** A report as the sheet has it. @param {string} id @param {'daily'|'weekly'} part @param {number} team @param {string} type @param {string} car @param {object} [more] */
const report = (id, part, team, type, car, more = {}) => ({ id, part, kit: 'x', no: team, by: 'אחר/ת', ts: new Date(Date.now() - 1000).toISOString(), rows: [],
  [part]: { team, type, car, of: 6, missing: [], faults: [], note: '', ...(part === 'daily' ? { also: [] } : { kit: 'pouch', copy: 1, expiring: [], exps: [] }), ...more } });
/** Opens one of the checks. @param {object} phone @param {boolean} [weekly] */
async function openChecks(phone, weekly = false) { await phone.tab('daily'); await phone.page.click(`#hf [data-v="${weekly ? 1 : ''}"]`); }
/** @param {object} phone @param {number} n @returns {object} Locator of an ambulance in the list. */
const car = (phone, n) => phone.page.locator(`#cp [data-n="${n}"]`);
/** Checks the first pouch of the chosen ambulance, up to the "saved" screen. @param {object} phone @param {string} [n] - How many there are. */
async function checkPouch(phone, n = '2') {
  await phone.page.click('#wr [data-kit="pouch"] button');
  await phone.page.click('#wn [data-n="1"]');
  await phone.page.fill('#wp input.left', n);
  await phone.page.click('#go');
  await phone.send();
}
/** Marks a whole daily check and sends it. @param {object} phone */
async function checkDaily(phone) {
  for (let i = 0; i < 2; i++) {
    await phone.page.click('#da');
    for (const ask of await phone.page.locator('.ask:visible').all()) await ask.locator('button').first().click();
    if (await phone.page.locator('#dl input.left:visible').count()) await phone.page.fill('#dl input.left', '2');
    await phone.page.click('#go');
  }
  await phone.send();
}
/** @param {object} phone @returns {Promise<void>} Opens the lead's screen. */
async function lead(phone) { await phone.start(LEAD); await phone.tab('company'); }

test('a daily check of an ambulance from the list is one tap, and goes under it with its place', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start();
  await openChecks(phone);
  await expect(phone.page.locator('#cp h3')).toHaveText(['📍 אתר א', '📍 אתר ב']);
  await expect(phone.page.locator('#dc')).toHaveCount(0);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לבחור אמבולנס');
  await car(phone, 3).click();
  await phone.page.click('#go');
  await expect(phone.page.locator('#dl')).toContainText('11-003 · ALS');
  await checkDaily(phone);
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0]).toMatchObject({ no: 3, loc: 'אתר ב', daily: { team: 3, amb: 3, type: 'ALS', car: '11-003' } });
  await openChecks(phone);
  await expect(car(phone, 3)).toHaveClass('on');
  await expect(phone.page.locator('#dd')).toContainText('11-003 כבר נבדק היום');
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('בדיקה יומית · 11-003');
});

test('by teams nothing changes, and a receiver from before version 27 offers nothing new', async ({ phone, receiver }) => {
  await lead(phone);
  await expect(phone.page.locator('#cr')).toContainText('עכשיו הבדיקות לפי צוותים');
  await openChecks(phone);
  await expect(phone.page.locator('#dm button')).toHaveCount(4);
  delete receiver.company.cars;
  await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => 'cars' in JSON.parse(localStorage.getItem('sfira.company')).company)).toBe(false);
  await phone.tab('company');
  await expect(phone.page.locator('#dy')).toBeVisible();
  await expect(phone.page.locator('#cr')).toHaveCount(0);
  await phone.page.click('#ns');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#nl')).toBeVisible();
  await expect(phone.page.locator('#md')).toHaveCount(0);
});

test('the lead goes from teams to places, and settles the checks that fit no ambulance', async ({ phone, receiver }) => {
  receiver.suggested = LIST.map(a => ({ ...a, teams: a.n === 2 ? [2, 3] : [a.n] }));
  receiver.log.push(report('fits', 'weekly', 1, 'ALS', '11 001'), report('hides', 'weekly', 3, 'BLS', '11-002', { missing: [{ item: 'מלאי א', box: '', n: 1, std: 2, why: '', gear: false }] }), report('mine', 'weekly', 3, 'ALS', '11-003'), report('lost', 'daily', 4, 'ALS', '99'));
  await lead(phone);
  await phone.page.click('#cs');
  await expect(phone.page.locator('#sb')).toContainText('מבדיקות של צוותים 2 ו-3');
  await expect(phone.page.locator('.fcar')).toHaveCount(3);
  await phone.page.click('[data-l="אתר ב"]');
  await phone.page.fill('#fcar3', '99-1');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('צריך לבחור BLS או ALS');
  await phone.page.selectOption('#ftype3', 'ALS');
  await phone.page.click('#nx');
  const slot = id => phone.page.locator(`.slot[data-id="${id}"]`);
  await expect(phone.page.locator('.slot')).toHaveCount(2);
  await expect(slot('hides')).toContainText('הרכב הוא של 11-002, אבל הצוות הוא של 11-003.');
  await expect(slot('hides').locator('.on')).toContainText('11-002');
  await expect(slot('lost').locator('.on')).toHaveCount(0);
  await slot('lost').locator('[data-n="-4"]').click();
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).toContainText('99-1');
  expect(receiver.company.cars.on).toBe(false);
  await phone.page.click('#nx');
  await expect(phone.page.locator('#cr')).toContainText('עבר אמבולנס למקום אחר?');
  expect(receiver.places).toEqual({ hides: 2, lost: 4 });
  expect(receiver.company.cars.list.at(-1)).toEqual({ n: 4, car: '99-1', type: 'ALS', bag: 0, loc: 'אתר ב' });
  const week = phone.page.locator('#wk');
  await expect(week.locator('.grp')).toHaveText(['📍 אתר א', '📍 אתר ב']);
  await expect(week.locator('tbody tr').nth(1).locator('td')).toHaveText(['·', '·', '1/3', '·']);
  await expect(week.locator('tbody tr').nth(2).locator('td')).toHaveText(['·', '', '11/3', '·']);
  await expect(week).toContainText('11-002 באתר א');
  await expect(week.locator('[data-fold="teams"] summary').first()).toHaveText('חוסרים לפי אמבולנס (1)');
  await expect(week.locator('[data-fold="teams"] h3')).toHaveText('11-002 באתר א (1)');
  await expect(phone.page.locator('#dy')).toContainText('1 מתוך 4 אמבולנסים נבדקו');
});

test('a list that is not complete is not sent', async ({ phone, receiver }) => {
  receiver.suggested = [amb(1, '11-001', 'ALS', ''), amb(2, '11-001', 'BLS', 'אתר א')];
  await lead(phone);
  await phone.page.click('#cs');
  const says = async text => { await phone.page.click('#nx'); await expect(phone.error()).toContainText(text); };
  await says('אותו אמבולנס מופיע פעמיים');
  await phone.page.fill('#fcar1', '');
  await says('חסר מספר אמבולנס');
  await phone.page.fill('#fcar1', '11-002');
  await says('צריך לבחור מקום');
  await phone.page.locator('.fcar[data-i="0"] [data-f="loc"]').selectOption('אתר ב');
  await phone.page.selectOption('#fbag0', '2');
  await says('אותו מספר תיק');
  await phone.page.locator('.rm').first().click();
  await phone.page.locator('.rm').first().click();
  await says('צריך לפחות אמבולנס אחד');
  expect(receiver.lead.map(b => b.action)).toEqual(['leadLogin']);
});

test('an ambulance that moves takes its checks, and whoever chose it is asked about themselves', async ({ phone, receiver, browser }) => {
  byPlace(receiver);
  await phone.start({ site: 'אתר ב' });
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await checkPouch(phone, '1');
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  const boss = await otherPhone(browser, phone);
  await lead(boss);
  await boss.page.click('[data-mv="3"]');
  await expect(boss.page.locator('#mvq')).toContainText('לאן עבר 11-003?');
  await boss.page.click('#mvy');
  await expect(boss.page.locator('#cr h3')).toHaveText(['📍 אתר א']);
  await expect(boss.page.locator('#wk tbody tr').nth(3).locator('td').nth(2)).toHaveText('11/3');
  await phone.page.click('#back');
  await comeBack(phone);
  await expect(phone.page.locator('#mvd')).toContainText('11-003 עבר לאתר א. גם את/ה עברת?');
  await expect(phone.page.locator('#wl')).toContainText('אתר א · 11-003 · ALS');
  await expect(phone.page.locator('[data-kit="pouch"]')).toContainText('1 מתוך 3');
  await phone.page.click('#mvd [data-v="1"]');
  expect((await phone.stored()).site).toBe('אתר א');
  await openChecks(phone, true);
  await expect(phone.page.locator('#mvd')).toHaveCount(0);
});

test('someone who did not move keeps their place, and is not asked again', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start({ site: 'אתר ב' });
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  byPlace(receiver, [LIST[0], LIST[1], { ...LIST[2], loc: 'אתר א' }]);
  await comeBack(phone);
  await phone.page.locator('#mvd button').last().click();
  await phone.reopen();
  await openChecks(phone, true);
  await expect(phone.page.locator('#wl')).toContainText('אתר א · 11-003');
  await expect(phone.page.locator('#mvd')).toHaveCount(0);
  expect((await phone.stored()).site).toBe('אתר ב');
});

test('a check under way by teams ends as it began, and what was started goes on by ambulance', async ({ phone, receiver }) => {
  await phone.start();
  await openChecks(phone, true);
  await phone.page.click('#dt [data-t="ALS"]');
  await phone.page.click('#dm [data-n="3"]');
  await phone.page.fill('#dc', '11003');
  await phone.page.click('#go');
  await phone.page.click('#wr [data-kit="extra"] button');
  await phone.page.fill('#wp input.left', '5');
  await phone.page.click('#bk');
  await phone.page.click('#wr [data-kit="pouch"] button');
  await phone.page.click('#wn [data-n="1"]');
  await phone.page.fill('#wp input.left', '2');
  byPlace(receiver);
  await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.on)).toBe(true);
  await phone.page.click('#go');
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0].weekly).not.toHaveProperty('amb');
  await phone.page.click('#back');
  await expect(phone.page.locator('main')).toContainText('מעכשיו בוחרים אמבולנס, לא צוות. מה שכבר בדקתם נשמר.');
  await car(phone, 3).click();
  await phone.page.click('#go');
  await expect(phone.page.locator('[data-kit="pouch"]')).toContainText('1 מתוך 3');
  await expect(phone.page.locator('[data-kit="extra"]')).toContainText('המשך');
  await phone.page.click('[data-kit="extra"] button');
  await expect(phone.page.locator('#wp input.left')).toHaveValue('5');
});

/** Starts the kit "extra" of an ambulance and goes back to the list of kits. @param {object} phone */
async function startExtra(phone) {
  await phone.page.click('#wr [data-kit="extra"] button');
  await phone.page.fill('#wp input.left', '5');
  await phone.page.click('#bk');
}
/** Chooses the third ambulance by its team. @param {object} phone */
async function teamThree(phone) {
  await phone.page.click('#dt [data-t="ALS"]');
  await phone.page.click('#dm [data-n="3"]');
  await phone.page.fill('#dc', '11-003');
  await phone.page.click('#go');
}

test('an unfinished weekly check goes on also when the ambulance was chosen in the daily check', async ({ phone, receiver }) => {
  await phone.start();
  await openChecks(phone, true);
  await teamThree(phone);
  await startExtra(phone);
  byPlace(receiver);
  await comeBack(phone);
  await openChecks(phone);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await phone.page.click('#bk');
  await openChecks(phone, true);
  await expect(phone.page.locator('[data-kit="extra"]')).toContainText('המשך');
});

test('unfinished checks go on after the lead goes back to teams', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start();
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await startExtra(phone);
  await openChecks(phone);
  await phone.page.click('#go');
  await phone.page.click('#da');
  await phone.page.click('#bk');
  byPlace(receiver, LIST, false);
  await comeBack(phone);
  await expect(phone.page.locator('#dc')).toHaveValue('11-003');
  await phone.page.click('#go');
  await expect(phone.page.locator('#dl .y').first()).toBeVisible();
  expect((await phone.stored()).check).not.toHaveProperty('amb');
  await phone.page.click('#bk');
  await openChecks(phone, true);
  await expect(phone.page.locator('[data-kit="extra"]')).toContainText('המשך');
});

test('an ambulance of an earlier activation is never taken for a new one', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start();
  await openChecks(phone, true);
  await car(phone, 2).click();
  await phone.page.click('#go');
  receiver.company.activation = { id: 'new', at: Date.now() };
  byPlace(receiver, [amb(4, '33-001', 'ALS', 'אתר א'), amb(5, '33-002', 'BLS', 'אתר א')]);
  await comeBack(phone);
  await expect(car(phone, 5)).toBeVisible();
  await expect(phone.page.locator('#cp .on')).toHaveCount(0);
});

test('the lead’s screen follows when another lead changes how ambulances are chosen', async ({ phone, receiver }) => {
  receiver.log.push(report('a', 'daily', 2, 'BLS', '99-999'));
  await lead(phone);
  await expect(phone.page.locator('#dy .crews .y')).toHaveCount(1);
  byPlace(receiver);
  await phone.tab('outbox');
  await phone.tab('company');
  await comeBack(phone);
  await expect(phone.page.locator('#dy')).toContainText('0 מתוך 3 אמבולנסים נבדקו');
  await expect(phone.page.locator('#cu')).toBeVisible();
});

test('a daily check begun by teams keeps its marks for the same ambulance only', async ({ phone, receiver }) => {
  await phone.start();
  await openChecks(phone);
  await phone.page.click('#dt [data-t="BLS"]');
  await phone.page.click('#dm [data-n="2"]');
  await phone.page.fill('#dc', '11-002');
  await phone.page.click('#go');
  await phone.page.click('#da');
  await phone.page.click('#bk');
  byPlace(receiver);
  await comeBack(phone);
  await expect(car(phone, 2)).toHaveClass('on');
  await phone.page.click('#go');
  await expect(phone.page.locator('#dl .y').first()).toBeVisible();
  await phone.page.click('#bk');
  await car(phone, 1).click();
  await phone.page.click('#go');
  await expect(phone.page.locator('#dl .y')).toHaveCount(0);
});

test('with no reception a check from the list is kept, and arrives once', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await openChecks(phone, true);
  await car(phone, 2).click();
  await phone.page.click('#go');
  await checkPouch(phone);
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.reopen();
  await openChecks(phone, true);
  await expect(phone.page.locator('[data-kit="pouch"]')).toContainText('1 מתוך 3');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly).toMatchObject({ team: 2, amb: 2, car: '11-002' });
});

test('a senior medic chooses the ambulance, and gets the number beside it', async ({ phone, receiver }) => {
  byPlace(receiver, [LIST[0], LIST[1], { ...LIST[2], bag: 2 }, amb(4, '11-004', 'BLS', 'אתר ב', 3)].map(a => (a.n === 2 ? { ...a, bag: 0 } : a)));
  await phone.open();
  await phone.join();
  await phone.page.fill('#nm', 'בודק');
  await phone.page.click('#rl [data-r="mtb"]');
  await phone.page.click('#st [data-s="אתר ב"]');
  await expect(phone.page.locator('#tm .amb button')).toHaveCount(2);
  await phone.page.click('#tm [data-n="3"]');
  await expect(phone.page.locator('#ownNo')).toContainText('מספר 2');
  await expect(phone.page.locator('#mv')).toHaveValue('2');
  await phone.page.click('#allc');
  await expect(phone.page.locator('#tm .amb button')).toHaveCount(4);
  await phone.page.click('#tm [data-n="1"]');
  await expect(phone.page.locator('#ma')).toHaveValue('1');
  await phone.page.click('#tm [data-n="2"]');
  await expect(phone.page.locator('#ownNo')).toContainText('לא נרשם מספר תיק');
  await phone.page.click('#tm [data-n="1"]');
  await phone.page.click('#sv');
  await expect.poll(async () => (await phone.stored()).mine).toMatchObject({ vest: '1', aran: '1' });
});

test('the ambulance also fills in the number of the exchange box, which can still be changed or left out', async ({ phone, receiver }) => {
  receiver.config.kits.tisp.n = 2; // fewer boxes than bags
  byPlace(receiver, [LIST[0], { ...LIST[1], bag: 3 }, { ...LIST[2], bag: 0 }]);
  await phone.open();
  await phone.join();
  await phone.page.fill('#nm', 'בודק');
  await phone.page.click('#rl [data-r="mtb"]');
  await phone.page.click('#st [data-s="אתר א"]');
  if (await phone.page.locator('#allc').count()) await phone.page.click('#allc');
  const choose = n => phone.page.click(`#tm [data-n="${n}"]`), box = phone.page.locator('#mt');
  await choose(1);
  await expect(box).toHaveValue('1');
  await choose(2); // no box has this number
  await expect(phone.page.locator('#ma')).toHaveValue('3');
  await expect(box).toHaveValue('');
  await choose(1);
  await choose(3); // nothing is written beside this ambulance
  await expect(box).toHaveValue('');
  await choose(1);
  await box.selectOption('2');
  await expect(phone.page.locator('#ma')).toHaveValue('1');
  await box.selectOption('');
  await phone.page.click('#sv');
  await expect.poll(async () => (await phone.stored()).mine).toMatchObject({ vest: '1', aran: '1', tisp: '' });
  await phone.page.click('[data-v="setup"]');
  if (await phone.page.locator('#allc').count()) await phone.page.click('#allc');
  await choose(1);
  await phone.page.click('#sv');
  await expect.poll(async () => (await phone.stored()).mine).toMatchObject({ vest: '1', aran: '1', tisp: '1' });
});

test('choosing the same ambulance again keeps another exchange box that the person has', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start({ role: 'mtb', kits: { mv: '1', ma: '1', mt: '3' } });
  await phone.page.click('[data-v="setup"]');
  if (await phone.page.locator('#allc').count()) await phone.page.click('#allc');
  await phone.page.click('#tm [data-n="2"]');
  await expect(phone.page.locator('#mt')).toHaveValue('2');
  await phone.page.click('#tm [data-n="1"]');
  await expect(phone.page.locator('#mt')).toHaveValue('3');
});

test('a new activation starts with ambulances by place', async ({ phone, receiver }) => {
  receiver.company.cars.last = 3; // from the activation before
  await lead(phone);
  await phone.page.click('#ns');
  await phone.page.click('#nx');
  await phone.page.click('#md [data-v="1"]');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('צריך לפחות אמבולנס אחד');
  await phone.page.click('[data-l="אתר ב"]');
  await phone.page.fill('#fcar0', '22-001');
  await phone.page.selectOption('#ftype0', 'ALS');
  await phone.page.click('.lx >> nth=1'); // its place is gone, so another one has to be chosen
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('צריך לבחור מקום');
  await phone.page.locator('[data-f="loc"]').selectOption('אתר א');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).toContainText('22-001');
  await phone.page.fill('#ac', LEAD_CODE);
  await phone.page.click('#nx');
  await expect(phone.page.getByRole('heading', { name: 'ההפעלה מוכנה ✓' })).toBeVisible();
  expect(receiver.company.cars).toMatchObject({ on: true, list: [{ n: 4, car: '22-001', type: 'ALS', bag: 1, loc: 'אתר א' }] });
  await openChecks(phone);
  await expect(car(phone, 4)).toContainText('22-001');
});

test('a retry after a lost reply changes the list once, and an older list is refused', async ({ phone, receiver }) => {
  byPlace(receiver);
  await lead(phone);
  await phone.page.click('#ce');
  await phone.page.click('[data-l="אתר ב"]');
  await phone.page.fill('#fcar3', '11-009');
  await phone.page.selectOption('#ftype3', 'BLS');
  // The change is made, and its reply is lost on the way.
  await phone.page.route(receiver.url + '**', async route => {
    if (!route.request().postData().includes('leadCarsSet')) return route.continue();
    if (receiver.company.cars.rev > 1) return route.continue();
    await route.fetch(); await route.abort();
  });
  await phone.page.click('#nx');
  await expect(phone.error()).toBeVisible();
  await phone.page.click('#nx');
  await expect(phone.page.locator('#ce')).toBeVisible();
  expect(receiver.company.cars.list.map(a => a.n)).toEqual([1, 2, 3, 4]);
  await phone.page.click('#ce');
  await phone.page.fill('#fcar0', '11-777');
  byPlace(receiver);
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('הרשימה השתנתה בינתיים');
  await phone.page.click('#bk');
  await expect(phone.page.locator('#cr')).not.toContainText('11-009');
});

test('the lead goes back to teams, and soldiers choose a team again', async ({ phone, receiver }) => {
  byPlace(receiver);
  receiver.log.push(report('a', 'daily', 2, 'BLS', '11-002'));
  await lead(phone);
  await phone.page.click('#ct');
  await expect(phone.page.locator('#sb')).toContainText('שום בדיקה לא נמחקת');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#cr')).toContainText('לפי צוותים');
  await expect(phone.page.locator('#dy')).toContainText('1 מתוך 4 צוותים בדקו');
  expect(receiver.company.cars.list).toHaveLength(3);
  await openChecks(phone);
  await expect(phone.page.locator('#dm')).toBeVisible();
});

test('what people type is shown as text, never as markup', async ({ phone, receiver }) => {
  const bad = '<i>x</i>';
  byPlace(receiver, [{ ...LIST[0], car: bad }, LIST[1]]);
  receiver.log.push(report('odd', 'weekly', 3, 'ALS', bad));
  await lead(phone);
  await expect(phone.page.locator('#cu')).toBeVisible();
  await expect(phone.page.locator('main')).toContainText(bad);
  await phone.page.click('#cu');
  await expect(phone.page.locator('.slot')).toContainText(bad);
  await expect(phone.page.locator('main i')).toHaveCount(0);
  await openChecks(phone);
  await expect(car(phone, 1)).toContainText(bad);
  await expect(phone.page.locator('#cp i')).toHaveCount(0);
});

test('two open copies agree about an unfinished check that went from a team to an ambulance', async ({ phone, receiver }) => {
  await phone.start();
  await openChecks(phone, true);
  await phone.page.click('#dt [data-t="ALS"]');
  await phone.page.click('#dm [data-n="3"]');
  await phone.page.fill('#dc', '11-003');
  await phone.page.click('#go');
  await phone.page.click('#wr [data-kit="extra"] button');
  await phone.page.fill('#wp input.left', '5');
  await phone.page.click('#bk');
  byPlace(receiver);
  const other = await secondCopy(phone);
  await other.tab('daily');
  await car(other, 3).click();
  await other.page.click('#go');
  await expect(other.page.locator('[data-kit="extra"]')).toContainText('המשך');
  await phone.tab('outbox');
  await expect.poll(async () => Object.keys((await phone.stored()).weekly.open)).toEqual(['3|amb|extra|1']);
});

test('a sent check is corrected under its ambulance, with its number where the team was', async ({ phone, receiver }) => {
  byPlace(receiver);
  await phone.start();
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await phone.page.click('#wr [data-kit="extra"] button');
  await phone.page.fill('#wp input.left', '1');
  await phone.page.click('#go');
  await phone.send();
  await phone.page.click('#back');
  await phone.page.click('#wr [data-kit="extra"] button');
  await expect(phone.page.locator('#se h2')).toContainText('11-003');
  await expect(phone.page.locator('#se h2')).not.toContainText('צוות');
  await phone.page.click('#fx');
  await phone.page.fill('#wp input.left', '4');
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('אתר ב · 11-003 · ALS');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1]).toMatchObject({ loc: 'אתר ב', weekly: { team: 3, amb: 3, fixes: { id: receiver.log[0].id } } });
});

test('a personal kit is checked with no ambulance, also when the lead chose places', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  byPlace(receiver);
  await phone.start();
  await openChecks(phone, true);
  await expect(phone.page.locator('#mv')).toBeVisible();
  await expect(car(phone, 1)).toBeVisible();
  await car(phone, 1).click();
  await phone.page.click('#go');
  await expect(phone.page.locator('#mv')).toBeVisible();
  await expect(phone.page.locator('#wr')).toBeVisible();
});

/** A weekly check of the kit "extra" with its answers. @param {string} id @param {number} team @param {string} carNo @param {string} n @param {object} [more] */
const extra = (id, team, carNo, n, more = {}) => report(id, 'weekly', team, 'ALS', carNo, { kit: 'extra', marks: { 'תוספת': { 'מלאי ג': { n } } }, note: `הערה ${id}`, ...more });
/** @param {object} phone @returns {Promise<boolean>} Whether the phone knows of a choice by place. */
const heard = phone => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.on);
/** Opens the correction of the kit "extra", changes it, and leaves it before the summary. @param {object} phone */
async function beginFix(phone) {
  await phone.page.click('#wr [data-kit="extra"] button');
  await phone.page.click('#fx');
  await phone.page.fill('#wp input.left', '7');
}

test('a correction begun by teams never moves onto another ambulance after the lead chose places', async ({ phone, receiver }) => {
  receiver.log.push(extra('first', 1, '99-999', '2'));
  await phone.start();
  await openChecks(phone, true);
  await phone.page.click('#dt [data-t="ALS"]');
  await phone.page.click('#dm [data-n="1"]');
  await phone.page.fill('#dc', '99-999');
  await phone.page.click('#go');
  await beginFix(phone);
  receiver.places.first = 3;
  receiver.log.push({ ...extra('other', 1, '11-001', '5'), ts: new Date().toISOString() });
  byPlace(receiver);
  await comeBack(phone);
  await expect.poll(() => heard(phone)).toBe(true);
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('היה: 2. עכשיו: 7');
  await phone.page.waitForTimeout(300); // the answer about newer checks
  await expect(phone.page.locator('#ds')).not.toContainText('בינתיים');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(3);
  expect(receiver.log[2].weekly).toMatchObject({ car: '99-999', note: 'הערה first', fixes: { id: 'first' } });
});

test('a correction begun by place never moves onto a check of the team with that number', async ({ phone, receiver }) => {
  byPlace(receiver);
  receiver.log.push(extra('first', 3, '11-003', '2', { amb: 3 }));
  await phone.start();
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await beginFix(phone);
  receiver.log[0].weekly.team = 2; // sent by team 2 before, and put under this ambulance by the lead
  delete receiver.log[0].weekly.amb;
  receiver.log.push({ ...extra('other', 3, '55-555', '5'), ts: new Date().toISOString() });
  byPlace(receiver, LIST, false);
  await comeBack(phone);
  await expect.poll(() => heard(phone)).toBe(false);
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('היה: 2. עכשיו: 7');
  await phone.page.waitForTimeout(300);
  await expect(phone.page.locator('#ds')).not.toContainText('בינתיים');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(3);
  expect(receiver.log[2].weekly).toMatchObject({ note: 'הערה first', fixes: { id: 'first' } });
});

test('a check that fits no ambulance is not shown before one is chosen', async ({ phone, receiver }) => {
  await phone.start();
  await openChecks(phone);
  await phone.page.click('#dt [data-t="ALS"]');
  await phone.page.click('#dm [data-n="1"]');
  await phone.page.fill('#dc', '99-999');
  await phone.page.click('#go');
  await checkDaily(phone);
  byPlace(receiver);
  await comeBack(phone);
  await openChecks(phone);
  await expect(car(phone, 1)).toBeVisible();
  await expect(phone.page.locator('main')).not.toContainText('כבר נבדק היום');
});

test('a weekly check under way asks for what the ambulance needs after the lead corrected its type', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.find(k => k.key === 'extra').parts[0].items.push({ item: 'מלאי לאמבולנס', n: 2, als: true });
  const line = () => phone.page.locator('#wp .row').filter({ hasText: 'מלאי לאמבולנס' }), again = () => phone.page.locator('[data-kit="extra"] button').click();
  byPlace(receiver, [amb(3, '11-003', 'BLS', 'אתר ב')]);
  await phone.start();
  await openChecks(phone, true);
  await car(phone, 3).click();
  await phone.page.click('#go');
  await startExtra(phone);
  for (const [type, lines] of [['ALS', 1], ['BLS', 0]]) {
    byPlace(receiver, [amb(3, '11-003', type, 'אתר ב')]);
    await comeBack(phone);
    await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.list[0].type)).toBe(type);
    await phone.tab('daily');
    await again();
    await expect(phone.page.locator('#wp h2')).toBeVisible();
    await expect(line()).toHaveCount(lines);
    await phone.page.click('#bk');
  }
});

test('the lead taps an ambulance and sees its check under its own place', async ({ phone, receiver }) => {
  byPlace(receiver);
  receiver.log.push(report('a', 'daily', 2, 'BLS', '99-999'));
  receiver.places.a = 2;
  await lead(phone);
  await phone.page.click('#dy [data-crew="2"]');
  await expect(phone.page.locator('#dy .daybox')).toHaveCount(1);
  await expect(phone.page.locator('#dy .daybox')).toContainText('הכול נמצא.');
  await phone.page.click('#dy [data-crew="1"]');
  await expect(phone.page.locator('#dy .daybox')).toContainText('עוד אין בדיקה יומית היום.');
});
