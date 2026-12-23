const { test, expect, secondCopy } = require('./support/app');

const NOTE = 'קוד הכניסה הוחלף';

/** Saves one report while the receiver refuses the phone's code. @param {object} phone @param {object} receiver Side effects: changes the receiver's code. */
async function countWithOldCode(phone, receiver) {
  await phone.start();
  receiver.code = 'NEWCODE';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#codebar')).toContainText(NOTE);
}

test('a changed access code is entered without losing settings or waiting reports', async ({ phone, receiver }) => {
  await countWithOldCode(phone, receiver);
  await phone.reopen();
  await expect(phone.page.locator('#codebar')).toContainText(NOTE);
  await phone.page.click('#codebar button');
  await phone.enterCode('wrong');
  await expect(phone.page.locator('#jr')).toHaveText('קוד כניסה שגוי');
  expect(await phone.pending()).toHaveLength(1);

  await phone.enterCode('newcode');
  await expect(phone.page.locator('#codebar')).toBeEmpty();
  await expect(phone.page.locator('main')).toContainText('הכל נשלח ✓');
  expect(receiver.log).toHaveLength(1);
  expect(await phone.stored()).toMatchObject({ code: 'NEWCODE', name: 'בודק', role: 'medic' });
});

test('an unfinished count survives entering a changed code', async ({ phone, receiver }) => {
  await phone.start();
  await phone.row('פריט א').locator('.cnt').fill('4');
  receiver.code = 'NEWCODE';
  await phone.reopen();
  await phone.page.click('#codebar button');
  await phone.enterCode('NEWCODE');
  await expect(phone.page.locator('#sn')).toBeVisible();
  await phone.tab('count');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('4');
});

test('no connection does not ask for a new code', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await expect(phone.page.locator('#codebar')).toBeEmpty();
});

test('a second open copy takes the new code that the first one was given', async ({ phone, receiver }) => {
  await phone.start();
  const other = await secondCopy(phone);
  await expect(other.page.locator('#go')).toBeVisible();
  receiver.code = 'NEWCODE';
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await phone.page.click('#codebar button');
  await phone.enterCode('NEWCODE');
  await expect(phone.page.locator('#sn')).toBeVisible();
  await other.page.evaluate(() => dispatchEvent(new Event('online')));
  await other.page.waitForTimeout(300);
  await other.countAll();
  await other.send();
  await expect(other.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  await expect(other.page.locator('#codebar')).toBeEmpty();
});

test('the send screen updates by itself after an automatic send', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('1 דיווחים ממתינים');
  receiver.mode = 'ok';
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(phone.page.locator('main')).toContainText('הכל נשלח ✓');
  await expect(phone.page.locator('main')).toContainText('נשלחו לאחרונה');
});

test('an item with no line in the sheet is named after saving and in the list of sent reports', async ({ phone, receiver }) => {
  await phone.start();
  receiver.missing = ['פריט א'];
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  await expect(phone.page.locator('main')).toContainText('פריט אחד לא נמצא בלשונית סמים, ולכן הכמות שלו לא התעדכנה שם: פריט א.');
  await phone.reopen();
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('לא נמצא בלשונית סמים: פריט א');
});

test('nothing is said about missing items when all have a line', async ({ phone }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  await expect(phone.page.locator('main')).not.toContainText('לא נמצא');
});

test('a second open copy that saves first does not bring the old code back', async ({ phone, receiver }) => {
  await phone.start();
  const other = await secondCopy(phone);
  await expect(other.page.locator('#go')).toBeVisible();
  receiver.code = 'NEWCODE';
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await phone.page.click('#codebar button');
  await phone.enterCode('NEWCODE');
  await expect(phone.page.locator('#sn')).toBeVisible();
  await other.row('פריט א').locator('.cnt').fill('4');
  expect((await phone.stored()).code).toBe('NEWCODE');
});

test('a second open copy keeps the names of missing items that the first one was told', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  const other = await secondCopy(phone);
  await expect(other.page.locator('#obc')).toHaveText('1');
  Object.assign(receiver, { mode: 'ok', missing: ['פריט א'] });
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(phone.page.locator('#obc')).toBeEmpty();
  await other.tab('count');
  await other.row('פריט א').locator('.cnt').fill('4');
  expect((await phone.stored()).records[0].missing).toEqual(['פריט א']);
});
