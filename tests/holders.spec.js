const { test, expect, otherPhone, secondCopy, STORE } = require('./support/app');
const { config } = require('./support/kits');

const [VEST, BAG, MEDIC] = ['vest', 'aran', 'medic'].map(k => config.kits[k].name);
const held = (kit, no, by, more = {}) => ({ kit, no, part: 'drugs', by, phone: 'p-' + by, loc: 'אתר א', ...more });
const both = (kit, no, by) => [held(kit, no, by), held(kit, no, by, { part: 'bag' })];
/** Chooses how a medic got the kit, and saves settings. */
async function medic(phone, own, name = 'איתי') {
  await phone.open(); await phone.join();
  await phone.page.fill('#nm', name);
  await phone.page.click('#rl button[data-r="medic"]');
  await phone.page.click('#st button[data-s="אתר א"]');
  await phone.page.click(`[data-own="${own}"]`);
  await phone.page.click('#sv');
}
/** What happens when the person returns to the app. */
const comeBack = phone => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const names = receiver => receiver.holds.map(h => `${h.kit}|${h.no}|${h.part}|${h.by}`).sort();
/** Signs in both boxes. */
async function sign(page) {
  for (const id of ['#sf', '#st2']) {
    await page.locator(id).scrollIntoViewIfNeeded();
    const { x, y } = await page.locator(id).boundingBox();
    await page.mouse.move(x + 20, y + 20); await page.mouse.down(); await page.mouse.move(x + 180, y + 60, { steps: 4 }); await page.mouse.up();
  }
}
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('a senior medic picks a team, and both bags and the exchange box get its number', async ({ phone, receiver }) => {
  await phone.open(); await phone.join();
  await phone.page.fill('#nm', 'נועה');
  await phone.page.click('#rl button[data-r="mtb"]');
  await phone.page.click('#st button[data-s="אתר א"]');
  await phone.page.check('#off');
  await phone.page.click('[data-t="3"]');
  await expect(phone.page.locator('#off')).not.toBeChecked();
  await expect(phone.page.locator('#mv')).toHaveValue('3');
  await expect(phone.page.locator('#ma')).toHaveValue('3');
  await expect(phone.page.locator('#mt')).toHaveValue('3');
  await expect(phone.page.locator('[data-t="3"]')).toHaveClass('on');
  await phone.page.click('#sv');
  await expect(phone.page.locator('#minecard')).toContainText('מס׳ 3');
  expect(names(receiver)).toEqual([`${VEST}|3|bag|נועה`, `${VEST}|3|drugs|נועה`, `${BAG}|3|bag|נועה`, `${BAG}|3|drugs|נועה`, `${receiver.config.kits.tisp.name}|3|drugs|נועה`].sort());
});

test('a number that someone holds cannot be saved, and the way to receive it opens with it chosen', async ({ phone, receiver }) => {
  receiver.holds = [...both(VEST, 3, 'נועה'), ...both(BAG, 3, 'נועה')];
  receiver.company.handover = false;
  await phone.start({ role: 'mtb', kits: { mv: '3', ma: '3' }, name: 'יואב' });
  await expect(phone.page.locator('#tk .errbox')).toHaveText('כבר רשום על נועה: דמה 1 מס׳ 3, דמה 2 מס׳ 3. אי אפשר לבחור.');
  expect((await phone.stored()).mine.vest).toBe('');
  await phone.page.click('#got');
  await expect(phone.page.locator('#t-vest')).toHaveValue('3');
  await phone.page.click('#go');
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.holds.every(h => h.by === 'יואב')).toBe(true);
  expect((await phone.stored()).mine).toMatchObject({ vest: '3', aran: '3' });
});

test('one bag that is taken stops the whole choice', async ({ phone, receiver }) => {
  receiver.holds = both(BAG, 2, 'נועה');
  await phone.start({ role: 'mtb', kits: { mv: '2', ma: '2' }, name: 'יואב' });
  await expect(phone.page.locator('#tk .errbox')).toContainText('דמה 2 מס׳ 2');
  expect(receiver.holds.some(h => h.by === 'יואב')).toBe(false);
});

test('names from the sheet are shown as text', async ({ phone, receiver }) => {
  receiver.holds = both(VEST, 1, '<img src=x onerror=alert(1)>');
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await expect(phone.page.locator('#tk')).toContainText('<img src=x');
  await expect(phone.page.locator('#tk img')).toHaveCount(0);
});

test('medics get different numbers without choosing, and the screen says what to write', async ({ browser, phone, receiver }) => {
  await medic(phone, 'auto');
  await expect(phone.page.locator('.bigno')).toHaveText('1');
  await phone.page.click('#ok');
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '1');
  const other = await otherPhone(browser, phone);
  await medic(other, 'auto', 'שירה');
  await expect(other.page.locator('.bigno')).toHaveText('2');
  expect(names(receiver)).toEqual([`${MEDIC}|1|drugs|איתי`, `${MEDIC}|2|drugs|שירה`]);
});

test('a reply that is lost leaves nothing saved, and the next try gets the same number', async ({ phone, receiver }) => {
  receiver.mode = 'loseReply';
  await medic(phone, 'auto');
  await expect(phone.error()).toContainText('אי אפשר לבדוק אם המספר פנוי');
  expect((await phone.stored()).mine.medic).toBe('');
  receiver.mode = 'ok';
  await phone.page.click('#sv');
  await expect(phone.page.locator('.bigno')).toHaveText('1');
});

test('numbers of a lost reply are given back when another one is chosen', async ({ phone, receiver }) => {
  receiver.mode = 'loseReply';
  await phone.start({ role: 'mtb', kits: { mv: '1' }, name: 'נועה' });
  await expect(phone.error()).toBeVisible();
  expect(receiver.holds.filter(h => h.by)).toHaveLength(2);
  receiver.mode = 'ok';
  await phone.page.selectOption('#mv', '2');
  await phone.page.click('#sv');
  await expect(phone.page.locator('#minecard')).toBeVisible();
  expect(receiver.holds.filter(h => h.by).map(h => h.no)).toEqual([2, 2]);
  expect((await phone.stored()).free).toEqual([]);
});

test('the same name on another phone is asked about, and is never taken for the same person', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 4, 'איתי')];
  await medic(phone, 'auto');
  await expect(phone.page.locator('#tk')).toContainText('זה את/ה, בטלפון חדש?');
  await phone.page.click('#notme');
  await expect(phone.error()).toContainText('להוסיף שם משפחה');
  await phone.page.click('#sv');
  await phone.page.click('#me');
  await expect(phone.page.locator('.bigno')).toHaveText('4');
});

test('a number given up with no reception is free for others after reception returns', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.tab('setup');
  await phone.page.check('#off');
  await phone.page.click('#sv');
  await expect(phone.page.getByRole('heading', { name: 'אין עליך ערכה כרגע' })).toBeVisible();
  expect(names(receiver)).toEqual([`${MEDIC}|2|drugs|בודק`]);
  await phone.airplane(false);
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|2|drugs|`]);
});

test('phones from before this version register their number, and the second one with it has to choose again', async ({ browser, phone, receiver }) => {
  receiver.config.holds = undefined;
  await phone.start({ kits: { mm: '2' }, name: 'איתי' });
  const other = await otherPhone(browser, phone);
  await other.start({ kits: { mm: '2' }, name: 'שירה' });
  await expect(other.page.locator('.kit')).toHaveAttribute('data-no', '2');
  expect(receiver.holds).toEqual([]);
  receiver.config.holds = true;
  await phone.reopen();
  await expect.poll(async () => (await phone.stored()).cfg.holds).toBe(true);
  await comeBack(phone);
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|2|drugs|איתי`]);
  await other.reopen();
  await expect.poll(async () => (await other.stored()).cfg.holds).toBe(true);
  await comeBack(other);
  await expect(other.page.locator('main > .note')).toContainText('דמה 4 מס׳ 2: רשום עכשיו על איתי');
  await expect(other.page.locator('.kit')).toHaveCount(0);
});

test('a count under way is finished before its number leaves the phone', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.countAll();
  receiver.holds = [held(MEDIC, 2, 'שירה')];
  await comeBack(phone);
  await phone.page.waitForTimeout(300);
  await expect(phone.page.locator('.kit')).toHaveCount(1);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await comeBack(phone);
  await expect(phone.page.locator('.toast')).toContainText('רשום עכשיו על שירה');
});

test('a number the lead released leaves the phone and says to choose again', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  receiver.holds[0].by = '';
  await comeBack(phone);
  await expect(phone.page.locator('main > .note')).toContainText('שחרר/ה את המספר');
  await phone.tab('setup');
  await expect(phone.page.locator('main > .note')).toContainText('שחרר/ה את המספר');
  await expect(phone.page.locator('#ways')).toBeVisible();
});

test('what was received and not sent yet does not leave the phone', async ({ phone, receiver }) => {
  receiver.holds = both(VEST, 3, 'נועה');
  receiver.company.handover = false;
  await phone.start({ role: 'mtb', kits: { mv: '1' } });
  await phone.page.click('#rc');
  await phone.page.selectOption('#t-vest', '3');
  receiver.mode = 'reject';
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  await comeBack(phone);
  await phone.page.waitForTimeout(300);
  expect((await phone.stored()).mine.vest).toBe('3');
  receiver.mode = 'ok';
  await phone.tab('outbox'); await phone.page.click('#sn');
  await expect.poll(() => receiver.holds.filter(h => h.no === 3).every(h => h.by === 'בודק')).toBe(true);
});

test('a medic receives a kit by the giver\'s name, with a photo, a count and both signatures', async ({ browser, phone, receiver }) => {
  await medic(phone, 'auto');
  await phone.page.click('#ok');
  await expect(phone.page.locator('#minecard')).toContainText('מסרת את הערכה?');
  const other = await otherPhone(browser, phone);
  await medic(other, 'recv', 'שירה');
  await expect(other.page.locator('#fs option')).toHaveText(['—', 'איתי · ערכה 1', 'לא ברשימה']);
  await other.page.click('#go');
  await expect(other.error()).toContainText('לבחור ממי קיבלת');
  await other.page.selectOption('#fs', '1');
  await other.page.click('#go');
  await other.page.setInputFiles('#cam', { name: 'p.png', mimeType: 'image/png', buffer: PHOTO });
  await other.countAll();
  await other.page.click('#go');
  await expect(other.page.locator('#gf')).toHaveValue('איתי');
  await sign(other.page);
  await other.page.click('#go');
  await expect(other.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.log[0]).toMatchObject({ role: 'medic', no: '1', by: 'שירה', ho: { from: 'איתי' } });
  expect(names(receiver)).toEqual([`${MEDIC}|1|drugs|שירה`]);
  receiver.moved = [{ kit: MEDIC, no: '1', to: 'שירה', ts: Date.now() + 1000 }];
  await comeBack(phone);
  await expect(phone.page.locator('main > .note')).toHaveText('דמה 4 מס׳ 1 עברה אל שירה');
});

test('with the handover off a medic only marks from whom the kit came', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 3, 'איתי')];
  receiver.company.handover = false;
  await medic(phone, 'recv', 'שירה');
  await expect(phone.page.locator('main')).toContainText('חותמים על הדף');
  await phone.page.selectOption('#fs', '3');
  await phone.page.click('#go');
  await expect(phone.page.locator('main')).toContainText('רשום עליך: דמה 4 מס׳ 3. הערכה ירדה מאיתי.');
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|3|drugs|שירה`]);
});

test('with no reception a medic receives a kit by its number', async ({ phone, receiver }) => {
  receiver.company.handover = false;
  await phone.start({ kits: { mm: '2' } });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.page.click('#rc');
  await phone.page.selectOption('#fm', '5');
  await expect(phone.page.locator('#tw')).toContainText('רשומה עליך כבר דמה 4 מס׳ 2');
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.reopen();
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '5');
  await phone.airplane(false);
  await expect.poll(() => names(receiver)).toContain(`${MEDIC}|5|drugs|בודק`);
});

test('a script that does not keep numbers leaves settings as they were', async ({ phone, receiver }) => {
  receiver.config.holds = undefined;
  await phone.start({ kits: { mm: '2' } });
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '2');
  await expect(phone.page.locator('#rc')).toHaveCount(0);
  expect(receiver.holds).toEqual([]);
});

test('a medic who becomes the lead gives the number back', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.tab('setup');
  await phone.setup({ role: 'q', kits: {} });
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|2|drugs|`]);
});

test('two open copies of the app keep one number', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  const other = await secondCopy(phone);
  await expect(other.page.locator('.kit')).toHaveAttribute('data-no', '2');
  await comeBack(phone);
  expect(names(receiver)).toEqual([`${MEDIC}|2|drugs|בודק`]);
});

/** Opens the lead's screen with three people on the list. */
async function lead(phone, receiver) {
  const now = new Date().toISOString();
  receiver.holds = [
    held(MEDIC, 4, 'איתי', { counted: now, problems: [{ sub: '', drug: 'פריט א', status: 'חסר', count: 2, std: 9 }] }),
    ...both(VEST, 1, 'נועה').map(h => ({ ...h, loc: 'אתר ב', counted: h.part === 'drugs' ? now : '' })),
    held(BAG, 1, 'נועה', { loc: 'אתר ב', counted: now, problems: [{ sub: '', drug: 'פריט ב', status: 'פג תוקף', count: 19, std: 19 }] }),
    held(MEDIC, 5, 'שירה', { loc: 'אתר ב' }),
  ];
  await phone.start({ role: 'q', kits: {} });
  await phone.tab('company');
  await expect(phone.page.locator('.person')).toHaveCount(3);
}

test('the lead sees people by name, with their place and what is wrong', async ({ phone, receiver }) => {
  await lead(phone, receiver);
  const people = phone.page.locator('.person');
  await expect(people.nth(0)).toContainText('איתי · 📍 אתר א');
  await expect(people.nth(0)).toContainText('חסר: פריט א, 2 מתוך 9');
  await expect(people.nth(1)).toContainText('דמה 1 מס׳ 1 · סמים של דמה 2 מס׳ 1');
  await expect(people.nth(1)).toContainText('פג תוקף: פריט ב, בדמה 2');
  await expect(people.nth(2)).toContainText('עוד לא נספר');
  await phone.page.fill('#hf-n', 'שיר');
  await expect(people).toHaveCount(1);
  await phone.page.fill('#hf-n', '');
  await phone.page.check('#hb');
  await expect(people).toHaveCount(2);
});

test('the lead sees the same people by place', async ({ phone, receiver }) => {
  await lead(phone, receiver);
  await phone.page.click('[data-hv="place"]');
  await expect(phone.page.locator('#hr h3')).toHaveText(['📍 אתר א', '📍 אתר ב']);
  await expect(phone.page.locator('.person')).toHaveCount(3);
});

test('the lead releases a number after a question', async ({ phone, receiver }) => {
  await lead(phone, receiver);
  await phone.page.click('[data-hv="no"]');
  const row = phone.page.locator('#hr .line').filter({ hasText: 'נועה' }).first();
  await row.getByRole('button').click();
  await expect(phone.page.locator('#rq')).toContainText('לשחרר את דמה 1 מס׳ 1 מנועה?');
  await phone.page.click('#rn');
  await expect(phone.page.locator('#rq')).toHaveCount(0);
  await row.getByRole('button').click();
  await phone.page.click('#ry');
  await expect(phone.page.locator('.toast')).toContainText('המספר שוחרר');
  expect(receiver.lead.at(-1)).toMatchObject({ action: 'leadFree', kit: VEST, no: 1, parts: ['drugs', 'bag'], from: 'נועה' });
  await expect(phone.page.locator('#hr .line').first()).toHaveText('1 · פנוי');
});

test('a new activation forgets numbers that were given up in the one before', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.page.evaluate(key => { const s = JSON.parse(localStorage.getItem(key)); s.free = [{ k: 'medic', no: '3', part: 'drugs' }]; localStorage.setItem(key, JSON.stringify(s)); }, STORE);
  await phone.close();
  Object.assign(receiver.company.activation, { id: 'new', at: Date.now() });
  receiver.holds = [];
  await phone.open();
  await expect(phone.page.locator('main .note').first()).toContainText('התחילה הפעלה חדשה');
  expect((await phone.stored()).free).toEqual([]);
  expect(receiver.holds).toEqual([]);
});

test('a kit that was received and given up before its report arrived does not stay with this medic', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 5, 'איתי')];
  receiver.company.handover = false;
  await medic(phone, 'recv', 'שירה');
  await phone.page.selectOption('#fs', '5');
  receiver.mode = 'reject';
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.tab('setup');
  await phone.page.check('#off');
  await phone.page.click('#sv');
  await comeBack(phone);
  await phone.page.waitForTimeout(300);
  expect((await phone.stored()).free).toHaveLength(1);
  receiver.mode = 'ok';
  await phone.tab('outbox'); await phone.page.click('#sn');
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|5|drugs|`]);
});

test('a phone whose first storage was lost is still the same phone for the sheet', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.page.waitForTimeout(300);
  await phone.page.evaluate(() => localStorage.clear());
  await phone.reopen();
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '2');
  await comeBack(phone);
  await phone.page.waitForTimeout(300);
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '2');
  expect(receiver.holds).toHaveLength(1);
});

test('a number changed in one open copy changes in the other, and only one stays taken', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  const other = await secondCopy(phone);
  await expect(other.page.locator('.kit')).toHaveAttribute('data-no', '2');
  await phone.tab('setup');
  await phone.setup({ kits: { mm: '5' } });
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '5');
  await comeBack(other);
  await expect(other.page.locator('.kit')).toHaveAttribute('data-no', '5');
  await other.page.waitForTimeout(300);
  expect(names(receiver).filter(n => n.endsWith('בודק'))).toEqual([`${MEDIC}|5|drugs|בודק`]);
  expect((await phone.stored()).mine.medic).toBe('5');
});

test('a number whose reply was lost is given back when the medic takes none', async ({ phone, receiver }) => {
  receiver.mode = 'loseReply';
  await medic(phone, 'auto');
  await expect(phone.error()).toBeVisible();
  expect(names(receiver)).toEqual([`${MEDIC}|1|drugs|איתי`]);
  receiver.mode = 'ok';
  await phone.page.check('#off');
  await phone.page.click('#sv');
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|1|drugs|`]);
});

test('numbers asked for just before the app was closed are given back', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1' }, name: 'נועה' });
  await phone.tab('setup');
  receiver.mode = 'loseReply';
  await phone.page.selectOption('#mv', '3');
  await phone.page.evaluate(() => { window.fetch = (real => (u, o) => { real(u, o).catch(() => {}); return new Promise(() => {}); })(window.fetch); document.querySelector('#sv').click(); });
  await expect.poll(() => receiver.holds.filter(h => h.by && h.no === 3).length).toBe(2);
  receiver.mode = 'ok';
  await phone.page.evaluate(() => { const s = JSON.parse(localStorage['sfira.v3']); s.free.forEach(f => { f.asked -= 90e3; }); s.freeAt += 1; localStorage['sfira.v3'] = JSON.stringify(s); }); // as if opened later
  await phone.reopen();
  await expect.poll(() => receiver.holds.filter(h => h.by).map(h => h.no)).toEqual([1, 1]);
  expect((await phone.stored()).mine.vest).toBe('1');
});

test('a medic who changes to another kit with no number gets a new number', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '1' } });
  await phone.tab('setup');
  await phone.page.click('#chg');
  await phone.page.click('[data-own="auto"]');
  await phone.page.click('#sv');
  await expect(phone.page.locator('.bigno')).toHaveText('2');
  expect(names(receiver)).toEqual([`${MEDIC}|1|drugs|`, `${MEDIC}|2|drugs|בודק`]);
});

test('a number with an open count cannot be given up before the count is finished', async ({ phone }) => {
  await phone.start({ kits: { mm: '2' } });
  await phone.countAll();
  await phone.tab('setup');
  await phone.page.click('#chg');
  await phone.page.check('#off');
  await phone.page.click('#sv');
  await expect(phone.error()).toContainText('יש ספירה פתוחה של דמה 4 מס׳ 2');
  expect((await phone.stored()).mine.medic).toBe('2');
});

test('receiving from one person ticks only what that person holds', async ({ phone, receiver }) => {
  receiver.holds = [held(VEST, 3, 'דנה'), held(VEST, 3, 'נועם', { part: 'bag' })];
  receiver.company.handover = false;
  await phone.start({ role: 'mtb', kits: { mv: '3' }, name: 'יואב' });
  await phone.page.click('#got');
  await expect(phone.page.locator('#t-vest-drugs')).toBeChecked();
  await expect(phone.page.locator('#t-vest-bag')).not.toBeChecked();
});

test('settings can be changed and a number given up after the clock was moved back', async ({ phone, receiver }) => {
  await phone.open();
  await phone.page.clock.setFixedTime(new Date(Date.now() + 24 * 3600e3));
  await phone.start({ kits: { mm: '2' } });
  await phone.page.clock.setFixedTime(new Date());
  await phone.tab('setup');
  await phone.page.fill('#nm', 'גל');
  await phone.page.click('#sv');
  await expect(phone.page.locator('.kit')).toBeVisible();
  expect((await phone.stored()).name).toBe('גל');
  receiver.mode = 'loseReply';
  await phone.tab('setup');
  await phone.page.check('#off');
  await phone.page.click('#sv');
  await expect.poll(async () => (await phone.stored()).mine.medic).toBe('');
  receiver.mode = 'ok';
  await comeBack(phone);
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|2|drugs|`]);
});

test('a kit just received stays, also when an earlier free number is given back', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 5, 'איתי')];
  receiver.company.handover = false;
  receiver.mode = 'loseReply';
  await medic(phone, 'auto', 'שירה');
  await expect(phone.error()).toBeVisible();
  receiver.mode = 'ok';
  await phone.page.click('[data-own="recv"]');
  await phone.page.click('#sv');
  await phone.page.selectOption('#fs', '5');
  receiver.mode = 'loseReply';
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.tab('count');
  receiver.mode = 'reject';
  await comeBack(phone);
  await phone.page.waitForTimeout(400);
  expect(names(receiver)).toContain(`${MEDIC}|5|drugs|שירה`);
  receiver.mode = 'ok';
  await phone.tab('outbox'); await phone.page.click('#sn');
  await phone.tab('count'); await comeBack(phone);
  await expect.poll(() => names(receiver)).toEqual([`${MEDIC}|1|drugs|`, `${MEDIC}|5|drugs|שירה`]);
});

test('settings open in one copy do not undo a number changed in the other', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '2' }, name: 'נועה' });
  const other = await secondCopy(phone);
  await other.tab('setup');
  await expect(other.page.locator('#mv')).toHaveValue('2');
  await phone.tab('setup');
  await phone.page.selectOption('#mv', '3');
  await phone.page.click('#sv');
  await expect(phone.page.locator('.kit').first()).toHaveAttribute('data-no', '3');
  await comeBack(other);
  await expect(other.page.locator('#mv')).toHaveValue('3');
  await other.page.click('#st button[data-s="אתר ב"]');
  await other.page.click('#sv');
  await expect(other.page.locator('.kit').first()).toHaveAttribute('data-no', '3');
  expect((await other.stored()).site).toBe('אתר ב');
  expect(receiver.holds.filter(h => h.by).map(h => h.no)).toEqual([3, 3]);
});

test('another open copy does not give back a number that is being asked for', async ({ phone, receiver }) => {
  await phone.start({ kits: { mm: '2' } });
  const other = await secondCopy(phone);
  await phone.page.evaluate(() => { window.fetch = (real => (u, o) => { real(u, o).catch(() => {}); return new Promise(() => {}); })(window.fetch); });
  await phone.tab('setup');
  await phone.page.click('#chg');
  await phone.page.click('[data-own="auto"]');
  await phone.page.click('#sv');
  await expect.poll(() => names(receiver)).toContain(`${MEDIC}|1|drugs|בודק`);
  await comeBack(other);
  await other.page.waitForTimeout(400);
  expect(names(receiver)).toContain(`${MEDIC}|1|drugs|בודק`);
});

test('a new activation during a handover says to finish it before saving another number', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 5, 'איתי')];
  await medic(phone, 'recv', 'שירה');
  await phone.page.selectOption('#fs', '5');
  await phone.page.click('#go');
  await expect(phone.page.locator('#cam')).toBeAttached();
  receiver.company = { ...receiver.company, activation: { id: 'next', at: Date.now() } };
  await phone.tab('setup');
  await phone.page.uncheck('#off');
  await phone.page.click('[data-own="auto"]');
  await phone.page.click('#sv');
  await expect(phone.error()).toBeVisible();
  await phone.page.waitForTimeout(300);
  await phone.page.click('#sv');
  await expect(phone.error()).toContainText('קודם לסיים או לבטל');
});
