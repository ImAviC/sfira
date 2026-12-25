const { test, expect, month, STORE } = require('./support/app');

/** Waits for reports to arrive. @param {object} receiver @param {number} [n] @returns {Promise<object>} The latest one. */
const sent = async (receiver, n = 1) => { await expect.poll(() => receiver.log.length).toBe(n); return receiver.log.at(-1); };
/** Opens the kit that holds several sealed packs, and fills in its expiry. @param {object} phone */
async function openPacks(phone) {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="box"]');
  await phone.page.fill('.sexp', month(24));
}

for (const value of ['-3', '2.5']) {
  test(`a quantity of ${value} is not accepted`, async ({ phone }) => {
    await phone.start();
    await phone.countAll();
    await phone.row('פריט א').locator('.cnt').fill(value);
    await phone.row('פריט א').locator('.whyt').fill('סיבה');
    await phone.send();
    await expect(phone.error()).toContainText('רק מספר שלם, בלי מינוס');
    expect((await phone.stored()).records).toHaveLength(0);
  });
}

test('a negative number of packs is not accepted', async ({ phone }) => {
  await openPacks(phone);
  await phone.page.fill('.units', '-1');
  await phone.page.fill('.sflag .whyt', 'סיבה');
  await phone.send();
  await expect(phone.error()).toContainText('רק מספר שלם, בלי מינוס');
});

test('what is left in opened packs is counted', async ({ phone, receiver }) => {
  await openPacks(phone);
  await expect(phone.page.locator('.loose')).toBeHidden();
  await phone.page.fill('.units', '2');
  await phone.page.fill('.sflag .whyt', 'נפתח בטיפול');
  await phone.send();
  await expect(phone.error()).toContainText('כמה פריט א נשאר');
  await phone.page.fill('.left', '5');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  const { rows } = await sent(receiver);
  expect(rows[0]).toMatchObject({ drug: 'פריט א', tak: 63, count: 47, status: 'חסר' });
  expect(rows[0].reason).toBe('נפתח בטיפול · 2 מתוך 3 סגורים בפלומבה או בשקית · נשאר בפתוחים: 5');
});

test('more than the opened packs can hold is not accepted', async ({ phone }) => {
  await openPacks(phone);
  await phone.page.fill('.units', '2');
  await phone.page.fill('.sflag .whyt', 'נפתח');
  for (const value of ['22', '-1']) {
    await phone.page.fill('.left', value);
    await phone.send();
    await expect(phone.error()).toContainText('לכל היותר 21');
  }
});

test('opened packs with everything still in them are marked for checking', async ({ phone, receiver }) => {
  await openPacks(phone);
  await phone.page.fill('.units', '2');
  await phone.page.fill('.sflag .whyt', 'נפתח');
  await phone.page.fill('.left', '21');
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ count: 63, status: 'בבדיקה' });
});

test('a number left in opened packs is ignored once all packs are intact', async ({ phone, receiver }) => {
  await openPacks(phone);
  await phone.page.fill('.units', '2');
  await phone.page.fill('.left', '5');
  await phone.page.fill('.units', '3');
  await expect(phone.page.locator('.loose')).toBeHidden();
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ count: 63, status: 'תקין', reason: 'סגור בפלומבה או בשקית' });
});

test('an unfinished count keeps what was left in opened packs', async ({ phone }) => {
  await openPacks(phone);
  await phone.page.fill('.units', '2');
  await phone.page.fill('.left', '5');
  await phone.reopen();
  await phone.page.click('.tbtn[data-k="box"]');
  await expect(phone.page.locator('.left')).toBeVisible();
  await expect(phone.page.locator('.left')).toHaveValue('5');
});

test('settings are not saved without a name', async ({ phone }) => {
  await phone.open();
  await phone.join();
  await phone.setup({ name: ' ' });
  await expect(phone.error()).toContainText('מלא/י שם');
  await expect(phone.page.locator('#nm')).toHaveClass(/miss/);
  await phone.page.fill('#nm', 'בודק');
  await phone.page.click('#sv');
  await expect(phone.page.locator('#go')).toBeVisible();
});

test('a phone set up without a name asks for it, and still sends what is waiting', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.name = ''; localStorage.setItem(k, JSON.stringify(s)); }, STORE);
  await phone.reopen();
  await expect(phone.page.locator('.note')).toContainText('חסר שם');
  await phone.airplane(false);
  await sent(receiver);
});

test('a reason typed before the quantity was corrected is not sent', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  const row = phone.row('פריט א');
  await row.locator('.cnt').fill('5');
  await row.locator('.whyt').fill('סיבה ישנה');
  await row.locator('.cnt').fill('9');
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ status: 'תקין', reason: '' });
});

for (const [title, offset, status] of [['a past', -1, 'פג תוקף'], ['a near', 3, 'תקין']]) {
  test(`${title} expiry of kits reported together needs a reason`, async ({ phone, receiver }) => {
    await phone.start({ role: 'q', kits: {} });
    await phone.page.click('.tbtn[data-k="medic"]');
    await phone.page.click('#ch button[data-i="3"]');
    await phone.page.fill('#be', month(offset));
    await phone.page.click('#bulk');
    await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
    expect((await phone.stored()).records).toHaveLength(0);
    await phone.page.fill('.bflag .whyt', 'הוזמן חדש');
    await phone.page.click('#bulk');
    expect((await sent(receiver)).rows[0]).toMatchObject({ status, reason: 'הוזמן חדש · דיווח מרוכז: הכל בתקן' });
  });
}

/** Changes the main place in settings. @param {object} phone @param {string} site */
async function moveTo(phone, site) { await phone.tab('setup'); await phone.page.click(`#st button[data-s="${site}"]`); await phone.page.click('#sv'); }

test('a new main place applies to kits already reported', async ({ phone }) => {
  await phone.start();
  await phone.page.selectOption('.loc', 'מחסן פלוגתי');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await expect(phone.page.locator('.loc')).toHaveValue('מחסן פלוגתי');
  await moveTo(phone, 'אתר ב');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('a new main place applies to an unfinished count too', async ({ phone }) => {
  await phone.start();
  await phone.countAll();
  await moveTo(phone, 'אתר ב');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('9');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('a place just chosen in storage mode applies to the detailed count', async ({ phone, receiver }) => {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await sent(receiver);
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.selectOption('#bl', 'אתר ב');
  await phone.page.click('#one');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('a place just chosen wins over an unfinished count, also after starting again', async ({ phone }) => {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.click('#one');
  await phone.row('פריט א').locator('.cnt').fill('4');
  await phone.page.click('#bk2');
  await phone.page.selectOption('#bl', 'אתר ב');
  await phone.page.click('#one');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('4');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
  await phone.page.click('.draft button');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('');
  await expect(phone.page.locator('.loc')).toHaveValue('אתר ב');
});

test('starting a single kit again keeps the storage place', async ({ phone }) => {
  await openPacks(phone);
  await phone.page.click('#bk');
  await phone.page.click('.tbtn[data-k="box"]');
  await phone.page.click('.draft button');
  await expect(phone.page.locator('.loc')).toHaveValue('מחסן פלוגתי');
});
