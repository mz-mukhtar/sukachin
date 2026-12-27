/** Shops saved before types became a fixed list keep their own words. */
export default function shopTypeLabel(t, value) {
    const key = `directory.type_${value}`, label = t(key);

    return label === key ? value : label;
}
