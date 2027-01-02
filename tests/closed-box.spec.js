const { test, expect, month, STORE } = require('./support/app');

const NOTE = 'לבקש ארגז חדש במקום הדמה';
/** Makes the invented box one that is never opened. @param {object} receiver */
function closeBox(receiver) { const c = structuredClone(receiver.config); c.kits.tisp.groups[0].closed = NOTE; receiver.config = c; }
/** Opens the box's count from the storage screen, where it can be sent alone. @param {object} phone @returns {object} Locator of its card. */
async function openAlone(phone) {
  await phone.start({ role: 'q', kits: {}, byNumber: true });
  await phone.page.click('.tbtn[data-k="tisp"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.click('#one');
  return phone.page.locator('.kit');
}

test.beforeEach(({ receiver }) => closeBox(receiver));

test('a closed box asks only for its state, never for its contents', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', mt: '3' } });
  const box = phone.page.locator('.kit[data-kit="tisp"]');
  await expect(box.locator('.bst')).toHaveText(['נמצא וסגור', 'נמסר לצוות אחר', 'נפתח או ניזוק']);
  await expect(box.locator('.cnt, .sealno')).toHaveCount(0);
  await expect(box.locator('.sexp')).toBeHidden();
});

test('a closed box that is there needs its expiry and is reported whole', async ({ phone, receiver }) => {
  const box = await openAlone(phone);
  await phone.send();
  await expect(phone.error()).toContainText('מה מצב הארגז?');
  await box.locator('.bst[data-s="yes"]').click();
  await phone.send();
  await expect(phone.error()).toContainText('חסר תוקף לארגז');
  await box.locator('.sexp').fill(month(24));
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows).toEqual([{ sub: '', drug: 'פריט ג', tak: 23, count: 23, batch: '', exp: month(24), status: 'תקין', reason: 'ארגז סגור, לא נפתח' }]);
});

test('a closed box past its expiry is marked and needs no reason', async ({ phone, receiver }) => {
  const box = await openAlone(phone);
  await box.locator('.bst[data-s="yes"]').click();
  await box.locator('.sexp').fill(month(-1));
  await expect(box.locator('.sflag .msg')).toHaveText('פג תוקף');
  await expect(box.locator('.whyt')).toBeHidden();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0]).toMatchObject({ count: 23, status: 'פג תוקף', reason: 'ארגז סגור, לא נפתח' });
});

test('a count of a closed box left open in version 28 is restored, and no longer asks for a reason', async ({ phone, receiver }) => {
  await openAlone(phone);
  await phone.page.evaluate(([k, exp]) => { const s = JSON.parse(localStorage.getItem(k));
    s.draft['tisp-3'] = { v: ['אתר ב', exp, '', ''], s: ['yes'], l: [], b: [], f: {}, ts: Date.now(), cv: s.cfgV }; localStorage.setItem(k, JSON.stringify(s)); }, [STORE, month(-1)]);
  await phone.reopen();
  await phone.page.click('.tbtn[data-k="tisp"]');
  await phone.page.click('#ch button[data-i="3"]');
  await phone.page.click('#one');
  await expect(phone.page.locator('.draft')).toBeVisible();
  await expect(phone.page.locator('.sflag .msg')).toHaveText('פג תוקף');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0]).toMatchObject({ loc: 'אתר ב', rows: [{ count: 23, exp: month(-1), status: 'פג תוקף' }] });
});

test('a box given to another team is reported missing, and says what to do', async ({ phone, receiver }) => {
  const box = await openAlone(phone);
  await box.locator('.bst[data-s="yes"]').click();
  await box.locator('.sexp').fill(month(-1)); // must not be reported once the box is said to be gone
  await box.locator('.bst[data-s="given"]').click();
  await expect(box).toContainText(`${NOTE}. עד אז הארגז רשום כחסר.`);
  await expect(box.locator('.sexp')).toBeHidden();
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0]).toMatchObject({ count: 0, exp: '', status: 'חסר', reason: 'הארגז נמסר לצוות אחר' });
});

test('an opened box is reported for checking, with no count', async ({ phone, receiver }) => {
  const box = await openAlone(phone);
  await box.locator('.bst[data-s="no"]').click();
  await expect(box).toContainText('לא צריך לספור');
  await phone.send();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].rows[0]).toMatchObject({ count: 0, status: 'בבדיקה' });
});

test('the next box does not start with the expiry of one that was given away', async ({ phone }) => {
  /** Answers about the box, sends, and opens its count again. The box stays marked. @param {string} state */
  const report = async state => {
    await phone.page.click(`.bst[data-s="${state}"]`);
    await phone.send();
    await expect(phone.saved()).toBeVisible();
    await phone.page.click('#back');
    await phone.page.click('#one');
  };
  await openAlone(phone);
  await phone.page.locator('.sexp').evaluate((e, v) => { e.value = v; }, month(24));
  await report('yes');
  await expect(phone.page.locator('.sexp')).toHaveValue(month(24));
  await report('given');
  await expect(phone.page.locator('.sexp')).toHaveValue('');
});

test('an unfinished answer about a box survives closing the app with no reception', async ({ phone, receiver }) => {
  await phone.start({ role: 'mtb', kits: { mv: '1', mt: '3' } });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.page.click('.bst[data-s="given"]');
  await phone.reopen();
  await expect(phone.page.locator('.bst.on')).toHaveText('נמסר לצוות אחר');
  await expect(phone.page.locator('.note[data-n="given"]')).toBeVisible();
  expect(receiver.log).toEqual([]);
});
