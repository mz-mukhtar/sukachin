/**
 * The picture that is shared: photo, name, price, shop, place, phone and the QR code of the product's address.
 * Drawn on the phone, so Amharic is shaped by the phone's own fonts.
 */
const WIDTH = 1080, HEIGHT = 1350, EDGE = 56, QR = 300, PHOTO = 690;
const FONT = "'Instrument Sans', 'Noto Sans Ethiopic', sans-serif";

const load = src => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
});

/** The first address that gives a picture, or nothing. */
async function photo(sources) {
    for (const source of sources) {
        // A picture from another site would stop the canvas being saved, so only this site's are drawn.
        if (new URL(source, location.href).origin !== location.origin) continue;
        try {
            return await load(source);
        } catch {
            // Try the next one.
        }
    }

    return null;
}

/** Draws text in lines no wider than `width` and returns where the next line starts. */
function write(context, text, x, y, { size, weight = 700, width, lines = 2, colour = '#101a15', narrow = false }) {
    if ('fontStretch' in context) context.fontStretch = narrow ? 'condensed' : 'normal';
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = colour;
    const rows = [''];
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
        const last = rows.length - 1;
        const joined = rows[last] ? rows[last] + ' ' + word : word;
        if (context.measureText(joined).width <= width) {
            rows[last] = joined;
            continue;
        }
        if (rows[last]) rows.push('');
        for (const letter of Array.from(word)) {
            const end = rows.length - 1;
            if (rows[end] && context.measureText(rows[end] + letter).width > width) rows.push(letter);
            else rows[end] += letter;
        }
    }
    if (rows.length > lines) {
        rows.length = lines;
        let last = Array.from(rows[lines - 1]);
        while (last.length && context.measureText(last.join('') + '…').width > width) last = last.slice(0, -1);
        rows[lines - 1] = last.join('') + '…';
    }
    rows.filter(Boolean).forEach(row => {
        y += size * 1.25;
        context.fillText(row, x, y);
    });

    return y;
}

export default async function sharePicture({ name, price, shop, place, phone, pictures, qr }) {
    const words = [name, price, shop, place, phone].filter(Boolean).join(' ');
    await Promise.all([600, 700].map(weight => document.fonts.load(`${weight} 40px 'Instrument Sans'`, words))).catch(() => {});
    const image = await photo(pictures);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = image ? '#f7f8f6' : '#0b2b21';
    context.fillRect(0, 0, WIDTH, PHOTO);
    if (image) {
        const scale = Math.min(WIDTH / image.naturalWidth, PHOTO / image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        context.drawImage(image, (WIDTH - width) / 2, (PHOTO - height) / 2, width, height);
    } else {
        // No photo: the shop's mark, a gold diamond in a diamond, on deep green.
        const diamond = (half, line) => {
            context.beginPath();
            context.moveTo(WIDTH / 2, PHOTO / 2 - half);
            context.lineTo(WIDTH / 2 + half, PHOTO / 2);
            context.lineTo(WIDTH / 2, PHOTO / 2 + half);
            context.lineTo(WIDTH / 2 - half, PHOTO / 2);
            context.closePath();
            context.lineWidth = line;
            context.strokeStyle = context.fillStyle = '#f8c02e';
            if (line) context.stroke();
            else context.fill();
        };
        diamond(170, 22);
        diamond(56, 0);
    }
    let y = write(context, name, EDGE, PHOTO + 40, { size: 54, weight: 600, width: WIDTH - 2 * EDGE, lines: 2 });
    if (price) y = write(context, price, EDGE, y - 4, { size: 112, width: WIDTH - 2 * EDGE, lines: 1, colour: '#101a15', narrow: true });
    const beside = WIDTH - 3 * EDGE - QR;
    y = Math.max(y + 30, HEIGHT - QR - EDGE);
    y = write(context, shop, EDGE, y - 6, { size: 44, width: beside });
    if (place) y = write(context, place, EDGE, y + 4, { size: 34, weight: 500, width: beside, colour: '#5b6861' });
    if (phone) write(context, phone, EDGE, y + 6, { size: 50, width: beside, lines: 1, narrow: true });
    context.drawImage(qr, WIDTH - EDGE - QR, HEIGHT - EDGE - QR, QR, QR);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) throw new Error('The picture could not be made.');

    return { file: new File([blob], 'product.jpg', { type: 'image/jpeg' }), url: canvas.toDataURL('image/jpeg', 0.86) };
}
