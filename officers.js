/*
 * The screens of the medical equipment officers, who look after several companies at once. Nothing else in the app says that they exist: an
 * officer types a personal code where any code is typed, and the receiver recognises it. The screens lie over the app and never touch what
 * is under them, so a phone that also belongs to a soldier keeps its settings, reports and counts.
 * Only the personal code and numbers that were typed and not saved are kept on the phone. Everything else needs reception.
 */
(() => {
  const KEY = 'sfira.officer', DRAFT = 'sfira.signing';
  const MAX_UNITS = 6, MAX_TEAMS = 20;
  /* Every text of these screens. */
  const OT = {
    title: 'הפלוגות', role: 'קצין/ת ציוד רפואי', back: 'חזרה', refresh: 'רענון', loading: 'טוען…', offline: 'אין חיבור לגיליון. המסכים האלה דורשים קליטה.', again: 'לנסות שוב', gone: 'הקוד האישי בוטל או הוחלף. צריך להיכנס שוב.',
    app: 'לאפליקציה הרגילה', out: 'יציאה', open: 'הפעלת פלוגה', all: 'כל הציוד, לפי פלוגה', team: 'הצוות', ended: 'הסתיימו', fresh: 'עודכן ✓',
    line: 'קו, כמו היום', active: 'פעילה', waiting: 'מחכה לציוד', stopped: 'צריך להמשיך', over: 'הסתיימה',
    units: n => n === 1 ? 'לבנת פינוי אחת' : `${n} לבנות פינוי`, teams: n => n === 1 ? 'צוות בודד' : `${n} צוותים בודדים`,
    signed: 'חתמו', ofStock: (n, of) => `${n} מתוך ${of} ערכות`, only: n => n === 1 ? 'ערכה אחת' : `${n} ערכות`, none: 'עוד לא נרשם',
    state: j => `ספירת סמים היום: ${j.counted} מתוך ${j.kits} · בדיקה יומית: ${j.daily} מתוך ${j.of}`, people: n => n ? `${n} אנשים רשומים על ערכה` : 'עוד אף אחד לא רשום על ערכה', checking: 'בודק מה המצב היום…', noState: 'המצב היום לא ידוע',
    name: 'שם הפלוגה', nameHint: 'לדוגמה: פלוגה ב׳', area: 'גזרה', areaHint: 'לדוגמה: גזרה 2', way: 'איך היא מופעלת', whole: 'לבנות פינוי שלמות', wholeAbout: 'אמבולנס ALS ואמבולנס BLS בכל לבנה', single: 'צוותים בודדים', singleAbout: 'כל צוות לעצמו, עם מספר צוות',
    which: 'אילו לבנות', where: n => `איפה לבנה ${n}`, whereAbout: 'רק אם היא לא יושבת עם השאר בגזרה. אפשר להשאיר ריק.', howMany: 'כמה צוותים', toKits: 'המשך לציוד',
    noName: 'חסר שם לפלוגה', noArea: 'חסרה גזרה', noWay: 'צריך לבחור איך היא מופעלת', noUnits: 'צריך לבחור לפחות לבנה אחת', noTeams: `צריך מספר צוותים, מ-1 עד ${MAX_TEAMS}`,
    sign: 'ציוד מהימ״ח', signAbout: 'כמה ערכות יש בימ״ח של הפלוגה, ועל כמה היא חתומה עכשיו בסך הכול. מה שלא ידוע נשאר ריק.', stock: 'בימ״ח', now: 'חתמו', listed: n => `ברשימה שלה באפליקציה: ${n}`, left: n => `נשארו בימ״ח: ${n}`, movedOn: (now, typed) => `בינתיים נרשם ${now}. הקלדת ${typed}, ואם זה נכון צריך להקליד שוב.`, unsure: 'אין תשובה מהגיליון, ולכן לא ידוע אם זה נשמר. אפשר ללחוץ שוב על שמירה: שום דבר לא יירשם פעמיים.', over2: 'חתמו על יותר ממה שרשום בימ״ח',
    who: 'מי חתם/ה', whoAbout: 'כל שינוי נשמר ביומן: מי, מתי וכמה. מספר קטן יותר נרשם כהחזרה.', save: 'שמירה', noWho: 'חסר מי חתם/ה', badN: 'צריך מספר שלם, מ-0 עד 200', cleared: 'אי אפשר למחוק מספר שכבר נשמר. אם אין, לכתוב 0.', nothing: 'לא השתנה שום מספר', saved: 'נשמר ✓', kept: 'אלה מספרים שהקלדת ועוד לא נשמרו.', building: 'שומר… בפעם הראשונה זה לוקח כדקה',
    more: 'החתמה נוספת', moreAbout: 'למי שהגיע אחר כך. כותבים רק כמה ערכות נוספו עכשיו, והן מתווספות למה שכבר חתום. אפשר כמה פעמים שצריך.', added: 'נוספו', nowSigned: n => `חתומים עכשיו: ${n}`, willBe: n => `יהיו חתומים: ${n}`, badAdd: 'צריך מספר שלם, מ-1 עד 200', noAdd: 'עוד לא נכתב כמה נוספו', fix: 'תיקון, החזרה ומלאי הימ״ח',
    moreTeams: 'כמה צוותים יש עכשיו', saveTeams: 'עדכון מספר הצוותים', onlyMore: n => `אפשר רק להוסיף: מ-${n + 1} עד ${MAX_TEAMS}`,
    drugs: 'ערכות עם סמים', others: 'ציוד בלי סמים',
    go: 'המשך פתיחת הגיליון', goAbout: 'החתימה נרשמה, אבל פתיחת הגיליון של הפלוגה לא הסתיימה.', needDrugs: 'הגיליון והקודים ייפתחו כשהפלוגה תחתום על ערכה ראשונה עם סמים.',
    differs: list => `ברשימות של הפלוגה באפליקציה המספרים אחרים מהחתימות: ${list}. ערכה שכבר נספרה לא יורדת מהרשימה לבד.`, differ: (label, app, n) => `${label} ${app} במקום ${n}`, align: 'עדכון הרשימות לפי החתימות',
    lineAbout: 'הפלוגה הזאת עובדת בדיוק כמו קודם, עם אותם קודים ואותו גיליון. כאן רק רושמים על כמה היא חתומה. מספר הערכות שלה באפליקציה לא משתנה מכאן.',
    codes: 'הקודים לפלוגה', soldiers: 'קוד לחיילי הפלוגה', lead: 'קוד לאחראי/ת צר״פ', commander: 'קוד למפקדי הלבנות', send: 'שליחת הקישור והקוד', sendCode: 'שליחת הקוד', copied: 'הועתק ✓', noCopy: 'לא הצלחתי להעתיק. אפשר לסמן את הקוד וללחוץ העתקה.',
    sendSoldiers: (name, url, code) => `אפליקציית הציוד הרפואי, ${name}\n${url}\nקוד כניסה: ${code}`, sendLead: (name, code) => `${name}: קוד אחראי/ת צר״פ לאפליקציה: ${code}\nבהגדרות בוחרים את התפקיד ומקלידים את הקוד. אחר כך פותחים את ספירת הסמים במסך הפלוגה.`, sendCommander: (name, code) => `${name}: קוד מפקדי לבנות לאפליקציה: ${code}`,
    next: 'האחראי/ת של הפלוגה נכנס/ת עם קוד הכניסה, בוחר/ת את התפקיד ופותח/ת את ספירת הסמים. בלבנות פינוי צריך גם להזין שם את מספרי האמבולנסים.', sheet: 'הגיליון של הפלוגה', book: 'הגיליון של כל הפלוגות',
    end: 'סיום ההפעלה', endAsk: 'לסיים את ההפעלה של הפלוגה? שום דבר לא נמחק, ודיווחים מהטלפונים עדיין יתקבלו.', yesEnd: 'כן, לסיים', no: 'לא', reopen: 'החזרה לפעילות', rename: 'שינוי השם',
    allTitle: 'כל הציוד', allAbout: 'חתמו / יש בימ״ח. קו אומר שעוד לא נרשם.', sum: 'סה״כ', log: 'יומן חתימות', noLog: 'עוד אין חתימות.', by: (who, by) => [who && `חתם/ה: ${who}`, `רשם/ה: ${by}`].filter(Boolean).join(' · '), moved: (was, now) => was === '' ? `${now}` : `${was} ← ${now}`,
    teamAbout: 'לכל אחד קוד אישי, שמקלידים במקום קוד הכניסה. ביומן נרשם מי עשה מה.', addName: 'שם', add: 'הוספה', renew: 'קוד חדש', remove: 'הסרה', removeAsk: name => `להסיר את ${name}? הקוד יפסיק לעבוד מיד.`, yesRemove: 'כן, להסיר', given: name => `הקוד של ${name}`, givenAbout: 'הקוד מופיע רק עכשיו. אם הוא אבד, מוציאים קוד חדש.', sendOfficer: (url, code) => `אפליקציית הציוד הרפואי\n${url}\nקוד אישי: ${code}`, first: 'קצר״פ', noTeamName: 'חסר שם',
  };
  let app = null, code = '', home = null, states = {}, asked = 0, box = null;
  const under = []; // what this screen closed off
  const last = {}; // the id of the last try of each form, see tryId() in the app

  const stored = key => { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } };
  /** Writes to the phone, or removes when there is no text. Side effects: phone storage. */
  const store = (key, text) => { try { text ? localStorage.setItem(key, text) : localStorage.removeItem(key); } catch (e) { /* the screen goes on working, and asks again next time */ } };
  const $ = s => box.querySelector(s), $$ = s => [...box.querySelectorAll(s)], esc = s => app.esc(s);

  /**
   * Sends one request of an officer. Nothing is queued: a signature must not land hours later.
   * @param {string} action @param {object} [o] - Its fields.
   * @returns {Promise<object>} The reply, or `{ok: false, error}` with no answer. Side effects: network, and signs out when the code stopped working.
   */
  async function ask(action, o = {}) {
    let j; try { j = await app.post({ code: '-', action, officerCode: code, ...o }, action === 'officerSign' ? 180e3 : undefined); } catch (e) { return { ok: false, lost: true, error: OT.offline }; }
    if (j.wrongOfficer) { store(KEY, ''); store(DRAFT, ''); code = ''; }
    return j;
  }
  /** @param {object} j - A reply with everything about the companies. Side effects: what the screens show. */
  const take = j => { if (j.ok && j.companies) home = j; return j; };
  const company = key => home.companies.find(c => c.key === key);
  const signedOf = (key, kit) => home.signed[key]?.[kit] || {};

  /* ---- the frame ---- */
  /**
   * Draws one screen.
   * @param {string} title @param {string} sub @param {string} html @param {Function} [back] - Where the arrow leads. The first screen has none.
   * Side effects: replaces what the officers see.
   */
  function draw(title, sub, html, back) {
    box.innerHTML = `<div class="otop">${back ? `<button type="button" class="round" id="of-back" aria-label="${OT.back}">${app.icon('arrow_forward')}</button>` : ''}<h1 id="of-h" tabindex="-1">${esc(title)}<small>${esc(sub)}</small></h1></div><div class="oin">${html}</div>`;
    if (back) $('#of-back').onclick = back;
    box.scrollTop = 0; $('#of-h').focus({ preventScroll: true });
  }
  /** @param {boolean} on - True while the officers' screens cover the app. Side effects: changes what can be reached. */
  function cover(on) {
    if (!box) {
      box = document.createElement('section'); box.id = 'officers'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'of-h');
      const style = document.createElement('style');
      style.textContent = `#officers{position:fixed;inset:0;z-index:8;overflow-y:auto;overscroll-behavior:contain;background:var(--bg);padding-bottom:env(safe-area-inset-bottom)}
        .otop{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;background:var(--bg);border-bottom:1px solid var(--line);padding:12px 16px;padding-top:calc(12px + env(safe-area-inset-top))}
        .otop h1{font-size:19px;line-height:24px;margin:0;outline:none}.otop small{display:block;font-size:13px;font-weight:500;color:var(--muted)}
        .oin{max-width:640px;margin:0 auto;padding:16px}.ocard{display:block;width:100%;text-align:start;border-radius:16px;padding:16px;margin-bottom:12px}.ocard h2{margin:0}.ocard p{margin:6px 0 0}
        .okit{display:grid;grid-template-columns:1fr 76px 76px;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}.okit:last-child{border:0}.okit input{text-align:center;padding:8px 2px}.okit.omore{grid-template-columns:1fr 92px}.okit.head{padding:0;font-size:13px;color:var(--muted);text-align:center}
        .ocode{font-size:28px;font-weight:800;letter-spacing:1px;margin:4px 0 10px;user-select:all;-webkit-user-select:all;overflow-wrap:anywhere}.owide{overflow-x:auto}.owide table{width:100%;border-collapse:collapse;font-size:14px;text-align:center}.owide th,.owide td{padding:9px 6px;border-bottom:1px solid var(--line)}.owide tbody th{text-align:start}`;
      document.head.append(style); document.body.append(box);
    }
    box.classList.toggle('hidden', !on);
    // What another screen over the app has closed off stays so when this one leaves.
    if (on) for (const el of document.body.children) { if (el !== box && el.tagName !== 'SCRIPT' && !el.inert) { el.inert = true; under.push(el); } }
    else under.splice(0).forEach(el => { el.inert = false; });
  }
  /** Puts a working label on a button while it saves, and shows an error beside it. @returns {Promise<object|null>} The reply when it succeeded. Also one that was lost or that came too late (`ok` is false then), because a signature has to know. */
  async function saving(btn, send, label = OT.loading) {
    app.clearErr(); const was = btn.textContent; btn.disabled = true; btn.textContent = label;
    const form = btn.closest('.oin'); form.inert = true; // what is typed now would not be in the request
    const j = take(await send()); form.inert = false; btn.disabled = false; btn.textContent = was;
    if (j.ok) return j;
    if (!code) { lost(); return null; }
    if (btn.isConnected) app.errAt(btn, j.error || OT.offline);
    return j.lost || j.written ? j : null;
  }
  /** Says that the code stopped working. Side effects: replaces the screen. */
  function lost() { draw(OT.title, OT.role, `<div class="card"><p>${OT.gone}</p><button type="button" class="primary" id="of-x">${OT.app}</button></div>`); $('#of-x').onclick = () => cover(false); }

  /* ---- all the companies ---- */
  /** Opens the first screen, and asks for everything again. Side effects: network, and replaces the screen. */
  async function load() {
    if (!home) { draw(OT.title, OT.role, `<div class="card"><p role="status">${OT.loading}</p></div><button type="button" class="quiet" id="of-x">${OT.app}</button>`); $('#of-x').onclick = () => cover(false); }
    const mine = ++asked, j = take(await ask('officerHome'));
    if (mine !== asked) return;
    if (!code) return lost();
    if (!j.ok) { draw(OT.title, OT.role, `<div class="card"><p>${esc(j.error)}</p><button type="button" class="primary" id="of-g">${OT.again}</button></div><button type="button" class="quiet" id="of-x">${OT.app}</button>`); home = null; $('#of-g').onclick = load; $('#of-x').onclick = () => cover(false); return; }
    states = {}; vCompanies();
  }
  /** @param {object} c - A company. @returns {string} How it is called up, in words. */
  const wayOf = c => [c.area, c.line ? '' : c.way === 'units' ? OT.units(c.units.length) : OT.teams(c.teams)].filter(Boolean).join(' · ');
  /** @param {object} c @returns {boolean} True when it signed for drugs and its Sheet is still missing, because making it stopped halfway. */
  const isStopped = c => !c.ready && home.items.some(x => x.drugs && signedOf(c.key, x.key).signed > 0);
  /** @param {object} c @returns {string} HTML of its state, in a word. */
  const pillOf = c => { const [cls, text] = c.ended ? ['o', OT.over] : c.line ? ['o', OT.line] : c.ready ? ['', OT.active] : isStopped(c) ? ['n', OT.stopped] : ['w', OT.waiting]; return `<span class="pill ${cls}">${text}</span>`; };
  /** @param {string} key @returns {string} HTML of how much a company signed for. What its store has is compared only for kits where both are known. */
  function signedHtml(key) {
    const all = home.items.map(x => signedOf(key, x.key)), sum = (list, f) => list.reduce((n, x) => n + (x[f] || 0), 0), some = all.filter(x => x.signed !== undefined);
    if (!some.length) return `<div class="rtop" style="margin-top:8px"><span>${OT.signed}</span><b>${OT.none}</b></div>`;
    const known = all.every(x => x.signed === undefined || x.stock !== undefined), n = sum(all, 'signed'), of = sum(all, 'stock');
    return `<div class="rtop" style="margin-top:8px"><span>${OT.signed}</span><b>${known ? OT.ofStock(n, of) : OT.only(n)}</b></div>${known && of ? `<div class="meter" style="margin-top:6px"><i style="width:${Math.min(100, Math.round(n * 100 / of))}%"></i></div>` : ''}`;
  }
  /** @param {string} key @returns {string} HTML of what the company did today. */
  const stateHtml = key => { const j = states[key]; return !j ? OT.checking : j.ok ? `${OT.state(j)}<br>${OT.people(j.people)}` : OT.noState; };
  /** Asks what each company did today, all at once, because each answer waits for another Sheet. Side effects: network, and fills the places of the answers. */
  function askStates(list) {
    list.filter(c => c.ready && !c.ended && !states[c.key]).forEach(async c => {
      const j = await ask('officerState', { key: c.key }); states[c.key] = j;
      const at = box.querySelector(`[data-state="${CSS.escape(c.key)}"]`); if (at) at.innerHTML = stateHtml(c.key);
      tellDiffers(c);
    });
  }
  /** Says on the screen of a company when its lists have other numbers than it signed for, and offers to put them right. Side effects: fills that place. */
  function tellDiffers(c) {
    const at = box.querySelector(`[data-differs="${CSS.escape(c.key)}"]`), j = states[c.key]; if (!at || !j?.ok || c.line) return;
    const list = home.items.filter(x => (signedOf(c.key, x.key).signed || 0) !== (j.lists[x.key] || 0)).map(x => OT.differ(x.label, j.lists[x.key] || 0, signedOf(c.key, x.key).signed || 0));
    at.innerHTML = list.length ? `<div class="note">${esc(OT.differs(list.join(', ')))}<div class="stack"><button type="button" id="of-go">${OT.align}</button></div></div>` : '';
    if (list.length) $('#of-go').onclick = () => goOn(c.key);
  }
  /** Finishes what a signature started and did not finish: the Sheet of a company, or its lists. Side effects: a request, and draws the company again. */
  async function goOn(key) { const j = await saving($('#of-go'), () => ask('officerSign', { id: app.uid(), key, list: [] }), OT.building); if (j?.ok) { delete states[key]; vOne(key, j.warn); } }
  /** Draws every company. Side effects: replaces the screen, network. */
  function vCompanies() {
    const card = c => `<button type="button" class="ocard" data-key="${esc(c.key)}"><div class="rtop"><h2>${esc(c.name)}</h2>${pillOf(c)}</div>${wayOf(c) ? `<p class="sub">${esc(wayOf(c))}</p>` : ''}${c.ready && !c.ended ? `<p class="sub" data-state="${esc(c.key)}" role="status">${stateHtml(c.key)}</p>` : ''}${signedHtml(c.key)}</button>`;
    const now = home.companies.filter(c => !c.ended), over = home.companies.filter(c => c.ended);
    draw(OT.title, home.me.owner ? OT.role : `${OT.role} · ${home.me.name}`, `${now.map(card).join('')}<div class="menu"><button type="button" class="primary" id="of-add">${OT.open}</button><button type="button" id="of-all">${OT.all}</button>${home.me.owner ? `<button type="button" id="of-team">${OT.team}</button>` : ''}<button type="button" id="of-re">${OT.refresh}</button></div>
      ${over.length ? `<h3>${OT.ended}</h3>${over.map(card).join('')}` : ''}<p></p><button type="button" class="quiet" id="of-x">${OT.app}</button><button type="button" class="quiet" id="of-q">${OT.out}</button>`);
    $$('[data-key]').forEach(b => { b.onclick = () => vOne(b.dataset.key); });
    $('#of-add').onclick = () => vAdd(); $('#of-all').onclick = vAll; if (home.me.owner) $('#of-team').onclick = () => vTeam();
    $('#of-re').onclick = async () => { $('#of-re').disabled = true; $('#of-re').textContent = OT.loading; await load(); if (home) app.toast(OT.fresh); };
    $('#of-x').onclick = () => cover(false); $('#of-q').onclick = () => { store(KEY, ''); store(DRAFT, ''); code = ''; home = null; cover(false); };
    askStates(now);
  }

  /* ---- calling up a company ---- */
  /** Asks who is called up and how. Side effects: replaces the screen. Saving is a request, and goes on to the equipment. */
  function vAdd() {
    const pick = { way: '', units: new Set() };
    draw(OT.open, '', `<div class="card"><label for="of-n">${OT.name}</label><input id="of-n" maxlength="40" autocomplete="off" placeholder="${OT.nameHint}"><label for="of-a">${OT.area}</label><input id="of-a" maxlength="40" autocomplete="off" placeholder="${OT.areaHint}">
      <label>${OT.way}</label><div id="of-w"><button type="button" class="way" data-way="units" aria-pressed="false"><b>${OT.whole}</b><small>${OT.wholeAbout}</small></button><button type="button" class="way" data-way="teams" aria-pressed="false"><b>${OT.single}</b><small>${OT.singleAbout}</small></button></div>
      <div id="of-how"></div></div><button type="button" class="primary" id="of-k">${OT.toKits}</button>`, vCompanies);
    const how = () => {
      const kept = Object.fromEntries($$('[data-loc]').map(x => [x.dataset.loc, x.value]));
      $('#of-how').innerHTML = pick.way === 'teams' ? `<label for="of-t">${OT.howMany}</label><input id="of-t" type="number" inputmode="numeric" min="1" max="${MAX_TEAMS}">` : pick.way !== 'units' ? ''
        : `<label>${OT.which}</label><div class="chips" id="of-u">${Array.from({ length: MAX_UNITS }, (_, i) => `<button type="button" data-n="${i + 1}" class="${pick.units.has(i + 1) ? 'on' : ''}" aria-pressed="${pick.units.has(i + 1)}">${i + 1}</button>`).join('')}</div>
          ${pick.units.size > 1 ? [...pick.units].sort((a, b) => a - b).map(n => `<label for="of-l${n}">${OT.where(n)}</label><input id="of-l${n}" data-loc="${n}" maxlength="40" autocomplete="off" value="${esc(kept[n] || '')}">`).join('') + `<p class="sub">${OT.whereAbout}</p>` : ''}`;
      if (pick.way === 'units') $('#of-u').onclick = e => { const n = +e.target.closest('button')?.dataset.n; if (!n) return; pick.units.has(n) ? pick.units.delete(n) : pick.units.add(n); how(); };
    };
    $('#of-w').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.way === pick.way) return; pick.way = b.dataset.way; $$('.way').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); how(); };
    $('#of-k').onclick = async () => {
      const btn = $('#of-k'), name = $('#of-n').value.trim(), area = $('#of-a').value.trim(), teams = Number($('#of-t')?.value);
      if (!name) return app.errAt(btn, OT.noName, $('#of-n')); if (!area) return app.errAt(btn, OT.noArea, $('#of-a')); if (!pick.way) return app.errAt(btn, OT.noWay, $('#of-w'));
      if (pick.way === 'units' && !pick.units.size) return app.errAt(btn, OT.noUnits, $('#of-u'));
      if (pick.way === 'teams' && !(Number.isInteger(teams) && teams >= 1 && teams <= MAX_TEAMS)) return app.errAt(btn, OT.noTeams, $('#of-t'));
      const o = { name, area, way: pick.way, ...(pick.way === 'teams' ? { teams } : { units: [...pick.units].map(n => ({ n, loc: $(`#of-l${n}`)?.value.trim() || '' })) }) };
      const j = await saving(btn, () => ask('officerOpen', { id: app.tryId(last, o), ...o }));
      if (j?.ok) vSign(j.key);
    };
  }

  /* ---- what a company signed for ---- */
  /**
   * @param {string} key @param {string} mode - `total` or `more`.
   * @returns {object} What was typed for this company on that screen and not saved: `{id, prev, who, n, was}`, with the numbers by field, and what was written when they were typed. The id stays the same
   * until something else is typed, and `prev` are the ids of tries that got no answer, so that saving again, even after the app was closed, never adds twice. Side effects: removes a draft that the receiver already has.
   */
  function draftOf(key, mode) {
    try {
      const d = JSON.parse(stored(DRAFT))[`${key}|${mode}`];
      if (d && [d.id, ...d.prev].some(isSaved)) keepDraft(key, mode, null); else if (d) return d;
    } catch (e) { /* none */ }
    return { id: app.uid(), prev: [], who: '', n: {}, was: {} };
  }
  /** Keeps what was typed on one form, or forgets it when d is null. Each form of each company has its own. Side effects: phone storage. */
  function keepDraft(key, mode, d) {
    let all = {}; try { all = JSON.parse(stored(DRAFT)) || {}; } catch (e) { /* none */ }
    if (d) all[`${key}|${mode}`] = d; else delete all[`${key}|${mode}`];
    store(DRAFT, Object.keys(all).length ? JSON.stringify(all) : '');
  }
  /** @param {string} id - Of a request. @returns {boolean} True when the log shows that the receiver wrote it. */
  const isSaved = id => home.log.some(x => x.id === id);
  const KINDS = [[OT.drugs, x => x.drugs], [OT.others, x => !x.drugs]];
  /** @param {string} f - The name of a field. @param {string} label @param {*} value @returns {string} HTML of a place for a number. */
  const numberHtml = (f, label, value) => `<input type="number" inputmode="numeric" min="0" max="200" data-f="${esc(f)}" aria-label="${esc(label)}" value="${esc(value ?? '')}">`;
  /** @param {string} f @returns {HTMLInputElement} */
  const fieldOf = f => $(`[data-f="${CSS.escape(f)}"]`);

  /**
   * Draws a form of numbers of kits with who signed, and keeps what is typed on the phone until it is saved.
   * @param {string} key - The company. @param {string} mode - `total` or `more`.
   * @param {object} o - `title`, `about`, `head` (HTML over the numbers), `row(x, n)` (HTML of a kit, where n are the numbers of the draft), `typed()` (what was typed, as the request needs it, each with `f`, its field),
   * `wrong(list)` (what is wrong, `[text, element]`, or nothing) `tell()` (writes what the numbers mean) and, where the numbers replace others, `base` (what was written when each was shown) and `renew()` (shows what is written now).
   * Side effects: replaces the screen, phone storage. Saving is a request.
   */
  function signForm(key, mode, o) {
    const c = company(key), draft = draftOf(key, mode), prev = draft.prev; let id = draft.id;
    const group = ([title, of]) => { const list = home.items.filter(of); return list.length ? `<div class="card"><h2>${title}</h2>${o.head}${list.map(x => o.row(x, draft.n)).join('')}</div>` : ''; };
    draw(c.name, o.title, `<p class="sub">${o.about}</p>${Object.keys(draft.n).length ? `<div class="note">${OT.kept}</div>` : ''}${KINDS.map(group).join('')}
      <div class="card"><label for="of-sw" style="margin-top:0">${OT.who}</label><input id="of-sw" maxlength="60" autocomplete="off" value="${esc(draft.who)}"><p class="sub">${OT.whoAbout}</p></div><button type="button" class="primary" id="of-k">${OT.save}</button>`, () => vOne(key));
    Object.assign(o.base || {}, draft.was); o.renew?.(); o.tell();
    $('.oin').oninput = () => {
      o.tell(); id = app.uid(); const list = o.typed(), who = $('#of-sw').value;
      keep(list, who);
    };
    const keep = (list, who) => keepDraft(key, mode, list.length || who || prev.length ? { id, prev, who, n: Object.fromEntries(list.map(x => [x.f, fieldOf(x.f).value])), was: Object.fromEntries(list.map(x => [x.f, x.was])) } : null);
    // An answer may come after the officer left this form, and then it must not move them.
    const done = (btn, warn) => { keepDraft(key, mode, null); delete states[key]; if (!btn.isConnected) return; app.toast(OT.saved); vOne(key, warn); };
    $('#of-k').onclick = async () => {
      const btn = $('#of-k'), list = o.typed(), who = $('#of-sw').value.trim(), bad = o.wrong(list);
      if (bad) return app.errAt(btn, ...bad);
      if (list.some(x => x.what === 'signed') && !who) return app.errAt(btn, OT.noWho, $('#of-sw'));
      const j = await saving(btn, () => ask('officerSign', { id, key, who, list: list.map(({ f, ...x }) => x), ...(prev.length && { prev }) }), c.line || c.ready ? OT.loading : OT.building);
      if (j?.ok) return done(btn, j.warn);
      if (!code) return;
      if (j?.lost) { if (!prev.includes(id)) prev.push(id); if (btn.isConnected) { keep(list, who); $('.errbox').textContent = OT.unsure; } }
      // The reply may be lost after the receiver wrote it. Ask what is written, so that nobody types it again.
      const sent = id; await refreshUnder();
      if (isSaved(sent)) return done(btn);
      if (j?.written) return done(btn, j.error);
      if (btn.isConnected) { o.renew?.(); o.tell(); }
    };
  }
  /** Asks how many kits the store has and how many were signed for altogether. Also for corrections and for what is given back. Side effects: as signForm(). */
  function vSign(key) {
    const c = company(key), id = (kit, what) => `${what}-${kit}`, value = f => fieldOf(f).value.trim(), fields = home.items.flatMap(x => ['stock', 'signed'].map(what => ({ kit: x.key, what, f: id(x.key, what) })));
    const written = x => signedOf(key, x.kit)[x.what] ?? null, base = Object.fromEntries(fields.map(x => [x.f, written(x)])), moved = {};
    const field = (x, what, n) => numberHtml(id(x.key, what), `${x.label}, ${what === 'stock' ? OT.stock : OT.now}`, n[id(x.key, what)] ?? signedOf(key, x.key)[what]);
    signForm(key, 'total', {
      base,
      // Another phone may have written other numbers since these were shown. Sending the old ones would put them back, so the new ones take their place and a typed one is asked for again.
      renew: () => fields.forEach(x => {
        const now = written(x), was = base[x.f], el = fieldOf(x.f); if (now === was) return;
        if (el.value.trim() !== String(was ?? '')) moved[x.kit] = OT.movedOn(now, el.value.trim());
        el.value = now ?? ''; base[x.f] = now;
      }),
      title: OT.sign, about: OT.signAbout, head: `<div class="okit head"><span></span><span>${OT.stock}</span><span>${OT.now}</span></div>`,
      row: (x, n) => `<div class="okit" data-kit="${esc(x.key)}"><div><b>${esc(x.label)}</b><div class="sub" data-left></div></div>${field(x, 'stock', n)}${field(x, 'signed', n)}</div>`,
      typed: () => fields.map(x => { const text = value(x.f); return { ...x, was: base[x.f], now: text === '' ? null : Number(text) }; }).filter(x => x.now !== x.was || fieldOf(x.f).validity.badInput),
      wrong: list => {
        const x = list.find(x => x.now === null || !Number.isInteger(x.now) || x.now < 0 || x.now > 200);
        return x ? [x.now === null && !fieldOf(x.f).validity.badInput ? OT.cleared : OT.badN, fieldOf(x.f)] : list.length ? null : [OT.nothing];
      },
      tell: () => home.items.forEach(x => {
        const at = $(`[data-kit="${CSS.escape(x.key)}"] [data-left]`), stock = value(id(x.key, 'stock')), signed = value(id(x.key, 'signed')), both = stock !== '' && signed !== '', n = stock - signed;
        at.textContent = [moved[x.key], both ? n < 0 ? OT.over2 : OT.left(n) : c.line ? OT.listed(x.n) : ''].filter(Boolean).join(' · '); at.classList.toggle('bad', both && n < 0);
      }),
    });
  }
  /** Asks only what was added now, for people who came later. The receiver adds it to what is written by then, so two officers can sign people at the same time. Side effects: as signForm(). */
  function vMore(key) {
    const value = x => fieldOf(x.key).value.trim();
    signForm(key, 'more', {
      title: OT.more, about: OT.moreAbout, head: `<div class="okit omore head"><span></span><span>${OT.added}</span></div>`,
      row: (x, n) => `<div class="okit omore" data-kit="${esc(x.key)}"><div><b>${esc(x.label)}</b><div class="sub" data-left></div></div>${numberHtml(x.key, `${x.label}, ${OT.added}`, n[x.key])}</div>`,
      typed: () => home.items.filter(x => value(x) !== '' || fieldOf(x.key).validity.badInput).map(x => ({ kit: x.key, what: 'signed', add: Number(value(x)), f: x.key })),
      wrong: list => { const x = list.find(x => !Number.isInteger(x.add) || x.add < 1 || x.add > 200); return x ? [OT.badAdd, fieldOf(x.f)] : list.length ? null : [OT.noAdd]; },
      tell: () => home.items.forEach(x => {
        const at = $(`[data-kit="${CSS.escape(x.key)}"] [data-left]`), { stock, signed = 0 } = signedOf(key, x.key), will = signed + Number(value(x)), over = stock !== undefined && will > stock;
        at.textContent = [value(x) ? OT.willBe(will) : OT.nowSigned(signed), over ? OT.over2 : stock !== undefined ? OT.left(stock - will) : ''].filter(Boolean).join(' · '); at.classList.toggle('bad', over);
      }),
    });
  }
  /** Learns what is saved now, after a save that failed, so that the next try is compared with it. What was typed stays. Side effects: network. */
  async function refreshUnder() { take(await ask('officerHome')); }

  /* ---- one company ---- */
  /**
   * Hands a text to another app, or copies it where the phone has no list of apps.
   * @param {string} text Side effects: opens the phone's list, or changes the clipboard.
   */
  async function pass(text) {
    if (navigator.share) return navigator.share({ text }).catch(() => {}); // closing the list of apps is not a failure
    try { await navigator.clipboard.writeText(text); app.toast(OT.copied); } catch (e) { app.toast(OT.noCopy); }
  }
  const link = () => location.origin + location.pathname.replace(/index\.html$/, '');
  /** @param {string} id @param {string} title @param {string} value @param {string} send @returns {string} HTML of a code to pass on. */
  const codeHtml = (id, title, value, send) => `<div class="card"><h2>${esc(title)}</h2><p class="ocode" dir="ltr">${esc(value)}</p><button type="button" class="soft" style="width:100%" id="${id}">${send}</button></div>`;
  /** @param {string} key @param {string} [warn] - What the last save could not do. Side effects: replaces the screen, network. */
  function vOne(key, warn) {
    const c = company(key), stopped = isStopped(c), some = home.items.some(x => signedOf(key, x.key).signed !== undefined);
    draw(c.name, wayOf(c), `${warn ? `<div class="note" role="status">${esc(warn)}</div>` : ''}${c.line ? `<p class="sub">${OT.lineAbout}</p>` : ''}
      <div class="card"><div class="rtop"><h2>${OT.sign}</h2>${pillOf(c)}</div>${signedHtml(key)}${c.ready && !c.ended ? `<p class="sub" data-state="${esc(key)}" role="status">${stateHtml(key)}</p>` : ''}${some ? `<button type="button" class="primary" id="of-m" style="margin-top:12px">${OT.more}</button><button type="button" id="of-s" style="width:100%;margin-top:8px">${OT.fix}</button>` : `<button type="button" class="primary" id="of-s" style="margin-top:12px">${OT.sign}</button>`}${logHtml(home.log.filter(r => r.key === key).slice(0, 10), false)}</div>
      <div data-differs="${esc(key)}"></div>${stopped ? `<div class="card"><p>${OT.goAbout}</p><button type="button" class="primary" id="of-go">${OT.go}</button></div>` : !c.ready && !warn ? `<div class="note">${OT.needDrugs}</div>` : ''}
      ${c.ready && !c.line ? `${codeHtml('of-1', OT.soldiers, c.code, OT.send)}${codeHtml('of-2', OT.lead, c.lead, OT.sendCode)}${c.commander ? codeHtml('of-3', OT.commander, c.commander, OT.sendCode) : ''}<p class="sub">${OT.next}</p><p><a href="${esc(c.url)}" target="_blank" rel="noopener">${OT.sheet}</a></p>` : ''}
      ${c.line ? '' : `${c.way === 'teams' ? `<div class="card"><label for="of-tt" style="margin-top:0">${OT.moreTeams}</label><input id="of-tt" type="number" inputmode="numeric" min="${c.teams}" max="${MAX_TEAMS}" value="${c.teams}"><div class="menu"><button type="button" id="of-ts">${OT.saveTeams}</button></div></div>` : ''}<div class="card"><label for="of-rn" style="margin-top:0">${OT.name}</label><input id="of-rn" maxlength="40" autocomplete="off" value="${esc(c.name)}"><div class="menu"><button type="button" id="of-rs">${OT.rename}</button><button type="button" id="of-e">${c.ended ? OT.reopen : OT.end}</button></div><div id="of-ea"></div></div>`}`, vCompanies);
    $('#of-s').onclick = () => vSign(key); if (some) $('#of-m').onclick = () => vMore(key);
    if (stopped) $('#of-go').onclick = () => goOn(key);
    if (c.ready && !c.line) { $('#of-1').onclick = () => pass(OT.sendSoldiers(c.name, link(), c.code)); $('#of-2').onclick = () => pass(OT.sendLead(c.name, c.lead)); if (c.commander) $('#of-3').onclick = () => pass(OT.sendCommander(c.name, c.commander)); }
    if (!c.line) {
      const edit = async (btn, o) => { if ((await saving(btn, () => ask('officerEdit', { key, ...o })))?.ok) { app.toast(OT.saved); vOne(key); } };
      $('#of-rs').onclick = () => { const name = $('#of-rn').value.trim(); if (!name) return app.errAt($('#of-rs'), OT.noName, $('#of-rn')); edit($('#of-rs'), { name }); };
      if (c.way === 'teams') $('#of-ts').onclick = () => { const teams = Number($('#of-tt').value); if (!(Number.isInteger(teams) && teams > c.teams && teams <= MAX_TEAMS)) return app.errAt($('#of-ts'), OT.onlyMore(c.teams), $('#of-tt')); edit($('#of-ts'), { teams }); };
      $('#of-e').onclick = () => { if (c.ended) return edit($('#of-e'), { ended: false }); askFirst($('#of-ea'), OT.endAsk, OT.yesEnd, btn => edit(btn, { ended: true })); };
    }
    askStates([c]); tellDiffers(c);
  }
  /** Asks before something that is hard to take back. @param {HTMLElement} at @param {string} text @param {string} yes @param {Function} run - Gets the button. Side effects: fills that place. */
  function askFirst(at, text, yes, run) {
    at.innerHTML = `<div class="note" role="alert"><p style="margin:0">${esc(text)}</p><div class="stack"><button type="button" data-y>${yes}</button><button type="button" data-n>${OT.no}</button></div></div>`;
    at.querySelector('[data-y]').onclick = e => run(e.target); at.querySelector('[data-n]').onclick = () => { at.innerHTML = ''; };
  }

  /* ---- all the equipment ---- */
  const when = at => at ? new Date(at).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  /** @param {object[]} list - Lines of the log. @param {boolean} named - True to say of which company each one is. @returns {string} HTML of them. */
  const logHtml = (list, named) => list.map(r => `<div class="rec">${esc([when(r.at), named && r.company, r.what].filter(Boolean).join(' · '))} · <b>${esc(r.kit)}</b>: ${esc(OT.moved(r.was, r.now))}<br><span class="sub">${esc(OT.by(r.who, r.by))}</span></div>`).join('');
  /** Draws what every active company signed for, and the newest signatures. Side effects: replaces the screen. */
  function vAll() {
    const list = home.companies.filter(c => !c.ended), cell = x => `${x.signed ?? '–'}/${x.stock ?? '–'}`;
    const sum = (x, f) => { const known = list.map(c => signedOf(c.key, x.key)[f]).filter(n => n !== undefined); return known.length ? known.reduce((a, b) => a + b, 0) : undefined; };
    draw(OT.allTitle, '', `<p class="sub">${OT.allAbout}</p><div class="card owide"><table><thead><tr><td></td>${list.map(c => `<th scope="col">${esc(c.name)}</th>`).join('')}<th scope="col">${OT.sum}</th></tr></thead><tbody>${home.items.map(x => `<tr><th scope="row">${esc(x.label)}</th>${list.map(c => `<td dir="ltr">${cell(signedOf(c.key, x.key))}</td>`).join('')}<td dir="ltr"><b>${cell({ signed: sum(x, 'signed'), stock: sum(x, 'stock') })}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h2>${OT.log}</h2>${logHtml(home.log, true) || `<p class="sub">${OT.noLog}</p>`}</div><p><a href="${esc(home.book)}" target="_blank" rel="noopener">${OT.book}</a></p>`, vCompanies);
  }

  /* ---- the team ---- */
  /** Draws who has a personal code. Only the first officer gets here. @param {object} [given] - A code that was just made: `{name, code}`. Side effects: replaces the screen. */
  function vTeam(given) {
    draw(OT.team, '', `<p class="sub">${OT.teamAbout}</p>${given ? `${codeHtml('of-g1', OT.given(given.name), given.code, OT.send)}<p class="sub">${OT.givenAbout}</p>` : ''}
      <div class="card">${home.team.map(o => `<div class="row"><div class="rtop"><b class="name">${esc(o.name)}</b>${o.owner ? '' : `<button type="button" data-renew="${esc(o.id)}">${OT.renew}</button><button type="button" data-remove="${esc(o.id)}">${OT.remove}</button>`}</div><div data-ask="${esc(o.id)}"></div></div>`).join('')}</div>
      <div class="card"><label for="of-tn" style="margin-top:0">${OT.addName}</label><input id="of-tn" maxlength="40" autocomplete="off"><button type="button" class="primary" id="of-k" style="margin-top:12px">${OT.add}</button></div>`, vCompanies);
    if (given) $('#of-g1').onclick = () => pass(OT.sendOfficer(link(), given.code));
    const change = async (btn, o) => { const j = await saving(btn, () => ask('officerTeam', o)); if (j?.ok) vTeam(j.given); };
    $$('[data-renew]').forEach(b => { b.onclick = () => change(b, { do: 'renew', who: b.dataset.renew }); });
    $$('[data-remove]').forEach(b => { const who = b.dataset.remove; b.onclick = () => askFirst($(`[data-ask="${CSS.escape(who)}"]`), OT.removeAsk(home.team.find(o => o.id === who).name), OT.yesRemove, y => change(y, { do: 'remove', who })); });
    $('#of-k').onclick = () => { const o = { do: 'add', name: $('#of-tn').value.trim() }; if (!o.name) return app.errAt($('#of-k'), OT.noTeamName, $('#of-tn')); change($('#of-k'), { id: app.tryId(last, o), ...o }); };
  }

  window.Officers = {
    /** @returns {boolean} True when an officer signed in on this phone. */
    signedIn: () => !!stored(KEY),
    /**
     * Opens the officers' screens over the app.
     * @param {object} helpers - What they use of the app: post, esc, icon, toast, errAt, clearErr, tryId and uid.
     * @param {string} [typed] - A personal code that the receiver just recognised. Without it the one on the phone is used.
     * Side effects: phone storage, network, and covers the app.
     */
    open(helpers, typed) { app = helpers; code = typed || stored(KEY); if (!code) return; if (typed) { store(KEY, typed); home = null; } cover(true); load(); },
  };
})();
