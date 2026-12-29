const { test, expect, month } = require('./support/app');

const LEAD = { role: 'q', kits: {} };
/** Gives two of the invented items a generic name. @param {object} receiver Side effects: changes the lists that phones get. */
function addGenerics(receiver) { receiver.config = { ...structuredClone(receiver.config), generics: { 'פריט א': 'גנרי דמה', 'מלאי א': '<b>גנרי</b>' } }; }
/** A weekly check in which one item with a generic name is short. */
const shortCheck = () => ({ id: 'w1', part: 'weekly', kit: 'בדיקה שבועית', no: 1, by: 'בודק/ת', ts: new Date().toISOString(), rows: [],
  weekly: { team: 1, type: 'ALS', car: '1', kit: 'pouch', copy: 1, of: 1, missing: [{ item: 'מלאי א', n: 1, std: 2 }], faults: [], expiring: [], note: '' } });

test('a drug is counted with its generic name in brackets, and reported by its name in the lists', async ({ phone, receiver }) => {
  addGenerics(receiver);
  await phone.start();
  await expect(phone.row('פריט א').locator('.name').first()).toContainText('פריט א (גנרי דמה)');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows.map(x => x.drug)).toEqual(['פריט א']);
  expect(await phone.page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('sfira.v3')).last))).not.toContain('גנרי דמה');
});

test('expiry is still filled in from a count made before the generic names came', async ({ phone, receiver }) => {
  await phone.start();
  await phone.countAll(month(20));
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  addGenerics(receiver);
  await phone.page.reload();
  await phone.tab('count');
  await expect(phone.row('פריט א').locator('.name').first()).toContainText('(גנרי דמה)');
  await expect(phone.row('פריט א').locator('.exp').first()).toHaveValue(month(20));
});

test('a receiver that sends no generic names changes nothing', async ({ phone }) => {
  await phone.start();
  await expect(phone.row('פריט א').locator('.name').first()).not.toContainText('(');
});

test('the lead sees generic names in what is missing, as plain text', async ({ phone, receiver }) => {
  addGenerics(receiver);
  receiver.log.push(shortCheck());
  await phone.start(LEAD);
  await phone.tab('company');
  await expect(phone.page.locator('main')).toContainText('מלאי א (<b>גנרי</b>)');
});

test('a long generic name makes its row in the summary higher, and the page still fits', async ({ phone, receiver }) => {
  receiver.config = { ...structuredClone(receiver.config), generics: { 'פריט א': 'שם גנרי ארוך מאוד של תרופת דמה שלא נכנס בשורה אחת' } };
  await phone.start(LEAD);
  await phone.tab('company');
  await phone.page.click('#tl-s');
  await expect(phone.page.locator('.paper img')).toBeVisible();
  const cells = await phone.page.evaluate(() => {
    const seen = [], draw = CanvasRenderingContext2D.prototype.fillText, box = CanvasRenderingContext2D.prototype.strokeRect; let cell;
    CanvasRenderingContext2D.prototype.strokeRect = function (x, y, w, h) { cell = { y, h }; return box.call(this, x, y, w, h); };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { if (cell) seen.push({ text, y, cell }); return draw.call(this, text, x, y); };
    try { drawSheet(); } finally { CanvasRenderingContext2D.prototype.fillText = draw; CanvasRenderingContext2D.prototype.strokeRect = box; }
    return seen;
  });
  const named = cells.filter(c => c.text.includes('ארוך'));
  expect(named.at(-1).cell.h).toBeGreaterThan(50); // the row of names above the totals
  for (const c of named) { expect(c.y - 12).toBeGreaterThanOrEqual(c.cell.y); expect(c.y + 12).toBeLessThanOrEqual(c.cell.y + c.cell.h); }
});

test('the lead finds a standard by the generic name, and it is sent by the name in the lists', async ({ phone, receiver }) => {
  receiver.config = { ...structuredClone(receiver.config), generics: { 'מלאי א': 'גנרי דמה' } };
  await phone.start(LEAD);
  await phone.tab('company');
  await phone.page.getByRole('button', { name: 'שינוי כמויות תקן' }).click();
  await phone.page.click('#sc [data-v="weekly"]');
  await phone.page.fill('#sq', 'גנרי');
  await expect(phone.page.locator('#sl .row').first()).toContainText('מלאי א (גנרי דמה)');
  await expect(phone.page.locator('#sl .row').filter({ hasNotText: 'מלאי א' })).toHaveCount(0);
  await phone.page.locator('#sl .row .left').first().fill('6');
  await phone.page.click('#go');
  await phone.page.click('#go');
  await expect.poll(() => receiver.lead.find(x => x.action === 'leadStandards')?.changes[0].item).toBe('מלאי א');
});
