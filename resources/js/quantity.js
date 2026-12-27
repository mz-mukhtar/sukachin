/** "40.000" kilograms reads as "40", and "0.250" as "0.25". */
export const trimQuantity = quantity => quantity.includes('.') ? quantity.replace(/\.?0+$/, '') : quantity;

/** Adds or takes whole units from a typed quantity using thousandths, so kilograms stay exact. Never goes below zero. */
export default function stepQuantity(quantity, step = 1) {
    const match = /^(\d*)(?:\.(\d{0,3}))?$/.exec(quantity.trim());
    if (!match) return quantity;
    const milli = Math.max(0, Number(match[1] || 0) * 1000 + Number((match[2] || '').padEnd(3, '0')) + step * 1000);
    const fraction = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');

    return Math.floor(milli / 1000) + (fraction && '.' + fraction);
}
