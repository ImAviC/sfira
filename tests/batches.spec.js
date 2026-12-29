const { test, expect, month } = require('./support/app');

const FAR = month(30), NEAR = month(20);
/** Waits for a report to arrive. @param {object} receiver @returns {Promise<object>} The latest one. */
const sent = async receiver => { await expect.poll(() => receiver.log.length).toBeGreaterThan(0); return receiver.log.at(-1); };
/** @param {object} row - Locator of a drug's line. @param {number} i @returns {object} Locator of its batch number i, from 0. */
const lot = (row, i) => row.locator('[data-lot]').nth(i);
/** Fills one batch. @param {object} row @param {number} i @param {[string, string, string]} values - Quantity, batch and expiry. */
async function fillLot(row, i, [count, batch, exp]) {
  await lot(row, i).locator('.cnt').fill(count);
  await lot(row, i).locator('.batch').fill(batch);
  await lot(row, i).locator('.exp').fill(exp);
}
/** Counts the drug of a medic's kit (standard 9) as two batches. @param {object} phone @returns {Promise<object>} Its line. */
async function twoBatches(phone, first = ['5', 'T-1', FAR], second = ['4', 'T-2', NEAR]) {
  const row = phone.row('פריט א');
  await row.locator('.lotadd').click();
  await fillLot(row, 0, first);
  await fillLot(row, 1, second);
  return row;
}

test('two batches are sent with their own quantities and expiries, and their total is at standard', async ({ phone, receiver }) => {
  await phone.start();
  const row = await twoBatches(phone);
  await expect(row.locator('.lotsum')).toHaveText('סה״כ 9');
  await expect(row.locator('.flag')).toBeHidden();
  await phone.send();
  expect((await sent(receiver)).rows).toEqual([{ sub: '', drug: 'פריט א', tak: 9, count: 9, batch: 'T-1, T-2', exp: NEAR, status: 'תקין', reason: '',
    lots: [{ count: 5, batch: 'T-1', exp: FAR }, { count: 4, batch: 'T-2', exp: NEAR }] }]);
});

test('one batch is sent as before', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  expect((await sent(receiver)).rows[0]).not.toHaveProperty('lots');
});

test('a shortage is worked out from all batches together', async ({ phone, receiver }) => {
  await phone.start();
  const row = await twoBatches(phone, ['5', 'T-1', FAR], ['2', 'T-2', FAR]);
  await expect(row.locator('.flag .msg')).toHaveText('חסר 2');
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
  await row.locator('.whyt').fill('סיבת בדיקה');
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ count: 7, status: 'חסר' });
});

test('one expired batch out of two needs a reason', async ({ phone, receiver }) => {
  await phone.start();
  const row = await twoBatches(phone, ['5', 'T-1', FAR], ['4', 'T-2', month(-1)]);
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
  await row.locator('.whyt').fill('סיבת בדיקה');
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ status: 'פג תוקף', exp: month(-1) });
});

for (const [title, second, message] of [
  ['no quantity', ['', 'T-2', FAR], 'חסרה כמות באצווה 2'],
  ['a quantity of 0', ['0', 'T-2', FAR], 'אצווה בלי כמות'],
  ['a fraction', ['1.5', 'T-2', FAR], 'כמות לא תקינה'],
  ['no expiry', ['4', 'T-2', ''], 'חסר תוקף'],
  ['the same batch and expiry', ['4', 'T-1', FAR], 'מופיעה פעמיים'],
]) {
  test(`a second batch with ${title} is not saved`, async ({ phone }) => {
    await phone.start();
    await twoBatches(phone, ['5', 'T-1', FAR], second);
    await phone.send();
    await expect(phone.error()).toContainText(message);
    expect((await phone.stored()).records).toHaveLength(0);
  });
}

test('removing a batch keeps the other one', async ({ phone, receiver }) => {
  await phone.start();
  const row = await twoBatches(phone, ['5', 'T-1', FAR], ['9', 'T-2', NEAR]);
  await lot(row, 0).locator('.lotdel').click();
  await expect(row.locator('.lotdel')).toHaveCount(0);
  await expect(row.locator('.cnt')).toHaveValue('9');
  await phone.send();
  const line = (await sent(receiver)).rows[0];
  expect(line).toMatchObject({ count: 9, batch: 'T-2', exp: NEAR });
  expect(line).not.toHaveProperty('lots');
});

test('an unfinished count comes back with its batches, also right after one was added', async ({ phone }) => {
  await phone.start();
  await twoBatches(phone);
  await phone.reopen();
  const row = phone.row('פריט א');
  await expect(row.locator('.cnt')).toHaveCount(2);
  await expect(lot(row, 1).locator('.batch')).toHaveValue('T-2');
  await expect(row.locator('.lotsum')).toHaveText('סה״כ 9');
  await row.locator('.lotadd').click();
  await phone.reopen();
  await expect(phone.row('פריט א').locator('.cnt')).toHaveCount(3);
});

test('an unfinished count from before version 11 is restored', async ({ phone }) => {
  await phone.start();
  await phone.countAll();
  await phone.row('פריט א').locator('.batch').fill('T-1');
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sfira.v3')); for (const d of Object.values(s.draft)) delete d.l; localStorage.setItem('sfira.v3', JSON.stringify(s)); });
  await phone.reopen();
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('9');
  await expect(phone.row('פריט א').locator('.batch')).toHaveValue('T-1');
});

test('the next count starts with the same batches and no quantities, and "all at standard" repeats the split', async ({ phone, receiver }) => {
  await phone.start();
  await twoBatches(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  const row = phone.row('פריט א');
  await expect(row.locator('.cnt')).toHaveCount(2);
  await expect(lot(row, 0).locator('.cnt')).toHaveValue('');
  await expect(lot(row, 1).locator('.exp')).toHaveValue(NEAR);
  await phone.page.click('.all');
  await expect(row.locator('.lotsum')).toHaveText('סה״כ 9');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1].rows[0].lots.map(l => l.count)).toEqual([5, 4]);
});

test('"all at standard" does not guess how a changed set of batches is divided', async ({ phone }) => {
  await phone.start();
  const row = phone.row('פריט א');
  await row.locator('.lotadd').click();
  await phone.page.click('.all');
  await expect(lot(row, 0).locator('.cnt')).toHaveValue('');
  await phone.send();
  await expect(phone.error()).toContainText('חסרה כמות באצווה 1');
});

test('batches counted with no reception arrive after the app was closed', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await twoBatches(phone);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.reopen();
  expect((await phone.pending())[0].rows[0].lots).toHaveLength(2);
  await phone.airplane(false);
  expect((await sent(receiver)).rows[0].lots).toHaveLength(2);
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
});

test('a batch number with HTML is shown as text', async ({ phone }) => {
  await phone.start();
  await twoBatches(phone, ['5', '"><b id="x">', FAR]);
  await phone.reopen();
  await expect(lot(phone.row('פריט א'), 0).locator('.batch')).toHaveValue('"><b id="x">');
  await expect(phone.page.locator('#x')).toHaveCount(0);
});

/** Opens the kit made of three sealed packs of 21 and adds a second batch of packs. @param {object} phone @param {string} first @param {string} second */
async function twoPackBatches(phone, first, second) {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="box"]');
  await phone.page.click('.sealbox .lotadd');
  for (const [i, n] of [first, second].entries()) {
    await phone.page.locator('.units').nth(i).fill(n);
    await phone.page.locator('.sealno').nth(i).fill(`T-${i + 1}`);
    await phone.page.locator('.sexp').nth(i).fill(i ? NEAR : FAR);
  }
}

test('sealed packs of two batches give each its own contents', async ({ phone, receiver }) => {
  await twoPackBatches(phone, '2', '1');
  await expect(phone.page.locator('.loose')).toBeHidden();
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ count: 63, status: 'תקין', exp: NEAR,
    lots: [{ count: 42, batch: 'T-1', exp: FAR }, { count: 21, batch: 'T-2', exp: NEAR }] });
});

test('what is left in opened packs of several batches is a batch with no number', async ({ phone, receiver }) => {
  await twoPackBatches(phone, '1', '1');
  await phone.page.fill('.left', '5');
  await phone.page.fill('.sflag .whyt', 'נפתח');
  await phone.send();
  expect((await sent(receiver)).rows[0]).toMatchObject({ count: 47, status: 'חסר',
    lots: [{ count: 21, batch: 'T-1' }, { count: 21, batch: 'T-2' }, { count: 5, batch: '', exp: NEAR }] });
});

test('a drug from an opened box can have several batches', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '2' } });
  await phone.countAll();
  await phone.page.click('.sealbox .sn');
  await phone.page.fill('.sealbox > .grid2 .sexp', FAR);
  await phone.page.fill('.sflag .whyt', 'נפתח');
  const row = phone.page.locator('.opened .row');
  await row.locator('.lotadd').click();
  await fillLot(row, 0, ['10', 'T-1', FAR]);
  await fillLot(row, 1, ['7', 'T-2', NEAR]);
  await phone.send();
  expect((await sent(receiver)).rows.at(-1)).toMatchObject({ count: 17, status: 'בבדיקה', lots: [{ count: 10 }, { count: 7 }] });
});
