/**
 * A camera reads a label many times a second. This lets a code through once, and again only after it has
 * been out of view for a while, so holding a label still adds one item.
 */
export default function scanGate(quiet = 2000) {
    const seen = new Map();

    return {
        accept(code, now = Date.now()) {
            const last = seen.get(code);
            seen.set(code, now);

            return last === undefined || now - last > quiet;
        },
        /** After the app was in the background, what was in view counts as still in view. */
        resume(now = Date.now()) {
            for (const code of seen.keys()) seen.set(code, now);
        },
    };
}
