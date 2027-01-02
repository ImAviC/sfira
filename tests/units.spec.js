const { test, expect, otherPhone } = require('./support/app');
const { LEAD_CODE } = require('./support/kits');

const HOUR = 3600e3, LEAD = { role: 'q', kits: {} };
const amb = (n, car, type, loc, bag = n) => ({ n, car, type, bag, loc });
const LIST = [amb(1, '11-001', 'ALS', 'אתר א'), amb(2, '11-002', 'BLS', 'אתר א'), amb(3, '11-003', 'ALS', 'אתר ב')];
const SITES = [{ loc: 'אתר א', pair: [1, 2], now: 2 }, { loc: 'אתר ב', pair: [3, 5], now: 3 }];
/** Moves the company to platoons, or replaces some, as the lead on another phone would. @param {object} receiver @param {object[]} [sites] @param {number} [ago] - How long ago, in ms. */
function platoons(receiver, sites = SITES, ago = 0) {
  const was = receiver.company.cars, turns = [...(was.turns || []), ...sites.filter(x => was.sites?.find(y => y.loc === x.loc)?.now !== x.now).map(x => ({ loc: x.loc, unit: x.now, at: Date.now() - ago }))];
  receiver.company = { ...receiver.company, cars: { on: true, rev: was.rev + 1, id: `other${was.rev}`, last: 3, list: structuredClone(LIST), sites: structuredClone(sites), turns } };
}
/** Replaces platoon 3 by platoon 5, as the lead on another phone would. @param {object} receiver */
const replaced = receiver => platoons(receiver, [SITES[0], { ...SITES[1], now: 5 }]);
/** Tells the app it is back on the screen, so that it asks what the lead decided. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** A check as the sheet has it. @param {string} id @param {'daily'|'weekly'} part @param {number} team @param {string} type @param {string} car @param {object} [more] */
const report = (id, part, team, type, car, more = {}) => ({ id, part, kit: 'x', no: team, by: 'אחר/ת', ts: new Date(Date.now() - 1000).toISOString(), rows: [],
  [part]: { team, type, car, of: 6, missing: [], faults: [], note: '', ...(part === 'daily' ? { also: [] } : { kit: 'pouch', copy: 1, expiring: [], exps: [] }), ...more } });
/** Opens settings on a new phone and fills in the name and the role. @param {object} phone @param {string} role */
async function settings(phone, role) { await phone.open(); await phone.join(); await phone.page.fill('#nm', 'בודק'); await phone.page.click(`#rl [data-r="${role}"]`); }
/** A medic of platoon 3 with kit number 2. @param {object} phone */
async function medic(phone) {
  await settings(phone, 'medic');
  await phone.page.click('#un [data-u="3"]');
  await phone.page.click('[data-own="known"]');
  await phone.page.selectOption('#mm', '2');
  await phone.save();
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe('2');
}
/** @param {object} phone @returns {Promise<void>} Opens the lead's screen. */
async function lead(phone) { await phone.start(LEAD); await phone.tab('company'); }
/** @param {object} phone @param {string} loc @returns {object} Locator of a place on the lead's screens. */
const spot = (phone, loc) => phone.page.locator('.spot').filter({ has: phone.page.locator('.rtop > b', { hasText: loc }) });

test('a senior medic chooses a platoon, and gets its place, ambulances and numbers', async ({ phone, receiver }) => {
  platoons(receiver);
  await settings(phone, 'mtb');
  await expect(phone.page.locator('#un button')).toHaveText(['2אתר א', '3אתר ב', '1לא בכוננות', '5לא בכוננות']);
  await expect(phone.page.locator('#st')).toHaveCount(0);
  await phone.save();
  await expect(phone.error()).toContainText('בחר/י לבנה');
  await phone.page.click('#un [data-u="2"]');
  await expect(phone.page.locator('#wh')).toContainText('המיקום שלך: אתר א');
  await expect(phone.page.locator('#tm .amb button')).toHaveText(['2AALS · תיק 1', '2BBLS · תיק 2']);
  await phone.page.click('#tm [data-n="1"]');
  await expect(phone.page.locator('#ownNo')).toContainText('מספר 1');
  await phone.save();
  await expect.poll(async () => (await phone.stored()).unit).toBe(2);
  expect(await phone.stored()).toMatchObject({ site: 'אתר א', mine: { vest: '1', aran: '1' } });
  expect(receiver.holds.map(h => [h.unit, h.loc])).toEqual(Array(5).fill([2, 'אתר א']));
});

test('the lead still chooses a place, because the lead is of no platoon', async ({ phone, receiver }) => {
  platoons(receiver);
  await settings(phone, 'q');
  await expect(phone.page.locator('#un')).toHaveCount(0);
  await phone.page.click('#rl [data-r="medic"]');
  await expect(phone.page.locator('#un')).toBeVisible();
  await phone.page.click('#rl [data-r="q"]');
  await phone.page.fill('#lc', LEAD_CODE);
  await phone.page.click('#st [data-s="אתר ב"]');
  await phone.save();
  await expect.poll(async () => (await phone.stored()).site).toBe('אתר ב');
  expect((await phone.stored()).unit).toBe(0);
});

test('checks name the ambulances after the platoon on standby', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  await phone.tab('daily');
  await expect(phone.page.locator('#cp button bdi')).toHaveText(['3A']);
  await phone.page.click('#cpo');
  await expect(phone.page.locator('#cp h3')).toHaveText(['לבנה 2 · 📍 אתר א', 'לבנה 3 · 📍 אתר ב']);
  await expect(phone.page.locator('#cp button bdi')).toHaveText(['2A', '2B', '3A']);
  await phone.page.click('#cp [data-n="3"]');
  await phone.page.click('#go');
  await expect(phone.page.locator('#hdr')).toContainText('3A · ALS');
  await expect(phone.page.locator('#mv-y')).toHaveCount(0); // their own platoon
});

test('whoever set up the app before the platoons is asked for theirs, once', async ({ phone, receiver }) => {
  await phone.start({ site: 'אתר ב' });
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  platoons(receiver, [SITES[0], { ...SITES[1], now: 5 }]);
  await comeBack(phone);
  await expect(phone.page.locator('#unq')).toContainText('באיזו לבנה את/ה?');
  await expect(phone.page.locator('#unq button')).toHaveText(['לבנה 3', 'לבנה 5', 'לבנה אחרת']);
  await phone.page.click('#unq [data-u="5"]');
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  await expect.poll(() => receiver.holds.map(h => [h.no, h.unit])).toEqual([[2, 5]]);
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('#unq')).toHaveCount(0);
});

test('whoever was replaced says that the kit was given, and its number is free', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  replaced(receiver);
  await comeBack(phone);
  await expect(phone.page.locator('#unq')).toContainText('לבנה 3 ירדה מכוננות. לבנה 5 החליפה אותה.');
  await expect(phone.page.locator('#unq')).toContainText('ערכה מספר 2 עדיין רשומה עליך.');
  await phone.page.click('#unq [data-u="gave"]');
  await expect.poll(() => receiver.holds.filter(h => h.by)).toEqual([]);
  expect((await phone.stored()).mine.medic).toBe('');
  await expect(phone.page.locator('#unq')).toHaveCount(0);
});

test('a kit given with no reception is freed when reception comes back', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  replaced(receiver);
  await comeBack(phone);
  await expect(phone.page.locator('#unq')).toBeVisible();
  await phone.airplane(true);
  await phone.page.click('#unq [data-u="gave"]');
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe('');
  expect(receiver.holds.filter(h => h.by)).toHaveLength(1);
  await phone.airplane(false);
  await expect.poll(() => receiver.holds.filter(h => h.by)).toEqual([]);
});

test('a kit that stays is not asked about again before the next replacement', async ({ phone, receiver }) => {
  platoons(receiver, SITES, HOUR);
  await medic(phone);
  replaced(receiver);
  await comeBack(phone);
  await phone.page.click('#unq [data-u="stay"]');
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  expect(receiver.holds.filter(h => h.by)).toHaveLength(1);
  await phone.tab('setup');
  await expect(phone.page.locator('#un button')).toHaveText(['2אתר א', '5אתר ב', '1לא בכוננות', '3לא בכוננות']);
  platoons(receiver);
  await comeBack(phone);
  await expect(phone.page.locator('#un button')).toHaveText(['2אתר א', '3אתר ב', '1לא בכוננות', '5לא בכוננות']);
  replaced(receiver);
  await comeBack(phone);
  await expect(phone.page.locator('#un button').nth(1)).toHaveText('5אתר ב');
  await phone.tab('count');
  await expect(phone.page.locator('#unq')).toBeVisible();
});

test('a replacement never touches a count under way', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  await phone.countAll();
  replaced(receiver);
  await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.sites[1].now)).toBe(5);
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('outbox');
  await phone.tab('count');
  await expect(phone.page.locator('#unq')).toBeVisible();
});

test('the lead moves the company to platoons, and settles the checks that fit no ambulance', async ({ phone, receiver }) => {
  receiver.pairs = { 'אתר א': [1, 2], 'אתר ב': [3, 5] };
  receiver.suggested = LIST.map(a => ({ ...a, teams: [a.n] }));
  receiver.log.push(report('fits', 'weekly', 1, 'ALS', '11 001'), report('hides', 'weekly', 3, 'BLS', '11-002', { missing: [{ item: 'מלאי א', box: '', n: 1, std: 2, why: '', gear: false }] }));
  await lead(phone);
  await expect(phone.page.locator('#cr')).toContainText('עכשיו הבדיקות לפי צוותים');
  await phone.page.click('#cs');
  await expect(phone.page.getByRole('heading', { name: 'איזו לבנה בכוננות עכשיו?' })).toBeVisible();
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('לבחור איזו לבנה בכוננות: אתר א');
  await spot(phone, 'אתר א').locator('[data-now="2"]').click();
  await expect(spot(phone, 'אתר א')).toContainText('צוות 1 ← 2A · ALS · רכב 11-001 · תיק 1');
  await spot(phone, 'אתר ב').locator('[data-now="5"]').click();
  const today = await phone.page.locator('[data-f="since"]').first().getAttribute('max');
  await spot(phone, 'אתר ב').locator('[data-f="since"]').fill(today);
  await phone.page.click('#nx');
  await expect(phone.page.locator('.slot')).toHaveCount(1);
  await expect(phone.page.locator('.slot .on')).toHaveText('2BBLS · 11-002');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#cr')).toContainText('2 לבנות בכוננות');
  expect(receiver.places).toEqual({ hides: 2 });
  expect(receiver.lead.at(-1)).toMatchObject({ on: true, sites: [{ loc: 'אתר א', pair: [1, 2], now: 2 }, { loc: 'אתר ב', pair: [3, 5], now: 5, since: today }] });
  expect(receiver.lead.at(-1).list).toEqual(LIST);
  await expect(phone.page.locator('#wk .grp')).toHaveText(['לבנה 2 · 📍 אתר א', 'לבנה 5 · 📍 אתר ב']);
  await expect(phone.page.locator('#wk .car')).toHaveText(['2A', '2B', '5A']);
  await phone.tab('lacks');
  await phone.page.click('#lk [data-go="list"]');
  await expect(phone.page.locator('#lkl h3')).toHaveText('2B · לבנה 2 (1)');
});

test('the lead replaces a platoon, and sees who of it still has equipment', async ({ phone, receiver, browser }) => {
  platoons(receiver, SITES, HOUR);
  receiver.holds.push({ kit: 'ערכת דמה 4', no: 5, part: 'drugs', by: 'נועם לדוגמה', phone: 'x', loc: 'אתר ב', unit: 3, at: 1 }, { kit: 'ערכת דמה 4', no: 6, part: 'drugs', by: 'ליאור לדוגמה', phone: 'y', loc: 'אתר ב', at: 1 }, { kit: 'ערכת דמה 4', no: 1, part: 'drugs', by: 'שקד לדוגמה', phone: 'z', loc: 'אתר א', unit: 2, at: 1 });
  receiver.log.push(report('a', 'daily', 3, 'ALS', '11-003', { amb: 3 }));
  await lead(phone);
  await expect(spot(phone, 'אתר ב')).toContainText('3A · ALS · רכב 11-003 · תיק 3');
  await phone.page.click('[data-sw="אתר ב"]');
  await expect(phone.page.getByRole('heading', { name: 'לבנה 5 מחליפה את לבנה 3 באתר ב?' })).toBeVisible();
  await expect(phone.page.locator('#sb')).toContainText('3A ← 5A · רכב 11-003 · תיק 3');
  await expect(phone.page.locator('#swh')).toContainText('עדיין רשום ציוד על אדם אחד מלבנה 3:');
  await expect(phone.page.locator('#swh div div')).toHaveText(['נועם לדוגמה: דמה 4 מס׳ 5', 'ליאור לדוגמה: דמה 4 מס׳ 6']);
  await phone.page.click('#nx');
  await expect(spot(phone, 'אתר ב')).toContainText('5A');
  expect(receiver.company.cars.list).toEqual(LIST);
  await expect(phone.page.locator('#dy .crews .y')).toHaveText('5Aתקין');
  const soldier = await otherPhone(browser, phone);
  await settings(soldier, 'medic');
  await soldier.page.click('#un [data-u="5"]');
  await soldier.page.click('#off');
  await soldier.save();
  await soldier.tab('daily');
  await soldier.page.click('#cp [data-n="3"]');
  await expect(soldier.page.locator('#dd')).toContainText('על ידי אחר/ת (לבנה 3)');
});

test('a replacement does not wait for the list of holders', async ({ phone, receiver }) => {
  platoons(receiver);
  await lead(phone);
  receiver.hangs = body => body.action === 'leadHolders';
  await phone.page.click('[data-sw="אתר א"]');
  await phone.page.click('#nx');
  await expect(spot(phone, 'אתר א')).toContainText('1A');
  expect(receiver.company.cars.sites[0]).toEqual({ loc: 'אתר א', pair: [1, 2], now: 1 });
});

test('platoons and ambulances that make no sense are not sent', async ({ phone, receiver }) => {
  receiver.suggested = [amb(1, '11-001', 'ALS', ''), amb(2, '11-001', 'BLS', 'אתר א')];
  await lead(phone);
  await phone.page.click('#cs');
  const says = async text => { await phone.page.click('#nx'); await expect(phone.error()).toContainText(text); };
  const units = (loc, f, n) => spot(phone, loc).locator(`[data-f="${f}"]`).selectOption(String(n));
  await says('אותו אמבולנס מופיע פעמיים');
  await phone.page.fill('#fcar0', '');
  await says('חסר מספר אמבולנס');
  await phone.page.fill('#fcar0', '11-003');
  await says('צריך לבחור מקום');
  await phone.page.locator('.fcar[data-i="0"] [data-f="loc"]').selectOption('אתר א');
  await phone.page.selectOption('#ftype0', 'BLS');
  await says('אמבולנס BLS אחד, ועד שני אמבולנסי ALS');
  await phone.page.selectOption('#ftype0', 'ALS');
  await phone.page.selectOption('#fbag0', '2');
  await says('אותו מספר תיק');
  await phone.page.selectOption('#fbag0', '1');
  await says('לבחור איזו לבנה בכוננות: אתר א');
  await units('אתר א', 'now', 2);
  await units('אתר א', 'other', 3);
  await phone.page.click('[data-l="אתר ב"]');
  await phone.page.fill('#fcar2', '11-009');
  await phone.page.selectOption('#ftype2', 'ALS');
  await units('אתר ב', 'now', 3);
  await says('לבנה 3 מופיעה פעמיים');
  expect(receiver.lead.map(b => b.action)).toEqual(['leadLogin']);
  await units('אתר ב', 'now', 5);
  await phone.page.click('#nx');
  await expect(phone.page.locator('#cr')).toContainText('2 לבנות בכוננות');
  expect(receiver.company.cars.sites).toEqual([{ loc: 'אתר א', pair: [2, 3], now: 2 }, { loc: 'אתר ב', pair: [5], now: 5 }]);
  await expect(phone.page.locator('[data-sw]')).toHaveCount(1);
});

test('a retry after a lost reply changes the list once, and an older list is refused', async ({ phone, receiver }) => {
  platoons(receiver);
  await lead(phone);
  await phone.page.click('#ce');
  await phone.page.click('[data-l="אתר ב"]');
  await expect(phone.page.locator('#ftype3')).toHaveValue('BLS');
  await phone.page.fill('#fcar3', '11-009');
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
  platoons(receiver);
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('הרשימה השתנתה בינתיים');
  await phone.page.click('#up');
  await expect(phone.page.locator('#cr')).not.toContainText('11-009');
});

test('a new activation starts with platoons, and can start before the ambulances are known', async ({ phone, receiver }) => {
  receiver.company.cars.last = 3; // from the activation before
  await lead(phone);
  await phone.page.click('#sets');
  await phone.page.click('#ns');
  await phone.page.click('#nx');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).toContainText('לפי צוותים, עד שמוסיפים את האמבולנסים');
  await phone.page.click('#up');
  await phone.page.click('[data-l="אתר ב"]');
  await phone.page.fill('#fcar0', '22-001');
  await phone.page.selectOption('#ftype0', 'ALS');
  await phone.page.click('.lx >> nth=1'); // its place is gone, so another one has to be chosen
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('צריך לבחור מקום');
  await phone.page.locator('[data-f="loc"]').selectOption('אתר א');
  await phone.page.locator('[data-f="now"]').selectOption('5');
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).toContainText('לבנה 5 · 📍 אתר א');
  await expect(phone.page.locator('#sb')).toContainText('5A · ALS · רכב 22-001');
  await phone.page.fill('#ac', LEAD_CODE);
  await phone.page.click('#nx');
  await expect(phone.page.getByRole('heading', { name: 'ההפעלה מוכנה ✓' })).toBeVisible();
  expect(receiver.company.cars).toMatchObject({ on: true, list: [{ n: 4, car: '22-001', type: 'ALS', bag: 1, loc: 'אתר א' }], sites: [{ loc: 'אתר א', pair: [5], now: 5 }] });
});

test('a new activation asks everyone for their platoon again', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  receiver.company.activation = { id: 'new', at: Date.now() };
  platoons(receiver);
  await comeBack(phone);
  await expect(phone.page.locator('#un')).toBeVisible();
  await expect(phone.page.locator('#un .on')).toHaveCount(0);
  expect((await phone.stored()).unit).toBe(0);
});

test('what the lead types about platoons is shown as text, never as markup', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.company.cars.list[0].car = '<i>x</i>';
  await lead(phone);
  await expect(phone.page.locator('#cr')).toContainText('<i>x</i>');
  await phone.page.click('[data-sw="אתר א"]');
  await expect(phone.page.locator('#sb')).toContainText('<i>x</i>');
  await expect(phone.page.locator('main i')).toHaveCount(0);
});

test('nothing moves with a receiver that does not know platoons', async ({ phone, receiver }) => {
  receiver.pairs = undefined;
  await lead(phone);
  await phone.page.click('#cs');
  await expect(phone.error()).toContainText('הגיליון עוד לא מכיר לבנות');
  expect(receiver.lead.map(b => b.action)).toEqual(['leadLogin']);
});

test('a platoon that serves nowhere any more is asked about its equipment too', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  platoons(receiver, [SITES[0], { loc: 'אתר ב', pair: [4], now: 4 }]);
  await comeBack(phone);
  await expect(phone.page.locator('#unq')).toContainText('לבנה 3 ירדה מכוננות.');
  await expect(phone.page.locator('#unq')).not.toContainText('החליפה');
  await phone.page.click('#unq [data-u="other"]');
  await expect(phone.page.locator('#un .on')).toHaveText('3לא בכוננות');
  await phone.tab('count');
  await phone.page.click('#unq [data-u="stay"]');
  await expect(phone.page.locator('#unq')).toHaveCount(0);
});

test('a platoon that went to another place brings its own place to settings', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  platoons(receiver, [{ ...SITES[0], loc: 'אתר ב' }, { ...SITES[1], loc: 'אתר א' }]);
  await comeBack(phone);
  await phone.tab('setup');
  await expect(phone.page.locator('#wh')).toContainText('המיקום שלך: אתר א');
  await phone.save();
  await expect.poll(async () => (await phone.stored()).site).toBe('אתר א');
  expect((await phone.stored()).unit).toBe(3);
});

test('whoever follows an ambulance to another place is asked for a platoon, never given one', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  await phone.tab('daily');
  await phone.page.click('#cp [data-n="3"]');
  await phone.page.click('#go');
  await phone.page.click('#up');
  platoons(receiver);
  Object.assign(receiver.company.cars.list[2], { loc: 'אתר א' });
  Object.assign(receiver.company.cars.list[0], { loc: 'אתר ב' });
  await comeBack(phone);
  await phone.page.click('#mvd [data-v="1"]');
  expect(await phone.stored()).toMatchObject({ site: 'אתר א', unit: 0 });
  await phone.tab('count');
  await expect(phone.page.locator('#unq')).toContainText('באיזו לבנה את/ה?');
});

test('someone can sign up to a platoon that is not on standby, and is not asked at once about its replacement', async ({ phone, receiver }) => {
  platoons(receiver);
  await settings(phone, 'medic');
  await phone.page.click('#un [data-u="5"]');
  await expect(phone.page.locator('#wh')).toContainText('לבנה 5 לא בכוננות כרגע.');
  await expect(phone.page.locator('#wh')).toContainText('המיקום שלך: אתר ב');
  await phone.page.click('[data-own="known"]'); await phone.page.selectOption('#mm', '2'); await phone.save();
  await expect.poll(() => receiver.holds.map(h => [h.unit, h.loc])).toEqual([[5, 'אתר ב']]);
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  platoons(receiver, [SITES[0], { ...SITES[1], now: 5 }]); await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.sites[1].now)).toBe(5);
  platoons(receiver); await comeBack(phone);
  await expect(phone.page.locator('#unq')).toContainText('לבנה 5 ירדה מכוננות.'); // replaced again since
});

test('a kit taken after the replacement is not asked about', async ({ phone, receiver }) => {
  platoons(receiver);
  await medic(phone);
  replaced(receiver); await comeBack(phone);
  await phone.page.click('#unq [data-u="gave"]');
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  await phone.tab('setup');
  await phone.page.uncheck('#off'); await phone.page.click('[data-own="known"]'); await phone.page.selectOption('#mm', '4'); await phone.save();
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe('4');
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('#unq')).toHaveCount(0);
  platoons(receiver); await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.sites[1].now)).toBe(3);
  replaced(receiver); await comeBack(phone);
  await expect(phone.page.locator('#unq')).toContainText('מספר 4');
});

test('the daily check in הפלוגה is one grid of the ambulances on standby, by the number of the platoon', async ({ phone, receiver }) => {
  platoons(receiver, [{ ...SITES[0], pair: [1, 4], now: 4 }, SITES[1]]);
  receiver.log.push(report('a', 'daily', 3, 'ALS', '11-003', { amb: 3 }));
  await lead(phone);
  await expect(phone.page.locator('#dy .crews')).toHaveCount(1);
  await expect(phone.page.locator('#dy .crews button')).toHaveText(['3Aתקין', '4Aלא נבדק', '4Bלא נבדק']);
  await expect(phone.page.locator('#dy h3')).toHaveCount(0);
  await phone.page.click('#dy [data-crew="3"]');
  await expect(phone.page.locator('#dy .daybox > b')).toHaveText('3A · ALS · 11-003 · אתר ב');
});

test('the lead adds a second ALS ambulance to each place, and the names of the others stay', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.company.cars.list.push(amb(4, '11-004', 'BLS', 'אתר ב'));
  receiver.company.cars.last = 4;
  await lead(phone);
  await phone.page.click('#ce');
  for (const [i, loc] of ['אתר א', 'אתר ב'].entries()) {
    await phone.page.click(`[data-l="${loc}"]`);
    await expect(phone.page.locator(`#ftype${4 + i}`)).toHaveValue('ALS');
    await phone.page.fill(`#fcar${4 + i}`, `11-00${5 + i}`);
    await phone.page.selectOption(`#fbag${4 + i}`, '');
    await expect(spot(phone, loc).locator('.fcar .amend b')).toHaveText(i ? ['3A', '3B', '3C'] : ['2A', '2B', '2C']);
    await expect(phone.page.locator(`[data-l="${loc}"]`)).toHaveCount(0);
  }
  await phone.page.click('#nx');
  await expect(phone.page.locator('#dy .crews button')).toHaveText(['2A', '2B', '2C', '3A', '3B', '3C'].map(name => `${name}לא נבדק`));
  expect(receiver.company.cars.list.map(a => [a.n, a.type, a.loc])).toEqual([[1, 'ALS', 'אתר א'], [2, 'BLS', 'אתר א'], [3, 'ALS', 'אתר ב'], [4, 'BLS', 'אתר ב'], [5, 'ALS', 'אתר א'], [6, 'ALS', 'אתר ב']]);
  await phone.page.click('[data-sw="אתר א"]');
  await expect(phone.page.locator('#sb')).toContainText('2C ← 1C');
});

test('an ALS ambulance that moves to a place with another one is the second there', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.company.cars.list.push(amb(4, '11-004', 'ALS', 'אתר א'));
  await lead(phone);
  await phone.page.click('#ce');
  await phone.page.locator('.fcar[data-i="0"] [data-f="loc"]').selectOption('אתר ב');
  await expect(spot(phone, 'אתר ב').locator('.fcar .amend b')).toHaveText(['3A', '3C']);
  await expect(spot(phone, 'אתר ב').locator('[data-f="car"]').nth(1)).toHaveValue('11-001');
  await expect(spot(phone, 'אתר א').locator('.fcar .amend b')).toHaveText(['2B', '2A']);
});

test('a soldier checks the second ALS ambulance as 3C', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.company.cars.list.push(amb(4, '11-004', 'ALS', 'אתר ב'));
  await medic(phone);
  await phone.tab('daily');
  await expect(phone.page.locator('#cp button')).toHaveText(['3AALS', '3CALS']);
  await phone.page.click('#cp [data-n="4"]');
  await phone.page.click('#go');
  await expect(phone.page.locator('body')).toContainText('3C · ALS');
  expect((await phone.stored()).crew).toMatchObject({ amb: 4, team: 4, type: 'ALS', car: '11-004' });
});

test('undoing a wrong type or place gives the ambulance its name back', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.company.cars.list.push(amb(4, '11-004', 'ALS', 'אתר א'));
  await lead(phone);
  await phone.page.click('#ce');
  const row = () => phone.page.locator('.fcar').filter({ has: phone.page.locator('input[value="11-001"]') });
  for (const [field, wrong, right] of [['type', 'BLS', 'ALS'], ['loc', 'אתר ב', 'אתר א']]) {
    await row().locator(`[data-f="${field}"]`).selectOption(wrong);
    await row().locator(`[data-f="${field}"]`).selectOption(right);
    await expect(row().locator('.amend b')).toHaveText('2A');
  }
  await phone.page.click('#nx');
  await expect(phone.page.locator('#dy')).toContainText('2C');
  const named = receiver.company.cars.list.filter(a => a.loc === 'אתר א' && a.type === 'ALS').map(a => a.n);
  expect(named).toEqual([1, 4]);
});
