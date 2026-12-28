import { useCallback, useEffect, useState } from 'react';
import stepQuantity from '../quantity';

const empty = { rows: [], tender: '' };
const read = text => { try { return JSON.parse(text) || empty; } catch { return empty; } };

/** The sale being built. It is kept on the phone, so closing the app or losing the connection does not empty it. */
export default function useCart(storage) {
    const [draft, setState] = useState(() => read(localStorage.getItem(storage)));
    /*
     * Only a change made in this tab is written. A tab that writes back what it merely heard from another one
     * could overwrite a newer cart, and with it the record of a checkout that is still unanswered.
     */
    const setDraft = useCallback(change => setState(previous => {
        const next = typeof change === 'function' ? change(previous) : change;
        if (next !== previous) localStorage.setItem(storage, JSON.stringify(next));

        return next;
    }), [storage]);
    useEffect(() => {
        const other = event => { if (event.key === storage) setState(read(event.newValue)); };
        window.addEventListener('storage', other);

        return () => window.removeEventListener('storage', other);
    }, [storage]);

    /** Always builds on the latest draft: a second tap can arrive before the first one has been drawn. */
    function step(item, amount) {
        setDraft(previous => {
            const row = previous.rows.find(existing => existing.id === item.id);
            if (!row) {
                return amount > 0 ? { ...previous, rows: [...previous.rows, { id: item.id, name: item.name, unit: item.unit, selling_price_minor: item.selling_price_minor, quantity: '1' }] } : previous;
            }
            const quantity = stepQuantity(row.quantity, amount);

            return { ...previous, rows: quantity === '0' ? previous.rows.filter(existing => existing !== row) : previous.rows.map(existing => existing === row ? { ...row, quantity, below: false } : existing) };
        });
    }
    const update = (id, changes) => setDraft(previous => ({ ...previous, rows: previous.rows.map(row => row.id === id ? { ...row, below: false, ...changes } : row) }));
    const remove = id => setDraft(previous => ({ ...previous, rows: previous.rows.filter(row => row.id !== id) }));
    const clear = () => setDraft(empty);

    return { draft, setDraft, step, update, remove, clear };
}
