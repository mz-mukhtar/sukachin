/** Dates and times as people read them, always in Addis Ababa. */
const ZONE = 'Africa/Addis_Ababa';

/** The calendar day and the clock time of a moment, as { year, month, day, hour, minute } strings. */
export function parts(iso) {
    const found = {};
    for (const part of new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))) found[part.type] = part.value;

    return found;
}

export const day = iso => { const p = parts(iso); return `${p.day}/${p.month}/${p.year}`; };
export const clock = iso => { const p = parts(iso); return `${p.hour}:${p.minute}`; };
