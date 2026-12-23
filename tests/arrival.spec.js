const { test, expect } = require('./support/app');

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
