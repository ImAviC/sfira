const { test, expect, month } = require('./support/app');
const { personal, PLATOON_CODE } = require('./support/kits');

const LEAD = { role: 'q', kits: {} };
const amb = (n, car, type, loc) => ({ n, car, type, bag: n, loc });
const LIST = [amb(1, '11-001', 'ALS', 'אתר א'), amb(2, '11-002', 'BLS', 'אתר א')];
/** Moves the company to platoons. @param {object} receiver */
function platoons(receiver) {
  receiver.company = { ...receiver.company, cars: { on: true, rev: 1, id: 'x', last: 2, list: structuredClone(LIST), sites: [{ loc: 'אתר א', pair: [1, 2], now: 2 }], turns: [] } };
}
/** @param {object} phone @param {string} id @returns {object} Locator of a line on היום. */
const go = (phone, id) => phone.page.locator(`[data-h="${id}"]`);
/** A daily check of ambulance 1 as the sheet has it. @param {object} [more] */
const daily = more => ({ id: 'd1', part: 'daily', kit: 'x', no: 1, by: 'נועם', ts: new Date(Date.now() - 1000).toISOString(), rows: [],
  daily: { team: 1, amb: 1, type: 'ALS', car: '11-001', of: 6, missing: [], faults: [], also: [], note: '', ...more } });

test('the app opens on היום, and the count goes from waiting to a draft to done', async ({ phone }) => {
  await phone.start(); await phone.tab('home');
  await expect(go(phone, 'count')).toContainText('להתחיל ספירה');
  await go(phone, 'count').click();
  await phone.row('פריט א').locator('.cnt').fill('9');
  await phone.reopen(); await phone.tab('home');
  await expect(go(phone, 'count')).toContainText('להמשיך ספירה');
  await expect(phone.page.locator('main')).toContainText('טיוטה');
  await go(phone, 'count').click();
  await phone.row('פריט א').locator('.exp').fill(month(24));
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.page.click('#back');
  await expect(go(phone, 'count')).toContainText('נספר היום ב-');
});

test('היום says what is waiting on the phone, and that counting is not known to be open', async ({ phone, receiver }) => {
  await phone.start(); await phone.readyForOffline(); await phone.airplane(true);
  await phone.countAll(); await phone.send(); await expect(phone.saved()).toBeVisible();
  await phone.page.click('#back');
  await expect(go(phone, 'outbox')).toContainText('דיווח אחד שמור בטלפון, עוד לא נשלח');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('a closed count says so on היום, and opens with no button', async ({ phone, receiver }) => {
  receiver.company = { ...receiver.company, opened: 0, closed: 0, auto: [] };
  await phone.start(); await phone.tab('home');
  await expect(go(phone, 'count')).toContainText('ספירת הסמים עוד לא נפתחה');
  await expect(phone.page.locator('main .primary')).toHaveCount(0);
});

test('a check that someone else made today is shown on היום, with what is left', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  receiver.log.push(daily({ missing: [{ item: 'דבר ב', n: 0, std: 1, why: '' }] }));
  await phone.start(); platoons(receiver); await phone.reopen();
  await phone.tab('daily'); await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go');
  await phone.reopen(); await phone.tab('home');
  await expect(go(phone, 'daily')).toContainText('נבדק ע״י נועם');
  await expect(go(phone, 'daily')).toContainText('1 להשלמה');
  await expect(phone.page.locator('[data-h="vest|medic|2"]')).toContainText('עוד לא נבדק השבוע');
});

test('someone with only a bag is not told that they are off duty', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sfira.v3')); s.mine.vest = ''; s.bag.vest = '1'; localStorage.setItem('sfira.v3', JSON.stringify(s)); });
  await phone.reopen(); await phone.tab('home');
  await expect(phone.page.locator('main')).toContainText('תיק וציוד קבוע, בלי סמים');
  await expect(phone.page.locator('main')).not.toContainText('לא בכוננות');
});

test('closing the count asks first, and only a yes closes it', async ({ phone, receiver }) => {
  await phone.start(LEAD); await phone.tab('home');
  await phone.page.click('#cl');
  await expect(phone.page.getByRole('alertdialog')).toContainText('לסגור את ספירת הסמים לכל הפלוגה?');
  await phone.page.click('#cl-n');
  await expect(phone.page.locator('#cl')).toBeVisible();
  expect(receiver.lead.some(x => x.open === false)).toBe(false);
  await phone.page.click('#cl'); await phone.page.click('#cl-y');
  await expect(phone.page.locator('#op')).toBeVisible();
  expect(receiver.lead.at(-1)).toMatchObject({ action: 'leadSet', open: false });
});

test('the commander goes straight to a check of an ambulance of the platoon', async ({ phone, receiver }) => {
  platoons(receiver); receiver.log.push(daily());
  await phone.open(); await phone.join(); await phone.page.fill('#nm', 'רוני');
  await phone.page.click('#rl [data-r="platoon"]'); await phone.page.click('#un [data-u="2"]'); await phone.page.fill('#pc', PLATOON_CODE);
  await phone.save();
  await expect(phone.page.locator('main')).toContainText('יומית בוצעה');
  await phone.page.click('[data-h="car|daily|2"]');
  await expect(phone.page.locator('#cp .on bdi')).toHaveText('2B');
});

test('"הכול לפי התקן" says that it fills only what is empty, and keeps what was typed', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expect(phone.page.locator('.kit .toolbar').first()).toContainText('ממלא רק כמויות ריקות. מה שהקלדת לא משתנה.');
  await phone.row('פריט א').first().locator('.cnt').fill('4');
  await phone.page.locator('.all').first().click();
  await expect(phone.row('פריט א').first().locator('.cnt')).toHaveValue('4');
  await expect(phone.row('פריט ב').first().locator('.cnt')).toHaveValue('13');
});

test('the button to the next item goes to one with no answer, and is gone when none is left', async ({ phone }) => {
  await phone.start(); await phone.tab('daily');
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="2"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  const next = phone.page.locator('#nx'), line = item => phone.page.locator('#dl .row').filter({ hasText: item });
  await expect(next).toHaveText('לפריט הבא · נשארו 5');
  await phone.page.click('#da');
  await expect(next).toHaveText('לפריט הבא · נשארו 4');
  await next.click();
  await expect(line('דבר א')).toHaveClass(/now/);
  await line('דבר א').locator('.have button').first().click(); await line('דבר א').locator('.ask button').first().click();
  await expect(line('דבר ה').locator('.ask').first()).toBeHidden(); // a question is only about something that is there
  await line('דבר ה').locator('.have button').first().click(); await line('דבר ה').locator('.ask button').first().click();
  await line('דבר ז').locator('.left').fill('2');
  await expect(next).toHaveText('לפריט האחרון שנשאר'); // an optional item is asked about too
  await line('דבר ו').locator('.have button').last().click();
  await expect(next).toBeHidden();
});

test('a daily check begun in the version with steps goes on with its answers', async ({ phone }) => {
  await phone.start(); await phone.tab('daily');
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="2"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  await phone.page.click('#da');
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sfira.v3')); s.check.step = 1; localStorage.setItem('sfira.v3', JSON.stringify(s)); });
  await phone.reopen(); await phone.tab('daily');
  await expect(phone.page.locator('#dl .row').filter({ hasText: 'דבר ב' }).locator('.y')).toHaveText('יש');
});

test('an ambulance chosen before the sheet answered says that it was already checked', async ({ phone, receiver }) => {
  await phone.start(); platoons(receiver); receiver.log.push(daily());
  let release; const held = new Promise(done => { release = done; });
  await phone.context.route('**/*', async route => { if (route.request().postData()?.includes('"action":"daily"')) await held; await route.continue(); });
  await phone.reopen(); await phone.tab('daily');
  await phone.page.click('#cp [data-n="1"]');
  await expect(phone.page.locator('#dd')).toBeHidden();
  release();
  await expect(phone.page.locator('#dd')).toContainText('כבר נבדק היום');
});

test('inside a check one tap leads back to היום, and nothing is lost', async ({ phone }) => {
  await phone.start(); await phone.tab('daily');
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="2"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  await phone.page.click('#da');
  await expect(phone.page.locator('#tabs')).toBeHidden();
  await phone.page.getByRole('button', { name: 'היום' }).click();
  await expect(phone.page.locator('main .task').filter({ hasText: 'בדיקה יומית' })).toContainText('בתהליך');
  await phone.page.getByRole('button', { name: 'להמשיך בדיקה' }).click();
  await expect(phone.page.locator('#dl .y')).toHaveCount(1);
});

test('the font is on the phone with no reception', async ({ phone }) => {
  await phone.start(); await phone.readyForOffline(); await phone.airplane(true); await phone.reopen();
  expect(await phone.page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').length; })).toBeGreaterThan(0);
  expect(await phone.page.evaluate(async () => !!(await caches.match('./heebo-hebrew.woff2')) && !!(await caches.match('./heebo-latin.woff2')))).toBe(true);
});

/** Sets up a commander of platoon 2, whose ambulances are 1 (2A) and 2 (2B). @param {object} phone @param {object} receiver */
async function commander(phone, receiver) {
  platoons(receiver);
  await phone.open(); await phone.join(); await phone.page.fill('#nm', 'רוני');
  await phone.page.click('#rl [data-r="platoon"]'); await phone.page.click('#un [data-u="2"]'); await phone.page.fill('#pc', PLATOON_CODE);
  await phone.save();
}

test('a daily check under way never opens under the name of another ambulance', async ({ phone, receiver }) => {
  await commander(phone, receiver);
  await go(phone, 'car|daily|1').click(); await phone.page.click('#go'); await phone.page.click('#da');
  await expect(phone.page.locator('#hdr')).toContainText('2A');
  await phone.page.click('#gear');
  await expect(phone.page.locator('main .task').first()).toContainText('בתהליך');
  await expect(phone.page.locator('main .task').nth(1)).toContainText('יומית טרם בוצעה');
  await go(phone, 'car|daily|2').click();
  await expect(phone.page.locator('.note').filter({ hasText: 'הבדיקה של 2A התחילה ועוד לא נשלחה' })).toBeVisible();
  await expect(phone.page.locator('#dl')).toHaveCount(0);
  await phone.page.click('#cp [data-n="2"]'); await phone.page.click('#go');
  await expect(phone.page.locator('#hdr')).toContainText('2B');
  await expect(phone.page.locator('#dl .y')).toHaveCount(0);
  expect((await phone.stored()).check).toMatchObject({ amb: 2, type: 'BLS' });
});

test('with no reception היום does not say that nobody checked', async ({ phone, receiver }) => {
  await commander(phone, receiver); await phone.readyForOffline(); await phone.airplane(true);
  receiver.log.push(daily());
  await phone.reopen(); await phone.tab('home');
  await expect(phone.page.locator('main .task').first()).toContainText('לא ידוע');
  await expect(phone.page.locator('main')).not.toContainText('טרם בוצעה');
  await phone.airplane(false);
  await expect(phone.page.locator('main .task').first()).toContainText('יומית בוצעה');
});

test('the number of counted kits on היום is since counting was opened, whatever day was chosen in הפלוגה', async ({ phone, receiver }) => {
  const old = new Date(Date.now() - 3 * 864e5).toISOString();
  await phone.context.route('**/*', async route => {
    if (!route.request().postData()?.includes('"action":"leadCount"')) return route.continue();
    const res = await route.fetch(), j = await res.json(); j.kits[0].at = old; j.kits[0].by = 'נועם'; await route.fulfill({ response: res, json: j });
  });
  await phone.start(LEAD); await phone.tab('company');
  await phone.page.fill('#tl-d', old.slice(0, 10));
  await expect(phone.page.locator('#tl .tally')).toContainText(/^1 /);
  await phone.tab('home');
  await expect(phone.page.locator('main .task').first().locator('p')).toHaveText(/^0 מתוך/);
});

test('the number of another platoon is not shown after the commander moved', async ({ phone, receiver }) => {
  await commander(phone, receiver); await phone.tab('platoon');
  await expect(phone.page.locator('#lv')).toContainText('עודכן ב-');
  await phone.tab('home'); await expect(go(phone, 'platoon')).toContainText('עודכן ב-');
  await phone.tab('setup'); await phone.page.click('#un [data-u="1"]'); await phone.save();
  await expect(go(phone, 'platoon')).toContainText('צפייה בלבד');
});

test('a personal kit that was checked opens its summary from היום', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.push(...structuredClone(personal));
  receiver.log.push({ id: 'v1', part: 'weekly', kit: 'x', no: 0, by: 'נועה', ts: new Date(Date.now() - 1000).toISOString(), rows: [],
    weekly: { team: 0, type: '', car: '', kit: 'medic', copy: 2, of: 1, person: true, whose: 'נועה', missing: [], faults: [], expiring: [], exps: [], note: '' } });
  await phone.start(); await phone.tab('home');
  await expect(go(phone, 'vest|medic|2')).toContainText('הושלם');
  await go(phone, 'vest|medic|2').click();
  await expect(phone.page.locator('#ag')).toBeVisible();
  await expect(phone.page.locator('main')).toContainText('נועה');
});

test('the question before closing stays when the screen hears about the company again', async ({ phone }) => {
  await phone.start(LEAD); await phone.tab('home'); await phone.page.click('#cl');
  await phone.page.evaluate(() => dispatchEvent(new Event('offline')));
  await expect(phone.page.locator('#cl-y')).toBeVisible();
});

/** Sets up a medic of platoon 2 in a company of two places. @param {object} phone @param {object} receiver */
async function medicOf2(phone, receiver) {
  platoons(receiver); receiver.company.cars.list.push(amb(3, '11-003', 'ALS', 'אתר ב')); receiver.company.cars.last = 3;
  receiver.company.cars.sites.push({ loc: 'אתר ב', pair: [3, 4], now: 3 });
  await phone.open(); await phone.join(); await phone.page.fill('#nm', 'רוני'); await phone.page.click('#rl [data-r="medic"]'); await phone.page.click('#un [data-u="2"]');
  await phone.page.click('#ways [data-own="auto"]'); await phone.page.click('#sv');
  await expect(phone.page.locator('main')).toContainText('אם הערכה תעבור לחובש/ת אחר/ת, המספר יעבור איתה');
  await expect(phone.page.locator('main')).not.toContainText('ואף אחד אחר');
  await phone.page.click('#ok');
}

test('the checks offer the ambulances of the own platoon, and helping another one moves nobody', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver);
  await expect(go(phone, 'daily')).toContainText('לבנה 2');
  for (const half of ['daily', 'weekly']) {
    await go(phone, half).click();
    await expect(phone.page.locator('#cp button bdi')).toHaveText(['2A', '2B']);
    await phone.tab('home');
  }
  await go(phone, 'daily').click(); await phone.page.click('#cpo'); await phone.page.click('#cp [data-n="3"]'); await phone.page.click('#go');
  await expect(phone.page.getByRole('alertdialog')).toContainText('עברת ללבנה 3?');
  await expect(phone.page.locator('#dl')).toHaveCount(0);
  await phone.page.click('#cp [data-n="1"]'); await expect(phone.page.getByRole('alertdialog')).toHaveCount(0);
  await phone.page.click('#cp [data-n="3"]'); await phone.page.click('#go'); await phone.page.click('#mv-n');
  await expect(phone.page.locator('#hdr')).toContainText('3A');
  expect(await phone.stored()).toMatchObject({ unit: 2, site: 'אתר א' });
  await phone.tab('home');
  await expect(go(phone, 'daily')).toContainText('לבנה 2'); // it is not suggested next time
});

test('whoever says that they moved goes to that platoon, and the sheet hears where their kit is', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver); const { mine } = await phone.stored();
  await go(phone, 'weekly').click(); await phone.page.click('#cpo'); await phone.page.click('#cp [data-n="3"]'); await phone.page.click('#go'); await phone.page.click('#mv-y');
  await expect(phone.page.locator('#wl')).toContainText('3A');
  await expect.poll(async () => (await phone.stored()).unit).toBe(3);
  expect(await phone.stored()).toMatchObject({ site: 'אתר ב', mine });
  await expect.poll(() => receiver.holds.map(h => [h.loc, h.unit])).toEqual([['אתר ב', 3]]);
});

test('unfinished daily and weekly checks go on from היום where they stopped, also with no reception after the app was closed', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver); await phone.readyForOffline(); await phone.airplane(true);
  await go(phone, 'daily').click(); await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go'); await phone.page.click('#da'); await phone.tab('home');
  await go(phone, 'weekly').click(); await phone.page.locator('#wr [data-kit="pouch"] button').click(); await phone.page.click('#wn [data-n="1"]');
  await phone.page.locator('#wp .row .left').first().fill('1');
  await phone.reopen(); await phone.tab('home');
  const cards = phone.page.locator('main .task').filter({ hasText: 'בתהליך' });
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('בדיקה שבועית'); // the last one first
  await cards.first().getByRole('button', { name: 'להמשיך בדיקה' }).click();
  await expect(phone.page.locator('#wp .row .left').first()).toHaveValue('1');
  await phone.tab('home');
  await cards.last().getByRole('button', { name: 'להמשיך בדיקה' }).click();
  await expect(phone.page.locator('#dl .y').first()).toBeVisible();
});

test('the night colors follow the phone until someone chooses, and the choice stays', async ({ phone }) => {
  await phone.start(); await phone.tab('setup');
  const html = phone.page.locator('html'), look = name => phone.page.locator('#look button', { hasText: name });
  await phone.page.emulateMedia({ colorScheme: 'dark' }); await expect(html).toHaveClass('dark');
  await look('יום').click(); await expect(html).not.toHaveClass('dark');
  await phone.page.emulateMedia({ colorScheme: 'light' });
  await look('לילה').click(); await expect(html).toHaveClass('dark');
  await phone.reopen(); await expect(phone.page.locator('html')).toHaveClass('dark');
  await phone.tab('setup'); await phone.page.locator('#look button', { hasText: 'לפי הטלפון' }).click();
  await expect(phone.page.locator('html')).not.toHaveClass('dark');
});

test('an optional item is asked about at the top, and "יש הכול" never answers it', async ({ phone, receiver }) => {
  await phone.start(); await phone.tab('daily');
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="2"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  const must = phone.page.locator('.must'), row = item => phone.page.locator('#dl .row').filter({ hasText: item });
  await expect(must).toContainText('דבר ו'); await phone.page.click('#da');
  await expect(row('דבר ו').locator('.have [aria-pressed="true"]')).toHaveCount(0);
  for (const item of ['דבר א', 'דבר ה']) { await row(item).locator('.have button').first().click(); await row(item).locator('.ask button').first().click(); }
  await row('דבר ז').locator('.left').fill('2'); await phone.page.click('#go');
  await expect(phone.error()).toContainText('לסמן "יש" או "אין": דבר ו');
  await row('דבר ו').locator('.have button').last().click(); await phone.page.click('#go'); await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].daily).toMatchObject({ missing: [], faults: [], also: [] });
});

test('"להמשיך בדיקה" opens the answers also after the arrow back', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver);
  await go(phone, 'daily').click(); await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go'); await phone.page.click('#da');
  await phone.page.click('#up'); await phone.tab('home');
  await phone.page.getByRole('button', { name: 'להמשיך בדיקה' }).click();
  await expect(phone.page.locator('#dl .y').first()).toBeVisible();
});

test('a commander who changed platoon can still finish the check that was begun before', async ({ phone, receiver }) => {
  await commander(phone, receiver); receiver.company.cars.list.push(amb(3, '11-003', 'ALS', 'אתר ב')); receiver.company.cars.last = 3;
  receiver.company.cars.sites.push({ loc: 'אתר ב', pair: [3, 4], now: 3 });
  await phone.reopen(); await phone.tab('home');
  await phone.page.click('[data-h="car|daily|1"]'); await phone.page.click('#go'); await phone.page.click('#da');
  await phone.tab('setup'); await phone.page.click('#un [data-u="3"]'); await phone.page.click('#sv'); await phone.tab('home');
  await phone.page.click('[data-h="car|daily|3"]'); await phone.tab('home');
  await phone.page.getByRole('button', { name: 'להמשיך בדיקה' }).click();
  await expect(phone.page.locator('#hdr')).toContainText('2A');
  await expect(phone.page.locator('#dl .y').first()).toBeVisible();
});

test('whoever opens the checks from היום still hears that their ambulance moved', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver);
  await go(phone, 'weekly').click(); await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go');
  receiver.company.cars.list[0].loc = 'אתר ב';
  await phone.reopen(); await phone.tab('home');
  await expect.poll(() => phone.page.evaluate(() => JSON.parse(localStorage.getItem('sfira.company')).company.cars.list[0].loc)).toBe('אתר ב');
  await go(phone, 'weekly').click();
  await expect(phone.page.locator('#mvd')).toContainText('גם את/ה עברת?');
});

test('the question whether someone moved stays when the sheet answers meanwhile', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver);
  let answer; const held = new Promise(done => { answer = done; });
  await phone.page.route(url => !url.href.startsWith(phone.page.url().split('/').slice(0, 3).join('/')), async route => { if ((route.request().postData() || '').includes('"action":"daily"')) await held; await route.fallback(); });
  await go(phone, 'daily').click(); await phone.page.click('#cpo'); await phone.page.click('#cp [data-n="3"]'); await phone.page.click('#go');
  await expect(phone.page.locator('#mv-y')).toBeVisible();
  const told = phone.page.waitForResponse(r => (r.request().postData() || '').includes('"action":"daily"')); answer(); await told; await phone.page.waitForTimeout(300);
  await expect(phone.page.locator('#mv-y')).toBeVisible();
});

test('a correction that was only opened is not shown as under way', async ({ phone, receiver }) => {
  await medicOf2(phone, receiver);
  await go(phone, 'weekly').click(); await phone.page.click('#cp [data-n="1"]'); await phone.page.click('#go');
  await phone.page.locator('#wr [data-kit="pouch"] button').click(); await phone.page.click('#wn [data-n="1"]');
  await phone.page.locator('#wp .row .left').first().fill('2'); await phone.page.click('#go'); await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓'); await phone.page.click('#back');
  await phone.page.locator('#wr [data-kit="pouch"] button').click(); await phone.page.click('#wn [data-n="1"]'); await phone.page.click('#fx');
  await expect(phone.page.locator('#wp .row .left').first()).toHaveValue('2');
  await phone.tab('home');
  await expect(phone.page.getByRole('button', { name: 'להמשיך בדיקה' })).toHaveCount(0);
});
