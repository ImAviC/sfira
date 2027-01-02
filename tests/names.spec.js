// By platoons people know what they carry by name, and never have to know a number of a kit.
const { test, expect, month, otherPhone } = require('./support/app');

const MEDIC = 'ערכת דמה 4', VEST = 'ערכת דמה 1', ARAN = 'ערכת דמה 2';
const LIST = [{ n: 1, type: 'ALS', car: '11-1', loc: 'אתר א', bag: 1 }, { n: 2, type: 'BLS', car: '22-2', loc: 'אתר א' }, { n: 3, type: 'ALS', car: '33-3', loc: 'אתר ב', bag: 3 }];
const SITES = [{ loc: 'אתר א', pair: [1, 2], now: 2 }, { loc: 'אתר ב', pair: [3, 5], now: 3 }];
/** @param {string} kit @param {number} no @param {string} by @param {string} [part] @returns {object} Who holds a number, as the stand-in receiver keeps it. */
const hold = (kit, no, by, part = 'drugs') => ({ kit, no, part, by, phone: `phone-${by}`, loc: 'אתר א', at: 1 });
/** @param {object} receiver @returns {string[]} What this phone holds, as "kit no part". */
const held = (receiver, by = 'בודק') => receiver.holds.filter(h => h.by === by).map(h => `${h.kit} ${h.no} ${h.part}`).sort();
/** Opens settings on a new phone, with the name, the role and the platoon. @param {object} phone @param {string} role @param {string} [name] @param {number} [unit] */
async function settings(phone, role, name = 'בודק', unit = 2) {
  await phone.open(); await phone.join(); await phone.page.fill('#nm', name); await phone.page.click(`#rl [data-r="${role}"]`); await phone.page.click(`#un [data-u="${unit}"]`);
}
/** A medic who has a vest. @param {object} phone */
async function medic(phone) { await settings(phone, 'medic'); await phone.page.click('[data-own="auto"]'); await phone.save(); await expect(phone.page.locator('.kit')).toBeVisible(); }
/** A senior medic who has a vest and the drugs of the bag in the first ambulance. @param {object} phone */
async function senior(phone) {
  await settings(phone, 'mtb'); await phone.page.click('[data-own="auto"]'); await phone.page.check('#nv'); await phone.page.check('#na'); await phone.page.click('#tm [data-n="1"]');
  await phone.save(); await expect(phone.page.locator('.kit')).toHaveCount(2);
}
/** No number of a kit is on the screen. @param {object} phone */
const noNumbers = async phone => { for (const part of ['main', 'header']) await expect(phone.page.locator(part)).not.toContainText(/מס׳ \d|מספר \d|דמה \d \d/); };

test.beforeEach(({ receiver }) => {
  receiver.company = { ...receiver.company, handover: false, cars: { on: true, rev: 1, id: 'x', last: 3, list: structuredClone(LIST), sites: structuredClone(SITES), turns: [] } };
});

test('a medic gets a vest by name, and no number is shown', async ({ phone, receiver }) => {
  receiver.holds.push(hold(MEDIC, 1, 'אחר/ת'));
  await settings(phone, 'medic');
  await expect(phone.page.locator('#mm, [data-own="known"]')).toHaveCount(0);
  await phone.page.click('#sv'); await expect(phone.error()).toContainText('לבחור אחת מהאפשרויות');
  await phone.page.click('[data-own="auto"]'); await phone.page.click('#sv');
  await expect(phone.page.locator('#toast, .toast').first()).toContainText('נרשם על שמך');
  await expect(phone.page.locator('.bigno')).toHaveCount(0);
  expect(held(receiver)).toEqual([`${MEDIC} 2 drugs`]);
  await phone.openCount(); await expect(phone.page.locator('.kit h2')).toHaveText('הווסט שלי'); await noNumbers(phone);
  await phone.countAll(); await phone.send(); await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0]).toMatchObject({ kit: MEDIC, by: 'בודק' }); expect(+receiver.log[0].no).toBe(2);
});

test('a senior medic has a vest by name and the drugs of an ambulance, not its bag', async ({ phone, receiver }) => {
  await senior(phone);
  await expect(phone.page.locator('.kit h2')).toHaveText(['הווסט שלי', 'הסמים של תיק אר״ן']);
  await expect(phone.page.locator('.kit').nth(1)).toContainText('לבנה 2. התיק והציוד שבו שייכים לאמבולנס');
  await noNumbers(phone);
  await expect.poll(() => held(receiver)).toEqual([`${VEST} 1 bag`, `${VEST} 1 drugs`, `${ARAN} 1 drugs`]);
});

test('an ambulance with no bag, or none at all, is not saved', async ({ phone, receiver }) => {
  await settings(phone, 'mtb'); await phone.page.click('[data-own="auto"]');
  await phone.page.click('#sv'); await expect(phone.error()).toContainText('לסמן מה עליך');
  await phone.page.check('#na'); await phone.page.click('#sv'); await expect(phone.error()).toContainText('לבחור של איזה אמבולנס');
  await phone.page.click('#tm [data-n="2"]'); await phone.page.click('#sv'); await expect(phone.error()).toContainText('עוד לא נרשם תיק');
  expect(receiver.holds).toHaveLength(0);
});

test('a vest is received from a person, and leaves that person by itself', async ({ phone, receiver, browser }) => {
  await medic(phone);
  const other = await otherPhone(browser, phone);
  await settings(other, 'medic', 'חובש ב'); await other.page.click('[data-own="recv"]'); await other.page.click('#sv');
  await expect(other.page.locator('#fs option')).toHaveText(['—', 'בודק', 'לא ברשימה']);
  await other.page.selectOption('#fs', { label: 'בודק' }); await other.page.click('#go');
  await expect(other.page.locator('.card').first()).toContainText('זה ירד מבודק');
  await expect.poll(() => held(receiver, 'חובש ב')).toEqual([`${MEDIC} 1 drugs`]);
  receiver.moved.push({ kit: MEDIC, no: '1', to: 'חובש ב', ts: Date.now() + 1000 });
  await phone.reopen(); await expect(phone.page.locator('main')).toContainText('דמה 4: עבר אל חובש ב'); await expect(phone.page.locator('.kit')).toHaveCount(0);
  await noNumbers(phone);
});

test('a senior medic receives the vest and the drugs of another one together, or only one of them', async ({ phone, receiver }) => {
  receiver.holds.push(hold(VEST, 2, 'מט״ב א'), hold(VEST, 2, 'מט״ב א', 'bag'), hold(ARAN, 3, 'מט״ב א'), hold(ARAN, 3, 'מט״ב א', 'bag'), hold(VEST, 3, 'מט״ב ב'));
  await settings(phone, 'mtb'); await phone.page.click('[data-own="recv"]'); await phone.page.click('#sv');
  await phone.page.selectOption('#fs', { label: 'מט״ב א' }); await expect(phone.page.locator('#tw input:checked')).toHaveCount(2);
  await phone.page.click('#go'); await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.map(r => `${r.kit} ${r.no} ${r.part || 'drugs'} ${!!r.took}`).sort()).toEqual([`${VEST} 2 bag true`, `${VEST} 2 drugs true`, `${ARAN} 3 drugs true`]);
  expect((await phone.stored()).mine).toMatchObject({ vest: '2', aran: '3' });
});

test('someone who already has a vest is told what to do first, and a swap needs nothing', async ({ phone, receiver }) => {
  receiver.holds.push(hold(MEDIC, 5, 'חובש ב'));
  await medic(phone); await phone.page.click('#rc'); await phone.page.selectOption('#fs', { label: 'חובש ב' });
  await expect(phone.page.locator('#tw .note')).toContainText('החלפתם אחד באחד? אין צורך לסמן כלום'); await expect(phone.page.locator('#go')).toBeHidden();
  expect(receiver.log).toHaveLength(0);
});

test('a vest that came back to the storage room leaves its person, also with no reception', async ({ phone, receiver }) => {
  await medic(phone); await phone.readyForOffline(); await phone.airplane(true);
  await phone.page.click('#rt'); await expect(phone.page.locator('#sw .note')).toContainText('ייספר במחסן'); await phone.page.click('#swy');
  await expect(phone.page.locator('.kit')).toHaveCount(0); expect(held(receiver)).toHaveLength(1);
  await phone.airplane(false); await expect.poll(() => held(receiver)).toEqual([]);
});

test('a vest can be given and brought back while counting is closed', async ({ phone, receiver }) => {
  await medic(phone); receiver.company.closed = Date.now() + 1000; receiver.company.opened = 0; await phone.reopen(); await phone.openCount();
  await expect(phone.page.locator('#shut')).toBeVisible(); await expect(phone.page.locator('#rc')).toHaveText('קיבלתי ווסט ממישהו');
  await phone.page.click('#rt'); await phone.page.click('#swy');
  await expect.poll(() => held(receiver)).toEqual([]);
});

test('a vest whose number was counted in the storage room opens empty for the person who got it', async ({ phone, receiver }) => {
  receiver.last = [{ sub: '', drug: 'פריט א', count: 9, lots: [{ batch: 'ZZ-1', exp: '2030-01', count: 9 }] }];
  await medic(phone); await phone.page.waitForTimeout(400);
  await expect(phone.page.locator('.batch').first()).toHaveValue('');
  await phone.countAll(); await phone.send(); await expect(phone.saved()).toBeVisible();
});

test('only the vest comes back, and the drugs of the bag stay', async ({ phone, receiver }) => {
  await senior(phone); await expect.poll(() => held(receiver).length).toBe(3);
  await phone.page.click('#rt'); await phone.page.uncheck('#sw input[value="aran"]'); await phone.page.click('#swy');
  await expect.poll(() => held(receiver)).toEqual([`${ARAN} 1 drugs`]);
  await expect(phone.page.locator('.kit h2')).toHaveText(['הסמים של תיק אר״ן']);
});

test('nothing is taken off during a count', async ({ phone, receiver }) => {
  await medic(phone); await phone.page.fill('.cnt', '3'); await phone.page.click('#gv'); await expect(phone.page.locator('#sw .note')).toContainText('יורד ממך לבד');
  await phone.page.click('#swy'); await expect(phone.error()).toContainText('יש ספירה פתוחה'); expect(held(receiver)).toHaveLength(1);
});

test('a bag that was registered to a senior medic before goes to the ambulance, and its drugs stay', async ({ phone, receiver }) => {
  receiver.company.handover = true;
  await settings(phone, 'mtb'); await phone.page.click('#tm [data-n="1"]'); await phone.save();
  await expect.poll(() => held(receiver)).toContain(`${ARAN} 1 bag`);
  receiver.company.handover = false; await phone.reopen(); await expect(phone.page.locator('#swap')).toBeVisible();
  await phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => held(receiver).filter(h => !h.startsWith('ערכת דמה 3'))).toEqual([`${VEST} 1 bag`, `${VEST} 1 drugs`, `${ARAN} 1 drugs`]);
  await expect(phone.page.locator('.kit h2')).toContainText(['הווסט שלי', 'הסמים של תיק אר״ן']);
});

test('drugs that are written on someone else can be received from that person', async ({ phone, receiver }) => {
  receiver.holds.push(hold(ARAN, 1, 'מט״ב א'));
  await settings(phone, 'mtb'); await phone.page.click('[data-own="auto"]'); await phone.page.check('#na'); await phone.page.click('#tm [data-n="1"]'); await phone.page.click('#sv');
  await expect(phone.page.locator('#tk')).toContainText('כבר רשום על מט״ב א: סמים של דמה 2'); await noNumbers(phone);
  await phone.page.click('#got'); await expect(phone.page.locator('#fs option:checked')).toHaveText('מט״ב א'); await phone.page.click('#go');
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('what the lead released is said without a number', async ({ phone, receiver }) => {
  await medic(phone); receiver.holds.forEach(h => { h.by = ''; }); await phone.reopen();
  await expect(phone.page.locator('main')).toContainText('רשם/ה שזה חזר למחסן'); await noNumbers(phone);
});

test('the lead goes on with a count by number and sees which kit it is', async ({ phone }) => {
  await phone.start({ role: 'q', kits: {} });
  await phone.page.click('[data-k="medic"]'); await phone.page.click('#so'); await phone.page.fill('.cnt', '5');
  const old = await phone.page.evaluate(() => { const o = JSON.parse(localStorage.getItem('sfira.v3')), [id] = Object.keys(o.draft), d = o.draft[id]; delete d.shelf; o.draft = { 'medic-4': d }; return JSON.stringify(o); });
  await phone.context.addInitScript(text => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('sfira.v3', text); } }, old);
  await phone.reopen(); await phone.page.click('[data-k="medic"]'); await phone.page.click('#so');
  await expect(phone.page.locator('.kit h2')).toContainText('מס׳ 4');
});

test('the lead sees names and quantities, and numbers stay where they are looked for', async ({ phone, receiver }) => {
  receiver.holds.push(hold(MEDIC, 4, 'חובש א'), hold(VEST, 2, 'מט״ב א'));
  await phone.start({ role: 'q', kits: {} }); await phone.tab('company');
  const box = phone.page.locator('#tl'); await expect(box).toContainText('חובש א');
  await expect(box.locator('.rec').filter({ hasText: 'חובש א' })).not.toContainText('דמה 4 4');
  await expect(box).toContainText('דמה 4 (5)');
});
