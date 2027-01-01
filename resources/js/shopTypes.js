/** The line icon of a kind of shop. */
export const shopTypeIcon = value => ({ grocery: 'grocery', clothing: 'clothing', electronics: 'mobile', hardware: 'hardware', pharmacy: 'pharmacy', cosmetics: 'cosmetics', stationery: 'stationery', household: 'household' }[value] ?? 'box');

/** Shops saved before types became a fixed list keep their own words. */
export default function shopTypeLabel(t, value) {
    const key = `directory.type_${value}`, label = t(key);

    return label === key ? value : label;
}
