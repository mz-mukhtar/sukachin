import { useEffect, useRef, useState } from 'react';

/** One line of a till slip: words on the left, the figure on the right. */
export const SlipRow = ({ label, value, className = '' }) => <p className={'slip-row ' + className}><span className="min-w-0">{label}</span><span>{value}</span></p>;

/**
 * A till slip: 80 mm wide, black on white, the same on the screen as on paper.
 * The printed page is made exactly as long as the slip, so a roll printer stops there.
 */
export default function Slip({ children }) {
    const slip = useRef(null);
    const [length, setLength] = useState(0);
    useEffect(() => {
        const measure = () => setLength(Math.ceil(slip.current.offsetHeight * 25.4 / 96) + 2);
        const watch = new ResizeObserver(measure);
        watch.observe(slip.current);

        return () => watch.disconnect();
    }, []);

    return <>
        {length > 0 && <style media="print">{`@page { size: 80mm ${length}mm; margin: 0 }`}</style>}
        <article id="cash-receipt" ref={slip} className="slip torn">{children}</article>
    </>;
}
