const { test, expect, month } = require('./support/app');

const FAR = month(30), NEAR = month(20);
/** What the sheet holds for the drug of a medic's kit. @param {object[]} lots @param {string} [drug] @returns {object} */
const held = (lots, drug = 'פריט א', sub = '') => ({ sub, drug, count: lots.reduce((n, l) => n + l.count, 0), lots });
/** @param {number} count @param {string} batch @param {string} exp @returns {object} One batch. */
const lot = (count, batch, exp) => ({ count, batch, exp });
/** Expects the batch and expiry of each batch on the screen. @param {object} row - A drug's line. @param {string[][]} pairs */
async function expectLots(row, pairs) {
  await expect(row.locator('[data-lot]')).toHaveCount(pairs.length);
  for (const [i, [batch, exp]] of pairs.entries()) {
    await expect(row.locator('.batch').nth(i)).toHaveValue(batch);
    await expect(row.locator('.exp').nth(i)).toHaveValue(exp);
  }
}

test('a phone that never counted the kit starts with the batch and expiry of the sheet, and no quantity', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, 'T-7', FAR)])];
  await phone.start();
  const row = phone.row('פריט א');
  await expectLots(row, [['T-7', FAR]]);
  await expect(row.locator('.cnt')).toHaveValue('');
  await phone.send();
  await expect(phone.error()).toContainText('חסרה כמות');
  await row.locator('.cnt').fill('9');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0]).toMatchObject({ count: 9, batch: 'T-7', exp: FAR });
});

test('several batches come from the sheet, and "הכל בתקן" splits them as they were', async ({ phone, receiver }) => {
  receiver.last = [held([lot(5, 'T-1', FAR), lot(4, 'T-2', NEAR)])];
  await phone.start();
  const row = phone.row('פריט א');
  await expectLots(row, [['T-1', FAR], ['T-2', NEAR]]);
  await phone.page.locator('.all').click();
  await expect(row.locator('.cnt').nth(0)).toHaveValue('5');
  await expect(row.locator('.cnt').nth(1)).toHaveValue('4');
});

test('what the sheet holds is remembered, and fills the next count with no reception', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, 'T-7', FAR)])];
  await phone.start();
  await expectLots(phone.row('פריט א'), [['T-7', FAR]]);
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expectLots(phone.row('פריט א'), [['T-7', FAR]]);
});

test('a newer count on another phone replaces what this phone remembers', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll(NEAR);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await phone.reopen();
  await expectLots(phone.row('פריט א'), [['T-8', FAR]]);
});

test('a count waiting on the phone is newer than the sheet', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'reject';
  await phone.countAll(NEAR);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await phone.reopen();
  await phone.page.waitForTimeout(500);
  await expectLots(phone.row('פריט א'), [['', NEAR]]);
});

test('an answer that comes in the middle of a count never replaces what was typed', async ({ phone, receiver }) => {
  await phone.start();
  await phone.row('פריט א').locator('.cnt').fill('8');
  await phone.row('פריט א').locator('.batch').fill('T-1');
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await phone.reopen();
  await expect.poll(async () => JSON.stringify((await phone.stored()).last)).toContain('T-8');
  await expectLots(phone.row('פריט א'), [['T-1', '']]);
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('8');
});

test('an answer that comes after the quantity fills an empty batch and expiry, and the open count keeps them', async ({ phone, receiver }) => {
  await phone.start();
  await phone.row('פריט א').locator('.cnt').fill('8');
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await phone.reopen();
  await expectLots(phone.row('פריט א'), [['T-8', FAR]]);
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expectLots(phone.row('פריט א'), [['T-8', FAR]]);
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('8');
});

test('a remembered expiry that passed is marked before counting, and needs a reason', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, 'T-7', month(-1))])];
  await phone.start();
  const row = phone.row('פריט א');
  await expect(row.locator('.flag .msg')).toHaveText('פג תוקף');
  await row.locator('.cnt').fill('9');
  await phone.send();
  await expect(phone.error()).toContainText('לבחור או לכתוב סיבה');
});

/** @param {object} phone @returns {object} Locator of the visible line that says the batches come from the last count. */
const fromLast = phone => phone.page.locator('.fromlast:visible');

test('batches that were filled in from the last count say so until someone changes them', async ({ phone, receiver }) => {
  receiver.last = [held([lot(5, 'T-1', FAR), lot(4, 'T-2', NEAR)])];
  await phone.start();
  const row = phone.row('פריט א');
  await expect(fromLast(phone)).toHaveText('האצווה והתוקף מולאו מהספירה הקודמת. לבדוק מול הקופסה, ולהזין כמות.');
  await row.locator('.cnt').nth(0).fill('5');
  await expect(fromLast(phone)).toHaveCount(1);
  await row.locator('.batch').nth(0).fill('T-3');
  await row.locator('.batch').nth(0).blur();
  await expect(fromLast(phone)).toHaveCount(0);
});

test('a kit that was never counted says nothing about a last count, with or without reception', async ({ phone }) => {
  await phone.start();
  await expect(fromLast(phone)).toHaveCount(0);
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expect(phone.row('פריט א')).toBeVisible();
  await expect(fromLast(phone)).toHaveCount(0);
});

test('with no batch number only the expiry is said to come from the last count, also in a count that was reopened', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, '', FAR)])];
  await phone.start();
  await expect(fromLast(phone)).toHaveText('התוקף מולא מהספירה הקודמת. לבדוק מול הקופסה, ולהזין כמות.');
  await phone.row('פריט א').locator('.cnt').fill('8');
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expect(phone.page.locator('.draft')).toBeVisible();
  await expect(fromLast(phone)).toHaveCount(1);
});

test('a kit with several drugs says it once, above the first that is still as it was filled in', async ({ phone, receiver }) => {
  receiver.last = [held([lot(11, 'T-1', FAR)]), held([lot(13, 'T-2', NEAR)], 'פריט ב')];
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expect(fromLast(phone)).toHaveCount(1);
  await expect(phone.row('פריט א').first().locator('.fromlast')).toBeVisible();
  await phone.row('פריט א').first().getByRole('button', { name: '+ אצווה נוספת' }).click();
  await expect(fromLast(phone)).toHaveCount(1);
  await expect(phone.row('פריט ב').first().locator('.fromlast')).toBeVisible();
});

test('changing a batch does not move the button that is tapped next', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, 'T-7', FAR)])];
  await phone.start();
  const row = phone.row('פריט א');
  await expect(fromLast(phone)).toHaveCount(1);
  await row.locator('.lotadd').scrollIntoViewIfNeeded();
  await row.locator('.batch').fill('T-3');
  const { x, y, width, height } = await row.locator('.lotadd').boundingBox();
  await phone.page.mouse.click(x + width / 2, y + height / 2, { delay: 60 });
  await expect(row.locator('[data-lot]')).toHaveCount(2);
});

test('packs typed before a send that was refused are not said to come from the last count', async ({ phone, receiver }) => {
  const box = receiver.config.kits.box, second = { ...box.groups[0], sub: 'מארזים ב', label: 'מארזי דמה ב' };
  receiver.config = { ...receiver.config, kits: { ...receiver.config.kits, box: { ...box, groups: [...box.groups, second] } } };
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="box"]');
  const packs = () => phone.page.locator('.lots[data-kind="pack"]');
  await packs().nth(0).locator('.units').fill('3');
  await packs().nth(0).locator('.sealno').fill('S-1');
  await packs().nth(0).locator('.sexp').fill(FAR);
  await phone.send();
  await expect(phone.error()).toBeVisible();
  await packs().nth(1).locator('.units').fill('3');
  await expect(fromLast(phone)).toHaveCount(0);
  await phone.reopen();
  await phone.page.click('.tbtn[data-k="box"]');
  await expect(packs().nth(0).locator('.sealno')).toHaveValue('S-1');
  await expect(fromLast(phone)).toHaveCount(0);
});

test('the seal and the drugs of a bag come from the sheet', async ({ phone, receiver }) => {
  receiver.last = [held([lot(11, 'T-1', FAR)]), held([lot(13, 'T-2', NEAR)], 'פריט ב'), held([lot(1, 'S-1', NEAR)], 'תת ערכה שלמה', 'תת ערכה'), held([lot(17, 'S-1', NEAR)], 'פריט ב', 'תת ערכה')];
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expect(phone.page.locator('.sealno')).toHaveValue('S-1');
  await expect(phone.page.locator('.sexp')).toHaveValue(NEAR);
  await expectLots(phone.row('פריט א').first(), [['T-1', FAR]]);
});

test('packs of a sealed set come from their contents, without what was left in opened ones', async ({ phone, receiver }) => {
  receiver.last = [held([lot(21, 'S-1', FAR), lot(21, 'S-2', NEAR), lot(5, '', NEAR)], 'פריט א', 'מארזים')];
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="box"]');
  const packs = phone.page.locator('.lots[data-kind="pack"]');
  await expect(packs.locator('.sealno')).toHaveCount(2);
  await expect(packs.locator('.sealno').nth(1)).toHaveValue('S-2');
  await expect(packs.locator('.units').nth(0)).toHaveValue('');
});

/** Makes the open app ask the sheet again, as when reception returns. @param {object} phone */
const askAgain = phone => phone.page.evaluate(() => dispatchEvent(new Event('online')));

test('an intact pack with no number is not taken for what was left in opened ones', async ({ phone, receiver }) => {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('.tbtn[data-k="box"]');
  const packs = phone.page.locator('.lots[data-kind="pack"]');
  await packs.locator('.lotadd').click();
  for (const [i, [n, no, exp]] of [['2', 'S-1', FAR], ['1', '', NEAR]].entries()) {
    await packs.locator('.units').nth(i).fill(n);
    await packs.locator('.sealno').nth(i).fill(no);
    await packs.locator('.sexp').nth(i).fill(exp);
  }
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  receiver.last = [held([lot(42, 'S-1', FAR), lot(21, '', NEAR)], 'פריט א', 'מארזים')];
  await phone.reopen();
  await phone.page.click('.tbtn[data-k="box"]');
  await expect.poll(async () => JSON.stringify((await phone.stored()).last)).toContain('פריט א');
  await expect(phone.page.locator('.lots[data-kind="pack"] .sexp').nth(1)).toHaveValue(NEAR);
});

test('the contents of a new box that was opened never get the batch of the box before it', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.locator('.sealno').fill('NEW');
  await phone.page.locator('.sexp').fill(FAR);
  await phone.page.click('.sn');
  await phone.page.locator('.opened .cnt').fill('17');
  receiver.last = [held([lot(1, 'OLD', NEAR)], 'תת ערכה שלמה', 'תת ערכה'), held([lot(17, 'OLD', NEAR)], 'פריט ב', 'תת ערכה'), held([lot(11, 'T-1', NEAR)])];
  await askAgain(phone);
  await expectLots(phone.row('פריט א').first(), [['T-1', NEAR]]);
  await expect(phone.page.locator('.sealno')).toHaveValue('NEW');
  await expect(phone.page.locator('.opened .exp')).toHaveValue('');
});

test('an answer that comes while another screen is open still reaches the open count', async ({ phone, receiver }) => {
  receiver.last = [held([lot(11, 'T-1', NEAR)])];
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expectLots(phone.row('פריט א').first(), [['T-1', NEAR]]);
  await phone.row('פריט ב').first().locator('.cnt').fill('13');
  await phone.tab('outbox');
  receiver.last = [held([lot(11, 'T-9', FAR)]), held([lot(13, 'T-2', FAR)], 'פריט ב')];
  await askAgain(phone);
  await expect.poll(async () => JSON.stringify((await phone.stored()).last)).toContain('T-9');
  await phone.tab('count');
  await expectLots(phone.row('פריט א').first(), [['T-9', FAR]]);
  await expectLots(phone.row('פריט ב').first(), [['T-2', FAR]]);
});

test('an answer in one copy of the app does not replace a newer open count of the same kit in the other', async ({ phone, receiver }) => {
  await phone.start();
  const first = phone.page;
  await phone.row('פריט א').locator('.cnt').fill('1');
  await phone.open();
  await first.locator('.row:visible .cnt').fill('8');
  await first.locator('.row:visible .batch').fill('MINE');
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await askAgain(phone);
  await expectLots(phone.row('פריט א'), [['T-8', FAR]]);
  expect((await phone.stored()).draft['medic-2'].v).toEqual(expect.arrayContaining(['8', 'MINE']));
});

test('a closed box that was given away does not lend its expiry to the next one', async ({ phone, receiver }) => {
  receiver.config.kits.tisp.groups[0].closed = 'טקסט בדיקה';
  receiver.last = [held([lot(23, '', FAR)], 'פריט ג')];
  await phone.start({ role: 'mtb', kits: { mv: '1', mt: '1' } });
  const exp = () => phone.page.locator('.kit[data-kit="tisp"] .sexp');
  await expect(exp()).toHaveValue(FAR);
  receiver.last = [held([lot(0, '', '')], 'פריט ג')];
  await phone.reopen();
  await expect(exp()).toHaveValue('');
});

test('a bag being received starts with the batches of the medic who gave it', async ({ phone, receiver }) => {
  receiver.last = [held([lot(19, 'T-5', FAR)], 'פריט ב')];
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.click('#rc');
  await phone.page.click('[data-what="drugs"]');
  await phone.page.locator('#rb select').nth(1).selectOption('2');
  await expectLots(phone.page.locator('.kit[data-kit="aran"] .row'), [['T-5', FAR]]);
});

test('a new activation starts with empty batches and expiries', async ({ phone, receiver }) => {
  receiver.last = [held([lot(9, 'T-7', FAR)])];
  await phone.start();
  await expectLots(phone.row('פריט א'), [['T-7', FAR]]);
  receiver.last = [];
  receiver.company.activation = { id: 'a1', at: Date.now() };
  await phone.reopen();
  await expect(phone.page.locator('#sv')).toBeVisible();
  await phone.setup({ role: null });
  await expectLots(phone.row('פריט א'), [['', '']]);
});

test('a script from before version 16 changes nothing', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll(NEAR);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  receiver.last = [{ sub: '', drug: 'פריט א', count: 9 }];
  await phone.reopen();
  await expectLots(phone.row('פריט א'), [['', NEAR]]);
});

test('an answer does not erase an open count of another copy of the app', async ({ phone, receiver, context }) => {
  await phone.start();
  const first = phone.page;
  await phone.open();
  await first.locator('.row:visible .cnt').fill('8');
  receiver.last = [held([lot(9, 'T-8', FAR)])];
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expectLots(phone.row('פריט א'), [['T-8', FAR]]);
  expect(Object.keys((await phone.stored()).draft)).toEqual(['medic-2']);
});
