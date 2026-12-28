/*
 * The total of a cart from the stored price list, worked out exactly as the server does it (App\Support\Exact):
 * whole cents and thousandths, halves rounded up. The server works it out again when the sale arrives.
 */
const rounded = (a, b, divisor) => Number((BigInt(a) * BigInt(b) * 2n + BigInt(divisor)) / (2n * BigInt(divisor)));

/** Thousandths from a typed quantity, or null when it is not one for this unit. */
export function milli(text, unit) {
    const match = /^(\d*)(?:\.(\d{1,3}))?$/.exec(String(text).trim());
    if (!match || (!match[1] && match[2] === undefined) || (unit === 'pcs' && match[2] !== undefined)) return null;
    const value = Number(match[1] || 0) * 1000 + Number((match[2] || '').padEnd(3, '0'));

    return value > 0 && value <= 1000000000 ? value : null;
}

export function lineTotal(price, quantity, { rate, mode }) {
    const amount = rounded(price, quantity, 1000);
    const tax = mode === 'off' ? 0 : rounded(amount, rate, mode === 'added' ? 1000000 : 1000000 + rate);

    return { total: mode === 'added' ? amount + tax : amount, tax };
}

export const money = cents => (cents / 100).toFixed(2);
