const { test, expect } = require('./support/app');

const OFFICER = 'TESTOFFICER';
const off = phone => phone.page.locator('#officers');
/** Signs in as the first officer from the first screen. */
async function enter(phone, receiver) { receiver.officers = [{ id: 'o1', name: 'קצין בודק', code: OFFICER, owner: true }]; await phone.open(); await phone.enterCode(OFFICER); await expect(off(phone).locator('[data-key="line"]')).toBeVisible(); }
/** Adds a company by teams to the stand-in, with what it signed for. */
function second(receiver, signed = { medic: 2 }, o = {}) {
  receiver.companies = [{ key: 'c1', id: 'x', name: 'פלוגה שנייה', area: 'גזרה ב', way: 'teams', teams: 3, ready: true, code: 'TESTSECOND', lead: 'TESTLEAD2', commander: '', url: 'https://example.com/second', ...o }];
  receiver.signedLog = Object.entries(signed).map(([kit, now]) => ({ id: 'first', at: new Date().toISOString(), key: 'c1', kitKey: kit, field: 'signed', company: 'פלוגה שנייה', what: 'חתימה', kit, was: '', now, who: 'ראשון', by: 'קצין בודק' }));
}
const signs = receiver => receiver.officerAsks.filter(x => x.action === 'officerSign');

test('the app says nothing to soldiers about officers', async ({ phone }) => {
  await phone.open(); await phone.join();
  expect(await phone.page.locator('body').innerText()).not.toContain('קציני ציוד');
  await expect(off(phone)).toHaveCount(0);
});

test('a phone where only an officer signed in keeps nothing of a soldier', async ({ phone, receiver }) => {
  await enter(phone, receiver);
  expect(await phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.v3') || '{}').cfg ?? null)).toBeNull();
});

test('the screens open again by themselves until the officer signs out', async ({ phone, receiver }) => {
  await enter(phone, receiver);
  await phone.close(); await phone.open();
  await expect(off(phone).locator('[data-key="line"]')).toBeVisible();
  await off(phone).locator('#of-q').click();
  await expect(off(phone)).toBeHidden();
  await phone.close(); await phone.open();
  await expect(phone.page.locator('#cd')).toBeVisible();
  await expect(off(phone)).toHaveCount(0);
});

test('a phone with a count under way keeps it under the officers\' screens', async ({ phone, receiver }) => {
  receiver.officers = [{ id: 'o1', name: 'קצין בודק', code: OFFICER, owner: true }];
  await phone.start();
  await phone.page.locator('.kit input[type="number"]').first().fill('1');
  const before = JSON.stringify(await phone.stored());
  await phone.page.evaluate(code => { localStorage.setItem('sfira.officer', code); }, OFFICER);
  await phone.close(); await phone.open();
  await expect(off(phone).locator('[data-key="line"]')).toBeVisible();
  await off(phone).locator('#of-x').click();
  await expect(off(phone)).toBeHidden();
  const after = await phone.stored();
  expect(after.draft ?? after.drafts).toEqual(JSON.parse(before).draft ?? JSON.parse(before).drafts);
  expect(after.code).toBe(JSON.parse(before).code);
  await phone.tab('setup');
  await phone.page.locator('#ofb').click();
  await expect(off(phone)).toBeVisible();
});

test('the personal code also works where the admin signs in', async ({ phone, receiver }) => {
  receiver.officers = [{ id: 'o1', name: 'קצין בודק', code: OFFICER, owner: true }];
  await phone.open(); await phone.join();
  await phone.page.click('#adm');
  await phone.page.fill('#nm', 'בודק'); await phone.page.fill('#ac', OFFICER); await phone.page.click('#al');
  await expect(off(phone).locator('[data-key="line"]')).toBeVisible();
});

test('calling up a company by platoons, signing and passing on its codes', async ({ phone, receiver }) => {
  await enter(phone, receiver);
  const p = off(phone);
  await p.locator('#of-add').click();
  await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toContainText('חסר שם לפלוגה');
  await p.locator('#of-n').fill('פלוגה שנייה'); await p.locator('#of-a').fill('גזרה ב');
  await p.locator('[data-way="units"]').click(); await p.locator('[data-n="1"]').click(); await p.locator('[data-n="3"]').click();
  await p.locator('#of-l3').fill('גזרה ג'); await p.locator('#of-k').click();
  await expect(p.locator('[data-f="signed-medic"]')).toBeVisible();
  expect(receiver.officerAsks.find(x => x.action === 'officerOpen')).toMatchObject({ way: 'units', units: [{ n: 1, loc: '' }, { n: 3, loc: 'גזרה ג' }] });
  await p.locator('[data-f="stock-medic"]').fill('5'); await p.locator('[data-f="signed-medic"]').fill('7');
  await expect(p.locator('[data-kit="medic"]')).toContainText('חתמו על יותר');
  await p.locator('[data-f="signed-medic"]').fill('4');
  await expect(p.locator('[data-kit="medic"]')).toContainText('נשארו בימ״ח: 1');
  await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toContainText('חסר מי חתם/ה');
  await p.locator('#of-sw').fill('חותם'); await p.locator('#of-k').click();
  await expect(p.locator('.ocode')).toHaveText(['TESTSECOND', 'TESTLEAD2', 'TESTUNITS2']);
  await p.locator('#of-back').click();
  await expect(p.locator('[data-key="c1"]')).toContainText('4 מתוך 5 ערכות');
  await expect(p.locator('[data-key="c1"]')).toContainText('2 מתוך 6');
});

test('people who come later sign for more, as often as needed', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  const p = off(phone);
  for (const [add, total] of [['3', 5], ['1', 6]]) {
    if (add === '3') await p.locator('[data-key="c1"]').click();
    await p.locator('#of-m').click();
    await p.locator('[data-f="medic"]').fill('0'); await p.locator('#of-sw').fill('מאוחר'); await p.locator('#of-k').click();
    await expect(p.locator('.errbox')).toContainText('מ-1 עד 200');
    await p.locator('[data-f="medic"]').fill(add);
    await expect(p.locator('[data-kit="medic"]')).toContainText(`יהיו חתומים: ${total}`);
    await p.locator('#of-k').click();
    await expect(p.locator('#of-m')).toBeVisible();
    await expect(p.locator('.rec').first()).toContainText(`← ${total}`);
  }
  expect(signs(receiver).map(x => x.list)).toEqual([[{ kit: 'medic', what: 'signed', add: 3 }], [{ kit: 'medic', what: 'signed', add: 1 }]]);
});

test('an added signature whose reply was lost is never added twice, also after the app was closed', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  const p = off(phone);
  await p.locator('[data-key="c1"]').click(); await p.locator('#of-m').click();
  await p.locator('[data-f="medic"]').fill('3'); await p.locator('#of-sw').fill('מאוחר');
  receiver.mode = 'loseReply';
  await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toBeVisible();
  await p.locator('#of-k').click(); // the same again, still with no reply
  await expect.poll(() => signs(receiver).length).toBeGreaterThan(1);
  expect(new Set(signs(receiver).map(x => x.id)).size).toBe(1);
  receiver.mode = 'ok';
  await phone.close(); await phone.open();
  await off(phone).locator('[data-key="c1"]').click();
  await expect(off(phone).locator('.rec').first()).toContainText('2 ← 5');
  await off(phone).locator('#of-m').click();
  await expect(off(phone).locator('[data-f="medic"]')).toHaveValue('');
});

test('a save that only the receiver knows of is shown as saved', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver); receiver.buildStops = true;
  const p = off(phone);
  await p.locator('[data-key="c1"]').click(); await p.locator('#of-m').click();
  await p.locator('[data-f="medic"]').fill('3'); await p.locator('#of-sw').fill('מאוחר'); await p.locator('#of-k').click();
  await expect(p.locator('.rec').first()).toContainText('2 ← 5');
});

test('numbers that were typed and not saved are still there after the app was closed', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  await off(phone).locator('[data-key="c1"]').click(); await off(phone).locator('#of-m').click();
  await off(phone).locator('[data-f="vest"]').fill('2');
  await phone.close(); await phone.open();
  await off(phone).locator('[data-key="c1"]').click(); await off(phone).locator('#of-m').click();
  await expect(off(phone).locator('[data-f="vest"]')).toHaveValue('2');
});

test('a correction writes the whole number, and a number that was saved is not wiped', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  const p = off(phone);
  await p.locator('[data-key="c1"]').click(); await p.locator('#of-s').click();
  await p.locator('[data-f="signed-medic"]').fill(''); await p.locator('#of-sw').fill('מחזיר'); await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toContainText('לכתוב 0');
  await p.locator('[data-f="signed-medic"]').fill('1'); await p.locator('#of-k').click();
  await expect(p.locator('.rec').first()).toContainText('החזרה');
  expect(signs(receiver)[0].list).toEqual([{ kit: 'medic', what: 'signed', was: 2, now: 1 }]);
});

test('a building of a Sheet that stopped can go on, and lists that differ can be put right', async ({ phone, receiver }) => {
  second(receiver, { medic: 2 }, { ready: undefined, code: undefined }); await enter(phone, receiver);
  const p = off(phone);
  await expect(p.locator('[data-key="c1"] .pill')).toHaveText('צריך להמשיך');
  await p.locator('[data-key="c1"]').click(); receiver.staleLists = { medic: 1 }; await p.locator('#of-go').click();
  await expect(p.locator('.ocode').first()).toHaveText('TESTSECOND');
  await expect(p.locator('[data-differs]')).toContainText('דמה 4 1 במקום 2');
  receiver.staleLists = null; await p.locator('#of-go').click();
  await expect(p.locator('[data-state]')).toContainText('2 מתוך 6');
  await expect(p.locator('[data-differs]')).toBeEmpty();
});

test('more teams, a new name and the end of a company', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  const p = off(phone);
  await p.locator('[data-key="c1"]').click();
  await p.locator('#of-tt').fill('2'); await p.locator('#of-ts').click();
  await expect(p.locator('.errbox')).toContainText('מ-4');
  await p.locator('#of-tt').fill('5'); await p.locator('#of-ts').click();
  await expect(p.locator('#of-h')).toContainText('5 צוותים');
  await p.locator('#of-e').click(); expect(receiver.companies[0].ended).toBeUndefined();
  await p.locator('[data-y]').click();
  await expect(p.locator('#of-e')).toHaveText('החזרה לפעילות');
});

test('all the equipment by company, with the sum and the log', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  await off(phone).locator('#of-all').click();
  await expect(off(phone).locator('tbody tr', { hasText: 'דמה 4' }).locator('td')).toHaveText(['–/–', '2/–', '2/–']);
  await expect(off(phone).locator('.rec')).toContainText('חתם/ה: ראשון');
});

test('the first officer adds and removes people, and nobody else can', async ({ phone, receiver }) => {
  await enter(phone, receiver);
  const p = off(phone);
  await p.locator('#of-team').click(); await p.locator('#of-tn').fill('קצין שני'); await p.locator('#of-k').click();
  await expect(p.locator('.ocode')).toHaveText('TESTNEW');
  await p.locator('[data-remove]').click(); await p.locator('[data-y]').click();
  await expect(p.locator('[data-remove]')).toHaveCount(0);
  receiver.officers[0].owner = false;
  await p.locator('#of-back').click(); await p.locator('#of-re').click();
  await expect(p.locator('#of-team')).toHaveCount(0);
});

test('a code that was taken away signs out at once', async ({ phone, receiver }) => {
  await enter(phone, receiver); receiver.officers = [];
  await off(phone).locator('#of-re').click();
  await expect(off(phone)).toContainText('הקוד האישי בוטל');
  expect(await phone.page.evaluate(() => localStorage.getItem('sfira.officer'))).toBeNull();
});

test('with no reception it says so and can try again', async ({ phone, receiver }) => {
  await enter(phone, receiver); await phone.close(); receiver.mode = 'down'; await phone.open();
  await expect(off(phone)).toContainText('אין חיבור לגיליון');
  receiver.mode = 'ok'; await off(phone).locator('#of-g').click();
  await expect(off(phone).locator('[data-key="line"]')).toBeVisible();
});

test('something that was corrected after a lost reply does not add the same people twice', async ({ phone, receiver }) => {
  second(receiver); await enter(phone, receiver);
  const p = off(phone);
  await p.locator('[data-key="c1"]').click(); await p.locator('#of-m').click();
  await p.locator('[data-f="medic"]').fill('3'); await p.locator('#of-sw').fill('מאוחר');
  receiver.mode = 'loseReply'; await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toContainText('לא ידוע אם זה נשמר');
  await expect(p.locator('#of-k')).toBeEnabled();
  await p.locator('#of-sw').fill('מאוחר ב'); receiver.mode = 'ok'; await p.locator('#of-k').click();
  await expect(p.locator('.note')).toContainText('השמירה הקודמת כן נרשמה');
  await expect(p.locator('.rec').first()).toContainText('2 ← 5');
  expect(receiver.signedLog.length).toBe(2);
});

test('numbers that another officer wrote meanwhile are never put back', async ({ phone, receiver }) => {
  second(receiver, { medic: 2, vest: 1 }); await enter(phone, receiver);
  const p = off(phone), other = (kitKey, now) => receiver.signedLog.push({ ...receiver.signedLog[0], id: 'other' + kitKey, kitKey, now });
  await p.locator('[data-key="c1"]').click(); await p.locator('#of-s').click();
  await p.locator('[data-f="signed-vest"]').fill('2'); await p.locator('#of-sw').fill('ראשון');
  other('medic', 6); other('vest', 4);
  await p.locator('#of-k').click();
  await expect(p.locator('[data-f="signed-medic"]')).toHaveValue('6');
  await expect(p.locator('[data-f="signed-vest"]')).toHaveValue('4');
  await expect(p.locator('[data-kit="vest"]')).toContainText('בינתיים נרשם 4. הקלדת 2');
  await p.locator('#of-k').click();
  await expect(p.locator('.errbox')).toContainText('לא השתנה');
  await p.locator('[data-f="signed-vest"]').fill('5'); await p.locator('#of-k').click();
  await expect(p.locator('#of-m')).toBeVisible();
  expect(signs(receiver).at(-1).list).toEqual([{ kit: 'vest', what: 'signed', was: 4, now: 5 }]);
});

test('a phone with waiting reports does not take the code of another company', async ({ phone, receiver }) => {
  await phone.start();
  receiver.code = 'TESTOTHER'; receiver.config.book = 'c1';
  await phone.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await phone.tab('outbox');
  await phone.page.getByRole('button', { name: /קוד/ }).first().click();
  await phone.enterCode('TESTOTHER');
  await expect(phone.page.locator('#jr')).toContainText('שייך לפלוגה אחרת');
  expect((await phone.stored()).code).toBe('TESTCODE');
});

test('on weak reception there is a way back to the app', async ({ phone, receiver }) => {
  await enter(phone, receiver); await phone.close(); receiver.stalled = true; await phone.open();
  await off(phone).locator('#of-x').click();
  await expect(phone.page.locator('#cd')).toBeEditable();
});
