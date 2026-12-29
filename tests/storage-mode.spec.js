const { test, expect, month } = require('./support/app');

test.beforeEach(async ({ phone }) => { await phone.start({ role: 'q', kits: {} }); });

test('several kits are reported from storage in one press', async ({ phone, receiver }) => {
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.click('#ch button[data-i="5"]');
  await phone.page.click('#bulk');
  await expect(phone.error()).toHaveText('לא נשמר. חסר תוקף');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log.map(r => [r.no, r.loc, r.rows[0].count, r.rows[0].status])).toEqual([[3, 'מחסן פלוגתי', 9, 'תקין'], [5, 'מחסן פלוגתי', 9, 'תקין']]);
});

test('sealed boxes reported together are marked as not opened', async ({ phone, receiver }) => {
  await phone.page.click('.tbtn[data-k="tisp"]');
  await phone.page.click('#sa');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect.poll(() => receiver.log.length).toBe(3);
  for (const r of receiver.log) expect(r.rows[0]).toMatchObject({ count: 23, reason: 'דיווח מרוכז: סגור בפלומבה או בשקית' });
});

test('kits past their expiry are reported as expired', async ({ phone, receiver }) => {
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.fill('#be', month(-1));
  await phone.page.fill('.bflag .whyt', 'סיבה');
  await phone.page.click('#bulk');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0].status).toBe('פג תוקף');
});

test('nothing is reported when no kit is marked', async ({ phone }) => {
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect(phone.error()).toHaveText('לא נשמר. לא סומנו ערכות');
});

test('missing sealed packs reduce the contents and need a reason', async ({ phone, receiver }) => {
  await phone.page.click('.tbtn[data-k="box"]');
  await phone.page.fill('.units', '2');
  await phone.page.fill('.sexp', month(24));
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
  await phone.page.fill('.sflag .whyt', 'מארז חסר');
  await phone.page.click('.none');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0]).toMatchObject({ drug: 'פריט א', tak: 63, count: 42, status: 'חסר' });
});
