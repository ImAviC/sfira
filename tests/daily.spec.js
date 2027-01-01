const { test, expect } = require('./support/app');
const { ADMIN_CODE } = require('./support/kits');

const LEAD = { role: 'q', kits: {} };
/** Opens the daily tab. @param {object} phone */
const openDaily = phone => phone.tab('daily');
/** Chooses the ambulance and starts. @param {object} phone @param {{type?: string, team?: number, car?: string}} [o] */
async function begin(phone, { type = 'BLS', team = 2, car = '12-345' } = {}) {
  await phone.page.click(`#dt [data-t="${type}"]`);
  await phone.page.click(`#dm [data-n="${team}"]`);
  await phone.page.fill('#dc', car);
  await phone.page.click('#go');
}
/** @param {object} phone @param {string} item @returns {object} Locator of an item's line. */
const line = (phone, item) => phone.page.locator('#dl .row').filter({ hasText: item });
/** Presses one of the two buttons of an item. @param {object} phone @param {string} item @param {boolean} there */
const mark = (phone, item, there) => line(phone, item).locator('.have button').nth(there ? 0 : 1).click();
/** Answers an item's question. @param {object} phone @param {string} item @param {boolean} yes */
const answer = (phone, item, yes) => line(phone, item).locator('.ask button').nth(yes ? 0 : 1).click();
/** Writes how many there are of the item that has only a least number. @param {object} phone @param {string} n */
const amount = (phone, n) => line(phone, 'דבר ז').locator('.left').fill(n);
/**
 * Answers one of the two items that are looked at closely. Everything else is marked with the second one, and then the summary opens.
 * @param {object} phone @param {'דבר א'|'דבר ה'} asked
 */
async function allThere(phone, asked) {
  await mark(phone, asked, true);
  await answer(phone, asked, true);
  if (asked === 'דבר א') return;
  if (await line(phone, 'דבר ו').count()) await mark(phone, 'דבר ו', false);
  await phone.page.click('#da'); await amount(phone, '2'); await phone.page.click('#go');
}
/** Fills a whole BLS check in which everything is there. @param {object} phone @param {object} [o] - As for begin(). */
async function fullCheck(phone, o) { await openDaily(phone); await begin(phone, o); await allThere(phone, 'דבר א'); await allThere(phone, 'דבר ה'); }

test('a check with nothing missing is saved, sent once and does not look like a count', async ({ phone, receiver }) => {
  await phone.start();
  await fullCheck(phone);
  await expect(phone.page.locator('#ds')).toContainText('4 פריטים נמצאו ✓');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log).toHaveLength(1);
  expect(receiver.log[0]).toMatchObject({ part: 'daily', no: 2, rows: [], by: 'בודק', daily: { team: 2, type: 'BLS', car: '12-345', of: 4, missing: [], faults: [], also: [], counted: [{ item: 'דבר ז', n: 2 }], note: '' } });
});

test('BLS and ALS have different lists, and an extra appears only while the lead turned it on', async ({ phone, receiver }) => {
  await phone.start();
  await openDaily(phone);
  await begin(phone);
  await expect(phone.page.locator('#dl .row')).toHaveCount(5);
  await phone.page.click('#up');
  await begin(phone, { type: 'ALS' });
  await expect(phone.page.locator('#dl .row')).toHaveCount(6);
  receiver.company.daily = { cold: true };
  await phone.reopen();
  await openDaily(phone);
  await phone.page.click('#up');
  await begin(phone, { type: 'ALS', team: 3 });
  await expect(line(phone, 'דבר ד')).toBeVisible();
});

test('missing items, a question answered with no and an optional item reach the report', async ({ phone, receiver }) => {
  await phone.start();
  await openDaily(phone);
  await begin(phone);
  await mark(phone, 'דבר א', false);
  await line(phone, 'דבר א').locator('.pl').click();
  await line(phone, 'דבר א').locator('.why').selectOption('בתיקון');
  await answer(phone, 'דבר א', true);
  await mark(phone, 'דבר ב', false);
  await phone.page.click('#da');
  await amount(phone, '2');
  await mark(phone, 'דבר ה', true); await answer(phone, 'דבר ה', false);
  await mark(phone, 'דבר ו', true);
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('יש 1 מתוך 3 · בתיקון');
  await phone.page.fill('#dn', 'הערה לדוגמה');
  await phone.send();
  await expect(phone.page.locator('main')).toContainText('3 דברים להשלמה');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily).toEqual({ team: 2, type: 'BLS', car: '12-345', of: 4, note: 'הערה לדוגמה', also: ['דבר ו'], counted: [{ item: 'דבר ז', n: 2 }],
    missing: [{ item: 'דבר א', n: 1, std: 3, why: 'בתיקון' }, { item: 'דבר ב', n: 0, std: 1, why: '' }], faults: [{ item: 'דבר ה', text: 'לא מלא' }] });
});

test('an item, a quantity or a question left open stops the check, and an optional item that is not there is no shortage', async ({ phone }) => {
  await phone.start();
  await openDaily(phone);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לבחור BLS או ALS');
  await begin(phone);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לסמן "יש" או "חסר": דבר א');
  await mark(phone, 'דבר א', true);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לענות על השאלה: דבר א');
  await mark(phone, 'דבר א', false);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לכתוב כמה יש, בין 0 ל-2');
  for (const bad of ['3', '-1', '1.5']) {
    await line(phone, 'דבר א').locator('.left').fill(bad);
    await phone.page.click('#go');
    await expect(phone.error()).toContainText('לכתוב כמה יש');
  }
  await line(phone, 'דבר א').locator('.left').fill('0');
  await phone.page.click('#go');
  await allThere(phone, 'דבר ה');
  await expect(phone.page.locator('#ds')).toContainText('חסר (1)');
});

test('with no reception the check is kept, survives closing the app and arrives once', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await openDaily(phone);
  await begin(phone);
  await allThere(phone, 'דבר א');
  await phone.reopen();
  await openDaily(phone);
  await expect(phone.page.locator('#dl')).toContainText('חלק שני');
  await allThere(phone, 'דבר ה');
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await phone.reopen();
  expect(await phone.pending()).toHaveLength(1);
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('בדיקה יומית · צוות 2');
  await phone.airplane(false);
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
  expect(receiver.log).toHaveLength(1);
});

test('a receiver that does not record daily checks leaves the report waiting', async ({ phone, receiver }) => {
  await phone.start();
  receiver.beforeHandovers = true;
  await fullCheck(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  expect(await phone.pending()).toHaveLength(1);
});

test('when the phone cannot save, nothing is kept and the check can be sent again', async ({ phone, receiver }) => {
  await phone.start();
  await fullCheck(phone);
  await phone.page.evaluate(() => {
    const real = Storage.prototype.setItem, put = IDBObjectStore.prototype.put;
    Storage.prototype.setItem = () => { throw new Error('full'); };
    IDBObjectStore.prototype.put = () => { throw new Error('full'); };
    window.fixStorage = () => { Storage.prototype.setItem = real; IDBObjectStore.prototype.put = put; };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא הצליח לשמור');
  await phone.page.evaluate(() => window.fixStorage());
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('an old unfinished check is not continued, and a different ambulance starts empty', async ({ phone }) => {
  await phone.start();
  await openDaily(phone);
  await begin(phone);
  await phone.page.click('#da');
  await phone.page.click('#up');
  await begin(phone, { team: 3 });
  await expect(phone.page.locator('#dl .y')).toHaveCount(0);
  await phone.page.click('#da');
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sfira.v3')); s.check.ts -= 5 * 3600e3; window.onbeforeunload = null; localStorage.setItem('sfira.v3', JSON.stringify(s)); });
  await phone.reopen();
  await openDaily(phone);
  await expect(phone.page.locator('#dt')).toBeVisible();
  await expect(phone.page.locator('#dc')).toHaveValue('12-345');
  await expect(phone.page.locator('#dm .on')).toHaveText('3');
});

test('the drugs are pointed at and never asked about again', async ({ phone }) => {
  await phone.start();
  await openDaily(phone);
  await expect(phone.page.locator('main')).toContainText('הסמים שלך עוד לא נספרו היום.');
  await phone.page.click('#tc');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await openDaily(phone);
  await expect(phone.page.locator('.okmsg')).toContainText('הסמים שלך נספרו היום');
});

test('a daily check works while counting is closed', async ({ phone, receiver }) => {
  receiver.company = { opened: 0, closed: 0, auto: [], handover: false };
  await phone.start();
  await fullCheck(phone);
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('choosing a team that was already checked today says so', async ({ phone, receiver }) => {
  receiver.log.push({ id: 'x', part: 'daily', kit: 'בדיקה יומית', no: 4, by: 'אחר/ת', ts: new Date().toISOString(), rows: [], daily: { team: 4, type: 'BLS', car: '1', of: 4, missing: [], faults: [], also: [], counted: [{ item: 'דבר ז', n: 2 }], note: '' } });
  await phone.start();
  await openDaily(phone);
  await phone.page.click('#dm [data-n="4"]');
  await expect(phone.page.locator('#dd')).toContainText('צוות 4 כבר נבדק היום');
  await expect(phone.page.locator('#dd')).toContainText('אחר/ת');
  await phone.page.click('#dm [data-n="1"]');
  await expect(phone.page.locator('#dd')).toBeHidden();
});

test('the lead sees who checked and what is missing, and turns an extra on', async ({ phone, receiver }) => {
  const check = (team, daily) => ({ id: 'c' + team, part: 'daily', kit: 'בדיקה יומית', no: team, by: 'בודק/ת', ts: new Date().toISOString(), rows: [], daily: { team, type: 'BLS', car: '1', of: 3, missing: [], faults: [], also: [], note: '', ...daily } });
  receiver.log.push(check(1), check(3, { missing: [{ item: 'דבר א', n: 1, std: 3, why: 'בתיקון' }], faults: [{ item: 'דבר ה', text: 'לא מלא' }], note: '<b>שלום</b>' }));
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(phone.page.locator('#dy')).toContainText('2 מתוך 4 צוותים בדקו');
  await expect(phone.page.locator('.crews .n')).toContainText('2 לטיפול');
  await expect(phone.page.locator('#dy').getByText('חסרים 2')).toBeHidden();
  await phone.page.getByText('מה צריך להשלים (3)').click();
  await expect(phone.page.locator('#dy').getByText('חסרים 2')).toBeVisible();
  await expect(phone.page.locator('[data-fold="daily"]')).toContainText('צוות 3 · לא מלא');
  await expect(phone.page.locator('[data-fold="daily"]')).toContainText('<b>שלום</b>');
  await phone.page.click('#sets');
  await phone.page.click('#dx .switch');
  await expect(phone.page.locator('#dx .switch')).toHaveAttribute('aria-checked', 'true');
  expect(receiver.company.daily).toEqual({ cold: true });
});

test('a receiver without a daily list shows no daily check', async ({ phone, receiver }) => {
  delete receiver.config.daily;
  await phone.start();
  await phone.tab('home');
  await expect(phone.page.locator('[data-h="daily"]')).toHaveCount(0);
});

test('a check left open on the screen overnight cannot be continued', async ({ phone }) => {
  await phone.start();
  await openDaily(phone);
  await begin(phone);
  await mark(phone, 'דבר א', true);
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 14 * 3600e3; });
  await answer(phone, 'דבר א', true);
  await expect(phone.page.locator('#dt')).toBeVisible();
  expect((await phone.stored()).check).toBeNull();
});

test('marking the rest as there keeps an item that was marked as missing, and leaves what has to be looked at', async ({ phone }) => {
  await phone.start();
  await openDaily(phone);
  await begin(phone, { type: 'ALS' });
  await mark(phone, 'דבר ב', false);
  await phone.page.click('#da');
  await expect(line(phone, 'דבר ב').locator('.n')).toHaveText('חסר');
  await expect(line(phone, 'דבר ג').locator('.y')).toHaveText('יש');
  await expect(line(phone, 'דבר א').locator('.y')).toHaveCount(0); // it has a question, so a person has to look at it
});

test('a late answer from the sheet does not show an earlier choice', async ({ phone }) => {
  await phone.start();
  let release;
  const held = new Promise(r => { release = r; });
  await phone.page.route('**/*', async route => {
    if (route.request().postData()?.includes('"daily"')) await held;
    await route.continue();
  });
  await openDaily(phone);
  await phone.page.click('#dm [data-n="2"]');
  await phone.tab('setup');
  await openDaily(phone);
  await phone.page.click('#dm [data-n="3"]');
  const answered = phone.page.waitForResponse(r => !!r.request().postData()?.includes('"daily"'));
  release();
  await answered;
  await phone.page.waitForTimeout(300);
  await expect(phone.page.locator('#dm .on')).toHaveText('3');
});

test('a fault of an optional item is reported and does not lower the number found', async ({ phone, receiver }) => {
  receiver.config.daily.parts[1].items[2].optional = true;
  await phone.start();
  await openDaily(phone);
  await begin(phone);
  await allThere(phone, 'דבר א');
  await phone.page.click('#da');
  await mark(phone, 'דבר ה', true);
  await answer(phone, 'דבר ה', false);
  await amount(phone, '2'); await mark(phone, 'דבר ו', false);
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('3 פריטים נמצאו');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily).toMatchObject({ of: 3, also: ['דבר ה'], faults: [{ item: 'דבר ה', text: 'לא מלא' }] });
});

test('an admin with no place in settings can send a check, with an empty place', async ({ phone, receiver }) => {
  await phone.open();
  await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#nm', 'בודק');
  await phone.page.fill('#ac', ADMIN_CODE);
  await phone.page.click('#al');
  await expect(phone.page.locator('#mf')).toBeVisible();
  await fullCheck(phone);
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0]).toMatchObject({ part: 'daily', role: 'admin', loc: '', by: 'בודק' });
});

test('how many there are is written, more than the least is fine, and fewer is a shortage', async ({ phone, receiver }) => {
  await phone.start();
  await openDaily(phone); await begin(phone);
  await allThere(phone, 'דבר א');
  let row = line(phone, 'דבר ז');
  await expect(row).toContainText('צריך לפחות 2');
  await phone.page.click('#da'); await mark(phone, 'דבר ה', true); await answer(phone, 'דבר ה', true); await mark(phone, 'דבר ו', false);
  await expect(row.locator('.left')).toHaveValue('');
  for (const bad of ['', '-1', '1.5', '21']) {
    await amount(phone, bad);
    await phone.page.click('#go');
    await expect(phone.error()).toContainText('לכתוב כמה יש, מספר שלם מ-0 עד 20: דבר ז');
  }
  await amount(phone, '1');
  await row.locator('.why').selectOption('בתיקון');
  await phone.reopen(); await openDaily(phone);
  row = line(phone, 'דבר ז'); // the app is a new page now
  await expect(row.locator('.left')).toHaveValue('1');
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('יש 1 מתוך 2 · בתיקון');
  await phone.page.click('#up');
  await row.locator('.pl').click(); await row.locator('.pl').click();
  await expect(row.locator('.left')).toHaveValue('3');
  await expect(row.locator('.why')).toBeHidden();
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('יש 3');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily).toMatchObject({ of: 4, missing: [], counted: [{ item: 'דבר ז', n: 3 }] });
});

for (const old of [{ ok: true, std: 2 }, { ok: true, std: 2, n: '1' }, { ok: false, std: 2, n: '2' }]) test(`a mark from before the number was asked for does not stand for a number: ${JSON.stringify(old)}`, async ({ phone }) => {
  await phone.start();
  await openDaily(phone); await begin(phone);
  await allThere(phone, 'דבר א');
  await phone.page.click('#da'); await mark(phone, 'דבר ה', true); await answer(phone, 'דבר ה', true); await mark(phone, 'דבר ו', false);
  await phone.page.evaluate(m => { const s = JSON.parse(localStorage.getItem('sfira.v3')); s.check.marks['דבר ז'] = m; window.onbeforeunload = null; localStorage.setItem('sfira.v3', JSON.stringify(s)); }, old);
  await phone.reopen(); await openDaily(phone);
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('לכתוב כמה יש, מספר שלם מ-0 עד 20: דבר ז');
  await expect(line(phone, 'דבר ז').locator('.left')).toHaveValue('');
  await amount(phone, '2');
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('4 פריטים נמצאו ✓');
});

test('a high standard can be written', async ({ phone, receiver }) => {
  receiver.config.daily.parts[1].items[4].n = 25;
  await phone.start();
  await openDaily(phone); await begin(phone);
  await allThere(phone, 'דבר א');
  await phone.page.click('#da'); await mark(phone, 'דבר ה', true); await answer(phone, 'דבר ה', true); await mark(phone, 'דבר ו', false); await amount(phone, '26');
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('יש 26');
});

/** Puts a daily check in the stand-in sheet. @param {object} receiver @param {number} team @param {object} [daily] - What differs from a perfect check. @param {number} [days] - How many days ago. */
const checked = (receiver, team, daily, days = 0) => receiver.log.push({ id: `c${team}-${days}`, part: 'daily', kit: 'בדיקה יומית', no: team, by: 'בודק/ת', ts: new Date(Date.now() - days * 24 * 3600e3).toISOString(), rows: [],
  daily: { team, type: 'BLS', car: '1', of: 3, missing: [], faults: [], also: [], note: '', ...daily } });
/** @param {object} phone @param {number} team @returns {object} Locator of a team in the card of the daily checks. */
const crew = (phone, team) => phone.page.locator(`#dy [data-crew="${team}"]`);

test('the lead taps a team and sees only what its check found', async ({ phone, receiver }) => {
  checked(receiver, 1);
  checked(receiver, 2, { missing: [{ item: 'דבר ב', n: 0, std: 1 }] });
  checked(receiver, 3, { missing: [{ item: 'דבר א', n: 1, std: 3, why: 'בתיקון' }], faults: [{ item: 'דבר ה', text: 'לא מלא' }], note: '<b>שלום</b>' });
  await phone.start(LEAD);
  await phone.tab('company');
  const box = phone.page.locator('#dy .daybox');
  await expect(crew(phone, 3)).toContainText('2 לטיפול · הערה');
  await expect(box).toHaveCount(0);
  await crew(phone, 3).click();
  await expect(box).toContainText('צוות 3 · BLS · 1');
  await expect(box).toContainText('על ידי בודק/ת');
  await expect(box.locator('.rec')).toHaveText([/דבר א.*בתיקון.*חסרים 2/s, /דבר ה.*לא מלא.*לא תקין/s, /<b>שלום<\/b>.*הערה/s]);
  await crew(phone, 1).click();
  await expect(box).toHaveCount(1);
  await expect(box).toContainText('הכול נמצא.');
  await crew(phone, 4).click();
  await expect(box).toContainText('עוד אין בדיקה יומית היום.');
  await crew(phone, 4).click();
  await expect(box).toHaveCount(0);
});

test('the lead goes to the checks of yesterday and back', async ({ phone, receiver }) => {
  checked(receiver, 1);
  checked(receiver, 2, { missing: [{ item: 'דבר ב', n: 0, std: 1 }] }, 1);
  checked(receiver, 3, { missing: [{ item: 'דבר א', n: 0, std: 3 }] }, 2);
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(crew(phone, 2)).toContainText('לא בדק');
  await phone.page.click('#dy [data-back="1"]');
  await expect(phone.page.locator('#dy h2').first()).toHaveText(/^בדיקה יומית אתמול \(\d+\.\d+\)$/);
  await expect(crew(phone, 2)).toContainText('1 לטיפול');
  await expect(crew(phone, 1)).toContainText('לא בדק');
  await expect(crew(phone, 3)).toContainText('לא בדק');
  await crew(phone, 2).click();
  await expect(phone.page.locator('#dy .daybox')).toContainText('דבר ב');
  await expect(phone.page.getByText('מה היה צריך להשלים אתמול (1)')).toBeVisible();
  await expect(phone.page.locator('[data-fold="teams"]')).toHaveCount(0); // what to prepare now comes only from today
  await crew(phone, 1).click();
  await expect(phone.page.locator('#dy .daybox')).toContainText('לא נמצאה בדיקה יומית של אתמול.');
  await phone.page.click('#dy [data-back=""]');
  await expect(crew(phone, 1)).toContainText('תקין');
  await expect(crew(phone, 2)).toContainText('לא בדק');
  await expect(phone.page.locator('#dy .daybox')).toHaveCount(0);
});

test('a sheet that knows only today never shows its checks as yesterday\'s', async ({ phone, receiver }) => {
  receiver.beforeDays = true;
  checked(receiver, 1);
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(crew(phone, 1)).toContainText('תקין');
  await phone.page.click('#dy [data-back="1"]');
  await expect(phone.page.locator('#dy')).toContainText('הגיליון עוד לא מראה את הבדיקות של אתמול.');
  await expect(crew(phone, 1)).toHaveCount(0);
});

test('with no reception yesterday says so, and today stays as it came', async ({ phone, receiver }) => {
  checked(receiver, 1);
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(crew(phone, 1)).toContainText('תקין');
  await phone.page.context().setOffline(true);
  await phone.page.click('#dy [data-back="1"]');
  await expect(phone.page.locator('#dy')).toContainText('אין חיבור לגיליון');
  await phone.page.click('#dy [data-back=""]');
  await expect(crew(phone, 1)).toContainText('תקין');
});

for (const how of ['a tap', 'coming back']) test(`a screen left open past midnight asks again on ${how}, so that no check is shown under the wrong day`, async ({ phone, receiver }) => {
  checked(receiver, 1);
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(crew(phone, 1)).toContainText('תקין');
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 24 * 3600e3; });
  receiver.log[0].ts = new Date(Date.parse(receiver.log[0].ts) - 24 * 3600e3).toISOString(); // for the sheet, a day passed too
  if (how === 'a tap') await crew(phone, 1).click();
  else await phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(crew(phone, 1)).toContainText('לא בדק');
  await phone.page.click('#dy [data-back="1"]');
  await expect(crew(phone, 1)).toContainText('תקין');
});

test('only the last answer about yesterday is shown', async ({ phone, receiver }) => {
  checked(receiver, 1, {}, 1);
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(crew(phone, 1)).toContainText('לא בדק');
  const held = []; let asks = 0;
  await phone.page.route('**/*', async route => (/"before":true/.test(route.request().postData() || '') && ++asks === 1 ? held.push(route) : route.continue()));
  for (const day of ['1', '', '1']) await phone.page.click(`#dy [data-back="${day}"]`);
  await expect(crew(phone, 1)).toContainText('תקין');
  await held[0].abort();
  await expect(phone.page.locator('#dy')).not.toContainText('אין חיבור');
  await expect(crew(phone, 1)).toContainText('תקין');
});
