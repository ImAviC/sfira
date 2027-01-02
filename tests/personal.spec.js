const { test, expect, month } = require('./support/app');
const { config, personal } = require('./support/kits');

const LEAD = { role: 'q', kits: {} }, DAY = 24 * 3600e3;
const [VEST, MEDIC] = ['vest', 'medic'].map(k => config.kits[k].name);
const held = (kit, no, by, part = 'drugs', loc = 'אתר א') => ({ kit, no, part, by, phone: 'p-' + by, loc, at: 1 });
/** A check as the sheet has it. @param {string} by @param {object} weekly @param {number} [days] - How long ago. */
const report = (by, weekly, days = 0) => ({ id: [by, weekly.kit, weekly.team, days].join('-'), part: 'weekly', kit: 'בדיקה שבועית', no: weekly.team || 0, by, ts: new Date(Date.now() - days * DAY).toISOString(), rows: [],
  weekly: { team: 0, type: '', car: '', copy: 1, of: 1, missing: [], faults: [], expiring: [], exps: [], note: '', ...weekly } });
const own = (by, kit, copy, more, days) => report(by, { kit, copy, person: true, whose: by, ...more }, days);
const mine = phone => phone.page.locator('#mv');
/** Opens the weekly check. */
const weekly = async phone => { await phone.tab('daily'); await phone.page.click('#hf [data-v="1"]'); };
/** Counts the only item of the kit and goes to the summary. @param {string} [exp] - Written when given. */
const count = async (phone, n, exp) => {
  await phone.page.fill('#wp .left', n); if (exp) await phone.page.fill('#wp .bexp', exp);
  await phone.page.click('#go');
};

test.beforeEach(({ receiver }) => { receiver.config.weekly.kits.push(...structuredClone(personal)); });

test('a medic checks their own kit by its number, with no ambulance', async ({ phone, receiver }) => {
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await expect(mine(phone)).toContainText('ווסט דמה ב, מספר 2');
  await expect(mine(phone)).toContainText('עוד לא נבדק השבוע');
  await expect(mine(phone)).not.toContainText('ווסט דמה א');
  await mine(phone).locator('[data-k]').click();
  await expect(phone.page.locator('#wp')).toContainText('ווסט דמה ב, מספר 2 · שלב 1 מתוך 1');
  await expect(phone.page.locator('#wp')).not.toContainText('עד 3 ימים');
  await count(phone, '1', month(12));
  await expect(phone.page.locator('#ds')).toContainText('ווסט דמה ב, מספר 2');
  await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0]).toMatchObject({ by: 'דנה', no: 0, loc: 'אתר א' });
  expect(receiver.log[0].weekly).toEqual({ team: 0, type: '', car: '', person: true, whose: 'דנה', kit: 'medic', copy: 2, of: 1, missing: [{ item: 'מלאי ו', box: '', n: 1, std: 2, why: '', gear: false }],
    faults: [], expiring: [], exps: [{ item: 'מלאי ו', box: '', exp: month(12) }], note: '', marks: { 'כיסים': { 'מלאי ו': { n: '1', exp: month(12) } } } });
  await phone.page.click('#back');
  await expect(mine(phone).locator('[data-k]')).toHaveText('✓ נבדק');
  await expect(mine(phone)).toContainText('דבר אחד להשלמה');
});

test('a senior medic has the kit whose bag is on them, and the ambulance has none', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { mv: '3' } }); await weekly(phone);
  await expect(mine(phone)).toContainText('ווסט דמה א, מספר 3');
  await phone.page.click('#dt [data-t="ALS"]'); await phone.page.click('#dm [data-n="2"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  await expect(phone.page.locator('#wr .row')).toHaveCount(4);
  await expect(phone.page.locator('#wr')).not.toContainText('ווסט');
  await expect(mine(phone)).toContainText('ווסט דמה א, מספר 3');
});

test('someone with no number is sent to settings', async ({ phone }) => {
  await phone.start({ role: 'mtb', kits: { ma: '1' } }); await weekly(phone);
  await expect(mine(phone)).toContainText('עוד לא רשום עליך מספר');
  await mine(phone).locator('[data-s]').click();
  await expect(phone.page.locator('#sv')).toBeVisible();
});

test('the check is kept and sent later with no reception, also after the app is closed', async ({ phone, receiver }) => {
  await phone.start(); await weekly(phone); await phone.readyForOffline(); await phone.airplane(true);
  await mine(phone).locator('[data-k]').click(); await phone.page.fill('#wp .left', '2');
  await phone.reopen(); await phone.page.click('[data-h^="vest|"]');
  await expect(phone.page.locator('#wp .left')).toHaveValue('2');
  await count(phone, '2', month(12)); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.reopen(); await phone.tab('daily');
  await expect(mine(phone).locator('[data-k]')).toHaveText('✓ נבדק');
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(1);
  expect(receiver.log[0].weekly).toMatchObject({ person: true, kit: 'medic', copy: 2 });
});

test('the check from another phone is shown, with its expiry dates', async ({ phone, receiver }) => {
  receiver.log.push(own('נועה', 'medic', 2, { exps: [{ item: 'מלאי ו', box: '', exp: month(9) }] }), own('רון', 'medic', 3));
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await expect(mine(phone).locator('[data-k]')).toHaveText('✓ נבדק');
  await expect(mine(phone)).toContainText('נועה');
  await mine(phone).locator('[data-k]').click(); await phone.page.click('#ag');
  await expect(phone.page.locator('.note')).toContainText('כבר נבדק השבוע');
  await phone.page.fill('#wp .left', '2');
  await expect(phone.page.locator('#wp .bexp')).toHaveValue(month(9));
});

test('a check made in an ambulance does not count for the kit of a person, and its dates are not filled in', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.forEach(k => { delete k.personal; });
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="1"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  await expect(mine(phone)).toHaveCount(0);
  await phone.page.locator('#wr [data-kit="medic"] button').click(); await phone.page.click('#wn [data-n="1"]');
  await count(phone, '2', month(8)); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  receiver.config.weekly.kits.filter(k => ['vest', 'medic'].includes(k.key)).forEach(k => { k.personal = true; });
  await phone.reopen(); await phone.tab('daily');
  await expect(mine(phone)).toContainText('עוד לא נבדק השבוע');
  await mine(phone).locator('[data-k]').click(); await phone.page.fill('#wp .left', '2');
  await expect(phone.page.locator('#wp .bexp')).toHaveValue('');
});

test('dates of one person are not filled in for another', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.forEach(k => { delete k.personal; });
  receiver.holds = [held(MEDIC, 5, 'יעל')];
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="1"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  await phone.page.locator('#wr [data-kit="medic"] button').click(); await phone.page.click('#wn [data-n="1"]');
  await count(phone, '2', month(8)); await phone.page.click('#go'); await expect(phone.saved()).toBeVisible();
  receiver.config.weekly.kits.filter(k => ['vest', 'medic'].includes(k.key)).forEach(k => { k.personal = true; });
  await phone.reopen(); await phone.tab('daily');
  await mine(phone).locator('[data-o]').click(); await phone.page.locator('#vo button').click();
  await phone.page.fill('#wp .left', '2');
  await expect(phone.page.locator('#wp .bexp')).toHaveValue('');
});

test('the lead sees who has not checked, what is missing and who is done', async ({ phone, receiver }) => {
  const lack = [{ item: 'מלאי ו', box: '', n: 1, std: 2, why: '', gear: false }];
  receiver.holds = [held(VEST, 1, 'אורי', 'bag'), held(VEST, 2, 'לא מחזיק', 'drugs'), held(MEDIC, 1, '<b>יעל</b>', 'drugs', 'אתר ב'), held(MEDIC, 2, 'דנה'), held(MEDIC, 3, 'גיל'), held(MEDIC, 4, 'רון')];
  receiver.log.push(own('דנה', 'medic', 2, { missing: lack, exps: [{ item: 'מלאי ו', box: '', exp: month(1) }], expiring: [{ item: 'מלאי ו', box: '', exp: month(1) }] }),
    own('אורי', 'vest', 1), report('גיל', { kit: 'medic', team: 1, type: 'BLS', missing: lack }), own('רון', 'medic', 4, {}, 8));
  await phone.start(LEAD); await phone.tab('company');
  const card = phone.page.locator('#pv'), week = phone.page.locator('#wk');
  await expect(card).toContainText('נבדקו 2 מתוך 5');
  await expect(card.locator('h3')).toHaveText(['עוד לא בדקו (3)', 'מה צריך להשלים (1)', 'נבדקו ותקינים (1)']);
  await expect(card.locator('.rec').filter({ hasText: '<b>יעל</b>' })).toContainText('ווסט דמה ב 1 · 📍 אתר ב');
  await expect(card.locator('.rec').filter({ hasText: 'גיל' })).toContainText('ווסט דמה ב 3'); // the check in an ambulance does not say which kit it was
  await expect(card.locator('.rec').filter({ hasText: 'דנה' })).toBeHidden();
  await card.locator('summary').click();
  await expect(card.locator('.rec').filter({ hasText: 'דנה' })).toBeVisible();
  await expect(card.locator('.rec').filter({ hasText: 'דנה' })).toContainText('מלאי ו: יש 1 מתוך 2');
  await expect(card).not.toContainText('לא מחזיק');
  await expect(week.locator('th')).not.toContainText(['ווסט']);
  await expect(phone.page.locator('#rm')).not.toContainText('ווסט דמה');
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="list"]');
  await expect(phone.page.locator('#lkl h3')).toHaveText(['צוות 1 (1)', 'ווסט דמה ב, מספר 2 · דנה (2)']);
});

test('a name with quotes or markup is only text in the list of what is missing, and its list stays open', async ({ phone, receiver }) => {
  const lack = [{ item: 'מלאי ו', box: '', n: 1, std: 2, why: '', gear: false }], name = 'רס"ן <img src=x onerror="window.hacked=1">';
  receiver.holds = [held(MEDIC, 1, name)];
  receiver.log.push(own(name, 'medic', 1, { missing: lack }));
  await phone.start(LEAD); await phone.tab('lacks');
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="list"]');
  const list = phone.page.locator('#lkl'), item = list.getByText('מלאי ו');
  await expect(list.locator('h3')).toHaveText(`ווסט דמה ב, מספר 1 · ${name} (1)`);
  await list.locator('summary').click();
  await expect(item).toBeVisible();
  await list.locator('.st').click();
  await expect(phone.page.locator('main')).toContainText(name);
  await phone.page.click('#up'); // draws the list again
  await expect(item).toBeVisible();
  expect(await phone.page.evaluate(() => window.hacked)).toBeUndefined();
});

test('a check by its owner replaces the one from the ambulance', async ({ phone, receiver }) => {
  const near = [{ item: 'מלאי ו', box: '', exp: month(1) }], lack = [{ item: 'מלאי ו', box: '', n: 0, std: 2, why: '', gear: false }];
  receiver.holds = [held(MEDIC, 3, 'גיל')];
  receiver.log.push(report('גיל', { kit: 'medic', team: 1, type: 'BLS', missing: lack, exps: near, expiring: near, note: 'הערה ישנה' }), { ...own('גיל', 'medic', 3), ts: new Date(Date.now() + 1000).toISOString() });
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('#pv')).toContainText('נבדקו ותקינים (1)');
  await expect(phone.page.locator('#wk')).not.toContainText('הערה ישנה');
});

test('what someone checked for others in an ambulance stays on the lead\'s list', async ({ phone, receiver }) => {
  const lack = [{ item: 'מלאי ו', box: '', n: 0, std: 2, why: '', gear: false }];
  receiver.log.push(report('גיל', { kit: 'medic', team: 1, type: 'BLS' }), { ...report('גיל', { kit: 'medic', team: 1, type: 'BLS', copy: 2, missing: lack }), id: 'two' }, own('גיל', 'medic', 3));
  await phone.start(LEAD); await phone.tab('lacks');
  await phone.tab('lacks'); await phone.page.click('#lk [data-go="list"]');
  await phone.page.locator('#lkl summary').first().click();
  await expect(phone.page.locator('#lkl .fold').first()).toContainText('חסרים 2');
});

test('with no answer the lead is told so', async ({ phone, receiver }) => {
  await phone.start(LEAD); await phone.airplane(true); await phone.tab('company');
  await expect(phone.page.locator('#pv')).toContainText('ווסטים השבוע');
  await expect(phone.page.locator('#pv')).not.toContainText('נבדקו');
});

test('anyone can check the kit of someone else, and the report says whose it is and who checked', async ({ phone, receiver }) => {
  receiver.holds = [held(VEST, 1, 'אורי', 'bag'), held(MEDIC, 5, '<b>יעל</b>')];
  receiver.log.push(own('אורי', 'vest', 1), own('<b>יעל</b>', 'medic', 5, { exps: [{ item: 'מלאי ו', box: '', exp: month(7) }] }, 8));
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await mine(phone).getByText('לבדוק ווסט של מישהו אחר').click();
  const rows = phone.page.locator('#vo .row');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'אורי' })).toContainText('✓ נבדק');
  await phone.page.fill('#vq', 'יעל');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('ווסט דמה ב, מספר 5 · עוד לא נבדק השבוע');
  await rows.locator('button').click();
  await expect(phone.page.locator('#wp')).toContainText('ווסט דמה ב, מספר 5, של <b>יעל</b>');
  await phone.page.fill('#wp .left', '2');
  await expect(phone.page.locator('#wp .bexp')).toHaveValue(month(7));
  await phone.page.click('#up');
  await phone.airplane(true);
  await mine(phone).locator('[data-n="5"]').click(); // begun here, so it goes on with no reception too
  await phone.page.click('#go'); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible();
  await phone.airplane(false);
  await expect.poll(() => receiver.log.length).toBe(3);
  expect(receiver.log[2]).toMatchObject({ by: 'דנה', weekly: { person: true, whose: '<b>יעל</b>', kit: 'medic', copy: 5 } });
  await phone.tab('daily');
  await expect(mine(phone)).toContainText('עוד לא נבדק השבוע');
});

test('the lead sees who checked the kit of someone else', async ({ phone, receiver }) => {
  receiver.holds = [held(MEDIC, 5, 'יעל')];
  receiver.log.push(own('דנה', 'medic', 5, { whose: 'יעל' }));
  await phone.start(LEAD); await phone.tab('company');
  await expect(phone.page.locator('#pv .rec')).toContainText('יעל');
  await expect(phone.page.locator('#pv .rec')).toContainText('בדק/ה: דנה');
  await weekly(phone); await phone.page.locator('#mv [data-o]').click();
  await expect(phone.page.locator('#vo')).toContainText('יעל');
});

test('with no reception the list of others says so', async ({ phone }) => {
  await phone.start(); await weekly(phone); await phone.airplane(true);
  await mine(phone).locator('[data-o]').click();
  await expect(phone.page.locator('#vo')).toContainText('צריך קליטה');
});

test('a check begun in an ambulance before the update can be finished', async ({ phone, receiver }) => {
  receiver.config.weekly.kits.forEach(k => { delete k.personal; });
  await phone.start({ name: 'דנה' }); await weekly(phone);
  await phone.page.click('#dt [data-t="BLS"]'); await phone.page.click('#dm [data-n="1"]'); await phone.page.fill('#dc', '1'); await phone.page.click('#go');
  const medic = () => phone.page.locator('#wr [data-kit="medic"] button');
  await medic().click(); await phone.page.click('#wn [data-n="2"]'); await phone.page.fill('#wp .left', '1'); await phone.page.click('#up');
  receiver.config.weekly.kits.filter(k => ['vest', 'medic'].includes(k.key)).forEach(k => { k.personal = true; });
  await phone.reopen(); await phone.tab('daily');
  await expect(mine(phone)).toBeVisible();
  await expect(phone.page.locator('#wr [data-kit="vest"]')).toHaveCount(0);
  await medic().click(); await phone.page.click('#wn [data-n="2"]');
  await expect(phone.page.locator('#wp .left')).toHaveValue('1');
  await count(phone, '1', month(8)); await phone.page.click('#go');
  await expect(phone.saved()).toBeVisible(); await phone.page.click('#back');
  await expect(medic()).toHaveCount(0);
});
