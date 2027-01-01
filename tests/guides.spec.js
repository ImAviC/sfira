const { test, expect } = require('./support/app');
const { LEAD_CODE } = require('./support/kits');

const help = page => page.locator('#help');
/** Opens one guide from the list. @param {object} page @param {string} title */
const openGuide = async (page, title) => { await page.click('#hlp'); await help(page).locator('.gl', { hasText: title }).first().click(); };
/** Gives a guide a film before the app opens. @param {object} phone */
const withFilm = phone => phone.context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { window.GUIDES.list[0].film = 'films/none.mp4'; }));

test('the guide of the role is offered once over היום, after the first settings', async ({ phone }) => {
  phone.keepWelcome = true;
  await phone.open();
  await expect(phone.page.locator('#hlp')).toBeHidden(); // nothing before the access code
  await phone.join();
  await phone.setup();
  await expect(help(phone.page)).toContainText('ברוכים הבאים');
  await expect(help(phone.page)).toContainText('מדריך קצר לחובש/ת');
  await phone.reopen(); // closed on the offer: still a new person
  await expect(help(phone.page)).toContainText('ברוכים הבאים');
  await help(phone.page).getByText('דילוג, להתחיל לעבוד').click();
  await expect(help(phone.page)).toBeHidden();
  await expect(phone.page.locator('.task').first()).toBeVisible();

  await phone.reopen();
  await expect(help(phone.page)).toBeHidden();
  await phone.tab('setup');
  await phone.setup({ name: 'שם אחר' });
  await expect(help(phone.page)).toBeHidden();
});

test('a phone that was in use before the guides is offered them once', async ({ phone }) => {
  await phone.start();
  await phone.page.evaluate(() => localStorage.removeItem('sfira.guided'));
  phone.keepWelcome = true;
  await phone.reopen();
  await expect(help(phone.page)).toContainText('האפליקציה התחדשה');
  await phone.reopen(); // closed on the offer, so it was not answered
  await help(phone.page).getByText('לצפייה במדריך').click();
  await expect(help(phone.page)).toContainText('שלב 1 מתוך');
  await phone.reopen();
  await expect(phone.page.locator('.task').first()).toBeVisible();
  await expect(help(phone.page)).toBeHidden();
});

test('an unfinished count opens again under the offer as it was', async ({ phone }) => {
  await phone.start();
  await phone.tab('count'); await phone.row('פריט א').locator('.batch').fill('A1');
  await phone.page.evaluate(() => localStorage.removeItem('sfira.guided'));
  phone.keepWelcome = true;
  await phone.reopen();
  await help(phone.page).getByText('דילוג, להתחיל לעבוד').click();
  await phone.tab('count');
  await expect(phone.row('פריט א').locator('.batch')).toHaveValue('A1');
});

test('a medic who just got a number sees it before the welcome', async ({ phone }) => {
  phone.keepWelcome = true;
  await phone.open(); await phone.join();
  await phone.page.fill('#nm', 'בודק'); await phone.page.click('#rl [data-r="medic"]'); await phone.page.click('#st [data-s="אתר א"]');
  await phone.page.click('[data-own="auto"]'); await phone.page.click('#sv');
  await expect(phone.page.locator('.bigno')).toBeVisible();
  await expect(help(phone.page)).toBeHidden();
  await phone.page.click('#ok');
  await expect(help(phone.page)).toContainText('ברוכים הבאים');
});

test('a guide goes step by step, with a picture from the app in each', async ({ phone }) => {
  await phone.start();
  await openGuide(phone.page, 'המדריך שלך');
  const steps = 9;
  for (let i = 1; i <= steps; i++) {
    await expect(help(phone.page)).toContainText(`שלב ${i} מתוך ${steps}`);
    expect(await phone.page.evaluate(() => document.querySelector('#gp').shadowRoot.querySelectorAll('.gring').length)).toBeGreaterThan(0);
    if (i < steps) await help(phone.page).getByText('הבא', { exact: true }).click();
  }
  await help(phone.page).getByText('הקודם').click();
  await expect(help(phone.page)).toContainText('שלב 8 מתוך 9');
  await help(phone.page).getByText('לכל המדריכים').click();
  await help(phone.page).getByText('סגירה').click();
  await expect(help(phone.page)).toBeHidden();
});

test('looking at a guide leaves an unfinished count as it was', async ({ phone }) => {
  await phone.start();
  await phone.row('פריט א').locator('.batch').fill('A1');
  await phone.page.evaluate(() => { document.querySelector('.batch').dataset.same = 'yes'; });
  await openGuide(phone.page, 'ספירת סמים');
  expect(await phone.page.evaluate(() => document.querySelector('#main').inert)).toBe(true);
  await phone.page.click('#hlp');
  await expect(phone.page.locator('.batch[data-same]')).toHaveValue('A1');
  await phone.page.click('#hlp');
  for (const way of ['.tabs', '#up', '#gear']) await expect(phone.page.locator(way)).toBeHidden(); // no way to leave the count from a guide
  await help(phone.page).getByText('סגירה').click();
  await expect(phone.page.locator('#up')).toBeVisible();
  await expect(phone.page.locator('.batch[data-same]')).toHaveValue('A1');
});

test('the guides open with no reception, and a film says that it needs it', async ({ phone }) => {
  await withFilm(phone);
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await openGuide(phone.page, 'המדריך שלך');
  await expect(help(phone.page)).toContainText('שלב 1 מתוך 9');
  await help(phone.page).getByText('לצפייה בסרטון').click();
  await expect(help(phone.page)).toContainText('הסרטון צריך קליטה. אפשר לעבור על התמונות.');
});

test('a film that does not load says so, and the service worker keeps out of its way', async ({ phone }) => {
  await withFilm(phone);
  await phone.start();
  await phone.readyForOffline();
  await openGuide(phone.page, 'המדריך שלך');
  await help(phone.page).getByText('לצפייה בסרטון').click();
  await expect(help(phone.page)).toContainText('הסרטון צריך קליטה');
  expect(await phone.page.evaluate(async () => (await fetch('films/none.mp4')).status)).toBe(404); // not a page from the cache
});

test('a tap too many at the end of a guide does not reach the count', async ({ phone }) => {
  await phone.start();
  await openGuide(phone.page, 'המדריך שלך');
  for (let i = 1; i < 9; i++) await help(phone.page).getByText('הבא', { exact: true }).click();
  const inert = () => phone.page.evaluate(() => document.querySelector('#main').inert);
  const justAfter = await phone.page.evaluate(() => { document.querySelector('[data-g="done"]').click(); return document.querySelector('#main').inert; });
  expect(justAfter).toBe(true);
  await expect.poll(inert).toBe(false);
  await phone.page.click('#hlp');
  const justClosed = await phone.page.evaluate(() => { document.querySelector('[data-g="close"]').click(); return document.querySelector('#main').inert; });
  expect(justClosed).toBe(true);
  await expect.poll(inert).toBe(false);
});

test('receiving is explained only while people sign on paper', async ({ phone, receiver }) => {
  receiver.company.handover = false;
  await phone.start();
  await phone.page.click('#hlp');
  await expect(help(phone.page)).toContainText('קיבלתי, מסרתי או החזרתי ווסט');
  await phone.page.click('#hlp');
  receiver.company.handover = true;
  await phone.reopen();
  await expect(async () => {
    await phone.page.click('#hlp'); const text = await help(phone.page).textContent(); await phone.page.click('#hlp');
    expect(text).toContain('לפי נושא'); expect(text).not.toContain('קיבלתי ערכה');
  }).toPass();
});

test('a guide without a film does not offer one', async ({ phone }) => {
  await phone.start();
  await phone.page.click('#hlp');
  await help(phone.page).locator('.gl:not(.me)').first().click();
  await expect(help(phone.page)).toContainText('שלב 1');
  await expect(help(phone.page)).not.toContainText('סרטון');
});

test('a film that the guides name has a file', async ({ phone }) => {
  await phone.start();
  const films = await phone.page.evaluate(async () => Promise.all(window.GUIDES.list.filter(g => g.film).map(async g => {
    const reply = await fetch(g.film); const head = new Uint8Array(await reply.arrayBuffer()).slice(4, 8);
    return [g.key, reply.status, String.fromCharCode(...head)];
  })));
  expect(films).toEqual([['platoon', 200, 'ftyp']]); // those of the other roles showed kit numbers
});

test('a film is not offered while one of its steps is hidden', async ({ phone, receiver }) => {
  await phone.context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const g = window.GUIDES.list.find(x => x.key === 'mtb'); g.film = 'films/none.mp4'; window.GUIDES.steps[g.steps[1]].paper = true; }));
  receiver.company.handover = true;
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await openGuide(phone.page, 'המדריך שלך');
  await expect(help(phone.page)).toContainText('שלב 1 מתוך');
  await expect(help(phone.page)).not.toContainText('סרטון');
});

test('each role sees its own guide and subjects', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.click('#hlp');
  await expect(help(phone.page)).toContainText('המדריך שלך: מט״ב');
  await expect(help(phone.page)).not.toContainText('הפעלה חדשה');
  await phone.page.click('#hlp');
  await phone.tab('setup');
  await phone.page.click('#rl [data-r="q"]'); await phone.page.fill('#lc', LEAD_CODE); await phone.page.click('#sv');
  await expect(phone.page.locator('#sv')).toBeHidden();
  await phone.page.click('#hlp');
  await expect(help(phone.page)).toContainText('המדריך שלך: אחראי/ת צר״פ');
  await expect(help(phone.page)).toContainText('הפעלה חדשה');
  await expect(help(phone.page)).not.toContainText('בדיקה יומית של אמבולנס');
});

test('without the files of the guides the app works as before', async ({ phone }) => {
  await phone.context.route(/guide(s|-pics)\.js/, route => route.abort());
  await phone.start();
  await expect(phone.page.locator('#hlp')).toBeHidden();
  await expect(help(phone.page)).toBeHidden();
  await phone.countAll(); await phone.send();
  await expect(phone.saved()).toBeVisible();
});
