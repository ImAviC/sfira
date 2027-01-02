const { test, expect, month } = require('./support/app');

/** Fills in the count again and saves one more report. @param {object} phone Side effects: stores a report and may send it. */
async function countAgain(phone) {
  await phone.tab('count');
  await phone.countAll();
  await phone.send();
  await expect(phone.saved()).toBeVisible();
}

/**
 * Reports many kits at once in airplane mode.
 * @param {object} phone @param {object} receiver @param {number} n - How many reports to leave waiting.
 * Side effects: changes the invented lists and stores the reports.
 */
async function waitingReports(phone, receiver, n) {
  receiver.config.kits.medic.n = n;
  await phone.start({ role: 'q', kits: {}, byNumber: true });
  await phone.readyForOffline();
  await phone.airplane(true);
  await phone.page.click('.tbtn[data-k="medic"]');
  await phone.page.click('#sa');
  await phone.page.fill('#be', month(24));
  await phone.page.click('#bulk');
  await expect(phone.page.locator('#obc')).toHaveText(String(n));
}

test('a send that gets no answer ends after a minute and the next one goes out', async ({ phone, receiver, context }) => {
  await context.clock.install();
  await phone.start();
  receiver.stalled = true;
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toHaveText('שולח לגיליון…');
  await phone.page.clock.runFor(61_000);
  await expect(phone.page.locator('#sst')).toHaveText('שמור בטלפון. יישלח כשתהיה קליטה והאפליקציה פתוחה.');
  expect(await phone.pending()).toHaveLength(1);

  receiver.stalled = false;
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toHaveText('נשלחו 1 ✓');
  expect(receiver.log).toHaveLength(1);
});

test('a reply that arrives after the time limit does not duplicate the report', async ({ phone, receiver, context }) => {
  await context.clock.install();
  await phone.start();
  receiver.mode = 'hold';
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.posts.length).toBe(1);
  await phone.page.clock.runFor(61_000);
  await expect(phone.page.locator('#sst')).toHaveText('שמור בטלפון. יישלח כשתהיה קליטה והאפליקציה פתוחה.');
  receiver.release();
  receiver.mode = 'ok';
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.log).toHaveLength(1);
});

test('after a send that ran out of time, fewer reports go in each request', async ({ phone, receiver, context }) => {
  await context.clock.install();
  await waitingReports(phone, receiver, 45);
  receiver.mode = 'hold';
  await phone.airplane(false);
  await expect.poll(() => receiver.posts.map(p => p.length)).toEqual([40]);
  receiver.mode = 'ok';
  await phone.page.clock.runFor(61_000);
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.posts.map(p => p.length)).toEqual([40, 10, 20, 15]);
  expect(new Set(receiver.log.map(r => r.no)).size).toBe(45);
});

test('more than 40 waiting reports all go out at once', async ({ phone, receiver }) => {
  await waitingReports(phone, receiver, 95);
  await phone.airplane(false);
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.posts.map(p => p.length)).toEqual([40, 40, 15]);
  expect(new Set(receiver.log.map(r => r.id)).size).toBe(95);
});

test('a report the sheet does not confirm is tried once in each send and does not hold up the rest', async ({ phone, receiver }) => {
  await waitingReports(phone, receiver, 45);
  receiver.mode = 'partial';
  await phone.airplane(false);
  await expect(phone.page.locator('#obc')).toHaveText('43');
  expect(receiver.posts.map(p => p.length)).toEqual([40, 5]);
});

test('a report saved while another is being sent goes out right after it', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'hold';
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.posts.length).toBe(1);
  await countAgain(phone);
  receiver.mode = 'ok';
  receiver.release();
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.posts.map(p => p.length)).toEqual([1, 1]);
});

test('a report is not sent before the phone confirms its save, even while another send is going on', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'hold';
  await phone.countAll();
  await phone.send();
  await expect.poll(() => receiver.posts.length).toBe(1);
  await phone.tab('count');
  await phone.countAll();
  await phone.page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    // The second copy never answers, so the save is given up only after a while.
    IDBDatabase.prototype.transaction = () => ({ objectStore: () => ({ get: () => ({}) }) });
  });
  await phone.send();
  receiver.mode = 'ok';
  receiver.release();
  await expect(phone.error()).toContainText('הטלפון לא הצליח לשמור');
  expect(receiver.posts.map(p => p.length)).toEqual([1]);
});

test('a photo that gets no answer does not keep the next ones waiting for good', async ({ phone, receiver, context }) => {
  await context.clock.install();
  await phone.start();
  await phone.page.evaluate(() => new Promise((ok, no) => {
    const q = indexedDB.open('sfira', 1);
    q.onsuccess = () => {
      const x = q.result.transaction('s', 'readwrite');
      x.objectStore('s').put({ id: 'p1', ho: 'h1', ts: Date.now(), data: 'data:image/jpeg;base64,AA==' }, 'photo:p1');
      x.oncomplete = () => { q.result.close(); ok(); }; x.onerror = no;
    };
  }));
  receiver.log.push({ id: 'r1', kit: 'ערכת דמה 1', no: '1', ts: new Date(0).toISOString(), ho: { id: 'h1' } });
  receiver.stalled = true;
  await phone.page.evaluate(() => dispatchEvent(new Event('online')));
  await phone.page.waitForTimeout(300);
  receiver.stalled = false;
  await phone.page.clock.runFor(260_000);
  await expect.poll(() => receiver.photos.length).toBe(1);
});

test('the app opens from the stored copy when the download stops halfway', async ({ phone, app }) => {
  await phone.start();
  await phone.readyForOffline();
  app.cutShort = true;
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible({ timeout: 10_000 });
});

test('a download that stopped halfway does not damage the stored copy', async ({ phone, app }) => {
  await phone.start();
  await phone.readyForOffline();
  app.cutShort = true;
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible({ timeout: 10_000 });
  app.cutShort = false;
  await phone.airplane(true);
  await phone.reopen();
  await expect(phone.page.locator('#go')).toBeVisible();
});

test('kits reported together are not sent before the phone confirms their save', async ({ phone, receiver }) => {
  await waitingReports(phone, receiver, 3);
  receiver.mode = 'hold';
  await phone.airplane(false);
  await expect.poll(() => receiver.posts.length).toBe(1);
  await phone.page.click('#sa');
  await phone.page.fill('#be', month(24));
  await phone.page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    IDBDatabase.prototype.transaction = () => ({ objectStore: () => ({ get: () => ({}) }) });
  });
  await phone.page.click('#bulk');
  receiver.mode = 'ok';
  receiver.release();
  await expect(phone.error()).toContainText('הטלפון לא הצליח לשמור');
  expect(receiver.posts.map(p => p.length)).toEqual([3]);
});

test('one report that never gets an answer does not block the others', async ({ phone, receiver, context }) => {
  await context.clock.install();
  await waitingReports(phone, receiver, 5);
  receiver.hangs = r => String(r.no) === '1';
  await phone.airplane(false);
  await expect.poll(() => receiver.posts.length).toBe(1);
  for (let i = 0; i < 6 && receiver.log.length < 4; i++) { await phone.page.clock.runFor(61_000); await phone.page.waitForTimeout(150); }
  await expect(phone.page.locator('#obc')).toHaveText('1');
  expect(receiver.log.map(r => String(r.no)).sort()).toEqual(['2', '3', '4', '5']);
});

test('counts of one kit arrive in order, also after a send with no answer', async ({ phone, receiver }) => {
  await phone.start();
  receiver.mode = 'down';
  await phone.countAll();
  await phone.send();
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  await countAgain(phone);
  await expect(phone.page.locator('#sst')).toContainText('שמור בטלפון');
  const order = (await phone.pending()).map(r => r.id);
  await phone.tab('outbox');
  await phone.page.click('#sn');
  await expect(phone.page.locator('#sres')).toContainText('השליחה נכשלה');
  receiver.mode = 'ok';
  await phone.page.click('#sn');
  await expect(phone.page.locator('#obc')).toBeEmpty();
  expect(receiver.log.map(r => r.id)).toEqual(order);
});
