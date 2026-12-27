import { useEffect, useState } from 'react';
import stepQuantity from '../quantity';

const empty = { rows: [], tender: '' };

/** The sale being built. It is kept in the browser tab, so a reload or a lost connection does not empty it. */
export default function useCart(storage) {
    const [draft, setDraft] = useState(() => {
        try { return JSON.parse(sessionStorage.getItem(storage)) || empty; }
        catch { return empty; }
    });
    useEffect(() => { sessionStorage.setItem(storage, JSON.stringify(draft)); }, [draft, storage]);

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
