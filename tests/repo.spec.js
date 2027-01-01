const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BACKEND = path.join(ROOT, '..', 'sfira-backend', 'Code.js');
/** Gives every quote mark one form, because Hebrew abbreviations are typed several ways. @param {string} s @returns {string} */
const plain = s => s.replace(/[״“”]/g, '"').replace(/[׳‘’]/g, "'");
/** @param {string} f - Path from the repo root. @returns {string} The file's text. */
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
/** @returns {string[]} Every text file that is, or is about to be, in this public repository. Pictures and films are not text: digits in them are chance, and what they show is checked by eye. Side effects: runs git. */
const files = () => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .trim().split('\n').filter(f => !/\.(png|mp4)$|package-lock\.json$/.test(f) && fs.existsSync(path.join(ROOT, f)));

test('the version on the settings screen matches the offline cache name', () => {
  const version = read('index.html').match(/const VER='(\d+)'/)[1];
  expect(read('sw.js')).toContain(`const CACHE = 'sfira-v${version}'`);
});

test('no catalogue or personal numbers in the public repo', () => {
  const found = files().filter(f => /(?<!\d)9\d{8}(?!\d)|(?<!\d)\d{7}(?!\d)/.test(read(f)));
  expect(found).toEqual([]);
});

// Matches names, places and numbers. It cannot recognise a quantity, so quantities still need a careful read.
test('no names, places or numbers from the private kit data are in the public repo', () => {
  test.skip(!fs.existsSync(BACKEND), 'needs sfira-backend checked out beside this repo');
  const list = name => JSON.parse(fs.readFileSync(BACKEND, 'utf8').match(new RegExp(`^const ${name} = (\\{.*\\});$`, 'm'))[1]);
  const config = list('CONFIG');
  const secret = new Set([config.unit, ...config.locs]);
  for (const kit of Object.values(config.kits)) {
    secret.add(kit.name).add(kit.mkt);
    for (const g of kit.groups) { secret.add(g.sub).add(g.kitDrug).add(g.closed); g.rows.forEach(r => secret.add(r.drug).add(r.drug.split(' ')[0])); }
  }
  for (const kit of Object.values(config.others || {})) secret.add(kit.label);
  Object.values(list('GEAR')).flat().forEach(g => secret.add(g.item));
  const daily = list('DAILY');
  daily.extras.forEach(x => secret.add(x.label));
  daily.parts.forEach(p => secret.add(p.title).add(p.note));
  daily.parts.flatMap(p => p.items).forEach(g => { secret.add(g.item); (g.asks || []).forEach(a => secret.add(a.q).add(a.bad)); });
  const weekly = list('WEEKLY'), asked = a => secret.add(a.q).add(a.bad);
  for (const box of Object.values(weekly.boxes)) { secret.add(box.label); box.items.forEach(g => secret.add(g.item)); }
  for (const kit of [...weekly.kits, weekly.company.count, weekly.company.look]) {
    secret.add(kit.label);
    kit.parts.forEach(p => { (p.items || []).forEach(g => { secret.add(g.item); (g.asks || []).forEach(asked); }); (p.asks || []).forEach(asked); });
  }
  for (const word of ['תקין?', 'לא תקין']) secret.delete(word); // ordinary words, also in the app's own text
  secret.delete(''); secret.delete(undefined);
  secret.delete('מחסן פלוגתי'); // the storage location is named in the app itself
  secret.delete('תיק אר״ן'); // so is this bag, as a choice in settings
  // Report only the file, so that a failure never prints the private value.
  // The font's licence is somebody else's fixed text, and one of its English words contains a brand name.
  const found = files().filter(f => f !== 'heebo-LICENSE.txt' && [...secret].some(s => plain(read(f)).includes(plain(s))));
  expect(found).toEqual([]);
});

test('the private logo is not in the public repo, as text or as a picture', () => {
  const script = fs.existsSync(BACKEND) ? fs.readFileSync(BACKEND, 'utf8') : '';
  test.skip(!script.includes('LOGO'), 'needs sfira-backend with the logo checked out beside this repo');
  const logo = script.match(/^const LOGO = 'data:image\/png;base64,([^']+)';$/m)?.[1];
  expect(!!logo, 'LOGO is written in a form this test can read').toBe(true);
  const bytes = Buffer.from(logo, 'base64');
  const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(f => fs.existsSync(path.join(ROOT, f)));
  const found = tracked.filter(f => { const file = fs.readFileSync(path.join(ROOT, f)); return file.includes(logo) || file.includes(bytes); });
  expect(found).toEqual([]);
});
