const { test, expect, month, STORE } = require('./support/app');
const { ADMIN_CODE } = require('./support/kits');

/** Signs in as admin from settings. @param {object} phone @param {string} [code] Side effects: one network request. */
async function signIn(phone, code = ADMIN_CODE) {
  await phone.tab('setup');
  await phone.page.click('#adm');
  await phone.page.fill('#ac', code);
  await phone.page.click('#al');
}
/** Changes the lists on the receiver, as an admin on another phone would. @param {object} receiver @param {Function} change */
function changeLists(receiver, change) { const c = structuredClone(receiver.config); change(c); receiver.config = c; }
/** Tells the app it is back on the screen. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** Opens the storage room by the number of each kit, which only the admin has. It stays so until the app is opened again. @param {object} phone */
async function byNumber(phone) { const link = phone.page.locator('#sn'), list = phone.page.locator('.tbtn, #ch').first(); await expect(link.or(list).first()).toBeVisible(); if (!await list.isVisible()) await link.click(); }
const adminTab = phone => phone.page.locator('#tabs [data-v="admin"]');

test('admin is not a role, and its tab is hidden until the right code', async ({ phone, receiver }) => {
  await phone.start();
  await expect(adminTab(phone)).toBeHidden();
  await phone.tab('setup');
  await expect(phone.page.locator('#rl [data-r="admin"]')).toHaveCount(0);
  await expect(phone.page.locator('#rl button')).toHaveCount(4); // three, and the event manager
  await signIn(phone, 'WRONG');
  await expect(phone.error()).toContainText('קוד מנהל שגוי');
  await expect(adminTab(phone)).toBeHidden();
  expect(receiver.admin).toEqual([]);
  await phone.page.fill('#ac', ADMIN_CODE);
  await phone.page.click('#al');
  await expect(adminTab(phone)).toBeVisible();
});

test('on a new phone the admin needs a name and the code, not a role, a place or a kit', async ({ phone, receiver }) => {
  await phone.open();
  await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#ac', ADMIN_CODE);
  await phone.page.click('#al');
  await expect(phone.error()).toContainText('מלא/י שם');
  await phone.page.fill('#nm', 'בודק');
  await phone.page.click('#al');
  await expect(phone.page.locator('#mf')).toBeVisible();
  await expect(phone.page.locator('#hdr')).toContainText('מנהל');
  await phone.tab('company');
  await expect(phone.page.locator('#sv')).toBeHidden();
  await phone.tab('count');
  await byNumber(phone); await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.click('#one');
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log.map(r => [r.by, String(r.no), r.role])).toEqual([['בודק', '3', 'admin']]);
  await phone.reopen();
  await expect(phone.page.locator('#rl')).toBeVisible();
});

/** Opens the admin sign-in on a phone with only the access code. @param {object} phone @param {string} name @param {string} code */
async function firstSignIn(phone, name, code) {
  await phone.open();
  await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#nm', name);
  await phone.page.fill('#ac', code);
  await phone.page.click('#al');
}
/** Opens the count of one medic kit from the storage screen. @param {object} phone @param {number} no */
async function openMedicKit(phone, no) {
  await byNumber(phone);
  const kit = phone.page.locator('.tbtn[data-k="medic"]'), number = phone.page.locator(`#ch button[data-i="${no}"]`);
  await expect(kit.or(number)).toBeVisible(); // the numbers of the last kind stay open
  if (await kit.isVisible()) await kit.click();
  await phone.page.click('#sc'); // the last number is still marked
  await number.click();
  await phone.page.click('#one');
}

test('a name corrected after a wrong admin code is the one that is kept', async ({ phone, receiver }) => {
  await firstSignIn(phone, 'שם שגוי', 'WRONG');
  await expect(phone.error()).toContainText('קוד מנהל שגוי');
  await phone.page.fill('#nm', 'בודק');
  await phone.page.fill('#ac', ADMIN_CODE);
  await phone.page.click('#al');
  await expect(phone.page.locator('#mf')).toBeVisible();
  expect((await phone.stored()).name).toBe('בודק');
  expect(receiver.admin.at(-1).by).toBe('בודק');
});

test('nothing opens to a phone without a role until the admin code is confirmed', async ({ phone }) => {
  await phone.open();
  await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#nm', 'בודק');
  await phone.page.fill('#ac', 'WRONG');
  await phone.page.route('**', route => (route.request().postData() || '').includes('adminLogin') || route.continue()); // no answer comes
  await phone.page.click('#al');
  await expect(phone.page.locator('#al')).toBeDisabled();
  await phone.reopen();
  await expect(phone.page.locator('#rl')).toBeVisible();
  await expect(phone.page.locator('.tbtn')).toHaveCount(0);
});

test('a role chosen after admin use does not bring back batches of an earlier activation', async ({ phone, receiver }) => {
  receiver.company = { ...receiver.company, activation: { id: 'first', at: Date.now() - 1000 } };
  await firstSignIn(phone, 'בודק', ADMIN_CODE);
  await expect(phone.page.locator('#mf')).toBeVisible();
  await phone.tab('count');
  await openMedicKit(phone, 3);
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(Object.keys((await phone.stored()).last)).not.toEqual([]);
  await phone.tab('count');
  await openMedicKit(phone, 4);
  await phone.page.locator('.cnt').first().fill('1');
  receiver.company = { ...receiver.company, activation: { id: 'next', at: Date.now() + 1000 } };
  await phone.reopen();
  await phone.setup({ kits: { mm: '3' } });
  const { last, records, role } = await phone.stored();
  expect([role, Object.keys(last), records.length]).toEqual(['medic', [], 1]);
});

test('batches seen by the admin before the first activation are forgotten too', async ({ phone, receiver }) => {
  await firstSignIn(phone, 'בודק', ADMIN_CODE);
  await expect(phone.page.locator('#mf')).toBeVisible();
  await phone.tab('count');
  await openMedicKit(phone, 4);
  await phone.page.locator('.cnt').first().fill('1'); // an open count puts off the clearing
  await phone.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.last = { old: { batch: 'OLD' } }; localStorage.setItem(k, JSON.stringify(s)); }, STORE);
  receiver.company = { ...receiver.company, activation: { id: 'first', at: Date.now() + 1000 } };
  await phone.reopen();
  await phone.setup({ kits: { mm: '3' } });
  expect((await phone.stored()).last).toEqual({});
});

test('a name saved in settings while the admin code is checked is not replaced', async ({ phone }) => {
  await phone.open();
  await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#nm', 'שם ישן');
  await phone.page.fill('#ac', ADMIN_CODE);
  let release; const held = new Promise(go => { release = go; });
  await phone.page.route('**', async route => { if ((route.request().postData() || '').includes('adminLogin')) await held; await route.continue(); });
  await phone.page.click('#al');
  await phone.tab('setup');
  await phone.setup({ name: 'שם חדש' });
  release();
  await expect(phone.page.locator('#mf')).toBeVisible();
  expect((await phone.stored()).name).toBe('שם חדש');
});

test('settings of the admin ask only for a name and keep what the medic chose', async ({ phone }) => {
  await phone.start({ kits: { mm: '2' } });
  await signIn(phone);
  await phone.tab('setup');
  await expect(phone.page.locator('#rl, #st, #mm')).toHaveCount(0);
  await phone.page.fill('#nm', 'בודק אחר');
  await phone.save();
  await byNumber(phone); await expect(phone.page.locator('.tbtn').first()).toBeVisible();
  const { name, role, site, mine } = await phone.stored();
  expect([name, role, site, mine.medic]).toEqual(['בודק אחר', 'medic', 'אתר א', '2']);
});

test('a new activation does not send the admin to choose a kit, only after signing out', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await signIn(phone);
  await phone.tab('count');
  receiver.company = { ...receiver.company, activation: { id: 'next', at: Date.now() + 1000 } };
  await comeBack(phone);
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe('');
  await byNumber(phone); await expect(phone.page.locator('.tbtn').first()).toBeVisible();
  await phone.tab('admin');
  await phone.page.click('#mx');
  await expect(phone.page.locator('#rl')).toBeVisible();
});

test('the admin code is never stored, so reopening the app signs out', async ({ phone }) => {
  await phone.start();
  await signIn(phone);
  await expect(phone.page.locator('#mf')).toBeVisible();
  await phone.tab('count'); await byNumber(phone);
  await expect(phone.page.locator('.tbtn')).toHaveCount(5);
  expect(JSON.stringify(await phone.stored())).not.toContain(ADMIN_CODE);
  await phone.reopen();
  await expect(adminTab(phone)).toBeHidden();
});

test('a correction needs a reason and sends what the admin was looking at', async ({ phone, receiver }) => {
  await phone.start();
  await signIn(phone);
  await phone.page.click('#mf');
  await phone.page.selectOption('#fk', 'medic');
  await phone.page.selectOption('#fn', '4');
  await phone.page.click('#fl');
  await phone.page.click('.fx');
  await phone.page.fill('.fc', '9');
  await phone.page.click('.fs');
  await expect(phone.error()).toContainText('למלא סיבה');
  await phone.page.fill('.fw', 'טעות הקלדה');
  await phone.page.click('.fs');
  await expect(phone.page.locator('.fix')).toContainText('בפועל 9');
  expect(receiver.admin.at(-1)).toMatchObject({ action: 'adminCorrect', by: 'בודק', no: 4, drug: 'פריט א', count: 9, batch: 'T1', exp: '2090-01', loc: 'אתר א', reason: 'טעות הקלדה',
    seen: { count: '7', batch: 'T1', exp: '01/2090', loc: 'אתר א' } });
});

test('a correction retried after a lost connection keeps its id and is not queued', async ({ phone, receiver }) => {
  await phone.start();
  await signIn(phone);
  await phone.page.click('#mf');
  await phone.page.click('#fl');
  await phone.page.click('.fx');
  await phone.page.fill('.fw', 'בדיקה');
  receiver.mode = 'down';
  await phone.page.click('.fs');
  await expect(phone.error()).toContainText('דורשות קליטה');
  expect(await phone.pending()).toEqual([]);
  receiver.mode = 'ok';
  await phone.page.click('.fs');
  await expect(phone.page.locator('.fx')).toBeVisible();
  expect(receiver.admin.filter(x => x.action === 'adminCorrect')).toHaveLength(1);
});

test('standards, drugs and new kits are saved together with a reason', async ({ phone, receiver }) => {
  await phone.start();
  await signIn(phone);
  await phone.page.click('#mk');
  const medic = phone.page.locator('.ek[data-k="medic"]');
  await medic.locator('summary').click();
  await medic.locator('.pk').fill('12');
  await medic.locator('.nd').fill('פריט ד');
  await medic.locator('.da').click();
  await phone.page.click('#nk summary');
  await phone.page.fill('#kname', 'ערכת דמה 6');
  await phone.page.fill('#klabel', 'דמה 6');
  await phone.page.fill('#kdrug', 'פריט א');
  await phone.page.click('#ka');
  await phone.page.click('#es');
  await expect(phone.error()).toContainText('למלא סיבה');
  await phone.page.fill('#ew', 'תקן חדש');
  await phone.page.click('#es');
  await expect(phone.page.locator('#mf')).toBeVisible();
  await expect(phone.page.locator('main')).not.toContainText('סיכום סמים');
  expect(receiver.config.kits.medic.groups[0].rows).toEqual([{ drug: 'פריט א', pk: 12 }, { drug: 'פריט ד', pk: 1 }]);
  expect(Object.values(receiver.config.kits).at(-1)).toMatchObject({ name: 'ערכת דמה 6', n: 1 });
});

test('lists cannot be saved over an open count on the same phone', async ({ phone, receiver }) => {
  await phone.start();
  await phone.page.fill('.cnt', '4');
  await signIn(phone);
  await phone.page.click('#ml');
  await phone.page.fill('#nl', 'אתר ג');
  await phone.page.click('#la');
  await phone.page.fill('#ew', 'בדיקה');
  await phone.page.click('#es');
  await expect(phone.error()).toContainText('ספירה פתוחה');
  expect(receiver.admin.some(x => x.action === 'adminConfig')).toBe(false);
});

test('a correction changed after a failed try gets a new id', async ({ phone, receiver }) => {
  const ids = [];
  await phone.start();
  await signIn(phone);
  await phone.page.click('#mf');
  await phone.page.click('#fl');
  await phone.page.click('.fx');
  await phone.page.fill('.fw', 'בדיקה');
  phone.page.on('request', q => { if (q.postData()?.includes('adminCorrect')) ids.push(q.postDataJSON().id); });
  receiver.mode = 'down';
  await phone.page.click('.fs');
  await expect(phone.error()).toBeVisible();
  await phone.page.click('.fs');
  await expect.poll(() => ids.length).toBe(2);
  await expect(phone.error()).toBeVisible();
  await phone.page.fill('.fc', '3');
  await phone.page.click('.fs');
  await expect.poll(() => ids.length).toBe(3);
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
});

test('a kit last reported at a removed place opens at the main place, not the first in the list', async ({ phone, receiver }) => {
  await phone.start({ site: 'אתר ב' });
  await phone.countAll();
  await phone.page.selectOption('.loc', 'אתר א');
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('הגיע לגיליון');
  changeLists(receiver, c => { c.locs = ['אתר ג', 'אתר ב', 'מחסן פלוגתי']; });
  await phone.reopen();
  await expect(phone.page.locator('.loc option')).toHaveCount(3);
  await expect(phone.page.locator('.loc option').first()).toHaveText('אתר ג');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('cancelled list edits are not sent', async ({ phone, receiver }) => {
  await phone.start();
  await signIn(phone);
  await phone.page.click('#ml');
  await phone.page.fill('#nl', 'אתר ג');
  await phone.page.click('#la');
  await phone.page.click('#ec');
  await phone.page.click('#ml');
  await expect(phone.page.locator('#nl')).toBeVisible();
  await expect(phone.page.locator('main')).not.toContainText('אתר ג');
  expect(receiver.admin.some(x => x.action === 'adminConfig')).toBe(false);
});

test('other phones get new lists when they next open with reception', async ({ phone, receiver }) => {
  await phone.start();
  changeLists(receiver, c => { c.kits.medic.groups[0].rows[0].pk = 12; });
  await phone.reopen();
  await expect(phone.row('פריט א')).toContainText('תקן 12');
});

test('new lists wait until an open count is sent, and leave the saved screen up', async ({ phone, receiver }) => {
  await phone.start();
  await phone.page.fill('.cnt', '9');
  changeLists(receiver, c => { c.kits.medic.groups[0].rows.unshift({ drug: 'פריט ד', pk: 1 }); });
  await phone.reopen();
  await comeBack(phone);
  await expect(phone.page.locator('.draft')).toBeVisible();
  await expect(phone.page.locator('.kit .row')).toHaveCount(1);
  await phone.page.fill('.exp', month(24));
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('הגיע לגיליון');
  await comeBack(phone);
  await expect.poll(async () => (await phone.stored()).cfg.kits.medic.groups[0].rows.length).toBe(2);
  await expect(phone.saved()).toBeVisible();
});

test('a phone whose place was removed is asked to choose again', async ({ phone, receiver }) => {
  await phone.start();
  changeLists(receiver, c => { c.locs = ['אתר ב', 'מחסן פלוגתי']; });
  await phone.reopen();
  await expect(phone.page.locator('#st button')).toHaveText(['אתר ב']);
  await phone.save();
  await expect(phone.error()).toContainText('בחר/י מיקום');
});

test('a phone with no reception keeps its lists and still counts', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  changeLists(receiver, c => { c.kits.medic.n = 1; });
  await phone.airplane(true);
  await phone.reopen();
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  expect(await phone.pending()).toHaveLength(1);
});

test('each batch of a drug is shown and corrected on its own', async ({ phone, receiver }) => {
  const line = { sub: '', drug: 'פריט א', tak: 9, loc: 'אתר א', status: 'תקין', exp: '01/2090', total: 9 };
  receiver.rows = [{ ...line, count: '5', batch: 'T-1' }, { ...line, count: '4', batch: 'T-2' }];
  await phone.start();
  await signIn(phone);
  await phone.page.click('#mf');
  await phone.page.click('#fl');
  const second = phone.page.locator('.fix').nth(1);
  await expect(second).toContainText('באצווה הזאת 4, בכולן 9');
  await second.locator('.fx').click();
  await second.locator('.fc').fill('3');
  await second.locator('.fw').fill('סיבת בדיקה');
  await second.locator('.fs').click();
  await expect.poll(() => receiver.admin.at(-1)).toMatchObject({ action: 'adminCorrect', count: 3, batch: 'T-2', seen: { count: '4', batch: 'T-2' } });
});

test('a company can have none of a kit, and kits with no drugs stay out of the count', async ({ phone, receiver }) => {
  changeLists(receiver, c => { c.others = { truck: { label: 'ערכת דמה לרכב', n: 0 } }; });
  await phone.start({ role: 'q', kits: {} });
  await expect(phone.page.locator('[data-of]')).toHaveCount(5);
  await signIn(phone);
  await phone.page.click('#mk');
  await phone.page.click('.ek[data-k="box"] summary');
  await phone.page.fill('.ek[data-k="box"] .kn', '0');
  await phone.page.fill('input.on', '4');
  await phone.page.fill('#ew', 'בדיקה');
  await phone.page.click('#es');
  await expect(phone.page.locator('#mf')).toBeVisible();
  expect(receiver.config.kits.box.n).toBe(0);
  expect(receiver.config.others.truck.n).toBe(4);
  await phone.page.click('#mf');
  await expect(phone.page.locator('#fk option')).toHaveCount(4);
  await phone.tab('count');
  await expect(phone.page.locator('[data-of]')).toHaveCount(4);
  await expect(phone.page.locator('main')).not.toContainText('ערכת דמה לרכב');
});

test('the admin is told when the summary tab could not be updated', async ({ phone, receiver }) => {
  receiver.summaryFails = true;
  await phone.start();
  await signIn(phone);
  await phone.page.click('#ml');
  await phone.page.fill('#ew', 'בדיקה');
  await phone.page.click('#es');
  await expect(phone.page.locator('.note')).toContainText('"סיכום סמים" לא התעדכנה');
});

test('the admin is not sent as the holder of a bag, except of the one this medic carries', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { ma: '1' } });
  await signIn(phone);
  await expect(adminTab(phone)).toBeVisible();
  for (const no of ['2', '1']) {
    await phone.tab('count');
    await byNumber(phone); if (await phone.page.locator('.tbtn[data-k="aran"]').isVisible()) await phone.page.click('.tbtn[data-k="aran"]');
    await phone.page.click('#sc');
    await phone.page.click(`#ch button[data-i="${no}"]`);
    await phone.page.click('#one');
    await phone.countAll();
    await phone.send();
    await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
    await phone.page.click('#back');
  }
  expect(receiver.log.map(r => [String(r.no), r.role])).toEqual([['2', 'admin'], ['1', 'mtb']]);
});
