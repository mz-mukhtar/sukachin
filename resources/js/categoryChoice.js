/** A ready name chosen in the product form is sent by its key; the server makes the shop's category from it. */
export function categoryChoice(data, t) {
    if (!String(data.category_id).startsWith('std:')) return data;
    const key = data.category_id.slice(4);

    return { ...data, category_id: '', category_key: key, category_name: t('goods.' + key) };
}
