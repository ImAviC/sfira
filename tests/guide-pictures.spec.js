const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { takePictures } = require('./support/guide-pictures');

const ROOT = path.join(__dirname, '..'), FILE = path.join(ROOT, 'guide-pics.js');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
/** @param {string} name - A file that fills `window`. @returns {object} What it puts there. */
const load = name => { const window = {}; new Function('window', read(name))(window); return window; };
/** @param {object} pictures @returns {string} The file of the pictures, one in a line. */
const asFile = pictures => `/* Made by \`npm run guides\` from the app's own screens, with invented data. Do not edit by hand. */\nwindow.GUIDE_PICS = {\n${Object.entries(pictures).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n`;

test('the pictures in the guides are the screens of the app as it is now', async ({ browser, contextOptions, viewport, isMobile, hasTouch, userAgent, locale, timezoneId }) => {
  test.setTimeout(90e3);
  const now = asFile(await takePictures(browser, { ...contextOptions, viewport, isMobile, hasTouch, userAgent, locale, timezoneId, serviceWorkers: 'block' }));
  if (process.env.UPDATE_GUIDES) fs.writeFileSync(FILE, now);
  expect(now === read('guide-pics.js'), 'A screen that the guides show has changed. Read the texts in guides.js again, then run: npm run guides').toBe(true);
});

test('every step has a picture, and every picture is used', () => {
  const { GUIDES } = load('guides.js'), { GUIDE_PICS } = load('guide-pics.js');
  const used = [...new Set(GUIDES.list.flatMap(g => g.steps))];
  expect(used.filter(id => !GUIDES.steps[id])).toEqual([]);
  expect(Object.keys(GUIDES.steps).filter(id => !used.includes(id))).toEqual([]);
  expect([...new Set(used.map(id => GUIDES.steps[id].picture || id))].sort()).toEqual(Object.keys(GUIDE_PICS).sort());
});

test('every word of the app that a guide names is still in the app', () => {
  const { GUIDES } = load('guides.js'), app = read('index.html');
  const named = Object.entries(GUIDES.steps).flatMap(([id, x]) => [...x.say.matchAll(/«(.+?)»/g)].map(m => ({ id, word: m[1] })));
  expect(named.length).toBeGreaterThan(30);
  expect(named.filter(x => !app.includes(x.word))).toEqual([]);
});

test('the guides never say that equipment is signed', () => {
  const { GUIDES } = load('guides.js');
  expect(Object.values(GUIDES.steps).filter(x => /חתומ|חתום/.test(x.say))).toEqual([]);
});
