const { test, expect, month } = require('./support/app');

const OLD = 'מחסן', NEW = 'מחסן פלוגתי';
/** Changes the lists on the receiver. @param {object} receiver @param {Function} change */
function changeLists(receiver, change) { const c = structuredClone(receiver.config); change(c); receiver.config = c; }
/** Reports one kit from the storage screen. @param {object} phone */
async function reportOne(phone) {
  await phone.page.click('[data-k="medic"]'); await phone.page.click('#ss');
  await phone.page.fill('#qn', '1'); await phone.page.fill('#se', month(24)); await phone.page.click('#go');
}

test('the storage room starts chosen and is never a main place, by either name', async ({ phone, receiver }) => {
  changeLists(receiver, c => { c.locs = ['אתר א', OLD]; });
  await phone.open();
  await phone.join();
  await expect(phone.page.locator('#st button')).toHaveText(['אתר א']);
  await phone.setup({ role: 'q', kits: {} });
  await reportOne(phone);
  await expect.poll(() => receiver.log.map(r => r.loc)).toEqual([OLD]);
});

test('a kit last reported under the old name opens with the new one', async ({ phone, receiver }) => {
  changeLists(receiver, c => { c.locs = ['אתר א', OLD]; });
  await phone.start();
  await phone.page.selectOption('.loc', OLD);
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  changeLists(receiver, c => { c.locs = ['אתר א', NEW]; });
  await phone.reopen();
  await expect(phone.page.locator('.loc')).toHaveValue(NEW);
});
