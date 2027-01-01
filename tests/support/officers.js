// The stand-in for the officers' part of the receiver. It answers as Code.js does, as far as their screens can tell.
const LINE = 'line', NAME = 'פלוגת דמה';

/** @param {object} config - The lists. @returns {object[]} The kits that a company signs for. */
const itemsOf = config => [...Object.entries(config.kits).map(([key, k]) => ({ key, label: k.label, drugs: true, n: k.n })), ...Object.entries(config.others).map(([key, o]) => ({ key, label: o.label, drugs: false, n: o.n }))];

/** @param {object} r - The stand-in receiver. @returns {object} Company key to kit key to the last `{stock, signed}`. */
function signedNow(r) {
  const all = {};
  for (const x of r.signedLog) ((all[x.key] ??= {})[x.kitKey] ??= {})[x.field] = x.now;
  return all;
}

/** @param {object} r - The stand-in receiver. @param {object} me - The officer who asks. @returns {object} Everything the first screen needs. */
function home(r, me) {
  return {
    ok: true, me: { id: me.id, name: me.name, owner: !!me.owner }, items: itemsOf(r.config), companies: [{ key: LINE, name: NAME, line: true, ready: true, way: 'teams' }, ...structuredClone(r.companies)],
    signed: signedNow(r), log: r.signedLog.slice().reverse(), book: 'https://example.com/book', ...(me.owner && { team: r.officers.map(({ id, name, owner }) => ({ id, name, owner: !!owner })) }),
  };
}

/** Writes a signature once. Side effects: the log, and the Sheet of a company that signed for drugs. @returns {string} What is wrong, or ''. */
function sign(r, me, b) {
  const c = r.companies.find(x => x.key === b.key), last = x => signedNow(r)[b.key]?.[x.kit]?.[x.what] ?? null;
  if (r.signedLog.some(x => b.prev?.includes(x.id))) return 'השמירה הקודמת כן נרשמה';
  if (b.list.length && !r.signedLog.some(x => x.id === b.id)) {
    if (b.list.some(x => x.add === undefined && x.was !== last(x))) return 'המספר השתנה בינתיים';
    for (const x of b.list) {
      const was = last(x), now = x.add === undefined ? x.now : (was || 0) + x.add;
      r.signedLog.push({ id: b.id, at: new Date().toISOString(), key: b.key, kitKey: x.kit, field: x.what, company: c?.name || NAME, what: x.what === 'stock' ? 'יש בימ״ח' : now < was ? 'החזרה' : 'חתימה', kit: itemsOf(r.config).find(i => i.key === x.kit).label, was: was ?? '', now, who: x.what === 'stock' ? '' : b.who, by: me.name });
    }
  }
  if (r.buildStops) return 'שגיאה בפתיחת הגיליון';
  const mine = signedNow(r)[b.key] || {};
  if (c && itemsOf(r.config).some(x => x.drugs && mine[x.key]?.signed)) Object.assign(c, { ready: true, code: 'TESTSECOND', lead: 'TESTLEAD2', commander: c.way === 'units' ? 'TESTUNITS2' : '', url: 'https://example.com/second' });
  return '';
}

/** Answers what an officer asks. @param {object} r - The stand-in receiver. @param {object} b - The request. @returns {object} The reply. Side effects: changes the stand-in. */
function officerReply(r, b) {
  const me = r.officers.find(o => o.code === b.officerCode);
  r.officerAsks.push(b);
  if (!me) return { ok: false, error: 'הקוד האישי לא מוכר', wrongOfficer: true };
  const c = r.companies.find(x => x.key === b.key);
  if (b.action === 'officerState') return { ok: true, key: b.key, kits: 6, counted: 2, people: 3, daily: 1, of: 4, lists: Object.fromEntries(itemsOf(r.config).map(x => [x.key, r.staleLists?.[x.key] ?? signedNow(r)[b.key]?.[x.key]?.signed ?? 0])) };
  if (b.action === 'officerOpen') {
    if (!r.companies.some(x => x.id === b.id)) r.companies.push({ key: `c${r.companies.length + 1}`, id: b.id, name: b.name, area: b.area, way: b.way, teams: b.teams, units: b.units });
    return { ...home(r, me), key: r.companies.find(x => x.id === b.id).key };
  }
  if (b.action === 'officerSign') { const error = sign(r, me, b); return error ? { ok: false, error, ...(r.signedLog.some(x => b.prev?.includes(x.id)) && { written: true }) } : { ...home(r, me), ...(r.warn && { warn: r.warn }) }; }
  if (b.action === 'officerEdit') for (const k of ['name', 'ended', 'teams']) if (b[k] !== undefined) c[k] = b[k];
  if (b.action === 'officerTeam') {
    if (b.do === 'remove') r.officers = r.officers.filter(o => o.id !== b.who);
    if (b.do === 'add') r.officers.push({ id: b.id, name: b.name, code: 'TESTNEW' });
    const o = r.officers.find(x => x.id === (b.do === 'add' ? b.id : b.who)); if (b.do === 'renew') o.code = 'TESTRENEWED';
    return { ...home(r, me), ...(o && { given: { name: o.name, code: o.code } }) };
  }
  return home(r, me);
}

module.exports = { officerReply, LINE };
