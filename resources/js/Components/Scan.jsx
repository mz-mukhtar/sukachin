import { useEffect, useRef, useState } from 'react';
import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import scanGate from '../scanGate';
import { noInternet } from '../offlineSelling';
import { send } from './Retail';
import { buttonClass, Icon, Notice, sellClass } from './ui';

const askServer = async code => (await send('/shop/sales/scan?code=' + encodeURIComponent(code.slice(0, 300)), undefined, 'GET')).item;

const corners = ['top-0 left-0 border-t-6 border-l-6 rounded-tl-2xl', 'top-0 right-0 border-t-6 border-r-6 rounded-tr-2xl', 'bottom-0 left-0 border-b-6 border-l-6 rounded-bl-2xl', 'right-0 bottom-0 border-r-6 border-b-6 rounded-br-2xl'];

/** The camera view. Each label it reads is looked up on the server, which says which item it is or why not. */
export default function Scan({ lookup = askServer, onItem, onClose, onType, onDone, total, updating, flags, quantities, children }) {
    const { t } = useTranslation();
    const video = useRef(null), gate = useRef(scanGate()), add = useRef(onItem);
    const [camera, setCamera] = useState('starting');
    const [result, setResult] = useState(null);
    add.current = onItem;

    useEffect(() => {
        let stopped = false, scanner;
        const visible = () => { if (!document.hidden) gate.current.resume(); };
        async function read(code) {
            if (stopped || !gate.current.accept(code)) return;
            try {
                const item = await lookup(code);
                if (stopped) return;
                add.current(item);
                setResult({ item });
                navigator.vibrate?.(60);
            } catch (error) {
                if (!stopped) setResult({ error: error.offline ? noInternet() : error.message });
            }
        }
        (async () => {
            try {
                if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
                // Asked directly first, because the reading library hides why a camera would not open.
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                stream.getTracks().forEach(track => track.stop());
                const { default: QrScanner } = await import('qr-scanner');
                if (stopped) return;
                scanner = new QrScanner(video.current, found => read(found.data), { returnDetailedScanResult: true, preferredCamera: 'environment', maxScansPerSecond: 8 });
                await scanner.start();
                if (stopped) scanner.destroy();
                else setCamera('on');
            } catch (error) {
                if (!stopped) setCamera(['NotAllowedError', 'SecurityError'].includes(error?.name) ? 'refused' : 'missing');
            }
        })();
        document.addEventListener('visibilitychange', visible);

        return () => { stopped = true; scanner?.destroy(); document.removeEventListener('visibilitychange', visible); };
    }, []);

    const failed = camera === 'refused' || camera === 'missing';
    const flag = result?.item && flags[result.item.id];

    return <section data-scan={camera} className="on-dark flex min-h-dvh flex-col bg-forest text-white lg:h-full lg:min-h-0">
        <div className="flex min-h-16 items-center justify-between gap-2 pr-2 pl-4">
            <h1 className="text-2xl font-bold">{t('sell.scan_title')}</h1>
            <button type="button" data-scan-close className="flex min-h-11 items-center gap-2 rounded-control px-3 font-semibold hover:bg-white/10" onClick={onClose}><Icon name="close" size={20} />{t('catalogui.close')}</button>
        </div>
        {failed ? <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center">
            <Icon name="camera" size={44} className="text-white/60" /><p className="max-w-xs text-lg">{t(camera === 'refused' ? 'sell.camera_refused' : 'sell.camera_missing')}</p>
            <button type="button" data-type-instead className={buttonClass + ' bg-white! text-ink!'} onClick={onType}><Icon name="search" size={19} />{t('sell.type_instead')}</button>
        </div> : <div className="relative min-h-64 w-full flex-1 overflow-hidden bg-black">
            <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[62%] max-w-72 -translate-1/2">{corners.map(position => <span key={position} className={'absolute size-12 border-sun ' + position} />)}</span>
            <p className="absolute inset-x-0 bottom-4 px-4 text-center font-semibold drop-shadow">{t(camera === 'on' ? 'sell.scan_hint' : 'authui.working')}</p>
        </div>}
        <div className="space-y-3 rounded-t-3xl bg-white p-4 pb-6 text-ink lg:p-5">
            {result && <Notice role="status" data-scan-result tone={result.error || flag ? 'bad' : 'good'}>
                <p className="text-lg leading-snug font-semibold">{result.error ? t(result.error) : t('sell.scan_added', { name: result.item.name, n: (quantities[result.item.id] ?? '') + (result.item.unit === 'kg' ? ' ' + t('unit.kg') : '') })}</p>
                {(result.error || flag) && <p>{result.error ? t('sell.scan_nothing') : flag}</p>}
            </Notice>}
            {children}
            <div className="flex items-center justify-between gap-3">
                <p><span className="block text-[0.9375rem] text-muted">{t(updating ? 'sell.updating' : 'sell.total')}</span><strong data-scan-total className={'num block text-4xl leading-none ' + (updating ? 'text-muted' : '')}>{total ? group(total) : '0.00'} <span className="etb">ETB</span></strong></p>
                <button type="button" data-scan-done className={sellClass + ' px-8'} onClick={onDone}>{t('sell.done_scanning')}</button>
            </div>
        </div>
    </section>;
}
