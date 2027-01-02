const { test, expect, month, STORE } = require('./support/app');

const SAVED_ON_PHONE = 'שמור בטלפון. יישלח כשתהיה קליטה והאפליקציה פתוחה.';

/** Saves one report at standard in airplane mode. @param {object} phone Side effects: leaves it waiting on the phone. */
async function countOffline(phone) {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
}

test('the app opens with no reception', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('#net')).toHaveText('ללא קליטה');
});

test('a count made with no reception is saved, survives closing the app, and is sent once when reception returns', async ({ phone, receiver }) => {
  await countOffline(phone);
  await expect(phone.page.locator('#sst')).toHaveText(SAVED_ON_PHONE);
  const [report] = await phone.pending();

  await phone.reopen();
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('1 דיווחים ממתינים');
  expect(receiver.log).toHaveLength(0);

  await phone.airplane(false);
  await expect(phone.page.locator('#obc')).toBeEmpty();
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('הכל נשלח ✓');
  expect(receiver.log.map(r => r.id)).toEqual([report.id]);
  expect(receiver.log[0]).toMatchObject({ by: 'בודק', role: 'medic', no: '2', loc: 'אתר א' });
  expect(receiver.log[0].rows[0]).toMatchObject({ drug: 'פריט א', count: 9, exp: month(24), status: 'תקין' });

  await phone.reopen();
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toHaveText('אין מה לשלוח');
  // The receiver drops duplicates, so count what the app sent, not only what was logged.
  expect(receiver.posts).toEqual([[report.id]]);
});

test('the place can be changed with no reception, and a new number cannot', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.tab('setup');
  await phone.setup({ kits: { mm: '5' }, site: 'אתר ב' });
  await expect(phone.error()).toHaveText('לא נשמר. אין קליטה, ולכן אי אפשר לבדוק אם המספר פנוי. לנסות שוב כשיש קליטה.');
  await phone.reopen(); await phone.openCount();
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '2');
  await phone.tab('setup');
  await phone.setup({ kits: {}, site: 'אתר ב' });
  await phone.reopen(); await phone.openCount();
  expect((await phone.stored()).site).toBe('אתר ב');
  await expect(phone.page.locator('.kit')).toHaveAttribute('data-no', '2');
});

test('reports saved in airplane mode are sent on the next opening with reception', async ({ phone, receiver }) => {
  await countOffline(phone);
  await phone.close();
  await phone.airplane(false);
  expect(receiver.log).toHaveLength(0);
  await phone.open();
  await expect.poll(() => receiver.log.length).toBe(1);
  await expect(phone.page.locator('#obc')).toBeEmpty();
});

test('several offline counts of one kit are all kept, in order', async ({ phone, receiver }) => {
  await countOffline(phone);
  await phone.tab('count');
  await phone.countAll();
  await phone.row('פריט א').locator('.cnt').fill('8');
  await phone.row('פריט א').locator('.whyt').fill('נבדק שוב');
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.map(r => r.rows[0].count)).toEqual([9, 8]);
});

test('a lost reply is resent and logged once', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'loseReply';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText(SAVED_ON_PHONE);
  expect(receiver.log).toHaveLength(1);
  expect(await phone.pending()).toHaveLength(1);

  receiver.mode = 'ok';
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toHaveText('נשלחו 1 ✓');
  expect(receiver.log).toHaveLength(1);
  expect(await phone.pending()).toHaveLength(0);
});

test('reception but no answer from the sheet keeps the report waiting', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect(phone.page.locator('#sst')).toHaveText(SAVED_ON_PHONE);
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toHaveText('השליחה נכשלה. ננסה שוב כשיש קליטה.');
  expect(await phone.pending()).toHaveLength(1);
});

test('a report the sheet refuses is not marked as sent', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'reject';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText(SAVED_ON_PHONE);
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toHaveText('השרת דחה: שגיאת בדיקה');
  expect(await phone.pending()).toHaveLength(1);
});

test('"arrived" appears only after the sheet confirms, and a second send does not overlap', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'hold';
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.posts.length).toBe(1);
  await expect(phone.page.locator('#sst')).toHaveText('שולח לגיליון…');
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  receiver.release();
  await expect(phone.page.locator('#sst')).toHaveText('הגיע לגיליון ✓');
  expect(receiver.posts).toHaveLength(1);
});

test('a long queue is sent in batches of 40 with nothing lost', async ({ phone, receiver }) => {
  receiver.config.kits.medic.n = 45;
  await phone.start({ role: 'q', kits: {}, byNumber: true });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#sa');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect(phone.page.locator('#obc')).toHaveText('45');

  await phone.airplane(false);
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.posts.map(p => p.length)).toEqual([40, 5]);
  expect(new Set(receiver.log.map(r => r.no)).size).toBe(45);
});

test('the second copy on the phone restores everything when localStorage is lost', async ({ phone, receiver }) => {
  await countOffline(phone);
  await phone.page.evaluate(() => localStorage.clear());
  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('1');
  await expect(phone.page.locator('#go')).toBeVisible();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('the second copy restores a report missing from localStorage', async ({ phone }) => {
  await countOffline(phone);
  await phone.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.records = []; localStorage.setItem(k, JSON.stringify(s)); }, STORE);
  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('1');
});

test('when the phone cannot save, the app says so and the count can be retried', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.countAll();
  await phone.page.evaluate(() => {
    window.realSet = Storage.prototype.setItem; window.realPut = IDBObjectStore.prototype.put;
    Storage.prototype.setItem = IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא נשמר. הטלפון לא הצליח לשמור');
  await expect(phone.saved()).toHaveCount(0);
  await expect(phone.page.locator('#obc')).toBeEmpty();

  await phone.page.evaluate(() => { Storage.prototype.setItem = window.realSet; IDBObjectStore.prototype.put = window.realPut; });
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  expect(await phone.pending()).toHaveLength(1);
});

test('an unfinished count is restored after the app closes', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.row('פריט א').locator('.cnt').fill('4');
  await phone.row('פריט א').locator('.whyt').fill('נשבר');
  await phone.reopen();
  await expect(phone.page.locator('.draft')).toContainText('שוחזרה ספירה שלא נשלחה');
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('4');
  await expect(phone.row('פריט א').locator('.whyt')).toHaveValue('נשבר');
  await phone.page.locator('.draft button').click();
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('');
});

test('an unfinished count older than 12 hours is not restored', async ({ phone }) => {
  await phone.start();
  await phone.row('פריט א').locator('.cnt').fill('4');
  await phone.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); Object.values(s.draft).forEach(d => { d.ts -= 13 * 3600e3; }); localStorage.setItem(k, JSON.stringify(s)); }, STORE);
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible();
  await expect(phone.page.locator('.draft')).toHaveCount(0);
  await expect(phone.row('פריט א').locator('.cnt')).toHaveValue('');
});

test('only the reports the sheet confirms are marked as sent', async ({ phone, receiver }) => {
  await countOffline(phone);
  await phone.tab('count');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  receiver.mode = 'partial';
  await phone.airplane(false);
  await expect(phone.page.locator('#obc')).toHaveText('1');
  const { records } = await phone.stored();
  expect(records.map(r => r.sent)).toEqual([true, false]);
});

test('clearing old reports never removes one that was not sent', async ({ phone, receiver }) => {
  await countOffline(phone);
  await phone.page.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)), [r] = s.records;
    s.records = Array.from({ length: 450 }, (_, i) => ({ ...r, id: 'r' + i, sent: i >= 45 }));
    localStorage.setItem(k, JSON.stringify(s));
  }, STORE);
  await phone.reopen();
  receiver.mode = 'partial';
  await phone.airplane(false);
  await expect.poll(async () => (await phone.stored()).records.length).toBeLessThan(400);
  const waiting = (await phone.pending()).map(r => r.id);
  const confirmed = receiver.log.map(r => r.id);
  expect(confirmed.length).toBeLessThan(5);
  for (let i = 0; i < 45; i++) if (!confirmed.includes('r' + i)) expect(waiting).toContain('r' + i);
});

for (const [copy, block] of [
  ['localStorage', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }],
  ['IndexedDB', () => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; }],
]) {
  test(`a report is saved and survives closing the app when ${copy} fails`, async ({ phone }) => {
    await phone.start();
    await phone.readyForOffline();
    await phone.airplane(true);
    await phone.countAll();
    await phone.page.evaluate(block);
    await phone.send();
    await expect(phone.saved()).toBeVisible();
    await phone.reopen();
    await expect(phone.page.locator('#obc')).toHaveText('1');
  });
}

for (const [trigger, fire] of [
  ['every 60 seconds', page => page.clock.runFor(61_000)],
  ['on returning to the app', page => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))],
]) {
  test(`waiting reports are retried ${trigger}`, async ({ phone, receiver, context }) => {
    await context.clock.install();
    await phone.start();
    receiver.mode = 'down';
    await phone.countAll();
    await phone.send();
    await expect(phone.page.locator('#sst')).toHaveText(SAVED_ON_PHONE);
    receiver.mode = 'ok';
    expect(receiver.log).toHaveLength(0);
    await fire(phone.page);
    await expect.poll(() => receiver.log.length).toBe(1);
  });
}

test('the app opens from the stored copy when reception is too weak to answer', async ({ phone, app }) => {
  await phone.start();
  await phone.readyForOffline();
  app.stalled = true;
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible({ timeout: 10_000 });
});
