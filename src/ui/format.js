const locale = typeof navigator !== 'undefined' ? navigator.language : 'en';
const nf = new Intl.NumberFormat(locale);
const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const pf = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
const pf1 = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });

export const num = (n) => nf.format(Math.round(n || 0));
export const num1 = (n) => nf1.format(n || 0);
export const pct = (x) => (x > 0 && x < 0.01 ? pf1.format(x) : pf.format(x || 0));

// Timestamps are wall-clock times stored as UTC, so always format in UTC.
const dFull = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const dShort = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const dDayMonth = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
const dWeekday = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' });
const dTime = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
const dMonth = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', year: 'numeric' });

export const dateFull = (ts) => dFull.format(ts);
export const dateShort = (ts) => dShort.format(ts);
export const dayMonth = (ts) => dDayMonth.format(ts);
export const weekday = (ts) => dWeekday.format(ts);
export const time = (ts) => dTime.format(ts);
export const monthLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return dMonth.format(Date.UTC(y, m - 1, 1));
};
export const isoDay = (ts) => new Date(ts).toISOString().slice(0, 10);
export const parseIsoDay = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
};

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const hourLabel = (h) => `${String(h).padStart(2, '0')}h`;

export function duration(ms) {
  if (ms == null) return '–';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 48) return rm ? `${h} h ${rm} min` : `${h} h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return rh ? `${d} days ${rh} h` : `${d} days`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
