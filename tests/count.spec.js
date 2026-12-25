const { test, expect, month } = require('./support/app');

/** Waits for a report to arrive. @param {object} receiver @returns {Promise<object>} The latest one. */
const sent = async receiver => { await expect.poll(() => receiver.log.length).toBeGreaterThan(0); return receiver.log.at(-1); };

test('a missing count or expiry stops the report, and the message stays', async ({ phone }) => {
  await phone.start();
  await phone.send();
  await expect(phone.error()).toContainText('חסרה כמות');
  await phone.page.click('.all');
  await phone.send();
  await expect(phone.error()).toContainText('חסר תוקף');
  await expect(phone.page.locator('.exp')).toHaveClass(/miss/);
  await expect(phone.page.locator('.toast')).toHaveCount(0, { timeout: 8000 });
  await expect(phone.error()).toBeVisible();
  expect((await phone.stored()).records).toHaveLength(0);
});

for (const [title, change, status] of [
  ['a shortage', { cnt: '8' }, 'חסר'],
  ['a surplus', { cnt: '10' }, 'עודף'],
  ['a past expiry', { exp: month(-1) }, 'פג תוקף'],
  ['a shortage with a past expiry', { cnt: '8', exp: month(-1) }, 'פג תוקף'],
  ['an expiry this month', { exp: month(0) }, 'תקין'],
  ['an expiry three months away', { exp: month(3) }, 'תקין'],
]) {
  test(`${title} needs a reason, and a typed one is enough`, async ({ phone, receiver }) => {
    await phone.start();
    await phone.countAll();
    const row = phone.row('פריט א');
    for (const [field, value] of Object.entries(change)) await row.locator(`.${field}`).fill(value);
    await phone.send();
    await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
    await row.locator('.whyt').fill('סיבת בדיקה');
    await phone.send();
    await expect(phone.saved()).toBeVisible();
    expect((await sent(receiver)).rows[0]).toMatchObject({ status, reason: 'סיבת בדיקה' });
  });
}

test('a reason from the list is enough, and both are joined', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.row('פריט א').locator('.cnt').fill('8');
  await phone.row('פריט א').locator('.why').selectOption('נצרך בטיפול');
  await phone.row('פריט א').locator('.whyt').fill('פירוט');
  await phone.send();
  expect((await sent(receiver)).rows[0].reason).toBe('נצרך בטיפול: פירוט');
});

test('an expiry four months away needs no reason', async ({ phone }) => {
  await phone.start();
  await phone.countAll(month(4));
  await phone.send();
  await expect(phone.saved()).toBeVisible();
});

test('batch and expiry are kept for the next count, the quantity is not', async ({ phone }) => {
  await phone.start();
  await phone.countAll();
  await phone.row('פריט א').locator('.batch').fill('TEST-BATCH');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await expect(phone.row('פריט א').locator('.batch')).toHaveValue('TEST-BATCH');
  await expect(phone.row('פריט א').locator('.exp')).toHaveValue(month(24));
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('');
});

test('an intact sealed box is reported by seal and expiry only', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.countAll();
  await expect(phone.page.locator('.opened')).toBeHidden();
  await phone.send();
  await expect(phone.error()).toContainText('סמן/י אם הפלומבה או השקית סגורה ושלמה');
  await phone.page.click('.sy');
  await phone.page.fill('.sexp', month(3));
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
  await phone.page.fill('.sexp', month(24));
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  const { rows } = await sent(receiver);
  expect(rows.map(r => [r.drug, r.count, r.status])).toEqual([
    ['פריט א', 11, 'תקין'], ['פריט ב', 13, 'תקין'], ['תת ערכה שלמה', 1, 'תקין'], ['פריט ב', 17, 'תקין'],
  ]);
  expect(rows[3].reason).toContain('סגור בפלומבה או בשקית');
});

test('an opened seal needs a reason and a count of the contents', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.countAll();
  await phone.page.click('.sn');
  await phone.page.fill('.sexp', month(24));
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
  await phone.page.fill('.sflag .whyt', 'נפתח בטיפול');
  await phone.send();
  await expect(phone.error()).toContainText('הערכה נפתחה, ספור/י');
  await phone.page.fill('.opened .cnt', '17');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  const { rows } = await sent(receiver);
  expect(rows[2]).toMatchObject({ drug: 'תת ערכה שלמה', count: 0, status: 'חסר' });
  expect(rows[3]).toMatchObject({ drug: 'פריט ב', count: 17, status: 'בבדיקה', exp: month(24) });
  expect(rows[3].reason).toContain('הפלומבה או השקית נפתחה');
});
