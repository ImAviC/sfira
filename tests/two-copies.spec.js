const { test, expect, month, STORE, secondCopy } = require('./support/app');

/** Makes every localStorage write in a page fail, as on a full phone. Runs inside the page. */
const blockLocalStorage = () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; };

/**
 * Opens the app twice on one phone, in airplane mode.
 * @param {object} phone - The first copy, already set up when this returns.
 * @returns {Promise<object>} The second copy, sharing the first one's storage.
 */
async function openTwiceOffline(phone) {
  await phone.start();
  await phone.readyForOffline();
  const other = await secondCopy(phone);
  await phone.airplane(true);
  return other;
}

/** Saves one report at standard. @param {object} copy Side effects: leaves the report waiting on the phone. */
async function saveReport(copy) {
  await copy.countAll();
  await copy.send();
  await expect(copy.saved()).toBeVisible();
}

test('reports saved in two open copies of the app are both kept and sent', async ({ phone, receiver }) => {
  const other = await openTwiceOffline(phone);
  await saveReport(other);
  await other.close();
  await saveReport(phone);
  expect(await phone.pending()).toHaveLength(2);

  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('2');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(2);
  const times = receiver.log.map(r => r.ts);
  expect(times).toEqual([...times].sort());
});

test('an unfinished count in one copy does not erase a report saved in the other', async ({ phone }) => {
  const other = await openTwiceOffline(phone);
  await saveReport(other);
  await other.close();
  await phone.row('פריט א').locator('.cnt').fill('4');
  expect(await phone.pending()).toHaveLength(1);
  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('1');
});

test('the second stored copy also keeps the reports of both open copies', async ({ phone }) => {
  const other = await openTwiceOffline(phone);
  for (const copy of [phone, other]) await copy.page.evaluate(blockLocalStorage);
  await saveReport(other);
  await other.close();
  await saveReport(phone);
  expect(await phone.pending()).toHaveLength(0);
  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('2');
});

test('a report sent by one copy stays sent when the other copy saves', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await saveReport(phone);
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  const other = await secondCopy(phone);
  receiver.mode = 'ok';
  await other.tab('outbox');
  await other.page.click('#sn');
  await expect.poll(async () => (await phone.pending()).length).toBe(0);
  await other.close();

  await phone.tab('count');
  await phone.row('פריט א').locator('.cnt').fill('4');
  const { records } = await phone.stored();
  expect(records.map(r => r.sent)).toEqual([true]);
  await expect(phone.page.locator('#obc')).toBeEmpty();
});

test('a failed save removes only its own report, not one from the other copy', async ({ phone }) => {
  const other = await openTwiceOffline(phone);
  await saveReport(other);
  await other.close();
  await phone.countAll();
  await phone.page.evaluate(() => {
    window.realSet = Storage.prototype.setItem; window.realPut = IDBObjectStore.prototype.put;
    Storage.prototype.setItem = IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא נשמר');
  await expect(phone.page.locator('#obc')).toHaveText('1');

  await phone.page.evaluate(() => { Storage.prototype.setItem = window.realSet; IDBObjectStore.prototype.put = window.realPut; });
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  expect(await phone.pending()).toHaveLength(2);
});

test('kits reported together in one copy do not erase a report saved in the other', async ({ phone }) => {
  await phone.start({ role: 'q', kits: {}, byNumber: true });
  await phone.readyForOffline();
  const other = await secondCopy(phone);
  await phone.airplane(true);
  for (const [copy, no] of [[other, 1], [phone, 2]]) {
    await copy.page.click('.tbtn[data-k="medic"]');
    await copy.page.click(`#ch button[data-i="${no}"]`);
    await copy.page.fill('#be', month(24));
    await copy.page.click('#bulk');
    await expect(copy.page.locator('.toast')).toContainText('נשמרו 1 ערכות');
  }
  expect((await phone.pending()).map(r => String(r.no))).toEqual(['1', '2']);
});

test('a save that was stored but not confirmed is not duplicated by the retry', async ({ phone }) => {
  await phone.start();
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.countAll();
  await phone.page.evaluate(() => {
    const set = Storage.prototype.setItem, put = IDBObjectStore.prototype.put;
    const fail = () => { throw new DOMException('unconfirmed', 'UnknownError'); };
    Storage.prototype.setItem = function (k, v) { set.call(this, k, v); fail(); };
    IDBObjectStore.prototype.put = fail;
    window.repair = () => { Storage.prototype.setItem = set; IDBObjectStore.prototype.put = put; };
  });
  await phone.send();
  await expect(phone.error()).toContainText('לא נשמר');
  expect(await phone.pending()).toHaveLength(1);
  await phone.page.evaluate(() => window.repair());
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  expect(await phone.pending()).toHaveLength(1);
});

test('a copy left open sends a report the other copy saved', async ({ phone, receiver }) => {
  const other = await openTwiceOffline(phone);
  await saveReport(other);
  await other.close();
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('1 דיווחים ממתינים');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
  await expect(phone.page.locator('#obc')).toBeEmpty();
});

test('a copy that shows nothing waiting still sends what the other copy saved', async ({ phone, receiver }) => {
  const other = await openTwiceOffline(phone);
  await phone.tab('outbox');
  await saveReport(other);
  await other.close();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
});

test('a report confirmed while old ones are cleared does not return as waiting', async ({ phone, receiver }) => {
  await openTwiceOffline(phone).then(other => other.close());
  await saveReport(phone);
  // One waiting report older than 450 sent ones, in both stored copies, so confirming it also clears it.
  await phone.page.evaluate(async k => {
    const s = JSON.parse(localStorage.getItem(k)), [r] = s.records;
    s.records = [r, ...Array.from({ length: 450 }, (_, i) => ({ ...r, id: 'r' + i, sent: true, ts: new Date(Date.parse(r.ts) + 1000 + i).toISOString() }))];
    localStorage.setItem(k, JSON.stringify(s));
    const db = await new Promise(ok => { const q = indexedDB.open('sfira', 1); q.onsuccess = () => ok(q.result); });
    await new Promise(ok => { const x = db.transaction('s', 'readwrite'); x.objectStore('s').put(JSON.stringify(s), k); x.oncomplete = ok; });
    db.close();
  }, STORE);
  await phone.reopen();
  await expect(phone.page.locator('#obc')).toHaveText('1');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
  await phone.tab('outbox');
  await expect(phone.page.locator('main')).toContainText('הכל נשלח ✓');
  // A save rewrites both copies, so a report that came back from the second copy would show here.
  await phone.tab('count');
  await phone.countAll();
  await phone.airplane(true);
  await phone.send();
  await expect(phone.saved()).toBeVisible();
  await expect(phone.page.locator('#obc')).toHaveText('1');
});
