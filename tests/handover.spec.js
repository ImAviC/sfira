const path = require('path');
const { test, expect, month } = require('./support/app');

const PICTURE = path.join(__dirname, '..', 'icon-512.png');
const ON_DUTY = { role: 'mtb', kits: { mv: '1' }, name: 'מקבל' };

/** Sets up a senior medic who carries no bag. @param {object} phone */
async function offDuty(phone) {
  await phone.open();
  await phone.join();
  await phone.page.click('#rl button[data-r="mtb"]');
  await phone.page.check('#off');
  await phone.setup({ role: null, kits: {}, name: 'מקבל' });
}
/** Starts receiving drugs only. @param {object} phone */
async function startDrugs(phone) { await phone.page.click('#rc'); await phone.page.click('[data-what="drugs"]'); }
/** Fills in the first screen for one bag with a single open group. @param {object} phone @param {string} [count] */
async function fillBag(phone, count) {
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.setInputFiles('#cam', PICTURE);
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  await phone.countAll();
  if (count) { await phone.row('פריט ב').locator('.cnt').fill(count); await phone.row('פריט ב').locator('.whyt').fill('סיבת חוסר'); }
  await phone.send();
  await expect(phone.page.locator('#sf')).toBeVisible();
}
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
/** Names the giver and signs for both. @param {object} phone */
async function signBoth(phone) { await phone.page.fill('#gf', 'מוסר'); await sign(phone, '#sf'); await sign(phone, '#st2'); }
/** @param {object} phone @returns {Promise<number>} Photos waiting in the phone's database. */
const waitingPhotos = phone => phone.page.evaluate(() => new Promise((ok, no) => {
  const open = indexedDB.open('sfira', 1);
  open.onsuccess = () => { const q = open.result.transaction('s').objectStore('s').getAllKeys(); q.onsuccess = () => { ok(q.result.filter(k => k.startsWith('photo:')).length); open.result.close(); }; };
  open.onerror = no;
}));

test('a bag is received with a photo, a count and both signatures', async ({ phone, receiver }) => {
  await offDuty(phone);
  await expect(phone.page.getByRole('heading', { name: 'לא בכוננות' })).toBeVisible();
  await fillBag(phone);
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  const [report] = receiver.log;
  expect(report).toMatchObject({ by: 'מקבל', no: '2', loc: 'אתר א', rows: [{ drug: 'פריט ב', count: 19 }], ho: { from: 'מוסר', gapReason: '' } });
  expect(report.ho.signFrom).toMatch(/^data:image\/png;base64,/);
  expect(report.ho.signTo).toMatch(/^data:image\/png;base64,/);
  expect(report.ho.signFrom.length).toBeLessThan(50000); // a cell holds no more, if the picture cannot be drawn
  await expect.poll(() => receiver.photos.length).toBe(1);
  expect(receiver.photos[0]).toMatchObject({ id: report.ho.photos[0], ho: report.ho.id });
  expect(receiver.photos[0].data).toMatch(/^data:image\/jpeg;base64,/);
  await expect.poll(() => waitingPhotos(phone)).toBe(0);
  const kept = await phone.stored();
  expect(kept.mine.aran).toBe('2');
  expect(kept.records[0].ho).toEqual({ id: report.ho.id, from: 'מוסר' }); // signatures would fill the phone
});

test('two bags received together share one handover', async ({ phone, receiver }) => {
  await offDuty(phone);
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.selectOption('#r-vest', '3');
  await phone.page.setInputFiles('#cam', PICTURE);
  for (const b of await phone.page.locator('.all').all()) await b.click();
  await phone.page.click('.sy');
  for (const f of await phone.page.locator('.exp:visible, .sexp').all()) await f.fill(month(24));
  await phone.send();
  await signBoth(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[0].ho).toEqual(receiver.log[1].ho);
  expect((await phone.stored()).mine).toMatchObject({ vest: '3', aran: '2' });
});

test('nothing is accepted without a bag, a photo, a name and both signatures', async ({ phone }) => {
  await offDuty(phone);
  await startDrugs(phone);
  await phone.send();
  await expect(phone.error()).toContainText('בחר/י איזה תיק');
  await phone.page.selectOption('#r-aran', '2');
  await phone.countAll();
  await phone.send();
  await expect(phone.error()).toContainText('צריך לצלם');
  await phone.page.setInputFiles('#cam', PICTURE);
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  await phone.send();
  await phone.send();
  await expect(phone.error()).toContainText('חסר שם המט״ב שמוסר');
  await phone.page.fill('#gf', 'מקבל');
  await phone.send();
  await expect(phone.error()).toContainText('זהה לשם שלך');
  await phone.page.fill('#gf', 'מוסר');
  await phone.send();
  await expect(phone.error()).toContainText('חתימה של המוסר/ת');
  await sign(phone, '#sf');
  await phone.send();
  await expect(phone.error()).toContainText('חתימה של המקבל/ת');
  expect((await phone.stored()).records).toHaveLength(0);
});

test('a difference from the last count is shown to both and needs a reason', async ({ phone, receiver }) => {
  receiver.last = [{ sub: ' ', drug: 'פריט  ב ', count: 19 }]; // the sheet's spacing may differ
  await offDuty(phone);
  await fillBag(phone, '16');
  await expect(phone.page.locator('.kitsum')).toContainText('בספירה האחרונה היה 19');
  await signBoth(phone);
  await phone.send();
  await expect(phone.error()).toContainText('סיבה להבדל');
  await phone.page.fill('#gw', 'נצרך במשמרת');
  await phone.send();
  await expect.poll(() => receiver.log.at(-1)?.ho.gapReason).toBe('נצרך במשמרת');
});

test('going back to correct a number keeps the count and clears the signatures', async ({ phone, receiver }) => {
  await offDuty(phone);
  await fillBag(phone);
  await signBoth(phone);
  await phone.page.click('#bk');
  await expect(phone.row('פריט ב').locator('.cnt')).toHaveValue('19');
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  await phone.row('פריט ב').locator('.cnt').fill('20');
  await phone.row('פריט ב').locator('.whyt').fill('עודף');
  await phone.page.locator('.loc').selectOption('אתר ב');
  await phone.send();
  await phone.page.click('#bk');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
  await phone.send();
  await phone.send();
  await expect(phone.error()).toContainText('חתימה של המוסר/ת');
  await signBoth(phone);
  await phone.send();
  await expect.poll(() => receiver.log.at(-1)?.rows[0].count).toBe(20);
});

test('a handover made with no reception survives closing the app and is sent later with its photo', async ({ phone, receiver }) => {
  await offDuty(phone);
  await phone.readyForOffline();
  await phone.airplane(true);
  await fillBag(phone);
  await expect(phone.page.getByText('לא התקבלה השוואה לספירה האחרונה')).toBeVisible();
  await signBoth(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.reopen();
  await phone.tab('outbox');
  await expect(phone.page.getByText('1 דיווחים ממתינים')).toBeVisible();
  await expect(phone.page.getByText('1 תמונות ממתינות')).toBeVisible();
  expect(await waitingPhotos(phone)).toBe(1);
  await phone.airplane(false);
  await expect.poll(() => receiver.photos.length).toBe(1);
  expect(receiver.log).toHaveLength(1);
  expect(receiver.log[0].ho.signTo).toMatch(/^data:image\/png/);
  await expect(phone.page.getByText('הכל נשלח ✓')).toBeVisible();
});

test('when the photos cannot be saved nothing is kept, and the signatures stay for another try', async ({ phone, receiver }) => {
  await offDuty(phone);
  await fillBag(phone);
  await signBoth(phone);
  await phone.page.evaluate(() => { window.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new Error('full'); }; });
  await phone.send();
  await expect(phone.error()).toContainText('לא הצליח לשמור');
  expect(await phone.stored()).toMatchObject({ records: [], mine: { aran: '' } });
  await phone.page.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('a handover interrupted by the phone can be continued', async ({ phone }) => {
  await offDuty(phone);
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  await phone.countAll();
  await phone.reopen();
  await phone.page.getByRole('button', { name: 'המשך הקבלה' }).click();
  await expect(phone.page.locator('#r-aran')).toHaveValue('2');
  await expect(phone.row('פריט ב').locator('.cnt')).toHaveValue('19');
  await phone.page.click('#bk');
  await phone.page.click('#bk');
  await expect(phone.page.getByRole('button', { name: 'קבלה ממט״ב אחר' })).toBeVisible();
  expect((await phone.stored()).draft).toEqual({});
});

test('a bag someone else received leaves the phone of the medic who gave it', async ({ phone, receiver }) => {
  await phone.start(ON_DUTY);
  receiver.moved = [{ kit: 'ערכת דמה 1', no: '1', to: 'אחר', ts: Date.now() + 1000 }];
  await phone.reopen();
  await expect(phone.page.getByRole('heading', { name: 'לא בכוננות' })).toBeVisible();
  await expect(phone.page.locator('.toast')).toContainText('עבר אל אחר');
  expect((await phone.stored()).mine).toMatchObject({ vest: '', tisp: '' });
});

test('an older handover does not take away a bag received after it', async ({ phone, receiver }) => {
  receiver.moved = [{ kit: 'ערכת דמה 1', no: '1', to: 'אחר', ts: Date.now() - 60000 }];
  await phone.start(ON_DUTY);
  const asked = phone.page.waitForResponse(res => (res.request().postData() || '').includes('"bags"'));
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await asked;
  expect((await phone.stored()).mine.vest).toBe('1');
});

/** Makes the app ask the sheet about its bags now, and waits for the message that one is gone. @param {object} phone */
async function noticeMoved(phone) {
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(phone.page.locator('.toast')).toContainText('עבר אל אחר');
}
const MOVED = [{ kit: 'ערכת דמה 1', no: '1', to: 'אחר', get ts() { return Date.now(); } }];

test('a bag that moved during a count is dropped, and the other bag can still be sent', async ({ phone, receiver }) => {
  await phone.start({ ...ON_DUTY, kits: { mv: '1', ma: '2' } });
  await phone.page.locator('.kit[data-kit="vest"] .all').click();
  const other = phone.page.locator('.kit[data-kit="aran"]');
  await other.locator('.all').click();
  await other.locator('.exp').fill(month(24));
  receiver.moved = MOVED;
  await noticeMoved(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].kit).toBe('ערכת דמה 2');
});

test('saving settings that were open does not bring back a bag that moved', async ({ phone, receiver }) => {
  await phone.start({ ...ON_DUTY, kits: { mv: '1', ma: '2' } });
  await phone.tab('setup');
  receiver.moved = MOVED;
  await noticeMoved(phone);
  await phone.page.click('#sv');
  expect((await phone.stored()).mine).toMatchObject({ vest: '', aran: '2' });
});

test('the chosen place stays when another bag is added and after closing the app', async ({ phone }) => {
  await offDuty(phone);
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  const place = phone.page.locator('.kit[data-kit="aran"] .loc');
  await place.selectOption('אתר ב');
  await phone.page.selectOption('#r-vest', '1');
  await expect(place).toHaveValue('אתר ב');
  await phone.reopen();
  await phone.page.click('#rc');
  await expect(phone.page.locator('.kit[data-kit="aran"] .loc')).toHaveValue('אתר ב');
});

test('numbers cannot change while they are compared with the last count', async ({ phone }) => {
  await offDuty(phone);
  let answer;
  await phone.page.route('**/*', async route => {
    if ((route.request().postData() || '').includes('"lastCounts"')) await new Promise(go => { answer = go; });
    await route.continue();
  });
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.setInputFiles('#cam', PICTURE);
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  await phone.countAll();
  await phone.send();
  await expect.poll(() => !!answer).toBe(true);
  expect(await phone.page.locator('.kit').evaluate(e => e.inert)).toBe(true);
  answer();
  await expect(phone.page.locator('.kitsum')).toContainText('19');
});

test('signatures stay on the phone until the sheet says it recorded them', async ({ phone, receiver }) => {
  receiver.beforeHandovers = true;
  await offDuty(phone);
  await fillBag(phone);
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect((await phone.pending())[0].ho.signFrom).toMatch(/^data:image/);
  receiver.beforeHandovers = false;
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
});

test('a dense signature still fits a cell', async ({ phone, receiver }) => {
  await offDuty(phone);
  await fillBag(phone);
  await signBoth(phone);
  await phone.page.locator('#sf').evaluate(c => {
    const g = c.getContext('2d'); g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < 1500; i++) g.lineTo(300 + 290 * Math.sin(i * 12.9898), 100 + 95 * Math.sin(i * 78.233));
    g.stroke();
  });
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].ho.signFrom.length).toBeLessThan(50000);
});

test('photos are saved even after the phone closed the database', async ({ phone, receiver }) => {
  await phone.context.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) { const q = open.apply(this, a); q.addEventListener('success', () => { window.db = q.result; }); return q; };
  });
  await offDuty(phone);
  await fillBag(phone);
  await signBoth(phone);
  await phone.page.evaluate(() => window.db.close());
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.photos.length).toBe(1);
});

test('a second bag of the same type warns about the one already carried', async ({ phone }) => {
  await phone.start(ON_DUTY);
  await startDrugs(phone);
  await phone.page.selectOption('#r-vest', '2');
  await expect(phone.page.locator('#rk > .note')).toContainText('רשומים עליך כבר סמים של דמה 1 מס׳ 1');
});

test('the medic who gave a bag gets no "counted after you" notice about it', async ({ phone, receiver }) => {
  await phone.start(ON_DUTY);
  await phone.page.locator('.kit .all').first().click();
  await phone.page.click('.sy');
  for (const f of await phone.page.locator('.exp:visible, .sexp').all()) await f.fill(month(24));
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  const later = { kit: 'ערכת דמה 1', no: '1', by: 'אחר', ts: new Date().toISOString(), rows: [] };
  receiver.log.push({ ...later, id: 'hand', ho: { id: 'h' } });
  const ask = async () => { const n = receiver.asks.length; await phone.page.evaluate(() => dispatchEvent(new Event('online'))); await expect.poll(() => receiver.asks.length).toBeGreaterThan(n); };
  await ask();
  await expect(phone.page.locator('#alerts .note')).toHaveCount(0);
  receiver.log.push({ ...later, id: 'count' });
  await ask();
  await expect(phone.page.locator('#alerts .note')).toHaveCount(1);
});

test('a count that arrives while signing is still told after the handover', async ({ phone, receiver }) => {
  await offDuty(phone);
  await fillBag(phone);
  const count = { kit: 'ערכת דמה 2', no: '2', ts: new Date().toISOString(), rows: [] };
  receiver.log.push({ ...count, id: 'third', by: 'שלישי' }, { ...count, id: 'giver', by: 'מוסר' });
  const n = receiver.asks.length;
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(() => receiver.asks.length).toBeGreaterThan(n);
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#alerts .note')).toHaveCount(1); // not the giver, who signed
  await expect(phone.page.locator('#alerts .note')).toContainText('שלישי');
});

test('the same-day check takes a received bag off the phone of the medic who gave it', async ({ phone, receiver }) => {
  await phone.start(ON_DUTY);
  await expect.poll(() => receiver.asks.length).toBeGreaterThan(0);
  receiver.moved = MOVED;
  receiver.log.push({ id: 'hand', kit: 'ערכת דמה 1', no: '1', by: 'אחר', ts: new Date().toISOString(), rows: [], ho: { id: 'h' } });
  await phone.page.locator('.kit .all').first().click(); // the first change asks at once
  await expect(phone.page.getByRole('heading', { name: 'לא בכוננות' })).toBeVisible();
});

test('a senior medic can receive, count and hand on a vest without ever having the other bag', async ({ phone, receiver }) => {
  await offDuty(phone);
  await startDrugs(phone);
  await phone.page.selectOption('#r-vest', '1');
  await phone.page.setInputFiles('#cam', PICTURE);
  await expect(phone.page.locator('#shots img')).toHaveCount(1);
  const fill = async () => {
    await phone.page.locator('.all').first().click();
    await phone.page.click('.sy');
    for (const f of await phone.page.locator('.exp:visible, .sexp').all()) await f.fill(month(24));
  };
  await fill();
  await phone.send();
  await signBoth(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('setup');
  await expect(phone.page.locator('#ma')).toHaveValue('');
  await phone.page.click('#sv');
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  await fill();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log.map(r => r.kit)).toEqual(['ערכת דמה 1', 'ערכת דמה 1']);
  receiver.moved = [{ ...MOVED[0], ts: Date.now() + 5000 }]; // clearly after this medic received it
  await phone.reopen();
  await expect(phone.page.getByRole('heading', { name: 'לא בכוננות' })).toBeVisible();
});

test('a bag with two batches of a drug shows each before signing, and compares their total', async ({ phone, receiver }) => {
  receiver.last = [{ sub: '', drug: 'פריט ב', count: 19 }];
  await offDuty(phone);
  await startDrugs(phone);
  await phone.page.selectOption('#r-aran', '2');
  await phone.page.setInputFiles('#cam', PICTURE);
  const row = phone.row('פריט ב');
  await row.locator('.lotadd').click();
  for (const [i, [count, batch]] of [['12', 'T-1'], ['7', 'T-2']].entries()) {
    await row.locator('.cnt').nth(i).fill(count);
    await row.locator('.batch').nth(i).fill(batch);
    await row.locator('.exp').nth(i).fill(month(24));
  }
  await phone.send();
  await expect(phone.page.locator('.kitsum')).toContainText('אצווה T-1: 12');
  await expect(phone.page.locator('.kitsum')).toContainText('אצווה T-2: 7');
  await expect(phone.page.locator('#gapBox')).toHaveCount(0);
  await signBoth(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0].rows[0]).toMatchObject({ count: 19, lots: [{ count: 12, batch: 'T-1' }, { count: 7, batch: 'T-2' }] });
});
