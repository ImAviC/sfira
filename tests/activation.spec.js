const { test, expect, month } = require('./support/app');
const { LEAD_CODE } = require('./support/kits');

const NOTE = 'התחילה הפעלה חדשה. צריך לבחור שוב את הערכה שעליך.';
/** Tells the app it is back on the screen. @param {object} phone */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** Starts an activation, as the lead on another phone would. @param {object} receiver @param {Function} [change] - Changes the lists. */
function activate(receiver, change = () => {}) {
  const c = structuredClone(receiver.config); change(c); receiver.config = c;
  receiver.company = { ...receiver.company, activation: { id: 'x' + Date.now(), at: Date.now() } };
}
/** Opens the first step on the lead's phone. @param {object} phone */
async function begin(phone) {
  await phone.start({ role: 'q', kits: {} });
  await phone.tab('settings');
  await phone.page.click('#ns');
  await expect(phone.page.locator('#sb')).toContainText('המספרים הם מההפעלה הקודמת');
}
/** Goes from the first step to the last with nothing changed. @param {object} phone */
async function toCheck(phone) { await phone.page.click('#nx'); await phone.page.click('#nx'); await expect(phone.page.locator('.okmsg')).toBeVisible(); }

test('the lead sets kits and places, and then opens the count', async ({ phone, receiver }) => {
  const c = structuredClone(receiver.config); c.others = { truck: { label: 'ערכת דמה לרכב', n: 0 } }; receiver.config = c;
  await begin(phone);
  const line = i => phone.page.locator('#sb .line').nth(i);
  await expect(line(5)).toContainText('בלי סמים, לא בספירת הסמים');
  await line(5).locator('.pl').click();
  await line(4).locator('.mn').click();
  await expect(line(4)).toContainText('אין בהפעלה הזאת');
  await line(3).locator('input').fill('9');
  await phone.page.click('#nx');
  await phone.page.click('.lx >> nth=0');
  await phone.page.fill('#nl', 'אתר ג'); // not added by its button, and still kept
  await phone.page.click('#nx');
  await expect(phone.page.locator('#sb')).toContainText('אתר ב, אתר ג, מחסן פלוגתי');
  await expect(phone.page.locator('#sb')).not.toContainText('דמה 5');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('קוד אחראי');
  await phone.page.fill('#ac', LEAD_CODE);
  await phone.page.click('#nx');
  await expect(phone.page.getByRole('heading', { name: 'ההפעלה מוכנה ✓' })).toBeVisible();
  const sent = receiver.lead.at(-1);
  expect(sent.counts).toEqual({ vest: 3, aran: 3, tisp: 3, medic: 9, box: 0, truck: 1 });
  expect(sent.locs).toEqual(['אתר ב', 'אתר ג', 'מחסן פלוגתי']);
  expect((await phone.stored()).cfg.kits.medic.n).toBe(9);
  await phone.page.click('#op');
  await expect.poll(() => receiver.company.opened).toBeGreaterThanOrEqual(receiver.company.closed);
});

test('nothing starts with a wrong code, an empty number or no place', async ({ phone, receiver }) => {
  await begin(phone);
  await phone.page.fill('#sb input >> nth=0', '');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('רק מספר שלם');
  await phone.page.fill('#sb input >> nth=0', '2');
  await phone.page.click('#nx');
  await phone.page.click('.lx >> nth=0');
  await phone.page.click('.lx >> nth=0');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('לפחות מקום אחד');
  await phone.page.fill('#nl', 'אתר ג');
  await phone.page.click('#nx');
  await phone.page.fill('#ac', 'WRONG');
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('שגוי');
  expect(receiver.company.activation.id).toBe('');
});

test('a retry after a lost reply starts one activation', async ({ phone, receiver }) => {
  await begin(phone);
  await toCheck(phone);
  await phone.page.fill('#ac', LEAD_CODE);
  const ids = [];
  phone.page.on('request', q => { if (q.postData()?.includes('leadActivate')) ids.push(q.postDataJSON().id); });
  receiver.mode = 'down';
  await phone.page.click('#nx');
  await expect(phone.error()).toContainText('אין חיבור לגיליון');
  receiver.mode = 'ok';
  await phone.page.click('#nx');
  await expect(phone.page.locator('h2.ok')).toBeVisible();
  expect(new Set(ids).size).toBe(1);
});

test('leaving the setup changes nothing, and another tab does not lose it', async ({ phone, receiver }) => {
  await begin(phone);
  await phone.page.fill('#sb input >> nth=0', '7');
  await phone.tab('outbox');
  await phone.tab('company');
  await expect(phone.page.locator('#sb input >> nth=0')).toHaveValue('7');
  await phone.page.click('#up');
  await phone.tab('settings');
  await expect(phone.page.locator('#ns')).toBeVisible();
  expect(receiver.lead.some(b => b.action === 'leadActivate')).toBe(false);
});

test('a script from before version 14 offers no new activation', async ({ phone, receiver }) => {
  delete receiver.company.activation;
  await phone.start({ role: 'q', kits: {} });
  await phone.tab('settings');
  await expect(phone.page.locator('#ha')).toBeVisible();
  await expect(phone.page.locator('#ns')).toHaveCount(0);
});

test('after a new activation a medic chooses kit and place again, from the new lists', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('הגיע לגיליון');
  activate(receiver, c => { c.kits.medic.n = 8; c.locs = ['אתר ג', 'מחסן פלוגתי']; });
  await phone.reopen();
  await expect(phone.page.locator('main')).toContainText(NOTE);
  await expect(phone.page.locator('#nm')).toHaveValue('בודק');
  await expect(phone.page.locator('#mm')).toHaveValue('');
  await phone.setup({ role: null, site: 'אתר ג', kits: { mm: '8' } });
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '8');
  await expect(phone.row('פריט א').locator('.exp')).toHaveValue('');
  await phone.reopen();
  await expect(phone.page.locator('.kit')).toHaveCount(1);
});

test('a senior medic is not taken for being off duty after a new activation', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  activate(receiver);
  await phone.reopen();
  await expect(phone.page.locator('main')).toContainText(NOTE);
  await expect(phone.page.locator('#off')).not.toBeChecked();
});

test('a new activation keeps an open count and unsent reports', async ({ phone, receiver }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await phone.page.fill('.cnt', '4');
  activate(receiver);
  receiver.mode = 'down';
  await phone.airplane(false);
  await phone.reopen();
  expect(await phone.pending()).toHaveLength(1);
  receiver.mode = 'ok';
  await comeBack(phone);
  await expect.poll(() => receiver.log.length).toBe(1);
  await expect(phone.page.locator('.cnt')).toHaveValue('4');
  await phone.page.fill('.exp', month(24));
  await phone.page.fill('.whyt', 'סיבה');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(2);
  await comeBack(phone);
  await expect.poll(async () => (await phone.stored()).again).toBe(true);
  await phone.reopen();
  await expect(phone.page.locator('main')).toContainText(NOTE);
});

test('a phone set up during an activation is not asked to choose again', async ({ phone, receiver }) => {
  activate(receiver);
  await phone.start();
  await phone.reopen();
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  expect((await phone.stored()).again).toBe(false);
});
