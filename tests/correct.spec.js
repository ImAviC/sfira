const { test, expect, month } = require('./support/app');
const { personal } = require('./support/kits');

const kit = (phone, key) => phone.page.locator(`#wr [data-kit="${key}"] button`);
const summary = phone => phone.page.locator('#se');
const line = (phone, text) => phone.page.locator('#wp .row').filter({ hasText: text });
/** Opens the weekly check of team 1. */
async function openTeam(phone, name = 'נועה') {
  await phone.start({ name }); await phone.tab('daily'); await phone.page.click('#hf [data-v="1"]');
  await phone.page.click('#dt [data-t="ALS"]'); await phone.page.click('#dm [data-n="1"]'); await phone.page.fill('#dc', '12'); await phone.page.click('#go');
}
/** Checks the made-up device: one question is answered no, and one part is missing. */
async function checkDevice(phone) {
  await kit(phone, 'device').click();
  await line(phone, 'מהבהב?').locator('[data-v=""]').click(); await line(phone, 'מצפצף?').locator('[data-v="1"]').click(); await phone.page.click('#go');
  for (const [name, n] of [['תקן 1', '0'], ['תקן 2', '5']]) await line(phone, name).first().locator('.left').fill(n);
  await line(phone, 'חלף רב פעמי').locator('.left').fill('1'); await phone.page.click('#go');
  await phone.page.fill('#dn', 'הוזמן'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
}

test('a sent check opens with its summary, and is corrected in a report of its own', async ({ phone, receiver }) => {
  await openTeam(phone); await checkDevice(phone); await phone.page.click('#back');
  await kit(phone, 'device').click();
  await expect(summary(phone)).toContainText('מכשיר דמה, צוות 1');
  await expect(summary(phone)).toContainText('נבדק היום');
  await expect(summary(phone)).toContainText('חסר (1)'); await expect(summary(phone)).toContainText('לא מהבהב'); await expect(summary(phone)).toContainText('הוזמן');
  await phone.page.click('#fx');
  await expect(phone.page.locator('.note')).toContainText('מתקנים את הבדיקה של נועה');
  await expect(line(phone, 'מצפצף?').locator('[data-v="1"]')).toHaveClass(/y/);
  await line(phone, 'מהבהב?').locator('[data-v="1"]').click();
  await phone.page.click('#go');
  await expect(phone.page.locator('#wp .left').nth(1)).toHaveValue('5');
  await expect(phone.page.locator('#wp .row').first()).toContainText('היה כתוב 0');
  await phone.page.locator('#wp .left').first().fill('1');
  await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('מה השתנה (2)');
  await expect(phone.page.locator('#ds')).toContainText('היה: לא. עכשיו: כן');
  await expect(phone.page.locator('#ds')).toContainText('היה: 0. עכשיו: 1');
  await expect(phone.page.locator('#dn')).toHaveValue('הוזמן');
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(2);
  const [first, second] = receiver.log;
  expect(first.weekly).toMatchObject({ missing: [{ item: 'חלף א', n: 0 }], faults: [{ text: 'לא מהבהב' }] });
  expect(first.weekly.fixes).toBeUndefined();
  expect(second.weekly).toMatchObject({ team: 1, type: 'ALS', car: '12', missing: [], faults: [], fixes: { id: first.id, by: 'נועה', at: first.ts } });
  await phone.page.click('#back');
  await kit(phone, 'device').click();
  await expect(summary(phone)).not.toContainText('חסר');
});

test('another person corrects a check on another phone, with the team and vehicle it was made with', async ({ phone, receiver }) => {
  const marks = { 'פועל?': { 'מהבהב?': { ok: true }, 'מצפצף?': { ok: true } }, 'חלפים': { 'חלף א': { n: '1' }, 'חלף חד פעמי': { n: '1' }, 'חלף רב פעמי': { n: '1' } } };
  const at = new Date(Date.now() + 90e3).toISOString(); // the other phone's clock is ahead
  receiver.log.push({ id: 'x', part: 'weekly', kit: 'בדיקה שבועית', no: 1, by: '<b>נועה</b>', ts: at, rows: [],
    weekly: { team: 1, type: 'ALS', car: '99', kit: 'device', copy: 1, of: 5, missing: [{ item: 'חלף חד פעמי', box: '', n: 1, std: 2, why: '', gear: false }], faults: [], expiring: [], exps: [], note: '', marks } });
  await openTeam(phone, 'דנה');
  await expect(kit(phone, 'device')).toHaveText('✓ נבדק');
  await kit(phone, 'device').click();
  await expect(summary(phone)).toContainText('<b>נועה</b>');
  await phone.page.click('#fx'); await phone.page.click('#ws');
  await phone.page.click('#go');
  await expect(phone.error()).toContainText('עוד לא השתנה כלום');
  await phone.page.click('#up');
  await phone.page.locator('#wp .left').nth(1).fill('2'); await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1]).toMatchObject({ by: 'דנה', no: 1, weekly: { car: '99', missing: [], fixes: { id: 'x' } } });
  expect(receiver.log[1].ts > at).toBe(true);
});

test('a correction waits on the phone with no reception, and goes on after the app is closed', async ({ phone, receiver }) => {
  await openTeam(phone); await checkDevice(phone); await expect.poll(() => receiver.log.length).toBe(1);
  await phone.readyForOffline(); await phone.airplane(true); await phone.page.click('#back');
  await kit(phone, 'device').click(); await phone.page.click('#fx'); await phone.page.click('#go'); await phone.page.locator('#wp .left').first().fill('1');
  await phone.reopen(); await phone.tab('daily');
  await expect(phone.page.locator('.note')).toContainText('מתקנים את הבדיקה של נועה');
  await expect(phone.page.locator('#wp .left').first()).toHaveValue('1');
  await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  expect((await phone.pending()).length).toBe(1);
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1].weekly.fixes.id).toBe(receiver.log[0].id);
});

test('leaving a correction that changed nothing keeps the kit as checked, and a new check starts empty', async ({ phone }) => {
  await openTeam(phone); await checkDevice(phone); await phone.page.click('#back');
  await kit(phone, 'device').click(); await phone.page.click('#fx'); await phone.page.click('#up');
  await expect(kit(phone, 'device')).toHaveText('✓ נבדק');
  await kit(phone, 'device').click(); await phone.page.click('#ag');
  await expect(phone.page.locator('.note')).toContainText('כבר נבדק השבוע');
  await expect(line(phone, 'מצפצף?').locator('[data-v="1"]')).not.toHaveClass(/y/);
});

test('a check from an older version is shown but not corrected', async ({ phone, receiver }) => {
  receiver.log.push({ id: 'x', part: 'weekly', kit: 'בדיקה שבועית', no: 1, by: 'רון', ts: new Date().toISOString(), rows: [], weekly: { team: 1, type: 'ALS', car: '1', kit: 'device', copy: 1, of: 5, missing: [], faults: [], expiring: [], note: '' } });
  await openTeam(phone); await expect(kit(phone, 'device')).toHaveText('✓ נבדק'); await kit(phone, 'device').click();
  await expect(phone.page.locator('main')).toContainText('אי אפשר לתקן אותה כאן');
  await expect(phone.page.locator('#fx')).toHaveCount(0);
  await expect(phone.page.locator('#ag')).toBeVisible();
});

test('the check of a personal kit is corrected too, with its expiry', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  await phone.start({ name: 'דנה' }); await phone.tab('daily'); await phone.page.click('#hf [data-v="1"]');
  const mine = phone.page.locator('#mv [data-k]');
  await mine.click(); await phone.page.fill('#wp .left', '2'); await phone.page.fill('#wp .bexp', month(12)); await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible(); await phone.page.click('#back');
  await mine.click(); await phone.page.click('#fx'); await phone.page.fill('#wp .bexp', month(9)); await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText(`עכשיו: 2 · תוקף ${month(9).split('-').reverse().join('/')}`);
  await phone.page.click('#go'); await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1].weekly).toMatchObject({ person: true, whose: 'דנה', copy: 2, exps: [{ exp: month(9) }], fixes: { id: receiver.log[0].id } });
});

/** The device as another phone sent it. @param {string} id @param {string} by @param {number} ago - Minutes. @param {string} n - Of the first part. */
const sent = (id, by, ago, n, more) => ({ id, part: 'weekly', kit: 'בדיקה שבועית', no: 1, by, ts: new Date(Date.now() - ago * 60e3).toISOString(), rows: [],
  weekly: { team: 1, type: 'ALS', car: '12', kit: 'device', copy: 1, of: 5, missing: n === '1' ? [] : [{ item: 'חלף א', box: '', n: +n, std: 1, why: '', gear: false }], faults: [], expiring: [], exps: [], note: '',
    marks: { 'פועל?': { 'מהבהב?': { ok: true }, 'מצפצף?': { ok: true } }, 'חלפים': { 'חלף א': { n }, 'חלף חד פעמי': { n: '2' }, 'חלף רב פעמי': { n: '1' } } }, ...more } });

test('a correction does not undo a newer one by someone else', async ({ phone, receiver }) => {
  receiver.log.push(sent('x', 'נועה', 30, '0'));
  await openTeam(phone, 'דנה'); await expect(kit(phone, 'device')).toHaveText('✓ נבדק'); await kit(phone, 'device').click();
  await phone.page.click('#fx');
  await line(phone, 'מהבהב?').locator('[data-v=""]').click();
  receiver.log.push(sent('y', 'רון', 1, '1'));
  await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.page.locator('#ds')).toContainText('בינתיים נשלחה בדיקה של רון');
  await expect(phone.page.locator('#ds')).toContainText('מה השתנה (1)');
  await phone.page.click('#go'); await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(3);
  expect(receiver.log[2].weekly).toMatchObject({ missing: [], faults: [{ text: 'לא מהבהב' }], fixes: { id: 'y' } });
});

test('a summary that stayed open until next week does not make the kit look checked in it', async ({ phone }) => {
  await openTeam(phone); await checkDevice(phone); await phone.airplane(true); await phone.page.click('#back');
  await kit(phone, 'device').click(); await expect(summary(phone)).toBeVisible();
  await phone.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 7 * 24 * 3600e3; });
  await phone.page.click('#fx');
  await expect(kit(phone, 'device')).toHaveText('לבדיקה');
});

test('a correction begun last week ends instead of being sent', async ({ phone, receiver }) => {
  await openTeam(phone); await checkDevice(phone); await expect.poll(() => receiver.log.length).toBe(1); await phone.page.click('#back');
  await kit(phone, 'device').click(); await phone.page.click('#fx'); await line(phone, 'מהבהב?').locator('[data-v="1"]').click(); await phone.page.click('#ws');
  await expect(phone.page.locator('#ds')).toBeVisible();
  await phone.page.evaluate(() => { const key = 'sfira.v3', s = JSON.parse(localStorage.getItem(key)), c = Object.values(s.weekly.open)[0]; c.fix.at = new Date(Date.now() - 7 * 24 * 3600e3).toISOString(); window.onbeforeunload = null; window.onpagehide = null; localStorage.setItem(key, JSON.stringify(s)); });
  await phone.reopen(); await phone.tab('daily');
  await expect(kit(phone, 'device')).toHaveText('✓ נבדק');
  expect(receiver.log).toHaveLength(1);
});

test('a personal kit checked in an ambulance is not corrected under another number', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  receiver.log.push({ ...sent('x', 'דנה', 5, '1'), weekly: { ...sent('x', 'דנה', 5, '1').weekly, kit: 'medic', copy: 1, marks: { 'כיסים': { 'מלאי ו': { n: '1' } } } } });
  await phone.start({ name: 'דנה' }); await phone.tab('daily'); await phone.page.click('#hf [data-v="1"]');
  await expect(phone.page.locator('#mv [data-k]')).toHaveText('✓ נבדק'); await phone.page.click('#mv [data-k]');
  await expect(summary(phone)).toBeVisible();
  await expect(phone.page.locator('#fx')).toHaveCount(0);
  await expect(phone.page.locator('#ag')).toBeVisible();
});

test('a personal kit corrected with no reception names the check it corrects', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  await phone.start({ name: 'דנה' }); await phone.tab('daily'); await phone.page.click('#hf [data-v="1"]'); await phone.airplane(true);
  const mine = phone.page.locator('#mv [data-k]');
  await mine.click(); await phone.page.fill('#wp .left', '1'); await phone.page.click('#wp .noexp'); await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible(); await phone.page.click('#back');
  await mine.click(); await phone.page.click('#fx'); await phone.page.fill('#wp .left', '2'); await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible(); await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(2);
  expect(receiver.log[1].weekly.fixes.id).toBe(receiver.log[0].id);
});
