const { test, expect } = require('./support/app');
const { config, ADMIN_CODE } = require('./support/kits');

/** @param {object} phone @returns {object} Locator of the small logo in the top bar. */
const small = phone => phone.page.locator('#lg');
/** @param {object} phone @returns {object} Locator of the large logo above settings. */
const large = phone => phone.page.locator('.biglogo');
/** @param {object} img - Locator. @returns {Promise<boolean>} True when the picture itself was drawn, and not only its frame. */
const drawn = img => img.evaluate(async e => { await e.decode(); return e.naturalWidth > 0; });

test('the logo is shown only after the right code, large in settings and small elsewhere', async ({ phone }) => {
  await phone.open();
  await expect(phone.page.locator('#cd')).toBeVisible();
  await expect(small(phone)).toBeHidden();
  await expect(large(phone)).toHaveCount(0);
  await phone.enterCode('WRONG');
  await expect(phone.page.locator('#jr')).not.toBeEmpty();
  await expect(small(phone)).toBeHidden();
  await phone.join();
  await expect(large(phone)).toHaveAttribute('src', config.logo);
  expect(await drawn(large(phone))).toBe(true);
  await expect(small(phone)).toBeHidden();
  await phone.setup();
  await expect(small(phone)).toBeVisible();
  expect(await drawn(small(phone))).toBe(true);
  await expect(large(phone)).toHaveCount(0);
});

test('the logo shows with no reception after the app is closed', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expect(small(phone)).toBeVisible();
  expect(await drawn(small(phone))).toBe(true);
});

test('a phone that entered before the script had a logo gets it with the next lists', async ({ phone, receiver }) => {
  const { logo, ...before } = receiver.config;
  receiver.config = before;
  await phone.start();
  await expect(small(phone)).toBeHidden();
  await phone.tab('setup');
  await expect(large(phone)).toHaveCount(0);
  await phone.tab('count');
  receiver.config = { ...before, logo };
  await phone.reopen();
  await expect(small(phone)).toBeVisible();
});

test('a logo that is not a picture in the lists is ignored', async ({ phone, receiver }) => {
  receiver.config = { ...receiver.config, logo: 'https://example.com/x.png' };
  await phone.start();
  await expect(small(phone)).toBeHidden();
  await phone.tab('setup');
  await expect(large(phone)).toHaveCount(0);
});

test('the settings of the admin have the large logo too', async ({ phone }) => {
  await phone.start();
  await phone.tab('setup');
  await phone.page.click('#adm');
  await phone.page.fill('#ac', ADMIN_CODE);
  await phone.page.click('#al');
  await expect(phone.page.locator('#tabs [data-v="admin"]')).toBeVisible();
  await phone.tab('setup');
  await expect(large(phone)).toBeVisible();
  await expect(small(phone)).toBeHidden();
});
