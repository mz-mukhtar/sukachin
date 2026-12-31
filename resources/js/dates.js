/**
 * Dates as people read them, in Addis Ababa, in the calendar chosen on this phone. Stored dates never change;
 * only what is written on the screen does. The clock stays the 24-hour international one.
 */
const ZONE = 'Africa/Addis_Ababa';

const MONTHS = {
    en: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
    am: ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'],
    om: ['Fuulbana', 'Onkololeessa', 'Sadaasa', 'Muddee', 'Amajjii', 'Guraandhala', 'Bitootessa', 'Ebla', 'Caamsaa', 'Waxabajjii', 'Adooleessa', 'Hagayya', 'Qaammee'],
};

/** The Julian day number of 1 Meskerem of the year 1. */
const EPOCH = 1724221;

const stored = (key, fallback) => {
    try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
};
export const calendar = () => (stored('ethionext_calendar', 'ethiopian') === 'gregorian' ? 'gregorian' : 'ethiopian');
const names = () => MONTHS[stored('ethionext_locale', 'en')] ?? MONTHS.en;

/** A Gregorian calendar day as [year, month 1-13, day] in the Ethiopian calendar. */
export function ethiopian(year, month, day) {
    const number = Math.floor(Date.UTC(year, month - 1, day, 12) / 86400000) + 2440588;
    const found = Math.floor((4 * (number - EPOCH) + 1463) / 1461);
    const ofYear = number - (EPOCH + 365 * (found - 1) + Math.floor(found / 4));

    return [found, Math.floor(ofYear / 30) + 1, (ofYear % 30) + 1];
}

/** Writes one Gregorian day in the chosen calendar. */
function write(year, month, day) {
    if (calendar() === 'gregorian') return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    const [y, m, d] = ethiopian(year, month, day);

    return `${d} ${names()[m - 1]} ${y}`;
}

/** "August 2018" style name of a "2018-12" month from the server, in the chosen calendar. */
export function monthName(key) {
    const [year, month] = key.split('-').map(Number);
    if (calendar() === 'gregorian') return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 1));

    return `${names()[month - 1]} ${year}`;
}

/** A moment (ISO, or a stored UTC "2026-12-31 09:00:00") or a plain day "2026-12-31", as year, month, day, hour, minute. */
function parts(value) {
    const text = String(value);
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (plain) return { year: +plain[1], month: +plain[2], day: +plain[3], hour: '', minute: '' };
    const moment = new Date(/Z$|[+-]\d{2}:?\d{2}$/.test(text) ? text : text.replace(' ', 'T') + 'Z');
    const found = {};
    for (const part of new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(moment)) found[part.type] = part.value;

    return { year: +found.year, month: +found.month, day: +found.day, hour: found.hour, minute: found.minute };
}

export const day = value => { if (!value) return ''; const p = parts(value); return write(p.year, p.month, p.day); };
export const clock = value => { const p = parts(value); return `${p.hour}:${p.minute}`; };
export const stamp = value => (value ? `${day(value)} ${clock(value)}` : '');
/** The day of the week of a moment, as the key the translations use: "Mon" to "Sun". */
export const weekday = value => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: ZONE }).format(new Date(value));
/** The day of the month alone, for a chart. */
export const dayOfMonth = value => { const p = parts(value); return calendar() === 'gregorian' ? p.day : ethiopian(p.year, p.month, p.day)[2]; };
export const monthOf = value => { const p = parts(value); return calendar() === 'gregorian' ? new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(Date.UTC(p.year, p.month - 1, 1)) : names()[ethiopian(p.year, p.month, p.day)[1] - 1]; };

/** Text the server already wrote as "31/12/2026 14:30": the date in it is rewritten, the time is left as it is. */
export const shown = text => (calendar() === 'gregorian' || !text ? text ?? '' : String(text).replace(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g, (_, d, m, y) => write(+y, +m, +d)));
