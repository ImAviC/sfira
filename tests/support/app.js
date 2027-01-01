const base = require('@playwright/test');
const { startApp, startReceiver } = require('./servers');
const { CODE, LEAD_CODE } = require('./kits');
const { skipWelcome } = require('./welcome');
const { expect } = base;

const STORE = 'sfira.v3';

/** Drives the app the way a soldier does. `phone.page` changes when the app is closed and reopened. */
class Phone {
  /** @param {object} context - Browser context, i.e. the phone's storage. @param {object} app - App server. @param {object} receiver - Stand-in receiver. */
  constructor(context, app, receiver) { Object.assign(this, { context, app, receiver }); }

  /** Opens the app in a new page and stores it in `page`. Set `keepWelcome` first to see the guide that is offered after the first settings. Side effects: loads the app, which may send waiting reports. */
  async open() { this.page = await this.context.newPage(); if (!this.keepWelcome) await skipWelcome(this.page); await this.page.goto(this.app.url); }
  /**
   * Closes the app. Phone storage is kept.
   * Chromium lifts the offline state for a moment while a page closes, and the closing app would get its
   * report out. Leaving the app first ends it while still offline.
   */
  async close() { await this.page.goto('about:blank'); await this.page.close(); }
  /** @returns {Promise<boolean>} Whether the screen of the drug count is open. */
  async counting() { return (await this.page.locator('#hdr').textContent()).startsWith('ספירת סמים'); }
  /** Closes the app and opens it again. It always opens on היום, so whoever was counting goes on to the count. Side effects: as open(). */
  async reopen() {
    const counting = await this.counting();
    await this.close(); await this.open();
    if (counting) await this.openCount();
  }

  /** Waits until the stored copy of the app exists, because only then can it open in airplane mode. */
  async readyForOffline() {
    await this.page.waitForFunction(async () => navigator.serviceWorker.controller && !!(await caches.match('./index.html')) && !!(await caches.match('./config.js')));
  }
  /**
   * Turns airplane mode on or off, both in the page's own online state and at the servers.
   * @param {boolean} on - True for no reception.
   * Side effects: turning it off makes the open app send what is waiting.
   */
  async airplane(on) {
    if (on) await this.context.setOffline(true);
    this.app.unreachable = this.receiver.unreachable = on;
    if (!on) await this.context.setOffline(false);
  }

  /** Types an access code and submits it. @param {string} [code] Side effects: one network request. */
  async enterCode(code = CODE) { await this.page.fill('#cd', code); await this.page.click('#jn'); }
  /** Enters with the right code and waits for settings. Side effects: stores the code and the kits on the phone. */
  async join() { await this.enterCode(); await expect(this.page.locator('#sv')).toBeVisible(); }
  /**
   * Fills in settings, with the lead's code when they ask for it, saves them on the phone, and opens the count.
   * @param {{role?: string, kits?: object, site?: string, name?: string}} [options] - `kits` maps a select id to a kit number, and a medic says that the number is already written on the kit. A null role keeps the chosen one.
   */
  async setup({ role = 'medic', kits = { mm: '2' }, site = 'אתר א', name = 'בודק' } = {}) {
    await this.page.fill('#nm', name);
    if (role) await this.page.click(`#rl button[data-r="${role}"]`);
    if (await this.page.locator('#lc').isVisible()) await this.page.fill('#lc', LEAD_CODE);
    await this.page.click(`#st button[data-s="${site}"]`);
    if ('mm' in kits && await this.page.locator('[data-own]').count()) {
      if (await this.page.locator('#chg').count()) await this.page.click('#chg');
      await this.page.click('[data-own="known"]');
    }
    for (const [id, no] of Object.entries(kits)) await this.page.selectOption(`#${id}`, no);
    await this.save();
  }
  /** Saves the settings, and goes on to the count when they were saved. Side effects: as the button. */
  async save() {
    await this.page.click('#sv');
    await this.page.waitForFunction(() => !document.querySelector('#sv')?.disabled); // a new number is asked for first
    await this.openCount();
  }
  /** Goes on from היום to the count, when this person has one. */
  async openCount() { const link = this.page.locator('[data-h="count"]'); if (await link.count()) await link.first().click({ timeout: 1000 }).catch(() => {}); } // an answer may have drawn another screen meanwhile
  /** Starts receiving a bag or a kit, from the count or from היום. */
  async receive() {
    if (!await this.page.locator('#rc').isVisible()) await this.tab('receive'); else await this.page.click('#rc');
  }
  /** Opens the app, enters and saves settings. @param {object} [options] - As for setup(). With `byNumber` the receiver is from before version 25, and then the storage room is counted by the number of each kit. */
  async start({ byNumber, ...options } = {}) { if (byNumber) delete this.receiver.config.holds; await this.open(); await this.join(); await this.setup(options); }

  /** Finds the visible line of an item. @param {string} drug @returns {object} Locator. */
  row(drug) { return this.page.locator('.row:visible').filter({ hasText: drug }); }
  /** Fills the first open group at standard with one expiry. @param {string} [exp] - `YYYY-MM`. Side effects: stores an unfinished count. */
  async countAll(exp = month(24)) {
    await this.page.locator('.all').first().click();
    for (const field of await this.page.locator('.row:visible .exp').all()) await field.fill(exp);
  }
  /** Presses the send button. Side effects: saves the report on the phone, then tries to send it. */
  async send() { await this.page.click('#go'); }
  /**
   * Opens a screen the way a person does: a tab of its own, or from היום.
   * @param {'home'|'count'|'daily'|'outbox'|'setup'|'platoon'|'company'|'lacks'|'settings'|'admin'} name - `daily` opens the half of the checks that was used last.
   */
  async tab(name) {
    const tab = v => this.page.locator(`#tabs button[data-v="${v}"]`);
    while (!await tab('outbox').isVisible()) {
      if (name === 'setup' && await this.page.locator('#sv').isVisible()) return;
      await this.page.click(await this.page.locator('#gear[data-to="home"]').isVisible() ? '#gear' : '#up', { timeout: 1000 }).catch(() => {}); // an answer may have drawn another screen meanwhile
    }
    if (await tab(name).count()) return tab(name).click();
    if (name === 'settings') { await tab('company').click(); return this.page.click('#sets'); }
    await tab('home').click();
    if (name === 'setup' && await this.page.locator('#sv').isVisible()) return; // who is not set up has no other screen
    if (name === 'setup') return this.page.click('#gear');
    const half = name === 'daily' && (await this.stored()).weekly?.on ? 'weekly' : name;
    await this.page.locator(`[data-h="${half}"]${half === 'daily' ? ', [data-at="daily"]' : ''}${name === 'daily' ? ', [data-h="checks"], [data-h^="car|"]' : ''}`).first().click();
  }
  /** @returns {object} Locator of the "saved" heading. */
  saved() { return this.page.getByRole('heading', { name: 'נשמר ✓' }); }
  /** @returns {object} Locator of the message beside the button. */
  error() { return this.page.locator('.errbox'); }

  /** @returns {Promise<object>} Everything in the phone's first stored copy. */
  stored() { return this.page.evaluate(k => JSON.parse(localStorage.getItem(k)), STORE); }
  /** @returns {Promise<object[]>} Stored reports not yet confirmed by the receiver. */
  async pending() { return (await this.stored()).records.filter(r => !r.sent); }
}

/**
 * Opens the app once more on the same phone, as a browser tab beside the installed app.
 * @param {Phone} phone - The copy already open. It stays open.
 * @returns {Promise<Phone>} The new copy, sharing the phone's storage and servers.
 */
async function secondCopy(phone) { const other = new Phone(phone.context, phone.app, phone.receiver); await other.open(); if (await phone.counting()) await other.openCount(); return other; }

/**
 * Another person's phone, with storage of its own.
 * @param {object} browser - Playwright's browser. @param {Phone} phone - A phone with the same servers.
 * @returns {Promise<Phone>} Not open yet. Side effects: opens a browser context, which ends with the browser.
 */
const otherPhone = async (browser, phone) => new Phone(await browser.newContext(), phone.app, phone.receiver);

/** @param {number} offset - Months from now, negative for the past. @returns {string} `YYYY-MM`. */
function month(offset) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Playwright's test with a receiver, an app server and a phone of its own, so tests never share data. */
const test = base.test.extend({
  receiver: async ({}, use) => { const r = await startReceiver(); await use(r); await r.close(); },
  app: async ({ receiver }, use) => { const a = await startApp(receiver.url); await use(a); await a.close(); },
  phone: async ({ context, app, receiver }, use) => { await use(new Phone(context, app, receiver)); },
});

module.exports = { test, expect, month, STORE, secondCopy, otherPhone };
