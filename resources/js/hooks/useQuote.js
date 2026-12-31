import { useEffect, useRef, useState } from 'react';
import { send } from '../Components/Retail';

export const cartPayload = (session, draft) => ({
    session, customer_id: draft.customer?.id || null,
    // A kept item is handed over only while its product is still in the sale.
    ...(draft.keep && draft.rows.some(row => row.id === draft.keep.product_id) ? { keep: draft.keep.id } : {}),
    lines: draft.rows.map(row => ({ product_id: row.id, unit: row.unit, quantity: row.quantity, override: row.override || null, reason: row.reason || '', below_cost: !!row.below })),
});

/**
 * Asks the server for the price of the cart after every change.
 * `current` is true only when the answer on screen belongs to the cart on screen; late, older answers are dropped.
 */
export default function useQuote(session, draft) {
    const [attempt, setAttempt] = useState(0);
    const [answer, setAnswer] = useState({ key: '' });
    const latest = useRef(0);
    const payload = cartPayload(session, draft);
    const empty = !draft.rows.length;
    const key = JSON.stringify([payload, attempt]);

    useEffect(() => {
        const mine = ++latest.current;
        if (empty) return;
        const timer = setTimeout(async () => {
            let next;
            try {
                next = { key, result: await send('/shop/sales/quote', payload), problems: [] };
            } catch (error) {
                next = error.body?.problems
                    ? { key, problems: error.body.problems, result: { total: error.body.total } }
                    : { key, problems: [], error: error.offline ? 'sell.offline' : error.status ? error.message : 'retail.invalid' };
            }
            if (mine === latest.current) setAnswer(next);
        }, 150);

        return () => clearTimeout(timer);
    }, [key]);

    const current = !empty && answer.key === key;

    return {
        current, updating: !empty && !current,
        // The last known total stays on the bar, marked as updating, until the new one arrives.
        total: empty ? null : answer.result?.total,
        token: current ? answer.result?.token : undefined,
        lines: current ? answer.result?.lines : undefined,
        tax: current ? answer.result?.tax : undefined,
        belowCost: current ? answer.result?.below_cost || [] : [],
        taxMode: answer.result?.tax_mode,
        problems: current ? answer.problems : [],
        error: current ? answer.error : undefined,
        refresh: () => setAttempt(value => value + 1),
    };
}
