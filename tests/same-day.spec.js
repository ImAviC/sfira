const { test, expect, month, secondCopy } = require('./support/app');

const KIT = 'ערכת דמה 4';
const HOUR = 3600e3;
/** Runs on the phone's clock, away from midnight, so "an hour ago" is always the same day. */
const NOON = (() => { const d = new Date(); d.setUTCHours(10, 0, 0, 0); return d; })();
/** The hour in Israel at which theirs() was counted by default, in winter and in summer time. */
const COUNTED_AT = new Date(NOON.getTime() - HOUR).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });

/** A report made on another phone. @param {string} id @param {string} by @param {number} [ago] - Milliseconds before noon. */
const theirs = (id, by, ago = HOUR, no = 2, kit = KIT) => ({ id, by, kit, no, ts: new Date(NOON.getTime() - ago).toISOString(), rows: [] });
/** @param {object} phone @returns {object} Locator of the notice on the kit card. */
const notice = phone => phone.page.locator('.kit .others');
/** @param {object} phone @returns {object} Locator of the notices above the screen. */
const alerts = phone => phone.page.locator('#alerts .note');
/** Lets a minute pass on the phone, so that it asks again. @param {object} phone */
const nextMinute = phone => phone.page.clock.runFor(61000);

test.beforeEach(async ({ context, receiver }) => {
  await context.clock.install({ time: NOON });
  receiver.company.opened = NOON.getTime();
  // The stand-in compares days by this machine's clock, which is the real one.
  receiver.log.push(theirs('elsewhere', 'אחר', HOUR, 5));
});

test('a kit someone else counted today shows who and when, and can still be counted', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', 'נועם'));
  await phone.start();
  await expect(notice(phone)).toHaveText(`שימו לב: נועם כבר ספר/ה את הערכה הזאת היום ב-${COUNTED_AT}. כדאי ליצור קשר ולוודא. אפשר להמשיך בספירה.`);
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(3);
  await nextMinute(phone);
  await expect(alerts(phone)).toHaveCount(0);
});

test('a kit counted yesterday, or another kit, shows nothing', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', 'נועם', 24 * HOUR));
  await phone.start();
  await expect.poll(() => receiver.asks.length).toBeGreaterThan(0);
  await expect(notice(phone)).toBeHidden();
});

test('a kit being counted by someone else now is shown, and the notice goes when they stop', async ({ phone, receiver }) => {
  receiver.counting = [{ kit: KIT, no: 2, by: 'נועם' }];
  await phone.start();
  await expect(notice(phone)).toHaveText('שימו לב: נועם סופר/ת את הערכה הזאת עכשיו. כדאי ליצור קשר ולוודא. אפשר להמשיך בספירה.');
  receiver.counting = [];
  await nextMinute(phone);
  await expect(notice(phone)).toBeHidden();
});

test('a notice that arrives during a count keeps what was typed', async ({ phone, receiver }) => {
  await phone.start();
  await phone.row('פריט א').locator('.cnt').fill('4');
  receiver.log.push(theirs('x', 'נועם'));
  await nextMinute(phone);
  await expect(notice(phone)).toContainText('נועם');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('4');
});

test('the receiver hears that a kit is being counted only from the first change until it is reported', async ({ phone, receiver }) => {
  await phone.start();
  await expect.poll(() => receiver.asks.length).toBeGreaterThan(0);
  const last = () => receiver.asks.at(-1).kits.find(k => k.kit === KIT && k.no === 2);
  expect(last()).toEqual({ kit: KIT, no: 2 });
  await phone.countAll();
  await expect.poll(() => last().ago).toBeGreaterThanOrEqual(0);
  expect(receiver.asks.at(-1)).toMatchObject({ by: 'בודק', phone: expect.stringMatching(/.{8}/) });
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => last().ago).toBeUndefined();
});

test('a count that was started over is no longer announced', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.reopen();
  await expect.poll(() => receiver.asks.at(-1).kits[0].ago).toBeGreaterThanOrEqual(0);
  await phone.page.click('.draft button');
  await expect.poll(() => receiver.asks.at(-1).kits[0].ago).toBeUndefined();
});

test('whoever counted first is told when someone counts after them, until they confirm', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  receiver.log.push(theirs('x', 'נועם', -HOUR));
  await nextMinute(phone);
  await expect(alerts(phone).locator('span')).toHaveText('נועם ספר/ה היום אחריך את דמה 4 מס׳ 2. כדאי ליצור קשר ולוודא.');
  await phone.reopen();
  await expect(alerts(phone)).toHaveCount(1);
  await alerts(phone).getByRole('button', { name: 'הבנתי' }).click();
  await expect(alerts(phone)).toHaveCount(0);
  await phone.reopen();
  await nextMinute(phone);
  await expect(alerts(phone)).toHaveCount(0);
});

test('a count made with no reception is compared once it is sent', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  receiver.log.push(theirs('x', 'נועם'));
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect(alerts(phone)).toHaveCount(0);
  await phone.airplane(false);
  await expect(alerts(phone).locator('span')).toHaveText('נועם ספר/ה היום לפניך את דמה 4 מס׳ 2. כדאי ליצור קשר ולוודא.');
});

test('counting the same kit twice on one phone gives no notice', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  await phone.tab('count');
  await nextMinute(phone);
  await expect(notice(phone)).toBeHidden();
  await expect(alerts(phone)).toHaveCount(0);
});

test('kits marked together in storage mode are named in the notice', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', 'נועם', HOUR, 3));
  await phone.start({ role: 'q', kits: {}, byNumber: true });
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#ch button[data-i="1"]');
  await expect(phone.page.locator('#bo')).toBeHidden();
  await phone.page.click('#ch button[data-i="3"]');
  await expect(phone.page.locator('#bo')).toHaveText(`שימו לב: נועם כבר ספר/ה את דמה 4 מס׳ 3 היום ב-${COUNTED_AT}. כדאי ליצור קשר ולוודא. אפשר להמשיך בספירה.`);
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect.poll(() => receiver.log.length).toBe(4);
});

test('a name from the sheet is shown as text, never as code', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', '<img src=x onerror=alert(1)>'));
  await phone.start();
  await expect(notice(phone)).toContainText('<img src=x');
  await expect(phone.page.locator('.others img')).toHaveCount(0);
});

test('a script that was not updated yet, or does not answer, changes nothing for the count', async ({ phone, receiver }) => {
  receiver.old = true;
  receiver.log.push(theirs('x', 'נועם'));
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  await phone.tab('count');
  await nextMinute(phone);
  await expect(notice(phone)).toBeHidden();
  await expect(alerts(phone)).toHaveCount(0);
  // Such a script handles each question like a report, so asking again and again would make real reports wait.
  expect(receiver.asks).toHaveLength(1);
});

test('a phone that lost reception stops saying "now", and stops saying "today" the next day', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', 'נועם'));
  receiver.counting = [{ kit: KIT, no: 2, by: 'דנה' }];
  await phone.start();
  await expect(notice(phone)).toContainText('עכשיו');
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.page.clock.runFor(4 * 61000);
  await expect(notice(phone)).not.toContainText('עכשיו');
  await expect(notice(phone)).toContainText('נועם');
  await phone.page.clock.fastForward(13 * HOUR);
  await nextMinute(phone);
  await expect(notice(phone)).toBeHidden();
});

test('someone who already reported is not also shown as counting now', async ({ phone, receiver }) => {
  receiver.log.push(theirs('x', 'נועם'));
  receiver.counting = [{ kit: KIT, no: 2, by: 'נועם' }];
  await phone.start();
  await expect(notice(phone)).toContainText('כבר ספר/ה');
  await expect(notice(phone)).not.toContainText('עכשיו');
});

test('opening an old unfinished count only to look does not announce it', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.click('.sy');
  await expect.poll(() => receiver.asks.at(-1).kits[0].ago).toBeGreaterThanOrEqual(0);
  await phone.page.clock.fastForward(HOUR);
  const asked = receiver.asks.length;
  await phone.reopen();
  await expect(phone.page.locator('.sy')).toHaveClass(/on/);
  await expect.poll(() => receiver.asks.length).toBeGreaterThan(asked);
  await nextMinute(phone);
  expect(receiver.asks.slice(asked).flatMap(a => a.kits).filter(k => k.ago !== undefined)).toEqual([]);
});

test('confirming a notice does not erase a count open in another copy of the app', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  receiver.log.push(theirs('x', 'נועם', -HOUR));
  await nextMinute(phone);
  await expect(alerts(phone)).toHaveCount(1);
  const other = await secondCopy(phone);
  await other.row('פריט א').locator('.cnt').fill('4');
  await alerts(phone).getByRole('button').click();
  await expect(alerts(phone)).toHaveCount(0);
  expect(Object.keys((await phone.stored()).draft)).toEqual(['medic-2']);
});

test('a notice above a scrolled page does not move the field in use', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', ma: '1' } });
  const field = phone.page.locator('.kit').nth(1).locator('.cnt').first();
  await field.scrollIntoViewIfNeeded();
  await phone.page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
  const before = (await field.boundingBox()).y;
  receiver.log.push(theirs('x', 'נועם', HOUR, 1, 'ערכת דמה 1'));
  await nextMinute(phone);
  await expect(notice(phone).first()).toContainText('נועם');
  expect(Math.abs((await field.boundingBox()).y - before)).toBeLessThan(2);
  await expect(phone.page.locator('.toast')).toContainText('נועם');
});
