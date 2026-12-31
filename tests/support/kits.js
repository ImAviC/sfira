// Invented kits, quantities and places. Never copy anything from sfira-backend into this file.
// The keys vest / aran / tisp / medic are the ones index.html looks up by name.
const config = {
  unit: 'בדיקה',
  // Tells the app that the receiver keeps who holds each number, since version 25.
  holds: true,
  // An invented logo, one green dot, sent with the lists since version 44.
  logo: 'data:image/gif;base64,R0lGODlhAQABAIAAAACAAAAAACwAAAAAAQABAAACAkQBADs=',
  // The roles that the receiver knows besides the first three, since version 42.
  roles: ['event', 'platoon'],
  // Permanent equipment, sent with the lists since version 17.
  gear: { vest: [{ item: 'ציוד א', n: 1 }, { item: 'ציוד ב', n: 1 }], aran: [{ item: 'ציוד ג', n: 1 }, { item: 'ציוד ד', n: 2 }, { item: 'ציוד ה', n: 1 }] },
  // The daily check, sent with the lists since version 18.
  daily: {
    teams: 4, extras: [{ key: 'cold', label: 'קופסה קרה' }],
    parts: [
      { title: 'חלק ראשון', items: [{ item: 'דבר א', n: 3, asks: [{ q: 'נקי?', bad: 'לא נקי' }] }, { item: 'דבר ב', n: 1 }] },
      { title: 'חלק שני', note: 'לא פותחים.', items: [
        { item: 'דבר ג', n: 1, als: true }, { item: 'דבר ד', n: 1, als: true, when: 'cold' },
        { item: 'דבר ה', n: 1, asks: [{ q: 'מלא?', bad: 'לא מלא' }] }, { item: 'דבר ו', n: 1, optional: true },
        { item: 'דבר ז', n: 2, more: true }] },
    ],
  },
  // The weekly check and its sealed kits, sent with the lists since version 19.
  weekly: {
    kits: [
      { key: 'bag', label: 'תיק דמה', short: 'תיק', n: 1, parts: [
        { kind: 'boxes', title: 'אריזות', items: [{ box: 'small', item: 'אריזה א', n: 2 }, { box: 'empty', item: 'אריזה ב', n: 1, gear: true }] },
        { kind: 'gear', title: 'כלים', items: [{ item: 'כלי א', n: 1, asks: [{ q: 'חד?', bad: 'לא חד' }] }, { item: 'כלי ב', n: 2, exp: true }] },
        { kind: 'stock', title: 'תא דמה', items: [{ item: 'מלאי א', n: 4, exp: true }, { item: 'מלאי ב', n: 2 }] }] },
      { key: 'device', label: 'מכשיר דמה', short: 'מכש', n: 1, als: true, parts: [
        { kind: 'device', title: 'פועל?', asks: [{ q: 'מהבהב?', bad: 'לא מהבהב' }, { q: 'מצפצף?', bad: 'לא מצפצף' }] },
        { kind: 'stock', title: 'חלפים', items: [{ item: 'חלף א', n: 1 }, { item: 'חלף חד פעמי', n: 2 }, { item: 'חלף רב פעמי', n: 1, or: 'חלף חד פעמי' }] }] },
      { key: 'pouch', label: 'נרתיק דמה', short: 'נרת', n: 3, parts: [{ kind: 'stock', title: 'נרתיק', items: [{ item: 'מלאי א', n: 2 }] }] },
      { key: 'extra', label: 'תוספת דמה', short: 'תוס', n: 1, optional: true, parts: [{ kind: 'stock', title: 'תוספת', items: [{ item: 'מלאי ג', n: null, optional: true }] }] },
    ],
    boxes: { small: { label: 'אריזה א', items: [{ item: 'מלאי ב', n: 3 }, { item: 'כלי ג', n: 1, gear: true }] }, empty: { label: 'אריזה ב', items: [] } },
    // Equipment of the whole company, sent since version 23.
    company: { label: 'ציוד דמה פלוגתי', count: { key: 'store', label: 'ציוד דמה פלוגתי', days: 31, parts: [
      { kind: 'gear', title: 'תיבות', items: [{ item: 'תיבה א', n: 1 }, { item: 'תיבה ב', n: 1 }] },
      { kind: 'stock', title: 'תיבה א, מגש', items: [{ item: 'מלאי ד', n: 5, exp: true }, { item: 'מלאי ה', n: 1000 }] }] },
    look: { key: 'storeLook', label: 'ציוד דמה פלוגתי, תיבות', parts: [{ kind: 'gear', title: 'התיבות כאן?', items: [{ item: 'תיבה א', n: 1 }, { item: 'תיבה ב', n: 1 }] }] } },
    // What the lead looks for in the storage room, sent since version 26.
    room: { key: 'room', label: 'מחסן דמה', days: 31, numbered: ['vest', 'medic'], loose: [{ key: 'device', of: 'device' }, { key: 'extra' }], packs: [{ item: 'ארז דמה', n: 3 }] },
  },
  others: { device: { label: 'מכשיר דמה', n: 3 } },
  locs: ['אתר א', 'אתר ב', 'מחסן פלוגתי'],
  kits: {
    vest: {
      name: 'ערכת דמה 1', label: 'דמה 1', mkt: 'TEST-1', n: 3,
      groups: [
        { sub: '', rows: [{ drug: 'פריט א', pk: 11 }, { drug: 'פריט ב', pk: 13 }] },
        { sub: 'תת ערכה', label: 'תת ערכה סגורה', sealed: true, units: 1, unitName: 'ערכה', kitDrug: 'תת ערכה שלמה', rows: [{ drug: 'פריט ב', pk: 17 }] },
      ],
    },
    aran: { name: 'ערכת דמה 2', label: 'דמה 2', mkt: 'TEST-2', n: 3, groups: [{ sub: '', rows: [{ drug: 'פריט ב', pk: 19 }] }] },
    tisp: {
      name: 'ערכת דמה 3', label: 'דמה 3', mkt: 'TEST-3', n: 3,
      groups: [{ sub: '', label: 'ארגז סגור', sealed: true, units: 1, unitName: 'ארגז', rows: [{ drug: 'פריט ג', pk: 23 }] }],
    },
    medic: { name: 'ערכת דמה 4', label: 'דמה 4', mkt: 'TEST-4', n: 6, groups: [{ sub: '', rows: [{ drug: 'פריט א', pk: 9 }] }] },
    box: {
      name: 'ערכת דמה 5', label: 'דמה 5', mkt: 'TEST-5', n: 1, company: true,
      groups: [{ sub: 'מארזים', label: 'מארזי דמה', sealed: true, units: 3, unitName: 'מארזים', rows: [{ drug: 'פריט א', pk: 21 }] }],
    },
  },
};

/* Kits of the weekly check that belong to a person, sent since version 26. A test adds them to `config.weekly.kits`. */
const personal = [['vest', 'ווסט דמה א', 1], ['medic', 'ווסט דמה ב', 3]].map(([key, label, n]) => ({ key, label, short: label, n, personal: true,
  parts: [{ kind: 'stock', title: 'כיסים', items: [{ item: 'מלאי ו', n: 2, exp: true }] }] }));

module.exports = { config, personal, CODE: 'TESTCODE', ADMIN_CODE: 'TESTADMIN', LEAD_CODE: 'TESTLEAD', PLATOON_CODE: 'TESTPLATOON' };
