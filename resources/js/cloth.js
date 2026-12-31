/** What stands in for a photo: the first letter of the name on plain stone. */
export default function clothOf(name) {
    return { letter: Array.from(name)[0] ?? '', dye: '#66736c' };
}
