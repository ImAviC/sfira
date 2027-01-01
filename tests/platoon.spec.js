const { test, expect, otherPhone, secondCopy } = require('./support/app');
const { config, personal, PLATOON_CODE } = require('./support/kits');

const amb = (n, car, type, loc) => ({ n, car, type, bag: n, loc });
const LIST = [amb(1, '11-001', 'ALS', 'אתר א'), amb(2, '11-002', 'BLS', 'אתר א'), amb(3, '11-003', 'ALS', 'אתר ב')];
const SITES = [{ loc: 'אתר א', pair: [1, 2], now: 2 }, { loc: 'אתר ב', pair: [3, 5], now: 3 }];
/** Moves the company to platoons, with the given platoon on standby in the first place. @param {object} receiver @param {number} [now] */
function platoons(receiver, now = 2) {
  const { rev } = receiver.company.cars, sites = structuredClone(SITES); sites[0].now = now;
  receiver.company = { ...receiver.company, cars: { on: true, rev: rev + 1, id: `t${rev}`, last: 3, list: structuredClone(LIST), sites, turns: sites.map(x => ({ loc: x.loc, unit: x.now, at: 1 })) } };
}
/** Someone's hold of a number. @param {string} kit @param {number} no @param {string} by @param {object} [more] */
const hold = (kit, no, by, more = {}) => ({ kit: config.kits[kit].name, no, part: 'drugs', by, phone: `p-${by}`, loc: 'אתר א', unit: 2, at: 1, ...more });
/** A drug count as the receiver keeps it. @param {string} kit @param {number} no @param {string} by @param {number} [off] - Difference of the first drug from its standard. @param {number} [ago] - In ms. */
function count(kit, no, by, off = 0, ago = 0) {
  const K = config.kits[kit], rows = K.groups.flatMap(g => g.rows.map(d => ({ sub: g.sub, drug: d.drug, tak: d.pk, count: d.pk, status: 'תקין' })));
  if (off) Object.assign(rows[0], { count: rows[0].tak + off, status: off < 0 ? 'חסר' : 'עודף' });
  return { id: `${kit}${no}`, kit: K.name, no, by, loc: 'אתר א', ts: new Date(Date.now() - ago).toISOString(), rows };
}
/** A check as the receiver keeps it. @param {'daily'|'weekly'} part @param {number} amb - The ambulance. @param {object} [more] */
const check = (part, n, more = {}) => ({ id: `${part}${n}${more.kit || ''}`, part, kit: 'x', no: n, by: 'בודק/ת', ts: new Date(Date.now() - 1000).toISOString(), rows: [],
  [part]: { team: n, amb: n, type: LIST[n - 1]?.type, car: LIST[n - 1]?.car, of: 6, missing: [], faults: [], note: '', ...(part === 'daily' ? { also: [] } : { kit: 'pouch', copy: 1, expiring: [], exps: [] }), ...more } });
/** Fills in the settings of a role and a platoon, without saving. @param {object} phone @param {string} role @param {number} [unit] @param {string} [name] */
async function choose(phone, role, unit = 2, name = 'רוני') {
  await phone.open(); await phone.join();
  await phone.page.fill('#nm', name);
  await phone.page.click(`#rl [data-r="${role}"]`);
  await phone.page.click(`#un [data-u="${unit}"]`);
}
/** Signs a commander in. @param {object} phone @param {number} [unit] */
async function commander(phone, unit = 2) {
  await choose(phone, 'platoon', unit);
  await phone.page.fill('#pc', PLATOON_CODE);
  await phone.save();
  await phone.tab('platoon');
  await expect(phone.page.locator('#lv')).toContainText('עודכן ב-');
}
/** Signs an event manager in, with a kit of a chosen number. @param {object} phone @param {string} [no] */
async function manager(phone, no = '5') {
  await choose(phone, 'event', 2, 'שקד');
  await phone.page.click('[data-own="known"]'); await phone.page.selectOption('#mm', no); await phone.save();
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe(no);
  await phone.tab('home');
}
/** What happens when the person returns to the app. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** @param {object} phone @param {string} title @returns {object} Locator of a card. */
const card = (phone, title) => phone.page.locator('#lv .card').filter({ has: phone.page.locator('h2', { hasText: title }) });
/** @param {object} phone @returns {object} Locator of the visible tabs. */
const tabs = phone => phone.page.locator('#tabs button:visible');
/** @param {object} phone @param {string} name @returns {object} Locator of someone's switch. */
const share = (phone, name) => phone.page.locator(`#ls .switch[aria-label="${name}"]`);

test('the new roles are offered only when the receiver knows them', async ({ phone, receiver }) => {
  delete receiver.config.roles; platoons(receiver);
  await phone.open(); await phone.join();
  await expect(phone.page.locator('#rl button')).toHaveText(['מט״ב (רופא/ה או פרמדיק/ית)', 'חובש/ת', 'אחראי/ת צר״פ פלוגתי']);
});

test('a commander is offered only in a company of platoons', async ({ phone }) => {
  await phone.open(); await phone.join();
  await expect(phone.page.locator('#rl')).toContainText('מנהל/ת אירוע');
  await expect(phone.page.locator('#rl')).not.toContainText('מפקד/ת לבנה');
});

test('a commander enters with a code and a platoon, and carries no kit', async ({ phone, receiver }) => {
  platoons(receiver);
  await choose(phone, 'platoon');
  await expect(phone.page.locator('#mineBox')).toBeEmpty();
  await phone.save();
  await expect(phone.error()).toContainText('הזן/י את קוד');
  await phone.page.fill('#pc', 'WRONG'); await phone.save();
  await expect(phone.error()).toContainText('קוד מפקדי לבנות שגוי');
  await phone.page.fill('#pc', PLATOON_CODE);
  await phone.page.click('#un [data-u="3"]');
  await expect(phone.page.locator('#pc')).toHaveValue(PLATOON_CODE);
  await phone.save();
  await expect(tabs(phone)).toHaveText([/היום/, /הלבנה שלי/, /שליחה/]);
  await phone.tab('platoon');
  await expect(phone.page.locator('#lv')).toContainText('לבנה 3 · 📍 אתר ב');
  await expect(phone.page.locator('#hdr')).toContainText('מפקד/ת לבנה');
  expect(receiver.holds).toEqual([]);
  await phone.reopen(); await phone.tab('platoon');
  await expect(phone.page.locator('#lv')).toContainText('לבנה 3');
  await phone.tab('setup');
  await expect(phone.page.locator('#pc')).toHaveCount(0);
});

test('the count shows who did not count, who did, and what was short', async ({ phone, receiver }) => {
  platoons(receiver);
  receiver.holds = [hold('vest', 1, 'נועם'), hold('aran', 1, 'נועם'), hold('vest', 2, '<b>עדי</b>'), hold('medic', 4, 'ליאור'), hold('medic', 5, 'שקד'), hold('medic', 6, 'זר', { unit: 3, loc: 'אתר ב' })];
  receiver.roles['p-שקד'] = 'event';
  receiver.log = [count('vest', 1, 'נועם'), count('aran', 1, 'נועם', -2), count('medic', 4, 'אחר')];
  await commander(phone);
  const drugs = card(phone, 'ספירת סמים'), done = card(phone, 'ספרו (2)');
  await expect(drugs.locator('.tally')).toHaveText('3 מתוך 5 ערכות נספרו');
  await expect(drugs.locator('.rec')).toHaveText([/<b>עדי<\/b>.*2B · דמה 1 2.*לא נספר/, /שקד.*מנהל\/ת אירוע · דמה 4 5.*לא נספר/, /דמה 2 2.*לא נספר/]); // the last is a bag of nobody
  await done.locator('summary').click();
  await expect(done.locator('.rec').first()).toContainText('2A · דמה 1 1, דמה 2 1');
  await expect(done.locator('.rec').first()).toContainText('פריט ב: חסרים 2, דמה 2 1');
  await expect(done.locator('.rec').first()).toContainText('חוסר');
  await expect(done.locator('.rec').nth(1)).toContainText('ספר/ה: אחר');
  await expect(phone.page.locator('#lv')).not.toContainText('זר');
});

test('a person who got a number that the storage room counted did not count yet', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('medic', 5, 'דנה')]; receiver.log.push({ ...count('medic', 5, 'אחראי'), loc: 'מחסן פלוגתי' });
  await commander(phone);
  await expect(phone.page.locator('#lv')).toContainText('0 מתוך 1');
});

test('a count from before the count was opened is not counted', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('medic', 4, 'ליאור')]; receiver.log = [count('medic', 4, 'ליאור', 0, 3 * 864e5)];
  await commander(phone);
  await expect(card(phone, 'ספירת סמים').locator('.tally')).toHaveText('0 מתוך 1 ערכות נספרו');
});

test('people with no platoon yet and bags of nobody are apart, and not in the number', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('medic', 4, 'ליאור'), hold('medic', 5, 'ותיק', { unit: undefined }), hold('vest', 1, 'נועם')];
  await commander(phone);
  const drugs = card(phone, 'ספירת סמים');
  await expect(drugs.locator('.tally')).toHaveText('0 מתוך 2 ערכות נספרו');
  await expect(drugs).toContainText('עוד לא בחרו לבנה');
  await expect(drugs.locator('.rec').filter({ hasText: 'ותיק' })).toHaveCount(1);
  await expect(drugs).toContainText('לא רשומים על אף אחד');
  await expect(drugs.locator('.rec').filter({ hasText: 'דמה 2 1' })).toHaveCount(1);
});

test('the checks of the platoon are shown, daily and weekly apart, and no others', async ({ phone, receiver }) => {
  platoons(receiver); receiver.config.weekly.kits.push(...structuredClone(personal));
  receiver.holds = [hold('medic', 4, 'ליאור')];
  const miss = (item, std, n, gear) => ({ item, std, n, ...(gear && { gear }) });
  receiver.log = [check('daily', 1, { missing: [miss('דבר א', 3, 2)] }), check('daily', 3, { missing: [miss('דבר ב', 1, 0)] }),
    check('weekly', 1, { kit: 'bag', missing: [miss('מלאי א', 4, 2), miss('כלי א', 1, 0, true)], exps: [{ item: 'כלי ב', exp: '2020-01' }] }), check('weekly', 2, { kit: 'bag' })];
  await commander(phone);
  await expect(card(phone, 'בדיקה יומית היום').locator('.crews div')).toHaveText([/2A · ALS.*דבר אחד/, /2B · BLS.*עוד לא נבדק/]);
  await expect(card(phone, 'בדיקה שבועית').locator('tbody tr')).toHaveCount(2);
  await expect(card(phone, 'בדיקה שבועית').locator('tbody tr').first().locator('td').first()).toHaveText('2');
  const lacks = card(phone, 'מה חסר בציוד (3)');
  await lacks.locator('summary').click();
  await expect(lacks.locator('.from')).toHaveText(['מהבדיקה השבועית', 'מהבדיקה היומית של היום']);
  await expect(lacks.locator('.rec').first()).toContainText('2A · ');
  await expect(lacks).not.toContainText('דבר ב');
  await expect(card(phone, 'לא תקין (0)')).toBeVisible();
  const exp = card(phone, 'תוקף שעבר או קרוב (1)');
  await exp.locator('summary').click(); await expect(exp).toContainText('01/2020');
});

test('a commander checks only the ambulances of the platoon, also after another was chosen', async ({ phone, receiver }) => {
  platoons(receiver); receiver.config.weekly.kits.push(...structuredClone(personal));
  await commander(phone); await phone.tab('daily');
  await expect(phone.page.locator('#cp button bdi')).toHaveText(['2A', '2B']);
  await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go');
  await expect.poll(async () => (await phone.stored()).crew?.amb).toBe(1);
  await phone.page.click('#up'); // back to the choice of an ambulance
  await phone.tab('setup'); await phone.page.click('#un [data-u="3"]'); await phone.save();
  await expect(phone.page.locator('main')).toContainText('3A');
  await phone.tab('daily');
  await expect(phone.page.locator('#cp button bdi')).toHaveText(['3A']);
  await expect(phone.page.locator('#cp .on bdi')).toHaveText('3A'); // and not the ambulance of before
});

test('refreshing after counting was opened again leaves out older counts', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('medic', 4, 'ליאור')]; receiver.company.opened = Date.now() - 3 * 864e5; receiver.log = [count('medic', 4, 'ליאור', 0, 2 * 864e5)];
  await commander(phone);
  await expect(card(phone, 'ספירת סמים').locator('.tally')).toHaveText('1 מתוך 1 ערכות נספרו');
  receiver.company.opened = Date.now(); await phone.page.click('#lv-r');
  await expect(card(phone, 'ספירת סמים').locator('.tally')).toHaveText('0 מתוך 1 ערכות נספרו');
});

test('a bag of its ambulance that another platoon still has is apart', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('vest', 1, 'קודם', { unit: 1 })];
  await commander(phone);
  await expect(card(phone, 'ספירת סמים')).toContainText('שרשומים על אנשי לבנה אחרת');
  await expect(card(phone, 'ספירת סמים').locator('.rec').filter({ hasText: 'קודם' })).toHaveCount(1);
});

test('a platoon that is not on standby shows who replaced it and what is still registered', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('vest', 1, 'נועם'), hold('vest', 1, 'נועם', { part: 'bag' })];
  await commander(phone);
  platoons(receiver, 1); await comeBack(phone);
  await expect(phone.page.locator('#lv')).toContainText('לבנה 2 לא בכוננות. לבנה 1 החליפה אותה.');
  await expect(card(phone, 'ציוד שעדיין רשום על אנשי הלבנה (1)').locator('.rec')).toHaveText(/נועם.*דמה 1 מס׳ 1.*לא נמסר/);
  await expect(card(phone, 'ספירת סמים')).toHaveCount(0);
  await expect(share(phone, 'נועם')).toBeVisible();
  await expect(phone.page.locator('#ls')).not.toContainText('1A'); // the ambulance is of the other platoon now
  await phone.tab('home');
  await expect(phone.page.locator('[data-h^="car|"]')).toHaveCount(0);
  await expect(phone.page.locator('main')).toContainText('לבנה 2 לא בכוננות');
});

test('with no reception no old numbers stay on the screen', async ({ phone, receiver }) => {
  platoons(receiver); receiver.holds = [hold('medic', 4, 'ליאור')];
  await commander(phone); await expect(card(phone, 'ספירת סמים')).toBeVisible();
  receiver.mode = 'down'; await phone.page.click('#lv-r');
  await expect(phone.page.locator('#lv')).toContainText('אין חיבור לגיליון');
  await expect(card(phone, 'ספירת סמים')).toHaveCount(0);
});

test('a replaced code is asked for again', async ({ phone, receiver }) => {
  platoons(receiver); await commander(phone);
  receiver.platoonCode = 'NEWCODE'; await phone.page.click('#lv-r');
  await expect(phone.page.locator('#pc')).toBeVisible();
  expect((await phone.stored()).platoonCode).toBe('');
});

test('an event manager carries and counts exactly as a medic', async ({ phone, receiver }) => {
  platoons(receiver); await manager(phone);
  expect(receiver.holds).toMatchObject([{ kit: config.kits.medic.name, no: 5, unit: 2, by: 'שקד' }]);
  await expect(tabs(phone)).toHaveText([/היום/, /שליחה/]);
  await phone.tab('count');
  await phone.countAll(); await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0]).toMatchObject({ kit: config.kits.medic.name, by: 'שקד' });
  await phone.tab('setup'); await expect(phone.page.locator('#mineBox')).toContainText('5');
});

test('someone let in sees the platoon with no code and changes nothing, until it is taken back', async ({ phone, receiver, browser }) => {
  platoons(receiver); receiver.holds = [hold('medic', 4, 'ליאור')];
  const guest = await otherPhone(browser, phone); await manager(guest);
  await commander(phone);
  await expect(share(phone, 'ליאור')).toHaveCount(0);
  await expect(share(phone, 'שקד')).toHaveAttribute('aria-checked', 'false');
  await share(phone, 'שקד').click();
  await expect(share(phone, 'שקד')).toHaveAttribute('aria-checked', 'true');
  await comeBack(guest);
  await expect(tabs(guest)).toHaveText([/היום/, /הלבנה שלי/, /שליחה/]);
  await guest.tab('platoon');
  await expect(guest.page.locator('#lv')).toContainText('צפייה בלבד, בהרשאה של מפקד/ת הלבנה.');
  await expect(guest.page.locator('#ls')).toHaveCount(0);
  expect(receiver.platoonAsks.at(-1).platoonCode).toBeUndefined();
  platoons(receiver, 1); await guest.page.click('#lv-r');
  await expect(guest.page.locator('#lv')).toContainText('לבנה 2 לא בכוננות');
  await share(phone, 'שקד').click();
  await expect(share(phone, 'שקד')).toHaveAttribute('aria-checked', 'false');
  await guest.page.click('#lv-r');
  await expect(guest.page.locator('main')).toContainText('אין לך יותר הרשאה');
  await guest.reopen(); await guest.tab('platoon');
  await guest.page.click('#ok');
  await expect(guest.page.locator('#tabs [data-v="platoon"]')).toBeHidden();
});

test('moving to another platoon ends the permission', async ({ phone, receiver }) => {
  platoons(receiver); await manager(phone);
  receiver.views[receiver.holds[0].phone] = 2; await comeBack(phone);
  await expect(phone.page.locator('#tabs [data-v="platoon"]')).toBeVisible();
  await phone.tab('setup'); await phone.page.click('#un [data-u="3"]'); await phone.save();
  await phone.tab('platoon');
  await expect(phone.page.locator('main')).toContainText('אין לך יותר הרשאה');
});

test('a new activation ends the permission, and asks a commander for the platoon again', async ({ phone, receiver, browser }) => {
  platoons(receiver);
  const guest = await otherPhone(browser, phone); await manager(guest);
  receiver.views[receiver.holds[0].phone] = 2; await comeBack(guest);
  await expect(guest.page.locator('#tabs [data-v="platoon"]')).toBeVisible();
  await commander(phone);
  receiver.views = {}; receiver.company.activation = { id: 'new', at: Date.now() };
  await comeBack(guest); await expect(guest.page.locator('#tabs [data-v="platoon"]')).toBeHidden();
  await comeBack(phone);
  await expect(phone.page.locator('main')).toContainText('צריך לבחור שוב את הלבנה שלך');
  await expect(phone.page.locator('#pc')).toHaveCount(0);
});

test('a permission that ended in one open copy is not brought back by the other', async ({ phone, receiver }) => {
  platoons(receiver); await manager(phone);
  receiver.views[receiver.holds[0].phone] = 2; await comeBack(phone);
  await expect(phone.page.locator('#tabs [data-v="platoon"]')).toBeVisible();
  const other = await secondCopy(phone);
  await expect(other.page.locator('#tabs [data-v="platoon"]')).toBeVisible();
  receiver.views = {}; await other.tab('platoon');
  await expect(other.page.locator('main')).toContainText('אין לך יותר הרשאה');
  await other.page.click('#ok'); await expect.poll(async () => (await phone.stored()).sees).toBe(0);
  await phone.tab('setup'); await phone.page.fill('#nm', 'שקד ב'); await phone.save();
  await expect.poll(async () => (await phone.stored()).name).toBe('שקד ב');
  expect((await phone.stored()).sees).toBe(0);
});

test('a copy that still shows the platoon leaves it when the permission ended in the other one', async ({ phone, receiver }) => {
  platoons(receiver); await manager(phone);
  receiver.views[receiver.holds[0].phone] = 2; await comeBack(phone);
  await phone.tab('platoon'); await expect(card(phone, 'ספירת סמים')).toBeVisible();
  const other = await secondCopy(phone); await other.tab('platoon'); await expect(card(other, 'ספירת סמים')).toBeVisible();
  receiver.views = {}; await other.page.click('#lv-r'); await other.page.click('#ok');
  await comeBack(phone);
  await expect(phone.page.locator('#lv')).toHaveCount(0);
  await expect(phone.page.locator('#tabs [data-v="platoon"]')).toBeHidden();
});

test('someone with no kit who moved to another role is told to the sheet, also later', async ({ phone, receiver }) => {
  platoons(receiver); await manager(phone);
  const id = receiver.holds[0].phone; receiver.views[id] = 2; await comeBack(phone);
  await expect(phone.page.locator('#tabs [data-v="platoon"]')).toBeVisible();
  await phone.tab('setup'); await phone.page.check('#off'); await phone.save();
  await expect.poll(() => receiver.holds.filter(h => h.by).length).toBe(0);
  expect(receiver.views[id]).toBe(2);
  await phone.airplane(true);
  await phone.tab('setup'); await phone.page.click('#rl [data-r="medic"]'); await phone.page.check('#off'); await phone.save(); await phone.tab('home');
  await expect(phone.page.locator('#tabs [data-v="platoon"]')).toBeHidden();
  await phone.airplane(false); await comeBack(phone);
  await expect.poll(() => receiver.views[id]).toBeUndefined();
  await expect.poll(async () => (await phone.stored()).sees).toBe(0);
});

test('the exchange boxes of its ambulances are in the count, under the ambulance', async ({ phone, receiver }) => {
  receiver.config.kits.tisp.groups[0].closed = 'לבקש ארגז חדש';
  platoons(receiver); receiver.company.cars.list.forEach(a => { a.box = a.n; });
  receiver.holds = [hold('medic', 4, 'ליאור')]; receiver.log = [check('daily', 1, { box: { state: 'gone', exp: '' } })];
  await commander(phone);
  const drugs = card(phone, 'ספירת סמים'), done = card(phone, 'ספרו (1)');
  await expect(drugs.locator('.tally')).toHaveText('1 מתוך 3 ערכות נספרו');
  await expect(drugs.locator('.rec').filter({ hasText: '2B' })).toHaveText(/ארגז תספוקת · נספר בבדיקה היומית.*לא נספר/);
  await done.locator('summary').click();
  await expect(done.locator('.rec')).toHaveText(/2A.*ארגז תספוקת.*ספר\/ה: בודק\/ת.*לא נמצא באמבולנס.*לא תקין/);
  await expect(card(phone, 'מה חסר בציוד (1)')).toBeVisible();
  receiver.log.push({ ...check('daily', 1, { box: { state: 'no', exp: '' } }), id: 'later', ts: new Date().toISOString() });
  await phone.page.click('#lv-r');
  await expect(card(phone, 'לא תקין (1)')).toBeVisible();
  await expect(card(phone, 'מה חסר בציוד (0)')).toBeVisible();
});

test('a commander can choose a platoon that is not on standby on a new phone', async ({ phone, receiver }) => {
  platoons(receiver); await commander(phone, 1);
  await expect(phone.page.locator('#lv')).toContainText('לבנה 1 לא בכוננות. לבנה 2 החליפה אותה.');
});

test('a commander is told when the company has no platoons any more', async ({ phone, receiver }) => {
  platoons(receiver); await commander(phone);
  receiver.company.cars = { ...receiver.company.cars, rev: 9, on: false, sites: [] };
  await comeBack(phone);
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.sites.length)).toBe(0);
  await phone.tab('setup'); await phone.page.click('#st button'); await phone.save();
  await expect(phone.error()).toContainText('עדיין לא הוגדרו לבנות');
});

test('the ambulances of the daily check are framed, although nobody can press them here', async ({ phone, receiver }) => {
  platoons(receiver); await commander(phone);
  await expect(phone.page.locator('#lv .crews > div').first()).toHaveCSS('border-top-width', '1px');
});

test('the commander appears in open settings once there is a code, and a typed name stays', async ({ phone, receiver }) => {
  receiver.config.roles = ['event']; platoons(receiver);
  await phone.open(); await phone.join();
  await expect(phone.page.locator('#un')).toBeVisible();
  await phone.page.fill('#nm', 'רוני');
  await expect(phone.page.locator('#rl')).not.toContainText('מפקד/ת לבנה');
  receiver.config.roles = ['event', 'platoon'];
  await comeBack(phone);
  await expect(phone.page.locator('#rl')).toContainText('מפקד/ת לבנה');
  await expect(phone.page.locator('#nm')).toHaveValue('רוני');
});

test('the ambulances in settings are of the platoon shown, also after new lists', async ({ phone, receiver }) => {
  platoons(receiver);
  await choose(phone, 'mtb', 2); await phone.page.check('#off'); await phone.save();
  await expect.poll(async () => (await phone.stored()).unit).toBe(2);
  await phone.tab('setup'); await phone.page.click('#un [data-u="3"]');
  await expect(phone.page.locator('#tm .amb button')).toHaveCount(1);
  receiver.config.roles = ['event'];
  await comeBack(phone);
  await expect(phone.page.locator('#un .on')).toContainText('2');
  await expect(phone.page.locator('#tm .amb button')).toHaveCount(2);
});
