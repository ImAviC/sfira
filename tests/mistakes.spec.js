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
