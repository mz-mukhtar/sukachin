/** Puts commas in the whole part of an amount for reading: "1250000.50" becomes "1,250,000.50". Display only. */
export const group = amount => String(amount ?? '').replace(/^(-?)(\d+)/, (_, sign, whole) => sign + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','));

/** A price as a buyer reads it: "41000.00" becomes "41,000". */
export const birr = amount => group(amount).replace(/\.00$/, '');

/** "pcs" and "kg" in the reader's language; units kept from older records are shown as stored. */
export const unitName = (t, unit) => (unit === 'pcs' || unit === 'kg' ? t('unit.' + unit) : unit);
