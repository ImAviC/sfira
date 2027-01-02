const http = require('http');
const { officerReply } = require('./officers');
const fs = require('fs');
const path = require('path');
const { config, CODE, ADMIN_CODE, LEAD_CODE, PLATOON_CODE } = require('./kits');

const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };

/**
 * Starts a local server whose reception can be cut.
 * @param {Function} handler - Node request handler, used while the server is reachable.
 * @returns {Promise<{url: string, close: Function, unreachable: boolean, stalled: boolean}>} Set `unreachable`
 *   to drop every connection (no reception), or `stalled` to never answer (very weak reception).
 * Side effects: opens a port on 127.0.0.1 until close() is called.
 */
function listen(handler) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      if (self.unreachable) return req.socket.destroy();
      if (!self.stalled) handler(req, res);
    });
    const self = { unreachable: false, stalled: false };
    server.listen(0, '127.0.0.1', () => resolve(Object.assign(self, {
      url: `http://127.0.0.1:${server.address().port}/`,
      close: () => new Promise(done => { server.close(() => done()); server.closeAllConnections(); }),
    })));
  });
}

/**
 * Serves the real app files, with config.js pointing at the stand-in receiver so no test reaches the sheet.
 * @param {string} syncUrl - Address of the stand-in receiver.
 * @returns {Promise<object>} The server, as described in listen(). Set `cutShort` to start every file and never finish it.
 * Side effects: reads the app files from disk and opens a local port.
 */
async function startApp(syncUrl) {
  const app = await listen((req, res) => {
    const name = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
    if (name === 'config.js') {
      res.writeHead(200, { 'Content-Type': TYPES['.js'] });
      return res.end(`window.SYNC_URL = ${JSON.stringify(syncUrl)};`);
    }
    const file = path.join(ROOT, name.startsWith('films/') ? 'films' : '', path.basename(name));
    if (!TYPES[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] });
    if (app.cutShort) return res.write(fs.readFileSync(file).subarray(0, 200));
    fs.createReadStream(file).pipe(res);
  });
  return Object.assign(app, { cutShort: false });
}

/**
 * Logs each report once, as the real receiver does, so a resend is harmless.
 * @param {object[]} log - Reports kept so far. New ones are added to it.
 * @param {object[]} records - Reports in this request.
 * @returns {string[]} The ids of all of them, including repeats.
 */
function keepOnce(log, records) {
  for (const rec of records) if (!log.some(x => x.id === rec.id)) log.push(rec);
  return records.map(rec => rec.id);
}

/** @param {object} r - The stand-in receiver. @param {object[]} records @returns {object[]} The items of `r.missing` in each report, as Code.js returns them. */
const missingIn = (r, records) => records.map(x => ({ id: x.id, drugs: x.rows.map(l => l.drug).filter(d => r.missing.includes(d)) })).filter(m => m.drugs.length);

/** @param {object} config @returns {object} The lists with a version that changes whenever they do. */
const lists = config => ({ ok: true, config, version: JSON.stringify(config) });

/**
 * Answers one admin action as Code.js does, without its checks, which are tested in sfira-backend.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: adds the request to `r.admin`, and changes `r.rows` or `r.config`.
 */
function adminReply(r, body) {
  if (body.adminCode !== ADMIN_CODE) return { ok: false, error: 'קוד מנהל שגוי', ...(r.officers.some(o => o.code === body.adminCode) && { officer: true }) };
  r.admin.push(body);
  if (body.action === 'adminLogin') return lists(r.config);
  if (body.action === 'adminConfig') { r.config = body.config; return { ...lists(r.config), summary: r.summaryFails }; }
  if (body.action === 'adminCorrect') Object.assign(r.rows.find(x => x.drug === body.drug), { count: String(body.count), status: 'תקין' });
  return { ok: true, rows: r.rows };
}

/**
 * Starts a new activation as Code.js does, as far as phones can tell. Repeating an id changes nothing.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: changes `r.company` and `r.config`.
 */
function activate(r, body) {
  if (r.company.activation.id !== body.id) {
    if (r.company.activation.id !== body.prev) return { ok: false, error: 'כבר התחילה הפעלה חדשה מטלפון אחר. צריך לחזור למסך הפלוגה.' };
    const at = clockOf(r), set = kits => Object.fromEntries(Object.entries(kits || {}).map(([k, K]) => [k, { ...K, n: body.counts[k] ?? K.n }]));
    Object.assign(r.company, { closed: at, activation: { id: body.id, at } });
    if (r.company.cars) { let { last } = r.company.cars; const list = (body.cars?.list || []).map(a => ({ ...a, n: ++last })); r.company.cars = { on: !!body.cars, rev: r.company.cars.rev + 1, id: '', last, list, ...(body.cars?.sites && { sites: body.cars.sites, turns: body.cars.sites.map(x => ({ loc: x.loc, unit: x.now, at })) }) }; }
    r.config = { ...r.config, kits: set(r.config.kits), others: set(r.config.others), locs: body.locs };
  }
  return { ...lists(r.config), summary: r.summaryFails, company: r.company };
}

/**
 * Changes standards as Code.js does, without its checks, which are tested in sfira-backend.
 * @param {object} config - The lists. @param {object[]} changes - See section 7 of the spec.
 * Side effects: changes `config`.
 */
function setStandards({ daily, weekly }, changes) {
  const lists = { '': daily.parts.flatMap(p => p.items) };
  for (const k of [...weekly.kits, weekly.company.count]) lists[k.label] = k.parts.flatMap(p => p.items || []);
  for (const b of Object.values(weekly.boxes)) lists[b.label] = b.items;
  for (const c of changes) Object.assign(lists[c.kit].find(g => g.item === c.item), { n: c.n, optional: c.optional || undefined });
}

/**
 * Answers one action of the equipment lead as Code.js does, without its checks, which are tested in sfira-backend.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: adds the request to `r.lead` and changes `r.company` or `r.holds`.
 */
function leadReply(r, body) {
  if (body.leadCode !== LEAD_CODE && body.adminCode !== ADMIN_CODE) return { ok: false, error: 'קוד אחראי/ת צר״פ שגוי', wrongLead: true };
  if (body.action === 'leadHolders') return leadHolders(r); // only a question, so tests that look for changes do not see it
  if (body.action === 'leadCount') return leadCount(r);
  if (body.action === 'leadRoom') return leadRoom(r);
  if (body.action === 'leadCars') { const list = body.list || (r.company.cars.list.length ? r.company.cars.list.map(a => (a.box || !r.freeBoxes[a.n] ? a : { ...a, ...(r.freeBoxes[a.n].box ? r.freeBoxes[a.n] : { box: r.freeBoxes[a.n] }) })) : r.suggested); return { ok: true, list, pairs: r.pairs, unclear: unclearIn(r, list) }; }
  if (body.action === 'leadPeople') return people(r);
  if (body.action === 'leadLacks') return leadLacks(r);
  r.lead.push(body);
  if (body.action === 'leadActivate') return activate(r, body);
  if (body.action === 'leadCarsSet') return setCars(r, body);
  if (body.action === 'leadLackSet') return setLacks(r, body);
  if (body.action === 'leadStandards') { setStandards(r.config, body.changes); return lists(r.config); }
  if (body.action === 'leadFree') r.holds.filter(h => h.by === body.from && body.parts.some(part => sameHold(h, { ...body, part }))).forEach(h => { h.by = ''; });
  if (body.action === 'leadFree') return leadHolders(r);
  if (typeof body.open === 'boolean') r.company[body.open ? 'opened' : 'closed'] = clockOf(r);
  for (const field of ['auto', 'handover']) if (field in body) r.company[field] = body[field];
  if (body.daily) r.company.daily = { ...r.company.daily, ...body.daily };
  return { ok: true, company: r.company };
}

/** @param {object} a - kit, no and part. @param {object} b @returns {boolean} */
const sameHold = (a, b) => a.kit === b.kit && +a.no === +b.no && (a.part || 'drugs') === (b.part || 'drugs');

/**
 * Answers the requests about who holds each number, as Code.js does, without its checks, which are tested in sfira-backend.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: changes `r.holds`, `r.roles` and `r.views`.
 */
function holdReply(r, body) {
  if (body.action === 'holders') return { ok: true, holders: r.holds.filter(h => h.kit === body.kit && h.by && h.part === 'drugs').map(h => ({ no: h.no, by: h.by })) };
  if (body.act < (r.company?.activation?.at || 0)) return { ok: true, again: true };
  notePerson(r, body);
  if (boxed(r)) body.kits = body.kits.filter(k => !Object.values(r.config.kits).some(K => K.name === k.kit && K.groups[0].closed)); // a box belongs to an ambulance
  const { by, phone, loc, unit } = body, who = { by, phone, loc, ...(unit && { unit }) }, own = h => h.phone === phone, at = k => r.holds.find(h => sameHold(h, k));
  const put = (k, holder) => { const h = at(k); if (h) Object.assign(h, holder, { at: clockOf(r) }); else r.holds.push({ kit: k.kit, no: k.no, part: k.part, ...holder, at: clockOf(r) }); };
  const release = h => Object.assign(h, { by: '', phone: '', at: clockOf(r) });
  const free = keep => (body.free || []).forEach(f => r.holds.filter(h => own(h) && (f.no ? sameHold(h, f) : h.kit === f.kit) && !keep.some(k => sameHold(k, h))).forEach(release));
  if (body.action === 'holdCheck') {
    free(body.kits); const lost = body.kits.filter(k => at(k) && (at(k).by ? !own(at(k)) : own(at(k))));
    body.kits.filter(k => !lost.includes(k)).forEach(k => put(k, who));
    return { ok: true, lost: lost.map(k => ({ kit: k.kit, no: k.no, part: k.part, to: at(k).by })), ...(r.views[body.phone] && { view: r.views[body.phone] }) };
  }
  const kits = [...body.kits]; let no = 0;
  if (body.auto) {
    const all = r.holds.filter(h => h.kit === body.auto && h.by && !(body.free || []).some(f => sameHold(f, h))), mine = all.find(h => own(h) || (body.me && h.by === by)), twin = all.find(h => h.by === by);
    if (!mine && twin) return { ok: true, taken: [{ ...twin, same: true }] };
    no = mine?.no || Array.from({ length: 99 }, (_, i) => i + 1).find(n => !at({ kit: body.auto, no: n }));
    kits.push({ kit: body.auto, no, part: 'drugs' });
  }
  const taken = kits.map(at).filter(h => h?.by && !own(h) && !(body.me && h.by === by));
  if (taken.length) return { ok: true, taken: taken.map(({ kit, no: n, part, by: holder }) => ({ kit, no: n, part, by: holder, same: holder === by })) };
  free(kits); kits.forEach(k => put(k, who));
  return { ok: true, held: kits, ...(no && { no }) };
}

/** @param {object} r - The stand-in receiver. @param {string} phone @returns {boolean} True for an event manager's phone. */
const isEvent = (r, phone) => r.roles[phone] === 'event';
/** Keeps a phone's role, and ends its view of a platoon when the role or the platoon changed, as Code.js does. @param {object} r - The stand-in receiver. @param {object} body - A `hold` or `holdCheck`. Side effects: changes `r.roles` and `r.views`. */
function notePerson(r, { phone, role, unit }) {
  if (role) r.roles[phone] = role;
  if (r.views[phone] && (r.views[phone] !== unit || !['mtb', 'event'].includes(r.roles[phone]))) delete r.views[phone];
}
/** @param {object} r - The stand-in receiver. @param {number} unit @param {boolean} commander @returns {object[]} Who has kits of a platoon, as Code.js returns them. `who` is the phone here, and a code made from it there. */
function platoonHolders(r, unit, commander) {
  const bags = [r.config.kits.vest.name, r.config.kits.aran.name], people = new Map();
  for (const { kit, no, part, by, phone } of r.holds.filter(h => h.by && h.unit === unit)) people.set(phone, { by, phone, kits: [...(people.get(phone)?.kits || []), { kit, no, part }] });
  return [...people.values()].map(p => ({ by: p.by, event: isEvent(r, p.phone), kits: p.kits,
    ...(commander && (isEvent(r, p.phone) || p.kits.some(k => bags.includes(k.kit))) && { who: p.phone, view: r.views[p.phone] === unit }) }));
}
/**
 * Answers a commander, or someone let in, as Code.js does. Its checks are tested in sfira-backend.
 * @param {object} r - The stand-in receiver. @param {object} body - The request. @returns {object} The reply.
 * Side effects: changes `r.views`, and keeps the questions in `r.platoonAsks`.
 */
function platoonReply(r, body) {
  const { unit, phone, platoonCode } = body;
  if (platoonCode !== r.platoonCode && (platoonCode || body.action !== 'platoonView')) return { ok: false, error: 'קוד מפקדי לבנות שגוי', wrongPlatoon: true };
  if (body.action === 'platoonLogin') return { ok: true };
  if (body.action === 'platoonShare') { if (body.on) r.views[body.who] = unit; else delete r.views[body.who]; return { ok: true, holders: platoonHolders(r, unit, true) }; }
  r.platoonAsks.push(body);
  if (!platoonCode && r.views[phone] !== unit) return { ok: true, ended: true };
  const { sites, list } = r.company.cars, site = sites.find(s => s.pair.includes(unit)), here = site?.now === unit, cars = here ? list.filter(a => a.loc === site.loc) : [];
  const all = leadCount(r).kits.map(k => ({ ...k, unit: r.holds.find(h => h.by && sameHold(h, { kit: r.config.kits[k.kit].name, no: k.no }))?.unit || 0 })), mine = c => cars.some(a => a.n === c.team);
  return { ok: true, company: structuredClone(r.company), clock: clockOf(r), unit, loc: site?.loc || '', now: site?.now || 0, lists: r.config.kits, holders: platoonHolders(r, unit, !!platoonCode),
    kits: all.filter(k => (k.amb ? cars.some(a => a.n === k.amb) : k.holder && k.unit === unit)),
    loose: here ? all.filter(k => !k.amb && (['vest', 'aran'].includes(k.kit) && cars.some(a => a.bag === k.no) ? !k.holder || k.unit !== unit : k.holder && !k.unit && k.place === site.loc)) : [],
    daily: checksReply(r, 'daily', 0, dayIn(clockOf(r))).filter(mine), weekly: checksReply(r, 'weekly').filter(mine), exps: expsReply(r).filter(mine), own: here ? people(r).checks : [] };
}

/** Writes who holds what was received, as Code.js does. @param {object} r - The stand-in receiver. @param {object[]} records Side effects: changes `r.holds`. */
function passHolds(r, records) {
  for (const x of records.filter(rec => rec.ho || rec.took)) {
    const k = { kit: x.kit, no: +x.no, part: x.part || 'drugs' }, at = Date.parse(x.ts);
    if (r.holds.find(h => sameHold(h, k))?.at >= at) continue; // something newer is there
    r.holds = [...r.holds.filter(h => !sameHold(h, k)), { ...k, by: x.by, phone: x.phone, loc: x.loc, at, ...(x.unit && { unit: x.unit }) }];
  }
}

/**
 * The drug count for the lead, as Code.js returns it, from the lists, `r.holds` and `r.log`.
 * @param {object} r - The stand-in receiver.
 * @returns {object} The reply.
 */
function leadCount(r) {
  const kits = Object.entries(r.config.kits).flatMap(([kit, K]) => Array.from({ length: K.n }, (_, i) => {
    const no = i + 1, h = r.holds.find(x => x.by && sameHold(x, { kit: K.name, no })), car = K.groups[0].closed && boxed(r) ? r.company.cars.list.find(a => a.box === no && (a.boxKit || 'tisp') === kit) : null;
    const c = [...r.log, ...boxCounts(r)].filter(x => x.kit === K.name && +x.no === no && x.rows?.length).sort((a, b) => (a.ts < b.ts ? 1 : -1))[0];
    const lines = (c?.rows || []).map(l => ({ sub: l.sub, drug: l.drug, count: l.count, std: l.tak, status: l.status }));
    return { kit, no, holder: h?.by || '', place: h?.loc || '', by: c?.by || '', at: c ? new Date(c.ts).toISOString() : '', loc: c?.loc || '', lines, ...(car && { amb: car.n, place: car.loc }), ...(c?.box && { box: c.box }) };
  }));
  return { ok: true, title: 'סיכום דמה', lists: r.config.kits, kits };
}

/** @param {object} r - The stand-in receiver. @returns {boolean} True when each exchange box belongs to an ambulance. */
const boxed = r => !!(r.company?.cars?.on && r.company.cars.sites && r.config.kits.tisp?.groups[0].closed);
/** @param {object} r - The stand-in receiver. @returns {object[]} The drug counts that Code.js makes of what the daily checks say about the boxes. */
const boxCounts = r => !boxed(r) ? [] : r.log.filter(x => x.daily?.box).flatMap(x => {
  const { state, exp } = x.daily.box, a = r.company.cars.list.find(y => y.n === carOf(r.company.cars.list, x.daily)), K = r.config.kits[a?.boxKit || 'tisp'];
  const status = { given: 'חסר', no: 'בבדיקה', gone: 'חסר' }[state] || 'תקין';
  return a?.box && (x.daily.box.kit || 'tisp') === (a.boxKit || 'tisp') ? [{ kit: K.name, no: a.box, ts: x.ts, by: x.by, loc: a.loc, box: state, rows: K.groups[0].rows.map(d => ({ sub: '', drug: d.drug, tak: d.pk, count: state === 'yes' ? d.pk : 0, exp, status })) }] : [];
});
/** @param {object} r - The stand-in receiver. @returns {object[]} The last thing known about each ambulance's box, as Code.js returns it, with the checks of today. */
function boxesReply(r) {
  const newest = new Map();
  for (const x of r.log.filter(y => y.daily?.box && Date.parse(y.ts) >= r.company.activation.at).sort((a, b) => (a.ts < b.ts ? -1 : 1))) {
    const n = carOf(r.company.cars.list, x.daily); if (n) newest.set(n, { n, ...x.daily.box, by: x.by, at: new Date(x.ts).toISOString() });
  }
  return [...newest.values()];
}

/** @param {object} r - The stand-in receiver. @returns {object} What the lead sees: who holds what, with `counted` and `problems` as a test set them in `r.holds`. */
const leadHolders = r => ({ ok: true, holders: r.holds.filter(h => h.by).map(({ phone, at, ...h }) => ({ counted: '', problems: [], ...h })) });

/** @param {object} r - The stand-in receiver. @returns {object} What the lead needs in the storage room, as Code.js returns it: who holds a bag itself, not only its drugs. */
function leadRoom(r) {
  const teams = {};
  for (const c of checksReply(r, 'weekly')) (teams[c.kit] ||= new Set()).add(c.team);
  return { ok: true, held: heldKits(r, r.config.weekly.room.numbered),
    teams: Object.fromEntries(Object.entries(teams).map(([k, t]) => [k, t.size])), checks: teamless(r, x => !companyKeys(r).includes(x.weekly.kit) && !x.weekly.person) };
}

/** @param {object} r - The stand-in receiver. @returns {object} Who has a kit that belongs to a person, and what was checked, as Code.js returns it to the lead. Others get no places. */
const people = r => ({ ok: true, held: heldKits(r, r.config.weekly.kits.filter(k => k.personal).map(k => k.key)), checks: teamless(r, x => x.weekly.person).map(c => ({ ...c, marks: undefined })) });

/**
 * What the weekly checks found, for the lead, as Code.js returns it. Simpler than there: since when is the first check in a row that found the
 * same thing, corrections are not told apart, and a kit of a person is there only by its number.
 * @param {object} r - The stand-in receiver.
 * @returns {object} The reply.
 */
function leadLacks(r) {
  const kits = new Map(), held = heldKits(r, r.config.weekly.kits.filter(k => k.personal).map(k => k.key)), all = r.log.filter(x => x.part === 'weekly' && !companyKeys(r).includes(x.weekly.kit) && (x.weekly.team || x.weekly.person) && Date.parse(x.ts) >= r.company.activation.at);
  for (const x of all.sort((a, b) => (a.ts < b.ts ? -1 : 1))) {
    const d = placed(r, x, 'weekly'); if (!d) continue;
    const at = [d.team, d.kit, d.copy].join('|'), was = kits.get(at)?.found || new Map(), found = new Map();
    const tell = (kind, more) => item => {
      const key = [kind, item.box || '', item.item, more(item)].join('|'), start = was.get(key) || x.ts, said = r.lackStates[`${at}|${key}`], s = said && said.seen >= start ? said : null, again = s?.state === 'done' && s.seen < x.ts && s.at < x.ts;
      found.set(key, start); return { ...item, key, since: start, state: s && !again ? s.state : 'new', ...(s && !again && { stateBy: s.by, stateAt: s.at }), ...(again && { again: s.at }) };
    };
    const check = { ...d, marks: undefined, expiring: undefined, id: x.id, by: x.by, at: x.ts, missing: d.missing.map(tell('missing', m => (m.gear ? 'gear' : ''))), faults: d.faults.map(tell('fault', f => f.text.split(': ')[0])), exps: (d.exps || d.expiring).filter(e => e.exp).map(tell('exp', e => e.exp)) };
    kits.set(at, { found, check: { ...check, ...(d.person && { holder: held.find(h => h.kit === d.kit && h.no === d.copy)?.by || '' }) }, at });
  }
  return { ok: true, checks: [...kits.values()].map(k => k.check) };
}

/** Changes the state of shortages, as Code.js does. @param {object} r - The stand-in receiver. @param {object} body - The request. @returns {object} The reply. Side effects: changes `r.lackStates`. */
function setLacks(r, body) {
  const { checks } = leadLacks(r); let skipped = 0;
  for (const x of body.list) {
    const c = checks.find(y => y.id === x.check && [...y.missing, ...y.faults, ...y.exps].some(e => e.key === x.key)); if (!c) { skipped++; continue; }
    r.lackStates[[c.team, c.kit, c.copy, x.key].join('|')] = { state: body.state, by: body.by, at: new Date(clockOf(r)).toISOString(), seen: c.at };
  }
  return { ...leadLacks(r), skipped };
}

/** @param {object} r - The stand-in receiver. @param {string[]} keys - Kits with numbers. @returns {object[]} Who has each of them. A bag is with whoever has the bag itself, not only its drugs. */
function heldKits(r, keys) {
  const key = name => Object.keys(r.config.kits).find(k => r.config.kits[k].name === name), partOf = k => (['vest', 'aran'].includes(k) ? 'bag' : 'drugs');
  return r.holds.filter(h => h.by && keys.includes(key(h.kit)) && (h.part || 'drugs') === partOf(key(h.kit))).map(h => ({ kit: key(h.kit), no: +h.no, by: h.by, loc: h.loc || '' }));
}

/**
 * Answers the requests around a handover as Code.js does.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: keeps a photo in `r.photos`, once, and only after its handover arrived.
 */
function handoverReply(r, body) {
  if (body.action === 'bags') return { ok: true, moved: body.kits.flatMap(k => r.moved.filter(m => k.kit === m.kit && k.no === m.no && (!m.part || m.part === (k.part || 'drugs')) && m.ts > k.since).map(m => ({ kit: m.kit, no: m.no, to: m.to, ...(k.part && { part: k.part }) }))) };
  if (body.action === 'lastCounts') return { ok: true, kits: body.kits.map(k => ({ ...k, rows: r.last })) };
  if (!r.log.some(x => x.ho?.id === body.ho)) return { ok: false, unknown: true, received: [] };
  if (!r.photos.some(p => p.id === body.id)) r.photos.push(body);
  return { ok: true, received: [body.id] };
}

/**
 * Answers who else counted, as Code.js does: today's reports of the kits asked about, and `r.counting`.
 * @param {object} r - The stand-in receiver.
 * @param {object} body - The request.
 * @returns {object} The reply.
 * Side effects: adds the request to `r.asks`.
 */
function todayReply(r, body) {
  r.asks.push(body);
  if (r.old) return { ok: true, received: [] };
  const asked = x => body.kits.some(k => k.kit === x.kit && String(k.no) === String(x.no));
  const counted = r.log.filter(x => !['bag', 'daily', 'weekly'].includes(x.part) && asked(x) && new Date(x.ts).toDateString() === new Date(clockOf(r)).toDateString());
  return { ok: true, counted: counted.map(({ id, kit, no, by, ts, ho }) => ({ id, kit, no, by, at: ts, ...(ho && { hand: true }) })), counting: r.counting.filter(asked) };
}

/**
 * Which ambulance of the list a check belongs to, as Code.js decides.
 * @param {object[]} list - From `r.company.cars`. @param {object} d - The check. @returns {number} Its number, or 0 when it is not clear.
 */
function carOf(list, d) {
  const digits = car => String(car).replace(/\D/g, '');
  return list.find(a => (d.amb ? a.n === d.amb : a.n === d.team && a.type === d.type && digits(a.car) === digits(d.car)))?.n || 0;
}
/** @param {object} r - The stand-in receiver. @param {object} x - A report. @param {'daily'|'weekly'} part @returns {object|null} The check under its team, or under its ambulance when the lead chose places. Null when it fits none. */
function placed(r, x, part) {
  if (!r.company?.cars?.on || !x[part].team) return x[part];
  const { list, turns = [] } = r.company.cars, n = r.places[x.id] || carOf(list, x[part]), loc = list.find(a => a.n === n)?.loc;
  const unit = turns.filter(t => t.loc === loc && t.at <= Date.parse(x.ts)).at(-1)?.unit; return n ? { ...x[part], team: n, amb: n, ...(unit && { unit }) } : null;
}
/** @param {object} r - The stand-in receiver. @param {object[]} list @returns {object[]} The checks that fit no ambulance, as Code.js returns them. */
const unclearIn = (r, list) => r.log.filter(x => ['daily', 'weekly'].includes(x.part) && x[x.part].team && !r.places[x.id] && !carOf(list, x[x.part])).map(x => {
  const d = x[x.part]; return { id: x.id, part: x.part, kit: r.config.weekly.kits.find(k => k.key === d.kit)?.label || '', copy: d.copy || 1, team: d.team, type: d.type, car: d.car, by: x.by, at: x.ts, guess: list.find(a => a.car === d.car)?.n || 0 };
});
/**
 * Changes the ambulances as Code.js does, without its checks of the list, which are tested in sfira-backend.
 * @param {object} r - The stand-in receiver. @param {object} body - The request. @returns {object} The reply.
 * Side effects: changes `r.company.cars` and `r.places`.
 */
function setCars(r, body) {
  const was = r.company.cars, reply = () => ({ ok: true, company: r.company, unclear: unclearIn(r, r.company.cars.list) });
  if (was.id === body.id) return reply();
  if (was.rev !== body.rev) return { ok: false, error: 'הרשימה השתנתה בינתיים מטלפון אחר. צריך לחזור למסך הפלוגה.' };
  let last = Math.max(was.last, ...(body.list || []).map(a => a.n));
  const list = body.list ? body.list.map(a => ({ ...a, n: a.n > 0 ? a.n : ++last })) : was.list;
  for (const [id, n] of Object.entries(body.picks || {})) r.places[id] = n < 0 ? list[-n - 1].n : n;
  const kept = body.sites?.map(({ loc, pair, now }) => ({ loc, pair, now })) || was.sites;
  const turns = [...(was.turns || []), ...(kept || []).filter(x => was.sites?.find(y => y.loc === x.loc)?.now !== x.now).map(x => ({ loc: x.loc, unit: x.now, at: clockOf(r) }))];
  r.company.cars = { on: body.on ?? was.on, rev: was.rev + 1, id: body.id, last, list, ...(kept && { sites: kept, turns }) };
  return reply();
}

/** @param {object} r - The stand-in receiver. @returns {number} Its time: the machine's, unless a test set a clock. */
const clockOf = r => r.now?.() || Date.now();
/** @param {string|number} t @returns {string} Its day in Israel, as yyyy-MM-dd. */
const dayIn = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
/** @param {object} r - The stand-in receiver. @param {'daily'|'weekly'} part @param {number} [team] - Whose checks keep their dates and marks. @param {string} [day] - Only the checks of this day in Israel. @returns {object[]} The newest check of each team or ambulance, or of each kit of one, as Code.js returns them. */
function checksReply(r, part, team, day) {
  const sunday = new Date(clockOf(r)); sunday.setHours(0, 0, 0, 0); sunday.setDate(sunday.getDate() - sunday.getDay()); // tests that check it keep the clock of this machine
  const newest = new Map(), checks = r.log.filter(x => x.part === part && (part !== 'weekly' || new Date(x.ts) >= sunday) && (!day || dayIn(x.ts) === day)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  for (const { x, d } of checks.map(c => ({ x: c, d: placed(r, c, part) }))) {
    if (d) newest.set([d.team, d.kit, d.copy].join('|'), { ...d, ...(!(team && d.team === team) && { exps: undefined, marks: undefined }), id: x.id, by: x.by, at: x.ts });
  }
  return [...newest.values()].filter(x => part !== 'weekly' || x.team).sort((a, b) => a.team - b.team);
}

/** @param {object} r - The stand-in receiver. @param {number} [team] @returns {object[]} The expiry dates of the newest weekly check of each kit since the activation, as Code.js returns them. */
function expsReply(r, team) {
  const newest = new Map(), checks = r.log.filter(x => x.part === 'weekly' && x.weekly.exps && x.weekly.team && Date.parse(x.ts) >= r.company.activation.at).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  for (const x of checks) {
    const d = placed(r, x, 'weekly'); if (!d || (team && d.team !== team)) continue;
    newest.set([d.team, d.kit, d.copy].join('|'), { team: d.team, kit: d.kit, copy: d.copy, at: x.ts, exps: d.exps, ...(d.amb && { amb: d.amb }) });
  }
  return [...newest.values()];
}

/** @param {object} r - The stand-in receiver. @returns {string[]} The keys of the company's own equipment. */
const companyKeys = r => Object.values(r.config.weekly.company).map(k => k.key).filter(Boolean);

/** @param {object} r - The stand-in receiver. @param {Function} wanted @returns {object[]} The newest check with no team of each kit and number since the activation, as Code.js returns them. */
function teamless(r, wanted) {
  const newest = new Map(), checks = r.log.filter(x => x.part === 'weekly' && !x.weekly.team && wanted(x) && Date.parse(x.ts) >= r.company.activation.at).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  for (const x of checks) newest.set(`${x.weekly.kit}|${x.weekly.copy}`, { ...x.weekly, id: x.id, by: x.by, at: x.ts });
  return [...newest.values()];
}

/**
 * Stand-in for doPost in sfira-backend (contract: docs/SPEC.md, "Sending"). It checks the code,
 * returns the kits, logs each report id once and answers with the ids it received.
 * mode: 'ok' | 'down' (drops the connection) | 'loseReply' (logs, then drops the connection)
 *     | 'reject' (answers ok:false) | 'partial' (takes only the first report) | 'hold' (waits for release())
 * `last` is what the sheet holds for any kit asked about, with `lots` as from version 16, `moved` the bags received by others (both the drugs and the equipment, unless `part` names one), and `photos` those that arrived.
 * Set `beforeExps` to answer like a script from before version 21, which keeps no expiry dates, and `beforeHandovers` to answer like a script that does not know handovers.
 * `counting` is who the receiver says is counting now, `asks` keeps the requests about others, and `old` answers them
 * as a script from before version 9 does.
 * `company` is what the lead decided: counting is open and the full handover is on, unless a test changes it. Null answers
 * like a script from before version 13. `lead` keeps the lead's requests, and `companyAsks` counts the questions about it.
 * `now` is left out unless a test sets it, because most tests with a clock of their own change only the phone's.
 * `code` is the access code it accepts, `missing` the items that have no line in סמים, and `hangs` picks reports whose request gets no answer.
 * `holds` is who holds each number: kit, no, part, by, phone and loc. Delete `config.holds` to answer like a script from before version 25.
 * `company.cars` are the ambulances by place. Delete it to answer like a script from before version 27. `suggested` is the first list the lead gets, `freeBoxes` the box offered to an ambulance that has none, by its number, `pairs` the platoons that take turns in each place, and `places` the ambulance chosen for an unclear check, by its id.
 * `lackStates` is what the lead said about shortages, by kit and item.
 * `roles` is the role of each phone, `views` the platoon that a commander let it see, `platoonCode` the commanders' code and `platoonAsks` the questions about a platoon's state.
 * `rows` is what the sheet holds for a kit, and `admin` keeps the admin requests that had the right admin code.
 * @returns {Promise<object>} The server plus `mode`, `config`, `log` (reports kept), `posts` (ids in each request)
 *   and `release`.
 * Side effects: opens a local port. Reports are kept in memory only, and no sheet is written.
 */
async function startReceiver() {
  const r = await listen((req, res) => {
    let raw = '';
    req.on('data', d => { raw += d; });
    req.on('end', async () => {
      const reply = o => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); };
      const body = JSON.parse(raw);
      if (r.mode === 'down') return req.socket.destroy();
      if (body.action?.startsWith('officer')) { const answer = officerReply(r, body); return r.mode === 'loseReply' ? req.socket.destroy() : reply(answer); }
      if (r.officers.some(o => o.code === body.code)) return reply({ ok: false, error: 'קוד כניסה שגוי', received: [], officer: true });
      if (body.code !== r.code) return reply({ ok: false, error: 'קוד כניסה שגוי', received: [] });
      if (body.action === 'config') return reply(lists(r.config));
      if (body.action === 'company') { r.companyAsks++; return reply({ ok: true, ...(r.company && { company: r.company }), ...(r.now && { now: r.now() }) }); }
      if (body.action?.startsWith('lead')) return reply(r.company ? leadReply(r, body) : { ok: true, received: [] });
      if (body.action?.startsWith('platoon')) return reply(platoonReply(r, body));
      if (['hold', 'holdCheck', 'holders'].includes(body.action)) {
        const answer = holdReply(r, body);
        return r.mode === 'loseReply' ? req.socket.destroy() : reply(answer);
      }
      if (body.action === 'vests') { const all = people(r); return reply({ ...all, held: all.held.map(({ loc, ...h }) => h) }); }
      if (body.action === 'today') return reply(todayReply(r, body));
      if (body.action === 'daily') {
        // r.beforeDays: a receiver from before version 40, which knows only today and does not name the day.
        const day = dayIn(clockOf(r) - (body.before && !r.beforeDays ? 24 * 3600e3 : 0));
        return reply({ ok: true, checks: checksReply(r, 'daily', 0, day), ...(!r.beforeDays && { day }), ...(r.company?.cars && { boxes: boxesReply(r) }) });
      }
      if (body.action === 'weekly') return reply({ ok: true, checks: checksReply(r, body.action, body.team), ...(!r.beforeExps && { exps: expsReply(r, body.team), company: r.config.weekly.company ? teamless(r, x => companyKeys(r).includes(x.weekly.kit)) : [],
        mine: teamless(r, x => x.weekly.person && (body.mine || []).some(m => m.kit === x.weekly.kit && m.no === x.weekly.copy)) }) });
      if (body.action?.startsWith('admin')) return reply(adminReply(r, body));
      if (body.action) return reply(handoverReply(r, body));
      r.posts.push(body.records.map(x => x.id));
      if (body.records.some(x => r.hangs(x))) return;
      if (r.mode === 'reject') return reply({ ok: false, error: 'שגיאת בדיקה', received: [] });
      if (r.mode === 'hold') await new Promise(go => { r.release = go; });
      const received = keepOnce(r.log, r.mode === 'partial' ? body.records.slice(0, 1) : body.records);
      passHolds(r, r.log.filter(x => received.includes(x.id)));
      if (r.mode === 'loseReply') return req.socket.destroy();
      reply({ ok: true, received, ...(!r.beforeHandovers && { hands: received }), missing: missingIn(r, body.records) });
    });
  });
  return Object.assign(r, { mode: 'ok', code: CODE, missing: [], hangs: () => false, config: structuredClone(config), log: [], posts: [], admin: [], last: [], moved: [], holds: [], photos: [], asks: [], counting: [], roles: {}, views: {}, officers: [], companies: [], signedLog: [], officerAsks: [], platoonCode: PLATOON_CODE, platoonAsks: [], old: false, lead: [], companyAsks: 0,
    company: { opened: Date.now(), closed: 0, auto: [], handover: true, activation: { id: '', at: 0 }, cars: { on: false, rev: 0, id: '', last: 0, list: [] } }, places: {}, lackStates: {}, suggested: [], freeBoxes: {}, pairs: {},
    rows: [{ sub: '', drug: 'פריט א', tak: 9, count: '7', batch: 'T1', exp: '01/2090', loc: 'אתר א', status: 'חסר' }], release: () => {} });
}

module.exports = { startApp, startReceiver };
