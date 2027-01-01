const fs = require('fs');
const { test, expect } = require('./support/app');
const { config } = require('./support/kits');

const DAY = 864e5;
const today = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
/** A report as the receiver holds it. `off` changes the count of the first drug from its standard. */
function report(kit, no, by, { ago = 0, off = 0, loc = 'אתר א' } = {}) {
  const K = config.kits[kit];
  const rows = K.groups.flatMap(g => g.rows.map(d => ({ sub: g.sub, drug: d.drug, tak: d.pk * (g.sealed ? g.units : 1), count: d.pk * (g.sealed ? g.units : 1), status: 'תקין' })));
  if (off) Object.assign(rows[0], { count: rows[0].count + off, status: off < 0 ? 'חסר' : 'עודף' });
  return { id: `${kit}${no}${ago}`, kit: K.name, no, by, loc, ts: new Date(Date.now() - ago).toISOString(), rows };
}
const holds = (kit, no, by, loc = 'אתר א') => ({ kit: config.kits[kit].name, no, part: 'drugs', by, loc, phone: 'p-' + by });
/** Opens the lead's screen and waits for the summary. */
async function openLead(phone) { await phone.start({ role: 'q', kits: {}, name: 'לירון' }); await phone.tab('company'); await expect(phone.page.locator('#tl-v')).toBeVisible(); }
const card = phone => phone.page.locator('#tl');
const all = Object.values(config.kits).reduce((n, K) => n + K.n, 0);

test('the lead sees how many kits were counted, in all and of each type', async ({ phone, receiver }) => {
  receiver.log.push(report('vest', 1, 'נועה'), report('medic', 2, 'איתי'), report('medic', 3, 'גל'));
  await openLead(phone);
  await expect(card(phone).locator('.tally')).toHaveText(`3 מתוך ${all} ערכות נספרו`);
  await expect(card(phone).locator('.part').filter({ hasText: 'דמה 4' })).toContainText('2 מתוך 6');
  await expect(card(phone).locator('.part').filter({ hasText: 'דמה 1' })).toContainText('1 מתוך 3');
});

test('who did not count is listed by place, and kits of nobody apart', async ({ phone, receiver }) => {
  receiver.holds.push(holds('vest', 1, 'נועה'), holds('aran', 1, 'נועה'), holds('medic', 2, 'איתי', 'אתר ב'), holds('medic', 3, 'גל'));
  receiver.log.push(report('vest', 1, 'נועה'), report('medic', 3, 'גל'));
  await openLead(phone);
  await expect(card(phone).locator('#tl-v .rec')).toHaveCount(2);
  await expect(card(phone).locator('.rec').filter({ hasText: 'נועה' })).toContainText('דמה 2 11 מתוך 2');
  await expect(card(phone).locator('.rec').filter({ hasText: 'איתי' })).toContainText('לא ספר/ה');
  await expect(card(phone).locator('#tl-v')).toContainText('דמה 4 1, 4 עד 6');
});

test('a count names who made it, also of a kit that someone else holds, and what is wrong', async ({ phone, receiver }) => {
  receiver.holds.push(holds('medic', 2, 'איתי'));
  receiver.log.push(report('medic', 2, '<b>גל</b>', { off: -2 }));
  await openLead(phone);
  await expect(card(phone)).toContainText('בערכה אחת יש מה לבדוק');
  await phone.page.click('[data-tv="done"]');
  await expect(card(phone).locator('#tl-v .rec')).toContainText('<b>גל</b>');
  await expect(card(phone).locator('#tl-v .bad')).toHaveText('חסר: פריט א, 7 מתוך 9');
});

test('by team, each bag says who counted it or who still has to', async ({ phone, receiver }) => {
  receiver.holds.push(holds('aran', 1, 'נועה'), holds('medic', 5, 'איתי', 'אתר ב'));
  receiver.log.push(report('vest', 1, 'נועה'), report('vest', 2, 'יואב', { off: -1 }), report('aran', 2, 'יואב'));
  await openLead(phone);
  await phone.page.click('[data-tv="team"]');
  await expect(card(phone)).toContainText('1 מתוך 3 צוותים סיימו');
  const row = n => card(phone).locator('.pairs tbody tr').nth(n - 1);
  await expect(row(1).locator('td.y')).toContainText('נועה');
  await expect(row(1).locator('td.w')).toContainText('אצל נועה');
  await expect(row(2).locator('td.n')).toContainText('חסר');
  await expect(row(3).locator('td.w')).toHaveCount(2);
  await expect(card(phone).locator('#tl-v .part')).toContainText('0 מתוך 1');
});

test('with ambulances by place, a bag number is shown with its ambulance and not as a team', async ({ phone, receiver }) => {
  receiver.company = { ...receiver.company, cars: { on: true, rev: 1, id: 'x', last: 1, list: [{ n: 1, car: '11-111', type: 'ALS', bag: 2, loc: 'אתר א' }] } };
  await openLead(phone);
  await phone.page.click('[data-tv="team"]');
  await expect(card(phone).locator('.pairs tbody tr').nth(1)).toContainText('11-111');
  await expect(card(phone).locator('#tl-v')).not.toContainText('צוותים');
});

test('counts since the last opening are included, and an earlier day can be chosen', async ({ phone, receiver }) => {
  receiver.company = { ...receiver.company, opened: Date.now() - 2 * DAY };
  receiver.log.push(report('medic', 1, 'גל', { ago: DAY }), report('medic', 2, 'איתי', { ago: 4 * DAY }));
  await openLead(phone);
  await expect(card(phone).locator('.tally')).toContainText('1 מתוך');
  await expect(phone.page.locator('#tl-d')).toHaveValue(today(Date.now() - 2 * DAY));
  await phone.page.fill('#tl-d', today(Date.now() - 5 * DAY));
  await expect(card(phone).locator('.tally')).toContainText('2 מתוך');
});

test('a planned opening also starts a count, and one of the last activation does not', async ({ phone }) => {
  await openLead(phone);
  const day = c => phone.page.evaluate(x => openedOn(x, Date.parse('2026-12-23T10:00:00Z')), c); // a Wednesday
  expect(await day({ opened: 0, auto: [{ days: [1], at: '08:00' }] })).toBe('2026-12-21');
  expect(await day({ opened: 0, auto: [{ days: [3], at: '11:00' }] })).toBe('2026-12-23');
  expect(await day({ opened: 0, auto: [{ days: [3], at: '13:00' }] })).toBe('2026-12-16');
  expect(await day({ opened: Date.parse('2026-12-20T10:00:00Z'), auto: [], activation: { at: Date.parse('2026-12-22T10:00:00Z') } })).toBe('2026-12-23');
});

test('the summary adds up the counted kits only, and says what is missing', async ({ phone, receiver }) => {
  receiver.log.push(report('vest', 1, 'נועה', { off: -2 }), report('vest', 3, 'גל'));
  await openLead(phone);
  const data = await phone.page.evaluate(() => sheetData()), vest = data.kits[0];
  expect(vest.groups[0].rows[0]).toEqual({ drug: 'פריט א', one: 11, std: 33, count: 20, note: 'לא נספרו: 2 · מס׳ 1: חסר 2' });
  expect(vest.groups[1]).toEqual({ sub: 'תת ערכה', units: 1, rows: [{ drug: 'פריט ב', one: 17, std: 51, count: 34, note: '' }] });
  expect(data.kits[1].groups[0].rows[0]).toMatchObject({ count: '', note: 'לא נספרו: 1 עד 3' });
  const box = data.kits.find(k => k.name === config.kits.box.name);
  expect(box.groups[0]).toMatchObject({ units: 3, rows: [{ one: 21, std: 63, count: '', note: 'לא נספרה' }] });
  expect(data.totals.find(t => t.drug === 'פריט ב')).toMatchObject({ std: 3 * 13 + 3 * 17 + 3 * 19, count: 2 * 13 + 2 * 17 });
});

test('a drug that nobody counted has no quantity in the totals, also when other kits were counted', async ({ phone, receiver }) => {
  receiver.log.push(report('medic', 1, 'גל'));
  await openLead(phone);
  const { totals } = await phone.page.evaluate(() => sheetData());
  expect(totals.find(t => t.drug === 'פריט א').count).toBe(9);
  expect(totals.find(t => t.drug === 'פריט ג').count).toBe('');
});

test('a kit and a standard that were added after this phone got its lists are in the summary', async ({ phone, receiver }) => {
  receiver.log.push(report('medic', 1, 'גל'));
  await openLead(phone);
  receiver.config = structuredClone(receiver.config);
  receiver.config.kits.late = { name: 'ערכה חדשה', label: 'חדשה', mkt: 'TEST-9', n: 1, groups: [{ sub: '', rows: [{ drug: 'פריט חדש', pk: 2 }] }] };
  receiver.config.kits.medic.groups[0].rows[0].pk = 10;
  await phone.page.click('#tl-r');
  await expect(card(phone).locator('.tally')).toContainText(`מתוך ${all + 1} ערכות`);
  const { kits } = await phone.page.evaluate(() => sheetData());
  expect(kits.at(-1).name).toBe('ערכה חדשה');
  expect(kits.find(k => k.name === config.kits.medic.name).groups[0].rows[0].std).toBe(60);
});

test('a drug added or a standard raised after the count is not shown as in order', async ({ phone, receiver }) => {
  const late = report('medic', 1, 'גל'), empty = report('aran', 1, 'נועה');
  late.rows[0].tak += 1; empty.rows[0].count = '';
  receiver.log.push(late, empty);
  await openLead(phone);
  await phone.page.click('[data-tv="done"]');
  await expect(card(phone).locator('.rec').filter({ hasText: 'גל' })).toContainText('חסר: פריט א, 9 מתוך 10');
  await expect(card(phone).locator('.rec').filter({ hasText: 'נועה' }).locator('.bad')).toHaveText('לא נספר: פריט ב');
  const { kits } = await phone.page.evaluate(() => sheetData());
  expect(kits.find(k => k.name === config.kits.aran.name).groups[0].rows[0]).toMatchObject({ count: '', note: 'לא נספרו: 2, 3 · מס׳ 1: לא נספר' });
});

test('the summary is saved as a PDF of one page', async ({ phone, receiver }) => {
  receiver.log.push(report('vest', 1, 'נועה'));
  await openLead(phone);
  await phone.page.click('#tl-s');
  await expect(phone.page.locator('.paper img')).toBeVisible();
  const [file] = await Promise.all([phone.page.waitForEvent('download'), phone.page.click('#dl')]);
  const pdf = fs.readFileSync(await file.path(), 'latin1'), start = +pdf.match(/startxref\n(\d+)/)[1];
  expect(pdf.slice(0, 8)).toBe('%PDF-1.4');
  expect(pdf.slice(start, start + 4)).toBe('xref');
  [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(pdf.slice(+m[1], +m[1] + 7)).toBe(`${i + 1} 0 obj`));
  await phone.page.click('#up');
  await expect(card(phone)).toBeVisible();
});

test('the summary is handed to another app as a file where the phone can', async ({ phone }) => {
  await phone.context.addInitScript(() => { navigator.canShare = o => !!o.files; navigator.share = async o => { window.shared = { name: o.files[0].name, type: o.files[0].type }; }; });
  await openLead(phone);
  await phone.page.click('#tl-s');
  await phone.page.click('#sh');
  expect(await phone.page.evaluate(() => window.shared)).toEqual({ name: expect.stringMatching(/^סיכום דמה .*\.pdf$/), type: 'application/pdf' });
});

/** Holds back the replies about the count. @returns {Promise<Function[]>} One function for each request that waits, which lets it go on, or fail when called with true. */
async function holdCounts(phone) {
  const waiting = [];
  await phone.context.route('**/*', async (route, request) => {
    if (!(request.postData() || '').includes('"leadCount"')) return route.fallback();
    const fail = await new Promise(go => waiting.push(go));
    return fail ? route.abort() : route.fallback();
  });
  return waiting;
}

test('refresh shows at once that it is working, and says when the summary is up to date', async ({ phone, receiver }) => {
  await openLead(phone);
  const waiting = await holdCounts(phone), again = phone.page.locator('#tl-r');
  await again.click();
  await expect(again).toHaveText('מרענן…');
  await expect(again).toBeDisabled();
  await phone.page.click('[data-tv="done"]');
  await expect(again).toHaveText('מרענן…');
  receiver.log.push(report('medic', 1, 'גל'));
  waiting[0]();
  await expect(phone.page.locator('.toast')).toHaveText('הסיכום מעודכן');
  await expect(again).toHaveText('רענון');
  await expect(card(phone).locator('.tally')).toContainText('1 מתוך');
});

test('after a refresh that failed, the button is still there and works', async ({ phone }) => {
  await openLead(phone);
  await phone.airplane(true);
  await phone.page.click('#tl-r');
  await expect(card(phone)).toContainText('אין חיבור לגיליון');
  await phone.airplane(false);
  await phone.page.click('#tl-r');
  await expect(card(phone).locator('.tally')).toBeVisible();
});

test('an earlier request that fails late does not remove newer numbers', async ({ phone }) => {
  await openLead(phone);
  const waiting = await holdCounts(phone);
  await phone.page.click('#tl-r');
  await expect.poll(() => waiting.length).toBe(1);
  await phone.tab('setup'); await phone.tab('company');
  await expect.poll(() => waiting.length).toBe(2);
  waiting[1]();
  await expect(phone.page.locator('#tl-r')).toHaveText('רענון');
  const failed = phone.page.waitForEvent('requestfailed');
  waiting[0](true);
  await failed;
  await phone.page.evaluate(() => new Promise(done => setTimeout(done, 100)));
  await expect(card(phone).locator('.tally')).toBeVisible();
});

test('with no reception the summary says so, and a soldier never sees it', async ({ phone, receiver }) => {
  await openLead(phone);
  await phone.airplane(true);
  await phone.page.click('#tl-r');
  await expect(card(phone)).toContainText('אין חיבור לגיליון');
  await phone.airplane(false);
  await phone.tab('setup'); await phone.setup({ role: 'medic' });
  await expect(phone.page.locator('#tabs button[data-v="company"]')).toBeHidden();
  expect(receiver.log).toEqual([]);
});
