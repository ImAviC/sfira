// Invented kits, quantities and places. Never copy anything from sfira-backend into this file.
// The keys vest / aran / tisp / medic are the ones index.html looks up by name.
const config = {
  unit: 'בדיקה',
  // Permanent equipment, sent with the lists since version 17.
  gear: { vest: [{ item: 'ציוד א', n: 1 }, { item: 'ציוד ב', n: 1 }], aran: [{ item: 'ציוד ג', n: 1 }, { item: 'ציוד ד', n: 2 }, { item: 'ציוד ה', n: 1 }] },
  locs: ['אתר א', 'אתר ב', 'מחסן פלוגתי'],
  kits: {
    vest: {
      name: 'ערכת דמה 1', label: 'דמה 1', mkt: 'TEST-1', n: 3,
      groups: [
        { sub: '', rows: [{ drug: 'פריט א', pk: 11 }, { drug: 'פריט ב', pk: 13 }] },
        { sub: 'תת ערכה', label: 'תת ערכה חתומה', sealed: true, units: 1, unitName: 'ערכה', kitDrug: 'תת ערכה שלמה', rows: [{ drug: 'פריט ב', pk: 17 }] },
      ],
    },
    aran: { name: 'ערכת דמה 2', label: 'דמה 2', mkt: 'TEST-2', n: 3, groups: [{ sub: '', rows: [{ drug: 'פריט ב', pk: 19 }] }] },
    tisp: {
      name: 'ערכת דמה 3', label: 'דמה 3', mkt: 'TEST-3', n: 3,
      groups: [{ sub: '', label: 'ארגז חתום', sealed: true, units: 1, unitName: 'ארגז', rows: [{ drug: 'פריט ג', pk: 23 }] }],
    },
    medic: { name: 'ערכת דמה 4', label: 'דמה 4', mkt: 'TEST-4', n: 6, groups: [{ sub: '', rows: [{ drug: 'פריט א', pk: 9 }] }] },
    box: {
      name: 'ערכת דמה 5', label: 'דמה 5', mkt: 'TEST-5', n: 1, company: true,
      groups: [{ sub: 'מארזים', label: 'מארזי דמה', sealed: true, units: 3, unitName: 'מארזים', rows: [{ drug: 'פריט א', pk: 21 }] }],
    },
  },
};

module.exports = { config, CODE: 'TESTCODE', ADMIN_CODE: 'TESTADMIN', LEAD_CODE: 'TESTLEAD' };
