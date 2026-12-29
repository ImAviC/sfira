const path = require('path');
const { test, expect, month, STORE } = require('./support/app');

const PICTURE = path.join(__dirname, '..', 'icon-512.png');
const gearRow = (phone, item) => phone.page.locator('.gear .row').filter({ hasText: item });

/** Sets up a senior medic. @param {object} phone @param {object} [kits] - As for Phone.setup(). None means off duty. */
async function senior(phone, kits) {
  await phone.open();
  await phone.join();
  await phone.page.click('#rl button[data-r="mtb"]');
  if (!kits) await phone.page.check('#off');
  await phone.setup({ role: null, kits: kits || {}, name: 'מקבל' });
}
/** Starts receiving. @param {object} phone @param {'drugs'|'bag'|'both'} what */
async function receive(phone, what) { await phone.page.click('#rc'); await phone.page.click(`[data-what="${what}"]`); }
/** Draws a line in a signature box. @param {object} phone @param {string} id */
async function sign(phone, id) {
  const box = phone.page.locator(id);
  await box.scrollIntoViewIfNeeded();
  const b = await box.boundingBox();
  await phone.page.mouse.move(b.x + 30, b.y + 30);
  await phone.page.mouse.down();
  await phone.page.mouse.move(b.x + 160, b.y + 70, { steps: 8 });
  await phone.page.mouse.move(b.x + 230, b.y + 25, { steps: 8 });
  await phone.page.mouse.up();
}
/** Signs for both medics. @param {object} phone @param {string} [from] - The giver's name, or none to keep what is there. */
async function signBoth(phone, from) { if (from) await phone.page.fill('#gf', from); await sign(phone, '#sf'); await sign(phone, '#st2'); }
/** Goes through the drugs of bag 2 up to the saved signatures. @param {object} phone */
async function receiveDrugs(phone) {
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.setInputFiles('#cam', PICTURE);
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  await phone.countAll();
  await phone.send();
  await signBoth(phone, 'מוסר');
  await phone.send();
}

test('drugs and bag are signed for apart, and arrive as two reports', async ({ phone, receiver }) => {
  await senior(phone);
  await receive(phone, 'both');
  await expect(phone.page.locator('main')).toContainText('חלק 1 מתוך 2');
  await receiveDrugs(phone);
  await expect(phone.page.locator('main')).toContainText('חלק 2 מתוך 2');
  await expect(phone.page.locator('.gear h2')).toHaveText('דמה 2 מס׳ 2 וציוד קבוע');
  await phone.page.click('.allin');
  await gearRow(phone, 'ציוד ד').locator('.hasnt').click();
  await gearRow(phone, 'ציוד ד').locator('.gwhy').fill('נשאר ברכב');
  await phone.send();
  await expect(phone.page.locator('.kitsum')).toContainText('נמצאו 2 מתוך 3 פריטים');
  await expect(phone.page.locator('.kitsum .bad')).toHaveText('חסר: ציוד ד · נשאר ברכב');
  await expect(phone.page.locator('#gf')).toHaveValue('מוסר');
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  const [drugs, bag] = receiver.log;
  expect([drugs.part, bag.part]).toEqual([undefined, 'bag']);
  expect(drugs.rows).toHaveLength(1);
  expect(bag).toMatchObject({ no: '2', rows: [], ho: { from: 'מוסר', photos: [] }, gear: [{ item: 'ציוד ג', ok: true }, { item: 'ציוד ד', ok: false, why: 'נשאר ברכב' }, { item: 'ציוד ה', ok: true }] });
  expect(bag.ho.signFrom).toMatch(/^data:image\/png/);
  expect(bag.ho.id).not.toBe(drugs.ho.id);
  await phone.tab('count');
  await expect(phone.page.locator('#minecard')).toContainText('סמים ✓ · תיק וציוד קבוע ✓');
  await expect(phone.page.locator('.kit h2')).toHaveText('סמים של דמה 2 מס׳ 2');
});

test('someone with only the bag is not asked to count its drugs', async ({ phone, receiver }) => {
  await senior(phone);
  await receive(phone, 'bag');
  await phone.page.selectOption('#r-vest', '1');
  await phone.page.click('.allin');
  await phone.send();
  await signBoth(phone, 'מוסר');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('count');
  await expect(phone.page.locator('#minecard')).toContainText('הסמים אצל מט״ב אחר, ולכן לא תתבקש/י לספור אותם.');
  await expect(phone.page.locator('.kit')).toHaveCount(0);
  const { mine, bag } = await phone.stored();
  expect([mine.vest, bag.vest]).toEqual(['', '1']);
});

test('every item is marked, and a missing one says what happened', async ({ phone }) => {
  await senior(phone);
  await receive(phone, 'bag');
  await phone.send();
  await expect(phone.error()).toContainText('בחר/י איזה תיק');
  await phone.page.selectOption('#r-aran', '1');
  await phone.send();
  await expect(phone.error()).toContainText('לסמן "יש" או "חסר"');
  await phone.page.click('.allin');
  await gearRow(phone, 'ציוד ה').locator('.hasnt').click();
  await phone.send();
  await expect(phone.error()).toContainText('לכתוב מה קרה');
  await gearRow(phone, 'ציוד ה').locator('.has').click();
  await phone.send();
  await expect(phone.page.locator('.kitsum')).toContainText('נמצאו 3 מתוך 3 פריטים');
  await phone.send();
  await expect(phone.error()).toContainText('חסר שם');
  await signBoth(phone, 'מוסר');
  await phone.page.click('#bk'); // correcting the list clears the signatures
  await expect(phone.page.locator('.gear .has.on')).toHaveCount(3);
  await phone.send();
  await phone.send();
  await expect(phone.error()).toContainText('חתימה של המוסר/ת');
  expect((await phone.stored()).records).toHaveLength(0);
});

test('an app closed between the parts goes on with the bag and never repeats the drugs', async ({ phone, receiver }) => {
  await senior(phone);
  await phone.readyForOffline();
  await phone.airplane(true);
  await receive(phone, 'both');
  await receiveDrugs(phone);
  await phone.page.click('.allin');
  await gearRow(phone, 'ציוד ג').locator('.hasnt').click();
  await gearRow(phone, 'ציוד ג').locator('.gwhy').fill('אבד');
  await phone.reopen();
  await phone.page.getByRole('button', { name: 'המשך הקבלה' }).click();
  await expect(phone.page.locator('main')).toContainText('חלק 2 מתוך 2');
  await expect(gearRow(phone, 'ציוד ג').locator('.gwhy')).toHaveValue('אבד');
  await phone.send();
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  expect(await phone.pending()).toHaveLength(2);
  await phone.airplane(false);
  await expect.poll(() => receiver.log.map(r => r.part || 'drugs')).toEqual(['drugs', 'bag']);
});

test('a bag the phone could not save is not kept, and can be tried again', async ({ phone, receiver }) => {
  await senior(phone);
  await receive(phone, 'bag');
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.click('.allin');
  await phone.send();
  await signBoth(phone, 'מוסר');
  await phone.page.evaluate(() => {
    window.real = [Storage.prototype.setItem, IDBObjectStore.prototype.put];
    Storage.prototype.setItem = () => { throw new Error('full'); }; IDBObjectStore.prototype.put = () => { throw new Error('full'); };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא הצליח לשמור');
  await phone.page.evaluate(() => { [Storage.prototype.setItem, IDBObjectStore.prototype.put] = window.real; });
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect((await phone.stored()).records).toHaveLength(1);
});

test('drugs that someone else received leave this phone, and the bag stays', async ({ phone, receiver }) => {
  await senior(phone, { ma: '2' });
  await expect(phone.page.locator('#minecard')).toContainText('סמים ✓ · תיק וציוד קבוע ✓');
  receiver.moved = [{ kit: 'ערכת דמה 2', no: '2', part: 'drugs', to: 'אחר', ts: Date.now() + 1000 }];
  await phone.reopen();
  await expect(phone.page.locator('main .note').first()).toHaveText('סמים של דמה 2 מס׳ 2 עברו אל אחר');
  await expect(phone.page.locator('#minecard')).toContainText('הסמים אצל מט״ב אחר');
  receiver.moved = [{ kit: 'ערכת דמה 2', no: '2', part: 'bag', to: 'אחר', ts: Date.now() + 1000 }];
  await phone.reopen();
  await expect(phone.page.getByRole('heading', { name: 'לא בכוננות' })).toBeVisible();
});

test('the role of a doctor or a paramedic is named so that both find it', async ({ phone }) => {
  await senior(phone, { ma: '2' });
  await expect(phone.page.locator('#hdr')).toHaveText(/· מט״ב$/);
  await phone.tab('setup');
  await expect(phone.page.locator('#rl button.on')).toHaveText('מט״ב (רופא/ה או פרמדיק/ית)');
});

test('settings ask which parts are on this medic, both ticked at first', async ({ phone }) => {
  await senior(phone, { ma: '2' });
  await phone.tab('setup');
  await expect(phone.page.locator('#mv-parts')).toBeHidden();
  await phone.page.selectOption('#mv', '1');
  await expect(phone.page.locator('#mv-drugs')).toBeChecked();
  await phone.page.uncheck('#mv-drugs');
  await phone.page.uncheck('#mv-bag');
  await phone.page.click('#sv');
  await expect(phone.error()).toContainText('לסמן סמים, תיק וציוד קבוע, או את שניהם');
  await phone.page.check('#mv-bag');
  await phone.page.click('#sv');
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  const { mine, bag } = await phone.stored();
  expect([mine.vest, mine.aran, bag.vest, bag.aran]).toEqual(['', '2', '1', '2']);
});

test('saving settings keeps the drugs of one bag beside the equipment of another', async ({ phone, receiver }) => {
  await senior(phone, { ma: '1' });
  await receive(phone, 'drugs');
  await receiveDrugs(phone);
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('count');
  await expect(phone.page.locator('#minecard .rec')).toHaveCount(2);
  await phone.tab('setup');
  await expect(phone.page.locator('#mineBox')).toContainText('הסמים שעליי הם של מס׳ 2, והתיק הוא מס׳ 1.');
  await phone.page.click('#sv');
  const { mine, bag } = await phone.stored();
  expect([mine.aran, bag.aran]).toEqual(['2', '1']);
});

test('a phone from before version 17 keeps its bag with both parts, and a report that waited', async ({ phone, receiver }) => {
  await senior(phone, { mv: '1' });
  await phone.page.evaluate(key => { const s = JSON.parse(localStorage.getItem(key)); delete s.bag; delete s.bagAt; s.mineAt = { vest: 5 }; localStorage.setItem(key, JSON.stringify(s)); }, STORE);
  await phone.reopen();
  await expect(phone.page.locator('#minecard')).toContainText('סמים ✓ · תיק וציוד קבוע ✓');
  await phone.tab('setup');
  await phone.page.click('#sv');
  expect((await phone.stored()).bag.vest).toBe('1');
  expect((await phone.stored()).bagAt.vest).toBe(5);
});

test('with no equipment list on the phone the bag cannot be signed, and the drugs can', async ({ phone, receiver }) => {
  receiver.config = { ...receiver.config, gear: undefined };
  await senior(phone);
  await receive(phone, 'bag');
  await phone.page.selectOption('#r-aran', '2');
  await expect(phone.page.locator('.gear .note')).toContainText('רשימת הציוד עוד לא הגיעה');
  await phone.send();
  await expect(phone.error()).toBeVisible();
  await phone.page.click('#bk');
  await phone.page.click('[data-what="drugs"]');
  await expect(phone.page.locator('.kit')).toHaveCount(1);
});

test('with the handover off only what was ticked is marked', async ({ phone, receiver }) => {
  receiver.company = { ...receiver.company, handover: false };
  await senior(phone);
  await phone.page.click('#rc');
  await phone.page.selectOption('#t-vest', '3');
  await phone.page.uncheck('#t-vest-drugs');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0]).toMatchObject({ took: true, part: 'bag', no: '3', rows: [] });
  expect(receiver.log[0].gear).toBeUndefined();
  const { mine, bag } = await phone.stored();
  expect([mine.vest, bag.vest]).toEqual(['', '3']);
});

test('going back after the drugs were saved offers only the bag', async ({ phone, receiver }) => {
  await senior(phone);
  await receive(phone, 'both');
  await receiveDrugs(phone);
  await phone.page.click('#bk');
  await expect(phone.page.locator('[data-what]')).toHaveCount(1);
  await phone.reopen();
  await phone.page.getByRole('button', { name: 'המשך הקבלה' }).click();
  await expect(phone.page.locator('[data-what]')).toHaveCount(1);
  await phone.page.click('[data-what="bag"]');
  await expect(phone.page.locator('#r-aran')).toHaveValue('2');
  await phone.page.click('#bk');
  await phone.page.click('#bk');
  await expect(phone.page.locator('#rc')).toHaveText('קבלה ממט״ב אחר');
  expect(receiver.log).toHaveLength(1);
});

test('a count begun before going back can still be reached after closing the app', async ({ phone }) => {
  await senior(phone);
  await receive(phone, 'drugs');
  await phone.page.selectOption('#r-aran', '2');
  await phone.countAll();
  await phone.page.click('#bk');
  await phone.reopen();
  await phone.page.click('#rc');
  await phone.page.click('[data-what="drugs"]');
  await expect(phone.row('פריט ב').locator('.cnt')).toHaveValue('19');
});

test('drugs that leave while settings are open do not change the number of the bag', async ({ phone, receiver }) => {
  await senior(phone, { ma: '1' });
  await receive(phone, 'drugs');
  await receiveDrugs(phone);
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('setup');
  receiver.moved = [{ kit: 'ערכת דמה 2', no: '2', part: 'drugs', to: 'אחר', ts: Date.now() + 5000 }];
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(phone.page.locator('.toast')).toContainText('עברו אל אחר');
  await expect(phone.page.locator('#ma')).toHaveValue('1');
  await phone.page.click('#sv');
  const { mine, bag } = await phone.stored();
  expect([mine.aran, bag.aran]).toEqual(['', '1']);
});

test('a bag is not marked while the sheet is from before version 17', async ({ phone, receiver }) => {
  receiver.config = { ...receiver.config, gear: undefined };
  receiver.company = { ...receiver.company, handover: false };
  await senior(phone);
  await phone.page.click('#rc');
  await phone.page.selectOption('#t-vest', '3');
  await phone.send();
  await expect(phone.error()).toContainText('רשימת הציוד');
  await phone.page.uncheck('#t-vest-bag');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
});
