// הלוגיקה המשותפת: רצה בשרת (worker.js) וגם בגרסת הניסיון שבדפדפן.
// [שם, מספר דפים, דף ראשון]
export const M = [
  ['ברכות',63],['שבת',156],['עירובין',104],['פסחים',120],['יומא',87],['סוכה',55],
  ['ביצה',39],['ראש השנה',34],['תענית',30],['מגילה',31],['מועד קטן',28],['חגיגה',26],
  ['יבמות',121],['כתובות',111],['נדרים',90],['נזיר',65],['סוטה',48],['גיטין',89],['קידושין',81],
  ['בבא קמא',118],['בבא מציעא',118],['בבא בתרא',175],['סנהדרין',112],['מכות',23],['שבועות',48],['עבודה זרה',75],['הוריות',13],
  ['זבחים',119],['מנחות',109],['חולין',141],['בכורות',60],['ערכין',33],['תמורה',33],['כריתות',27],['מעילה',21],['תמיד',9,25],['נדה',72],
].map(([n, d, s = 2]) => ({ n, d, s }));
export const KINDS = ['לעילוי נשמת', 'לרפואת', 'להצלחת'];
export const TOTAL = M.reduce((a, m) => a + m.d, 0);

const bad = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }); };
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const code = (n = 12) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const isDone = c => !c.p.includes('0');
export const count = p => p.split('1').length - 1;

export function create(name) {
  name = clean(name, 40);
  if (name.length < 2) bad('צריך שם לחלוקה, למשל שם העיר');
  return { name, at: Date.now(), key: code(), next: 1, users: [], claims: [], log: [] };
}
const inRound = (s, r) => s.claims.filter(c => c.r === r);
export function openRound(s) { let r = 1; while (inRound(s, r).length >= M.length) r++; return r; }

// מה שכל מי שיש לו קישור רואה: בלי קודים אישיים
export const view = s => ({
  name: s.name, at: s.at || 1798416000000, open: openRound(s),
  users: s.users.map(({ u, n }) => ({ u, n })),
  claims: s.claims, log: s.log,
});

const user = (s, b) => s.users.find(x => x.t === b.t && b.t) || bad('לא מצאתי אותך. צריך להירשם או להזין קוד אישי', 401);
const find = (s, b) => s.claims.find(c => c.r === b.r && c.m === b.m) || bad('המסכת כבר לא רשומה', 404);
const note = (s, k, u, m) => { s.log.unshift({ k, u, m, at: Date.now() }); s.log.length = Math.min(s.log.length, 40); };

export function act(s, name, b) {
  switch (name) {
    case 'join': {
      const n = clean(b.n, 40);
      if (n.length < 2) bad('צריך לכתוב שם');
      const c = /^[a-z0-9]{16}$/.test(b.c) ? b.c : undefined, old = c && s.users.find(x => x.c === c);
      if (old) return { u: old.u, t: old.t };
      if (s.users.length >= 3000) bad('החלוקה מלאה');
      const x = { u: s.next++, n, t: code(), c };
      s.users.push(x);
      return { u: x.u, t: x.t };
    }
    case 'who': {
      if (b.t && b.t === s.key) return { gabbai: true };
      { const x = user(s, b); return { u: x.u, t: x.t }; }
    }
    case 'claim': {
      const x = user(s, b), m = M[b.m], r = b.r;
      if (!Number.isInteger(b.m) || !m || !Number.isInteger(r) || r < 1 || r > openRound(s)) bad('בחירה לא תקינה');
      if (s.claims.some(c => c.r === r && c.m === b.m)) bad('מישהו הקדים אותך ולקח את המסכת הזאת', 409);
      s.claims.push({ r, m: b.m, u: x.u, at: Date.now(), p: '0'.repeat(m.d) });
      note(s, 'claim', x.u, b.m);
      return {};
    }
    case 'release': {
      const c = find(s, b);
      if (!(b.key && b.key === s.key) && c.u !== user(s, b).u) bad('אפשר לשחרר רק מסכת שלך', 403);
      s.claims.splice(s.claims.indexOf(c), 1);
      s.log = s.log.filter(l => !(l.u === c.u && l.m === c.m));
      return {};
    }
    case 'dedicate': { // הקדשות של מסכת: [{k: סוג, v: שם}]
      const c = find(s, b);
      if (c.u !== user(s, b).u) bad('אפשר להקדיש רק מסכת שלך', 403);
      if (!Array.isArray(b.d) || b.d.length > 6) bad('אפשר עד 6 הקדשות למסכת');
      c.d = b.d.map(x => {
        const v = clean(x?.v, 50);
        if (![0, 1, 2].includes(x?.k) || v.length < 2) bad('צריך לכתוב שם');
        return { k: x.k, v };
      });
      return {};
    }
    case 'progress': {
      const c = find(s, b);
      if (c.u !== user(s, b).u) bad('אפשר לסמן רק במסכת שלך', 403);
      if (b.d && typeof b.d === 'object') { // רק הדפים שהשתנו, כדי ששני מכשירים לא ימחקו זה לזה
        const p = [...c.p];
        for (const [i, v] of Object.entries(b.d)) { if (!/^\d+$/.test(i) || +i >= p.length || !/^[01]$/.test(v)) bad('סימון לא תקין'); p[+i] = String(v); }
        b = { ...b, p: p.join('') };
      }
      if (typeof b.p !== 'string' || b.p.length !== M[c.m].d || /[^01]/.test(b.p)) bad('סימון לא תקין');
      const was = isDone(c);
      c.p = b.p;
      if (!was && isDone(c)) note(s, 'done', c.u, c.m);
      if (was && !isDone(c)) s.log = s.log.filter(l => !(l.k === 'done' && l.u === c.u && l.m === c.m));
      return {};
    }
  }
  bad('פעולה לא מוכרת', 404);
}
