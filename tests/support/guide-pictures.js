const fs = require('fs');
const path = require('path');
const { startApp, startReceiver } = require('./servers');
const { skipWelcome } = require('./welcome');
const { personal, CODE, LEAD_CODE, PLATOON_CODE } = require('./kits');

/* A Tuesday, 10:00 in Israel. The pictures show hours and dates, so they need a clock of their own to come out the same every time. */
const NOW = Date.parse('2030-01-08T08:00:00Z'), HOUR = 3600e3, DAY = 24 * HOUR;
const PLACES = ['אתר א', 'אתר ב'];
const CARS = [[1, '11-001', 'ALS', 'אתר א'], [2, '11-002', 'BLS', 'אתר א'], [3, '11-003', 'ALS', 'אתר ב'], [4, '11-004', 'BLS', 'אתר ב']].map(([n, car, type, loc]) => ({ n, car, type, bag: n, box: n, loc }));
const SITES = [{ loc: PLACES[0], pair: [1, 2], now: 1 }, { loc: PLACES[1], pair: [3, 4], now: 3 }];
const iso = ago => new Date(NOW - ago).toISOString();

/** Gives the invented kits names that explain themselves in a guide. @param {object} c - The lists of the stand-in receiver. Side effects: changes them. */
function nameKits(c) {
  const drug = (k, g, names) => names.forEach((name, i) => { c.kits[k].groups[g].rows[i].drug = name; });
  c.unit = 'לדוגמה';
  Object.assign(c.kits.vest, { name: 'ווסט לדוגמה', label: 'ווסט', mkt: '' });
  Object.assign(c.kits.aran, { name: 'תיק לדוגמה', label: 'תיק', mkt: '' });
  Object.assign(c.kits.medic, { name: 'ערכה לדוגמה', label: 'ערכה', mkt: '' });
  Object.assign(c.kits.tisp, { name: 'ארגז לדוגמה', label: 'ארגז', mkt: '' });
  drug('vest', 0, ['תרופה א']); drug('medic', 0, ['תרופה א']); drug('aran', 0, ['תרופה ב']);
  c.kits.tisp.groups[0].closed = 'לבקש ארגז חדש.';
  c.daily.parts[0].title = 'ציוד לדוגמה';
  c.daily.parts[0].items = [{ item: 'פריט ראשון', n: 3 }, { item: 'פריט שני', n: 1, asks: [{ q: 'מלא?', bad: 'לא מלא' }] }, { item: 'פריט שאין תמיד', n: 1, optional: true }];
  c.daily.parts.splice(1);
  const [bag, device] = c.weekly.kits;
  Object.assign(bag, { label: 'תיק גדול', short: 'תיק', parts: [
    { kind: 'boxes', title: 'אריזות סגורות', items: [{ box: 'small', item: 'אריזה', n: 1 }] },
    { kind: 'gear', title: 'ציוד קבוע', items: [{ item: 'מכשיר לדוגמה', n: 1 }] },
    { kind: 'stock', title: 'ציוד מתכלה', items: [{ item: 'מתכלה לדוגמה', n: 4, exp: true }, { item: 'מתכלה נוסף', n: 6 }] }] });
  Object.assign(device, { label: 'מכשיר ניטור', short: 'ניטור' });
  c.weekly.kits = [bag, device, ...structuredClone(personal).map(k => ({ ...k, label: 'הווסט שלי', short: 'ווסט' }))];
  c.weekly.company.label = 'ציוד פלוגתי'; c.weekly.room.label = 'מחסן פלוגתי';
}

/** @returns {object[]} Who holds what in the invented company. @param {object} c - The lists. */
function holders(c) {
  const hold = (k, no, by, unit, part = 'drugs') => ({ kit: c.kits[k].name, no, part, by, phone: `p-${by}`, unit, loc: unit === 3 ? PLACES[1] : PLACES[0], at: 1 });
  return [hold('vest', 1, 'נועה', 1), hold('vest', 1, 'נועה', 1, 'bag'), hold('aran', 1, 'נועה', 1), hold('aran', 1, 'נועה', 1, 'bag'), hold('medic', 1, 'דנה', 1), hold('medic', 2, 'איתי', 1), hold('medic', 3, 'רוני', 3)];
}
/** A drug count as the sheet has it. @param {object} c - The lists. @param {string} k - Kit key. @param {number} no @param {string} by @param {number} [off] - Difference from the standard. */
const counted = (c, k, no, by, off = 0) => ({ id: `${k}${no}`, kit: c.kits[k].name, no, by, loc: PLACES[0], ts: iso(HOUR), rows: c.kits[k].groups.flatMap(g => g.rows.map(d => ({ sub: g.sub, drug: d.drug, tak: d.pk, count: d.pk + off, status: off ? 'חסר' : 'תקין' }))) });
/** A check as the sheet has it. @param {'daily'|'weekly'} part @param {number} n - The ambulance. @param {object} more @param {number} [ago] - In ms. */
const checked = (part, n, more, ago = HOUR) => ({ id: `${part}${n}${more.kit || ''}${ago}`, part, kit: 'x', no: n, by: 'איתי', ts: iso(ago), rows: [],
  [part]: { team: n, amb: n, type: CARS[n - 1].type, car: CARS[n - 1].car, of: 6, missing: [], faults: [], note: '', ...(part === 'daily' ? { also: [], box: { state: 'yes', exp: '2031-05' } } : { copy: 1, expiring: [], exps: [] }), ...more } });
const low = (item, n, std, more) => ({ item, box: '', n, std, why: '', gear: false, ...more });

/** The app's icons by their shape, so that a picture holds only the name of each. */
const ICONS = new Map([...fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8').matchAll(/^ {2}(\w+):'(M?m?[\d-][^']+Z)',$/gm)].map(m => [m[2], m[1]]));
/**
 * Copies parts of the open screen as a picture: the real markup with what was typed in it, inside the boxes that it stands in. Everything else is left out.
 * @param {object} page - The app. @param {string[]} parts - Selectors, or [selector, text] for the one with that text. @param {Array} [rings] - What to mark, in the same form.
 * @returns {Promise<string>} HTML. Throws when a part is not on the screen, because then the guide shows something that the app no longer has.
 */
async function copy(page, parts, rings = []) {
  const html = await page.evaluate(([want, marks]) => {
    const find = x => {
      const [sel, text] = [x].flat(), el = [...document.querySelectorAll(sel)].find(e => e.offsetParent && (!text || e.textContent.includes(text)));
      if (!el) throw new Error(`not on the screen: ${[x].flat().join(' ')}`); return el;
    };
    const KEEP = ['class', 'id', 'style', 'type', 'value', 'checked', 'placeholder', 'aria-checked', 'open', 'dir', 'disabled', 'viewBox', 'd'];
    const main = document.querySelector('main'), wanted = want.flatMap(x => (x === '#main > *' ? [...main.children] : x === '.task' ? [...document.querySelectorAll(x)] : [find(x)])), ringed = marks.map(find), shown = el => el.offsetParent || el.closest('svg');
    /** Copies one element with all that is in it, or only the boxes on the way to what is wanted. */
    const take = (el, whole) => {
      whole ||= wanted.includes(el);
      if (!whole && !wanted.some(w => el.contains(w))) return null;
      if (el.tagName === 'OPTION' ? !el.selected : !shown(el) && el !== main) return null;
      const c = el.cloneNode(false);
      if (el.tagName === 'INPUT') { if (el.type === 'checkbox') c.toggleAttribute('checked', el.checked); else if (el.value) c.setAttribute('value', el.value); }
      if (ringed.includes(el)) c.classList.add('gring');
      for (const { name } of [...c.attributes]) if (!KEEP.includes(name) && !/^data-(part|of|look)$/.test(name)) c.removeAttribute(name);
      if (!c.className) c.removeAttribute('class');
      for (const x of el.childNodes) { const y = x.nodeType === 1 ? take(x, whole) : whole && x.nodeType === 3 ? x.cloneNode() : null; if (y) c.append(y); }
      return c;
    };
    return take(main).outerHTML.replace(/\s*\n\s*/g, '');
  }, [parts, rings]);
  return html.replace(/<svg[^>]*><path d="([^"]+)"[^>]*><\/path><\/svg>/g, (all, d) => { if (!ICONS.has(d)) throw new Error(`an icon that is not in ICONS: ${d.slice(0, 40)}`); return `{icon:${ICONS.get(d)}}`; });
}

/** A phone in the invented company. `page` is its screen, and `shot` keeps a picture. */
class GuidePhone {
  /** @param {object} browser @param {object} options - Of the browser context. @param {object} pictures - Where pictures are kept, by name. */
  constructor(browser, options, pictures) { Object.assign(this, { browser, options, pictures }); }
  /**
   * Starts the servers and opens the app after its access code.
   * @param {Function} [change] - Changes the stand-in receiver first.
   * Side effects: opens local ports and a browser context, closed by end().
   */
  async start(change = () => {}) {
    const r = this.receiver = await startReceiver(); this.app = await startApp(r.url);
    nameKits(r.config); r.holds = holders(r.config); r.now = () => NOW;
    r.company = { ...r.company, opened: NOW - 2 * HOUR, handover: false, cars: { on: true, rev: 1, id: 'g', last: 4, list: structuredClone(CARS), sites: structuredClone(SITES), turns: SITES.map(x => ({ loc: x.loc, unit: x.now, at: 1 })) } };
    change(r);
    this.context = await this.browser.newContext(this.options); this.page = await this.context.newPage();
    await this.page.clock.setFixedTime(NOW); await skipWelcome(this.page);
    await this.page.goto(this.app.url); await this.page.fill('#cd', CODE); await this.tap('#jn'); await this.page.waitForSelector('#sv');
  }
  /** Closes what start() opened. */
  async end() { await this.context.close(); await this.app.close(); await this.receiver.close(); }
  /** @param {string} sel @param {string} [text] Presses the one with that text. */
  async tap(sel, text) { const all = this.page.locator(sel); await (text ? all.filter({ hasText: text }) : all).first().click(); }
  /** @param {string} sel @param {string} [text] Waits until it is on the screen. */
  async see(sel, text) { const all = this.page.locator(sel); await (text ? all.filter({ hasText: text }) : all).first().waitFor(); }
  /** Opens a tab, from any screen. @param {string} name */
  async tab(name) {
    const tab = this.page.locator(`#tabs [data-v="${name}"]`), out = this.page.locator('#gear[data-to="home"]:visible, #up:visible').last();
    while (!await tab.isVisible()) await out.click({ timeout: 300 }).catch(() => {}); // what was just saved may have opened another screen
    await tab.click();
  }
  /** Opens something from היום. @param {string} what - The start of its `data-h`. */
  async open(what) { await this.tab('home'); await this.tap(`[data-h^="${what}"]`); }
  /** Keeps a picture. @param {string} name @param {Array} parts - As for copy(). @param {Array} [rings] */
  async shot(name, parts, rings) { this.pictures[name] = await copy(this.page, parts, rings); }
  /** Fills in the settings of a role, without saving. @param {string} role @param {string} name */
  async choose(role, name) { await this.page.fill('#nm', name); await this.tap(`#rl [data-r="${role}"]`); if (role !== 'q') await this.tap('#un [data-u="1"]'); }
  /** Saves what is on the count screen. */
  async send() { await this.tap('#go'); await this.see('#sst', 'הגיע לגיליון'); }
  /** Turns reception off or on. @param {boolean} on - True for none. */
  async offline(on) { this.app.unreachable = this.receiver.unreachable = on; await this.context.setOffline(on); }
}

/** A medic: settings, היום, the count, receiving a kit, no reception. @param {GuidePhone} p */
async function medic(p) {
  await p.start(r => { r.company.opened = 0; });
  await p.choose('medic', 'ישראל ישראלי');
  await p.shot('unit', ['#rl', '#un'], ['#rl .on', '#un .on']);
  await p.tap('[data-own="auto"]');
  await p.shot('own', ['#ways'], ['[data-own="auto"]']);
  await p.tap('#sv'); await p.see('.go', 'עוד לא נפתחה');
  await p.shot('shut', [['.go', 'עוד לא נפתחה']]);
  await p.offline(true); await p.open('count'); await p.see('#wd');
  await p.shot('word', ['#shut'], ['#wd']);
  p.receiver.company.opened = NOW - 2 * HOUR;
  await p.offline(false); await p.tab('home'); await p.see('.task.main', 'ספירת סמים פתוחה'); await p.see('.pill', 'לביצוע');
  await p.shot('home', ['#main > *'], ['.task.main']);
  await p.shot('receive', [['.go', 'קיבלתי ווסט']], [['.go', 'קיבלתי ווסט']]);
  await p.open('count'); await p.tap('.all');
  await p.shot('std', ['.all', '.kit .row'], ['.all', '.cnt']);
  await p.page.fill('.batch', 'A100'); await p.page.fill('.exp', '2031-05');
  await p.shot('exp', ['.kit .row'], ['.batch', '.exp']);
  await p.page.fill('.cnt', '8'); await p.page.selectOption('.why', 'נצרך בטיפול');
  await p.shot('short', ['.kit .row'], ['.cnt', '.flag.show']);
  await p.tab('home'); await p.see('.task.main', 'טיוטה');
  await p.shot('resume', ['.task.main'], ['.task.main .primary']);
  await p.open('count'); await p.tap('.lotadd'); await p.page.locator('.cnt').nth(0).fill('5');
  await p.page.locator('.cnt').nth(1).fill('3'); await p.page.locator('.exp').nth(1).fill('2030-11');
  await p.shot('lots', ['.kit .row'], ['.lotsum']);
  await p.shot('send', ['#go'], ['#go']);
  await p.send();
  await p.shot('sent', ['#main .card'], ['#sst']);
  await p.open('count'); await p.see('.lots');
  await p.shot('again', ['.kit .row'], ['.fromlast']);
  await p.shot('give', ['#swap'], ['#gv', '#rt']);
  await p.tab('home'); await p.offline(true);
  await p.open('count'); await p.page.locator('.cnt').nth(0).fill('5'); await p.page.locator('.cnt').nth(1).fill('4'); await p.tap('#go'); await p.see('#sst', 'שמור בטלפון');
  await p.shot('kept', ['#main .card'], ['#sst']);
  await p.tab('outbox'); await p.see('#sn');
  await p.shot('waiting', ['#main .card'], ['#sn']);
  await p.end();
}

/** A medic whose platoon was replaced. @param {GuidePhone} p */
async function replaced(p) {
  await p.start();
  await p.choose('medic', 'ישראל ישראלי'); await p.tap('[data-own="auto"]'); await p.tap('#sv');
  const { cars } = p.receiver.company;
  p.receiver.company.cars = { ...cars, rev: 2, sites: [{ ...SITES[0], now: 2 }, SITES[1]], turns: [...cars.turns, { loc: PLACES[0], unit: 2, at: NOW }] };
  await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.see('.note', 'ירדה מכוננות');
  await p.shot('left', [['.note', 'ירדה מכוננות']]);
  await p.tap('#unq [data-u="gave"]'); await p.open('receive'); await p.see('#fs'); await p.page.selectOption('#fs', { index: 1 });
  await p.shot('from', ['#fs', '#go'], ['#fs', '#go']);
  await p.end();
}

/** A senior medic: a vest and the drugs of a bag, a sealed part, and receiving from another one. @param {GuidePhone} p */
async function senior(p) {
  await p.start(r => { r.holds = r.holds.filter(h => h.by !== 'נועה'); });
  await p.choose('mtb', 'ישראל ישראלי'); await p.tap('[data-own="auto"]'); await p.tap('#nv'); await p.tap('#na'); await p.tap('#tm [data-n="1"]');
  await p.shot('car', ['#picks'], ['#tm .on']);
  await p.tap('#sv'); await p.open('count'); await p.see('.kit');
  await p.shot('mine', ['.kit[data-kit="vest"] > .rtop', '.kit[data-kit="aran"] > .rtop']);
  await p.tap('.sealbox .sy'); await p.page.locator('.sexp:visible').first().fill('2031-05');
  await p.shot('seal', ['.sealbox'], ['.sealbox .seg', '.sexp']);
  await p.end(); await p.start(); // on a phone with nothing yet, because nobody has two of a kind
  await p.choose('mtb', 'ישראל ישראלי'); await p.tap('[data-own="recv"]'); await p.tap('#sv'); await p.see('#fs'); await p.page.selectOption('#fs', { index: 1 });
  await p.shot('took', ['#fr', '#tw', '#go'], ['#fs', '#go']);
  await p.end();
}

/** The daily and the weekly check of an ambulance. @param {GuidePhone} p */
async function checks(p) {
  await p.start(r => r.log.push(checked('weekly', 1, { kit: 'device', missing: [], faults: [] })));
  await p.choose('medic', 'ישראל ישראלי'); await p.tap('[data-own="auto"]'); await p.tap('#sv'); await p.see('.go', 'בדיקה יומית');
  await p.shot('today', ['[data-h="daily"]', '[data-h="weekly"]'], ['[data-h="daily"]']);
  await p.open('daily'); await p.tap('#cp [data-n="1"]');
  await p.shot('pick', ['#hf', '#cp', '#go'], ['#cp .on', '#go']);
  await p.tap('#go'); await p.see('#dl');
  const asked = ['.must .row', 'מלא?'], extra = ['.must .row', 'פריט שאין תמיד'];
  await p.page.locator('.must .row').filter({ hasText: 'פריט שני' }).locator('.have [data-v="1"]').click();
  await p.page.locator('.must .ask:visible [data-v="1"]').first().click();
  await p.page.locator('.must .row').filter({ hasText: extra[1] }).locator('.have [data-v=""]').click();
  await p.shot('asked', ['.must h2', asked, extra], ['.must .ask', '.must .row .have .on']);
  await p.tap('.bst[data-s="yes"]'); await p.page.fill('#bxe', '2031-05');
  await p.shot('box', ['#bx'], ['.bst[data-s="yes"]', '#bxe']);
  await p.tap('#da');
  await p.shot('all', ['#da', ['#dl .card:not(.must)', 'פריט ראשון']], ['#da']);
  await p.page.locator('#dl .card:not(.must) .have [data-v=""]').first().click(); await p.page.fill('.left', '2');
  await p.shot('lacking', ['#dl .card:not(.must) .row'], ['#dl .card:not(.must) .have .n', '#dl .flag.show']);
  await p.tap('#go'); await p.see('#ds');
  await p.shot('sum', ['#ds', '#go'], ['#go']);
  await p.tap('#go'); await p.see('#back'); await p.open('weekly'); await p.see('#wr .did');
  await p.shot('kits', ['#wr'], ['#wr [data-k]']);
  await p.shot('vest', ['#mv'], ['#mv [data-k]']);
  await p.tap('#wr [data-k="bag"]'); await p.see('#wp'); await p.tap('#wp [data-v="closed"]'); await p.page.fill('#wp .bexp', '2031-05');
  await p.shot('closed', ['#wp .row'], ['#wp .row .y', '#wp .bexp']);
  await p.tap('#go'); await p.see('#wp', 'מכשיר לדוגמה'); await p.tap('#wp .have [data-v=""]');
  await p.shot('gear', ['#wp .row'], ['#wp .have .n', '#wp .why']);
  await p.tap('#wp .have [data-v="1"]'); await p.tap('#go'); await p.see('#wf');
  await p.page.locator('#wp .left').first().fill('3'); await p.tap('#wf');
  await p.shot('fill', ['#wf', '#wp .row'], ['#wp .left', '#wf']);
  await p.tap('#wp .row button', 'לא כתוב');
  await p.shot('noexp', ['#wp .row'], [['#wp .row button', 'לא כתוב']]);
  await p.tab('home'); await p.see('[data-h="begun"]');
  await p.shot('begun', [['.task.main', 'בתהליך']], ['[data-h="begun"]']);
  await p.tap('[data-h="begun"]'); await p.see('#wf');
  await p.tap('#go'); await p.see('#ds'); await p.tap('#go'); await p.see('#sst', 'הגיע לגיליון');
  await p.open('weekly'); await p.see('#wr'); await p.tap('#wr [data-k="bag"]'); await p.see('#fx');
  await p.shot('fix', ['#se', '#fx'], ['#fx']);
  await p.end();
}

/** The equipment lead. @param {GuidePhone} p */
async function lead(p) {
  await p.start(r => {
    const c = r.config; r.company.opened = 0;
    r.log.push(counted(c, 'medic', 1, 'דנה'), counted(c, 'vest', 1, 'נועה', -1),
      checked('daily', 1, { missing: [low('פריט ראשון', 2, 3)] }), checked('daily', 3, {}), checked('daily', 2, { box: { state: 'given', exp: '' } }),
      checked('weekly', 1, { kit: 'bag', missing: [low('מתכלה לדוגמה', 1, 4)], exps: [{ item: 'מתכלה נוסף', box: '', exp: '2029-12' }], expiring: [{ item: 'מתכלה נוסף', box: '', exp: '2029-12' }] }), checked('weekly', 1, { kit: 'device' }), checked('weekly', 3, { kit: 'bag' }));
  });
  await p.choose('q', 'ישראל ישראלי'); await p.page.fill('#lc', LEAD_CODE); await p.tap(`#st [data-s="${PLACES[0]}"]`); await p.tap('#sv');
  await p.see('#op'); await p.see('.go', '3B');
  await p.shot('open', [['.task', 'ספירת סמים פלוגתית']], ['#op']);
  await p.tap('#op'); await p.see('#cl');
  await p.tab('home'); await p.see('.task', 'נספרו');
  await p.shot('leadHome', ['#main > *']);
  await p.tap('#cl'); await p.see('#cl-y');
  await p.shot('close', [['.task', 'ספירת סמים פלוגתית']], ['#cl-y']);
  await p.tap('#cl-n');
  await p.open('count'); await p.see('[data-of="medic"]');
  await p.shot('store', ['[data-of="medic"]', '[data-of="vest"]'], ['[data-of="medic"] p']);
  await p.tap('[data-k="medic"]'); await p.see('#so');
  await p.shot('shelf', ['#shelf .sums', '.card.stack'], ['#so', '#ss']);
  await p.tap('#sx'); await p.see('#sh .rec');
  await p.shot('extra', ['#sh .rec'], ['#sh .rec button']);
  await p.tab('company'); await p.see('#tl-s'); await p.see('#bxr .alarm');
  await p.shot('alarm', ['#bxr .alarm']);
  await p.shot('tally', ['#tl .tally', '#tl .part'], ['#tl .tally']);
  await p.shot('uncounted', ['#tl .box3', '#tl-v'], ['[data-tv="left"]']);
  await p.shot('sheet', ['#tl .tally', '#tl-s'], ['#tl-s']);
  await p.see('#dy .n'); await p.tap('#dy .n');
  await p.shot('day', ['#dy .card'], ['#dy .open']);
  await p.see('#wk .n');
  await p.shot('week', ['#wk .card'], ['#wk .n']);
  await p.see('#rmk'); await p.see('#dp .row');
  await p.shot('room', ['#rm .card'], ['#rm [data-k]', '#rmk']);
  await p.shot('company', ['#dp .card'], ['#dp [data-k]']);
  await p.see('#hr .rec'); await p.tap('[data-hv="no"]');
  await p.shot('holders', ['#hl .box3', ['#hl .line', 'נועה']], ['[data-hv="no"]', '#hl [data-free]']);
  await p.see('#cr [data-sw]');
  await p.shot('swap', ['#cr'], ['#cr [data-sw]']);
  await p.tap('#cr [data-sw]'); await p.see('#swh .note');
  await p.shot('swapping', ['#main .card'], ['#nx']);
  await p.tap('#up'); await p.see('#sets'); await p.shot('sets', ['#sets'], ['#sets']);
  await p.tap('#sets'); await p.tap('#au'); await p.tap('#pl [data-d="0"]'); await p.tap('#pl [data-d="3"]');
  await p.shot('auto', [['.card', 'פתיחה אוטומטית']], ['#au', '#ps']);
  await p.shot('begin', [['.card', 'הפעלה חדשה']], ['#ns']);
  await p.tab('lacks'); await p.see('#lk .tiles');
  await p.shot('lacks', ['#lk .card'], ['[data-go="list"]']);
  await p.tap('[data-go="list"]'); await p.see('#lkl summary'); await p.tap('#lkl summary'); await p.see('#lkl .st');
  await p.shot('lack', ['#lkl .alarm', '#lkl summary', ['#lkl .lack', 'מתכלה לדוגמה']], [['#lkl .st', 'עוד לא טופל']]);
  await p.tap('#lkl .lack .st'); await p.see('.way');
  await p.shot('state', ['.way[data-st="new"]', '.way[data-st="ordered"]', '.way[data-st="ready"]', '.way[data-st="done"]']);
  await p.end();
}

/** A platoon commander. @param {GuidePhone} p */
async function commander(p) {
  await p.start(r => r.log.push(counted(r.config, 'medic', 1, 'דנה'), checked('daily', 1, { missing: [low('פריט ראשון', 2, 3)] }), checked('weekly', 1, { kit: 'bag', missing: [low('מתכלה לדוגמה', 1, 4)] })));
  await p.choose('platoon', 'ישראל ישראלי'); await p.page.fill('#pc', PLATOON_CODE); await p.tap('#sv'); await p.see('.task', 'יומית טרם בוצעה');
  await p.shot('cars', ['.task']);
  await p.tab('platoon'); await p.see('#ls .switch');
  await p.shot('platoon', [['#lv .card', 'ספירת סמים']], ['#lv .tally']);
  await p.tap('#lv summary', 'מה חסר');
  await p.shot('missing', [['#lv .card', 'מה חסר']], ['#lv details[open] summary']);
  await p.shot('share', ['#ls'], ['#ls .switch']);
  await p.end();
}

const SCENES = [medic, replaced, senior, checks, lead, commander];

/**
 * Makes every picture of the guides from the app as it is now.
 * @param {object} browser - Playwright's browser. @param {object} options - Of the browser contexts. @param {Function[]} [scenes] - Only these.
 * @returns {Promise<Object<string, string>>} HTML by name.
 * Side effects: opens local servers and browser contexts, and closes them.
 */
async function takePictures(browser, options, scenes = SCENES) {
  const pictures = {};
  await Promise.all(scenes.map(async scene => {
    try { await scene(new GuidePhone(browser, options, pictures)); } catch (e) { e.message = `${scene.name}: ${e.message}`; throw e; }
  }));
  return Object.fromEntries(Object.entries(pictures).sort(([a], [b]) => (a < b ? -1 : 1)));
}

module.exports = { takePictures, SCENES };
