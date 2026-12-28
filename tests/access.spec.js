const { test, expect } = require('./support/app');

test('nothing about the kits is on the phone before the right code', async ({ phone }) => {
  await phone.open();
  await phone.enterCode('WRONG');
  await expect(phone.page.locator('#jr')).toHaveText('קוד כניסה שגוי');
  await phone.tab('count');
  await expect(phone.page.locator('#cd')).toBeVisible();
  await expect(phone.page.locator('.kit')).toHaveCount(0);
  expect((await phone.stored())?.cfg ?? null).toBeNull();
});

test('the first entry needs reception and says so', async ({ phone, receiver }) => {
  receiver.mode = 'down';
  await phone.open();
  await phone.enterCode();
  await expect(phone.page.locator('#jr')).toHaveText('אין חיבור לגיליון. בדוק/י קליטה ונסה/י שוב.');
});

test('the code works in lower case and is asked for once', async ({ phone }) => {
  await phone.open();
  await phone.enterCode('testcode');
  await expect(phone.page.locator('#sv')).toBeVisible();
  await phone.reopen();
  await expect(phone.page.locator('#sv')).toBeVisible();
  await expect(phone.page.locator('#cd')).toHaveCount(0);
});

test('settings need a name, a role, a place and a kit', async ({ phone }) => {
  await phone.open();
  await phone.join();
  await phone.page.click('#sv');
  await expect(phone.error()).toHaveText('לא נשמר. מלא/י שם');
  await phone.page.fill('#nm', 'בודק');
  await phone.page.click('#sv');
  await expect(phone.error()).toHaveText('לא נשמר. בחר/י תפקיד');
  await phone.page.click('#rl button[data-r="medic"]');
  await phone.page.click('#sv');
  await expect(phone.error()).toHaveText('לא נשמר. בחר/י מיקום');
  await phone.page.click('#st button[data-s="אתר א"]');
  await phone.page.click('#sv');
  await expect(phone.error()).toHaveText('לא נשמר. לבחור אחת מהאפשרויות, או לסמן "לא בכוננות"');
  await phone.page.click('[data-own="known"]');
  await phone.page.click('#sv');
  await expect(phone.error()).toHaveText('לא נשמר. בחר/י מספר ערכה');
});

test('a senior medic must choose a vest or a bag', async ({ phone }) => {
  await phone.open();
  await phone.join();
  await phone.setup({ role: 'mtb', kits: { mt: '1' } });
  await expect(phone.error()).toContainText('בחר/י לפחות');
});

test('a senior medic sees only the kits they chose', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', mt: '3' } });
  await expect(phone.page.locator('.kit')).toHaveCount(2);
  await expect(phone.page.locator('.kit[data-kit="vest"]')).toHaveAttribute('data-no', '1');
  await expect(phone.page.locator('.kit[data-kit="tisp"]')).toHaveAttribute('data-no', '3');
});
