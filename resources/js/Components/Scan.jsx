import { useEffect, useRef, useState } from 'react';
import { group } from '../format';
import { useTranslation } from '../hooks/useTranslation';
import scanGate from '../scanGate';
import { noInternet } from '../offlineSelling';
import { send } from './Retail';
import { buttonClass, sellClass } from './ui';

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

    return <section data-scan={camera} className="bg-ink text-white lg:rounded-2xl">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h1 className="text-2xl font-extrabold">{t('sell.scan_title')}</h1>
            <button type="button" data-scan-close className="min-h-11 rounded-xl bg-white/20 px-4 font-bold" onClick={onClose}>{t('catalogui.close')}</button>
        </div>
        {failed ? <div role="alert" className="space-y-3 px-4 py-6">
            <p className="text-lg font-bold">{t(camera === 'refused' ? 'sell.camera_refused' : 'sell.camera_missing')}</p>
            <button type="button" data-type-instead className={buttonClass + ' w-full'} onClick={onType}>{t('sell.type_instead')}</button>
        </div> : <div className="relative aspect-square max-h-[50dvh] w-full overflow-hidden bg-black">
            <video ref={video} muted playsInline className="size-full object-cover" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-[18%]">{corners.map(position => <span key={position} className={'absolute size-11 border-sun ' + position} />)}</span>
            <p className="absolute inset-x-0 bottom-2 px-3 text-center font-semibold drop-shadow">{t(camera === 'on' ? 'sell.scan_hint' : 'authui.working')}</p>
        </div>}
        <div className="space-y-3 rounded-t-3xl bg-white p-4 text-ink">
            {result && <div role="status" data-scan-result className={'rounded-2xl p-3 ' + (result.error || flag ? 'bg-red-50 text-red-800' : 'bg-tint text-brand-dark')}>
                <p className="text-lg font-extrabold">{result.error ? t(result.error) : t('sell.scan_added', { name: result.item.name, n: (quantities[result.item.id] ?? '') + (result.item.unit === 'kg' ? ' ' + t('unit.kg') : '') })}</p>
                {(result.error || flag) && <p>{result.error ? t('sell.scan_nothing') : flag}</p>}
            </div>}
            {children}
            <div className="flex items-center justify-between gap-3">
                <p><span className="block text-muted">{t(updating ? 'sell.updating' : 'sell.total')}</span><strong data-scan-total className={'block text-3xl font-extrabold ' + (updating ? 'text-muted' : '')}>{total ? group(total) : '0.00'} ETB</strong></p>
                <button type="button" data-scan-done className={sellClass + ' px-8'} onClick={onDone}>{t('sell.done_scanning')}</button>
            </div>
        </div>
    </section>;
}
