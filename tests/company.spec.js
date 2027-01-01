const { test, expect, STORE, secondCopy } = require('./support/app');
const { LEAD_CODE } = require('./support/kits');

const DAY = 24 * 3600e3;
const CLOSED = { opened: 0, closed: 0, auto: [], handover: false };
const LEAD = { role: 'q', kits: {} };
const NOON = new Date('2030-01-06T10:00:00Z'); // a Sunday, 12:00 in Israel
/** @param {object} phone @returns {object} Locator of the closed screen. */
const shut = phone => phone.page.locator('#shut');
/** Tells the app it is back on the screen. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** Changes what the lead decided. @param {object} receiver @param {object} change */
const decide = (receiver, change) => { receiver.company = { ...CLOSED, ...change }; };

test('nobody can start a count until the lead opens it, and the screen then opens by itself', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start();
  await expect(shut(phone)).toContainText('ספירת הסמים עוד לא נפתחה');
  await expect(phone.page.locator('.kit')).toHaveCount(0);
  decide(receiver, { opened: Date.now() });
  await comeBack(phone);
  await expect(phone.page.locator('.kit')).toHaveCount(1);
});

test('yesterday\'s opening does not hold today, and a closing ends today\'s', async ({ phone, receiver }) => {
  decide(receiver, { opened: Date.now() - DAY });
  await phone.start();
  await expect(shut(phone)).toBeVisible();
  decide(receiver, { opened: Date.now() - 2, closed: Date.now() - 1 });
  await phone.reopen();
  await expect(shut(phone)).toContainText('ספירת הסמים עוד לא נפתחה');
});

test('a closed phone with no reception can still count, and the report arrives later', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start();
  await expect(shut(phone)).toBeVisible();
  await phone.airplane(true);
  await expect(shut(phone)).toContainText('אין קליטה');
  await phone.page.click('#wd');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('very weak reception offers the same choice instead of waiting on', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start();
  receiver.stalled = true;
  await comeBack(phone);
  await expect(phone.page.locator('#wd')).toBeVisible({ timeout: 12000 });
});

test('closing never throws away a count under way', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  decide(receiver, { closed: Date.now() });
  const asks = receiver.companyAsks;
  await comeBack(phone);
  await expect.poll(() => receiver.companyAsks).toBeGreaterThan(asks);
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  await phone.reopen();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('a receiver without company settings leaves everything as it was', async ({ phone, receiver }) => {
  receiver.company = null;
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  await expect(phone.page.locator('#rc')).toHaveText('קבלה ממט״ב אחר');
});

test('a planned opening works with no reception, by Israel time, until the end of the day', async ({ phone, receiver }) => {
  decide(receiver, { auto: [{ days: [0], at: '12:30' }] });
  await phone.open();
  await phone.page.clock.setFixedTime(NOON);
  await phone.join();
  await phone.setup();
  await phone.readyForOffline();
  await phone.airplane(true);
  /** Reads what the count tab shows at a moment. @param {string} iso */
  const at = async iso => { await phone.page.clock.setFixedTime(new Date(iso)); await phone.tab('count'); return phone.page.locator('.kit').count(); };
  expect(await at('2030-01-06T10:29:00Z')).toBe(0);
  expect(await at('2030-01-06T10:30:00Z')).toBe(1);
  expect(await at('2030-01-06T21:59:00Z')).toBe(1);
  expect(await at('2030-01-06T22:00:00Z')).toBe(0);
  expect(await at('2030-01-13T10:30:00Z')).toBe(1);
});

test('closing by hand holds against a planned opening of the same day', async ({ phone, receiver }) => {
  decide(receiver, { auto: [{ days: [0], at: '08:00' }], closed: NOON.getTime() - 60e3 });
  await phone.open();
  await phone.page.clock.setFixedTime(NOON);
  await phone.join();
  await phone.setup();
  await expect(shut(phone)).toBeVisible();
});

test('the lead\'s role needs its code, and only that phone sees the company tab', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.open();
  await phone.join();
  await phone.page.fill('#nm', 'אחראי');
  await phone.page.click('#rl button[data-r="q"]');
  await phone.page.click('#st button[data-s="אתר א"]');
  await phone.save();
  await expect(phone.error()).toContainText('הזן/י את קוד');
  await phone.page.fill('#lc', 'WRONG');
  await phone.save();
  await expect(phone.error()).toContainText('שגוי');
  await phone.page.fill('#lc', LEAD_CODE.toLowerCase());
  await phone.save();
  await phone.tab('company');
  await phone.page.click('#op');
  await expect(phone.page.getByRole('heading', { name: 'ספירת הסמים פתוחה ✓' })).toBeVisible();
  expect(receiver.lead.at(-1)).toMatchObject({ action: 'leadSet', open: true, by: 'אחראי' });
  await phone.reopen();
  await phone.tab('company');
  await phone.page.click('#cl'); await phone.page.click('#cl-y');
  await expect(phone.page.locator('#op')).toBeVisible();
  await phone.tab('setup');
  await phone.setup();
  await expect(phone.page.locator('#tabs [data-v="company"]')).toBeHidden();
  expect((await phone.stored()).leadCode).toBe('');
});

test('a change with no reception says so and changes nothing', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start(LEAD);
  await phone.tab('company');
  await phone.airplane(true);
  await phone.page.click('#op');
  await expect(phone.error()).toContainText('אין חיבור');
  await phone.page.click('#sets');
  await phone.page.click('#ha');
  await expect(phone.page.locator('#ha i')).toBeVisible();
  expect(receiver.company.opened).toBe(0);
});

test('the lead plans openings for several days and hours, and turns them off', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start(LEAD);
  await phone.tab('settings');
  await phone.page.click('#au');
  await phone.page.click('#ps');
  await expect(phone.error()).toContainText('לפחות יום אחד');
  await phone.page.click('.slot [data-d="4"]');
  await phone.page.click('.slot [data-d="0"]');
  await expect(phone.page.locator('.says')).toHaveText('ספירת הסמים תיפתח בימים א׳, ה׳ ב-08:00, לכל היום.');
  await phone.page.click('#pm');
  const second = phone.page.locator('.slot').nth(1);
  await second.locator('[data-d="2"]').click();
  await second.locator('input').fill('17:30');
  await phone.page.click('#ps');
  await expect.poll(() => receiver.company.auto).toEqual([{ days: [0, 4], at: '08:00' }, { days: [2], at: '17:30' }]);
  await expect(phone.page.locator('.slot')).toHaveCount(2);
  await phone.page.click('#au');
  await expect.poll(() => receiver.company.auto).toEqual([]);
});

// The same screen also has the equipment checks, so each of these texts has to say which count it opens.
test('the lead\'s screen says that it opens and closes the drug count', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start(LEAD);
  await phone.tab('settings');
  await expect(phone.page.getByRole('heading', { name: 'פתיחה אוטומטית של ספירת הסמים' })).toBeVisible();
  await expect(phone.page.locator('#pl')).toContainText('ספירת הסמים');
  await phone.page.click('#up');
  await expect(phone.page.getByRole('heading', { name: 'ספירת הסמים סגורה' })).toBeVisible();
  await expect(phone.page.locator('#op')).toHaveText('פתיחת ספירת הסמים לפלוגה');
  await phone.page.click('#op');
  await expect(phone.page.getByRole('heading', { name: 'ספירת הסמים פתוחה ✓' })).toBeVisible();
  await expect(phone.page.locator('#cl')).toHaveText('סגירת ספירת הסמים עכשיו');
});

test('a replaced lead code is asked for again', async ({ phone, receiver }) => {
  await phone.start(LEAD);
  await phone.tab('settings');
  await phone.page.evaluate(() => { const real = window.fetch; window.fetch = (u, o) => real(u, { ...o, body: o.body.replace('TESTLEAD', 'OLD') }); });
  await phone.page.click('#ha');
  await expect(phone.page.locator('#lc')).toBeVisible();
  expect(receiver.lead.filter(b => b.action === 'leadSet')).toEqual([]);
});

test('with the handover off, a medic marks that a bag was received and nothing more', async ({ phone, receiver }) => {
  decide(receiver, { closed: Date.now() });
  await phone.start({ role: 'mtb', kits: { ma: '1' }, name: 'מקבל' });
  await expect(phone.page.locator('#rc')).toHaveText('קבלה ממט״ב אחר');
  await phone.receive();
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('בחר/י ווסט או תיק');
  await phone.page.selectOption('#t-aran', '2');
  await phone.page.click('#go');
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log).toHaveLength(2);
  for (const r of receiver.log) expect(r).toMatchObject({ took: true, no: '2', by: 'מקבל', rows: [] });
  expect(receiver.log.map(r => r.part)).toEqual([undefined, 'bag']);
  const { mine, mineAt, bag } = await phone.stored();
  expect([mine.aran, bag.aran]).toEqual(['2', '2']);
  expect(mineAt.aran).toBeGreaterThan(Date.parse(receiver.log[0].ts));
});

test('a bag chosen in settings can still be marked, because the sheet does not know yet', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start({ role: 'mtb', kits: { ma: '2' } });
  await phone.receive();
  await phone.page.selectOption('#t-aran', '2');
  await expect(phone.page.locator('#tw')).toBeEmpty();
  await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(2);
});

test('marking a second bag of the same type warns that the first one leaves, with its count', async ({ phone, receiver }) => {
  decide(receiver, { opened: Date.now() });
  await phone.start({ role: 'mtb', kits: { ma: '1' } });
  await phone.countAll();
  await phone.receive();
  await phone.page.selectOption('#t-aran', '2');
  await expect(phone.page.locator('#tw')).toContainText('רשומים עליך כבר סמים של דמה 2 מס׳ 1');
  await expect(phone.page.locator('#tw')).toContainText('הספירה שהתחלת שלהם לא תישמר');
});

test('looking at a second open copy does not erase a count under way in the first', async ({ phone, receiver }) => {
  await phone.start();
  const other = await secondCopy(phone);
  await expect(other.page.locator('.kit')).toHaveCount(1);
  await phone.countAll();
  const asks = receiver.companyAsks;
  await comeBack(other);
  await expect.poll(() => receiver.companyAsks).toBeGreaterThan(asks);
  await other.page.waitForTimeout(200);
  expect(Object.keys((await phone.stored()).draft)).toEqual(['medic-2']);
});

test('a slow answer shows that the phone is checking, not that there is no reception', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start();
  await expect(shut(phone)).toContainText('ספירת הסמים עוד לא נפתחה');
  await phone.close();
  receiver.stalled = true;
  await phone.open();
  await phone.openCount();
  await expect(shut(phone)).toContainText('בודק אם ספירת הסמים נפתחה');
  await expect(phone.page.locator('#wd')).toHaveCount(0);
});

test('a phone set to a wrong date follows the receiver, not its own clock', async ({ phone, receiver }) => {
  receiver.now = () => Date.now();
  await phone.open();
  await phone.page.clock.setFixedTime(new Date(Date.now() - 3 * DAY));
  await phone.join();
  await phone.setup();
  await expect(phone.page.locator('.kit')).toHaveCount(1);
});

test('a mark made with no reception waits, also for a script that does not know it', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.start({ role: 'mtb', kits: { ma: '1' } });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.receive();
  await phone.page.selectOption('#t-vest', '3');
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.reopen();
  receiver.beforeHandovers = true;
  await phone.airplane(false);
  await expect.poll(() => receiver.posts.length).toBeGreaterThan(0);
  expect(await phone.pending()).toHaveLength(2);
  receiver.beforeHandovers = false;
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
});

test('the giver sees who took the bag', async ({ phone, receiver }) => {
  decide(receiver, { opened: Date.now() });
  await phone.start({ role: 'mtb', kits: { ma: '2' } });
  receiver.moved = [{ kit: receiver.config.kits.aran.name, no: '2', to: 'מקבל', ts: Date.now() + 1000 }];
  await comeBack(phone);
  await expect(phone.page.locator('main .note')).toHaveText('סמים של דמה 2 מס׳ 2 עברו אל מקבלדמה 2 מס׳ 2 וציוד קבוע עבר אל מקבל');
  await expect(phone.page.locator('main')).toContainText('לא בכוננות');
  await phone.receive();
  await phone.page.selectOption('#t-aran', '2');
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await expect(phone.page.locator('main > .note')).toHaveCount(0);
});

test('a phone that jumps from version 6 keeps its unfinished count and its waiting report', async ({ phone, receiver }) => {
  decide(receiver, {});
  await phone.open();
  const cfg = receiver.config, kit = cfg.kits.medic;
  const waiting = { id: 'old', ts: new Date().toISOString(), by: 'בודק', role: 'medic', kit: kit.name, mkt: kit.mkt, no: '3', loc: 'אתר א', rows: [{ sub: '', drug: 'פריט א', tak: 9, count: 9, batch: '', exp: '2090-01', status: 'תקין', reason: '' }], sent: false };
  await phone.page.evaluate(([s, key]) => { localStorage.setItem(key, JSON.stringify(s)); }, [{ code: 'TESTCODE', cfg, name: 'בודק', role: 'medic', site: 'אתר א',
    mine: { vest: '', aran: '', tisp: '', medic: '2' }, records: [waiting], last: {}, kitSeen: {}, draft: { 'medic-2': { v: ['אתר א', '7'], s: [], ts: Date.now() } } }, STORE]);
  await phone.reopen();
  await phone.openCount();
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  await expect.poll(() => receiver.log.map(r => r.id)).toEqual(['old']);
  await expect(phone.page.locator('.kit')).toHaveCount(1);
});
