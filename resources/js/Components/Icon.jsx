/** The one set of line icons: 24 by 24, drawn with the current colour. */
const paths = {
    home: 'M4 11.5 12 4.5l8 7M6 10v9.5h4.5V14h3v5.5H18V10',
    sell: 'M3.5 5h2.2l2.1 10.5h9.6L19.5 8H6.4M9.5 19.6h.01M16 19.6h.01',
    box: 'M4 8.2 12 4l8 4.2v7.6L12 20l-8-4.2zM4 8.2l8 4.2 8-4.2M12 12.4V20M8 6.1l8 4.2',
    chart: 'M5 19.5v-6M10 19.5V5M15 19.5v-9M20 19.5V8',
    menu: 'M4.5 7h15M4.5 12h15M4.5 17h15',
    hold: 'M6 8.5h12l1 11H5zM9 8.5V7a3 3 0 0 1 6 0v1.5M9 14l2 2 4-4',
    back: 'm14.5 5.5-6.5 6.5 6.5 6.5',
    next: 'm9.5 5.5 6.5 6.5-6.5 6.5',
    down: 'm6 9 6 6 6-6',
    undo: 'M8.5 5 4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-3',
    layers: 'm12 4 8.5 4.5L12 13 3.5 8.5zM4 12.5l8 4.3 8-4.3M4 16.2l8 4.3 8-4.3',
    tag: 'M4 4.5h7.5l8 8-7 7-8-8zM8.2 8.7h.01',
    truck: 'M3 6h11v10.5H3zM14 9.5h4l3 3.5v3.5h-7M7.5 19a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4M17 19a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4',
    people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.8 19.5c.4-3.6 2.9-5.5 6.2-5.5s5.8 1.9 6.2 5.5M16 5a3.3 3.3 0 0 1 0 6.2M17.5 14.3c2.2.7 3.5 2.5 3.7 5.2',
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20c.5-4 3.4-6 7.5-6s7 2 7.5 6',
    list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
    shield: 'M12 3.5 19 6v5.5c0 4.5-2.8 7.5-7 9-4.2-1.5-7-4.5-7-9V6zM8.8 12l2.3 2.3 4.3-4.5',
    out: 'M4 10v9.5h16V10M12 15V4M7.5 8.3 12 3.8l4.5 4.5',
    into: 'M4 12v7.5h16V12M12 4v10.5M7.5 10.2 12 14.7l4.5-4.5',
    bill: 'M6 3.5h12v17l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 20.5zM9 8h6M9 12h6',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4M9 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4',
    info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M12 11.2V16M12 8h.01',
    bell: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
    search: 'M10.8 17.5a6.7 6.7 0 1 0 0-13.4 6.7 6.7 0 0 0 0 13.4M20 20l-4.4-4.4',
    scan: 'M4 8.5V4h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5M8 8h3v3H8zM13.5 8H16v2.5M8 13.5V16h2.5M13.5 13.5H16V16h-2.5',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    close: 'm6 6 12 12M18 6 6 18',
    check: 'm5 12.5 4.5 4.5L19 7.5',
    alert: 'M12 4 21 19.5H3zM12 10v4.5M12 17h.01',
    share: 'M12 15V4M8 7.5l4-4 4 4M6 11.5H5V20h14v-8.5h-1',
    save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
    print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
    phone: 'M5 4h4l1.6 4.5-2.2 1.6a12 12 0 0 0 5.5 5.5l1.6-2.2L20 15v4c0 .8-.6 1.3-1.3 1.2C11 19.5 4.5 13 3.8 5.3 3.7 4.6 4.2 4 5 4',
    message: 'M4 5h16v11.5h-8L7.5 20v-3.5H4zM8 9.5h8M8 12.5h5',
    pin: 'M12 20.5c-4.3-4.3-6.5-7.5-6.5-10.5a6.5 6.5 0 1 1 13 0c0 3-2.2 6.2-6.5 10.5M12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6',
    camera: 'M4 7.5h3.5L9 5h6l1.5 2.5H20v12H4zM12 16.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6',
    edit: 'M4.5 19.5v-4L15.8 4.2l4 4L8.5 19.5zM13 7l4 4',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    leave: 'M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4',
    globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M3.5 12h17M12 3.5c2.5 2.5 3.5 5.3 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.3-3.5-8.5s1-6 3.5-8.5',
    store: 'M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5M9.5 20v-4.5h5V20',
    calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7',
    clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M12 7.5V12l3 2',
    cash: 'M3 6.5h18v11H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 9.5v.01M18 14.5v.01',
    bank: 'M4 9.5 12 4.5l8 5zM6 9.5V17M10 9.5V17M14 9.5V17M18 9.5V17M4 19.5h16',
    mobile: 'M7 3.5h10v17H7zM10.5 17.5h3',
    swap: 'M7 4.5v15M7 19.5l-3-3M7 19.5l3-3M17 19.5v-15M17 4.5l-3 3M17 4.5l3 3',
    clipboard: 'M8.5 5H5.5v15h13V5h-3M8.5 3.5h7v3.5h-7zM8.5 13l2.3 2.3 4.2-4.5',
    file: 'M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 13h6M9 16.5h4',
    grocery: 'M5 9.5h14l-1.5 10h-11zM8.5 9.5 11 4M15.5 9.5 13 4M9.5 13v3M14.5 13v3',
    clothing: 'M9 4 4 7l1.5 4L8 10v9.5h8V10l2.5 1L20 7l-5-3a3 3 0 0 1-6 0',
    hardware: 'M14.5 6.5a4 4 0 0 1 5-1.5L17 7.5 18 9l2.3-1.5a4 4 0 0 1-5 4.6L8 19.5a2 2 0 0 1-3-3l7.5-7a4 4 0 0 1 2-3',
    pharmacy: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
    cosmetics: 'M9 10V5l5-1.5V10M7.5 10h8v10.5h-8zM7.5 14h8',
    stationery: 'M5 4.5h11.5A2.5 2.5 0 0 1 19 7v12.5H7.5A2.5 2.5 0 0 1 5 17zM5 17a2.5 2.5 0 0 1 2.5-2.5H19M9 8h6',
    household: 'M8 4h8l3 7H5zM12 11v6M8.5 20h7M12 17a3 3 0 0 0-3 3M12 17a3 3 0 0 1 3 3',
    other: 'M5 5h5.5v5.5H5zM13.5 5H19v5.5h-5.5zM5 13.5h5.5V19H5zM13.5 13.5H19V19h-5.5z',
};

export default function Icon({ name, size = 22, className = '', weight = 1.9 }) {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" className={'shrink-0 ' + className}><path d={paths[name] ?? paths.other} /></svg>;
}

/** The sign: a woven diamond, drawn with one line. */
export function Mark({ size = 34, className = '' }) {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className={'shrink-0 rounded-[27%] ' + className}>
        <rect width="24" height="24" fill="#0b2b21" />
        <path fill="none" stroke="#f8c02e" strokeWidth="1.9" strokeLinejoin="round" d="M12 4.6 19.4 12 12 19.4 4.6 12z" />
        <path fill="#f8c02e" d="M12 9.3 14.7 12 12 14.7 9.3 12z" />
    </svg>;
}
