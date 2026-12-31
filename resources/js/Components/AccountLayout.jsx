import MobileMenu from './MobileMenu';
import WaitingSales from './WaitingSales';
import { useWaiting } from '../offlineQueue';
import { forgetOwner } from '../offlineStore';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { turnOff } from '../phoneMessages';
import { useTranslation } from '../hooks/useTranslation';

const icons = {
    'adminui.portal': 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    'retail.sales': 'M4 5h2l2 11h10l2-8H7M10 20h.01M17 20h.01',
    'catalogui.products': 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
    'inventory.title': 'M4 4h16v16H4zM4 12h16M10 8h4M10 16h4',
    'retail.reports': 'M5 20V11M12 20V4M19 20v-6',
    more: 'M5 7h14M5 12h14M5 17h14',
};
const Icon = ({ name }) => <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;

/** `bare` leaves out the title and the white box, for a screen that draws its own, such as selling. */
export default function AccountLayout({ title, titleValues, children, wide = false, bare = false }) {
    const { t, locale, changeLocale, calendar, changeCalendar } = useTranslation();
    const { accountRoutes, status, navigation = [], account, workspace, errors = {}, operationRetryAfter } = usePage().props;
    const drawer = useRef(null);
    const failure = useRef(null);
    const operation = errors.operation ?? Object.values(errors).find(error => error && typeof error === 'object' && error.operation)?.operation;
    const page = usePage();
    const waiting = useWaiting();
    // Signing out would strand sales that exist only on this phone.
    function signOut(event) {
        if (waiting.length) {
            event.preventDefault();
            window.alert(t('pay.send_before_sign_out'));
        } else forgetOwner().catch(() => {});
        // A phone signed out of hears no more messages.
        if (!waiting.length) turnOff().catch(() => {});
    }
    useEffect(() => { drawer.current?.close(); }, [page.url]);
    useEffect(() => { document.documentElement.lang = locale; }, [locale]);
    useEffect(() => { if (operation) failure.current?.focus(); }, [operation, page.url, operationRetryAfter]);
    const operationError = operation && <div ref={failure} role="alert" tabIndex={-1} className="mb-5 break-words rounded-lg bg-red-50 p-4 text-sm text-red-800 focus:outline-2 focus:outline-offset-2 focus:outline-red-700"><p>{t(operation)}</p>{operationRetryAfter && <p className="mt-2">{t('authui.retry_after', { seconds: operationRetryAfter })}</p>}</div>;
    const language = <label className="flex items-center gap-2 text-sm">{t('switcher.label')}
        <select aria-label={t('home.language')} value={locale} onChange={e => changeLocale(e.target.value)} className="min-h-11 max-w-40 rounded-lg border border-stone-300 bg-white px-2">
            <option value="en">English</option><option value="am">አማርኛ</option><option value="om">Afaan Oromo</option>
        </select></label>;
    const calendarChoice = <label className="flex items-center gap-2 text-sm">{t('msg.calendar')}
        <select name="calendar" value={calendar} onChange={e => { changeCalendar(e.target.value); router.reload(); }} className="min-h-11 max-w-40 rounded-lg border border-stone-300 bg-white px-2">
            <option value="ethiopian">{t('msg.ethiopian')}</option><option value="gregorian">{t('msg.gregorian')}</option>
        </select></label>;
    const accountControls = <nav aria-label={t('authui.account')} className="flex flex-wrap gap-x-4 text-sm text-emerald-900">
        <Link href={accountRoutes.account} aria-current={page.url==='/account' ? 'page' : undefined} className="workspace-tab">{t('authui.account')}</Link>
        <Link data-logout href={accountRoutes.logout} method="post" as="button" className="min-h-11 underline" onClick={signOut}>{t('authui.logout')}</Link>
    </nav>;
    if (workspace) {
        const taskLabels = { 'adminui.portal': 'owner.home', 'retail.sales': 'sell.title', 'catalogui.products': 'catalogui.products', 'inventory.title': 'owner.stock', 'retail.reports': 'sell.reports' };
        const groups = [
            ['owner.counter', ['retail.sales','keep.title','retail.returns']],
            ['owner.stock', ['inventory.title','catalogui.products','catalogui.categories','catalogui.suppliers']],
            ['owner.people', ['retail.customers','adminui.staff','log.title']],
            ['owner.money', ['pay.check_title','pay.money_out','retail.reports','retail.expenses']],
            ['adminui.settings', ['adminui.settings','msg.title']],
        ];
        const has = label => navigation.some(link => link.label === label);
        const mobileLabels = ['adminui.portal', 'retail.sales', 'catalogui.products', has('retail.reports') ? 'retail.reports' : 'inventory.title'].filter(has);
        const path = page.url.split('?')[0];
        function isCurrent(link) {
            const destination = new URL(link.url).pathname;
            if (path === destination) return true;
            if (link.label === 'adminui.portal') return false;
            if (link.label === 'inventory.title' && /^\/shop\/(receipts|stock-counts|stock-movements)(\/|$)/.test(path)) return true;
            return path.startsWith(destination + '/');
        }
        function navLink(link) {
            return <Link key={link.url} href={link.url} aria-current={isCurrent(link) ? 'page' : undefined}
                className="flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg px-1 text-center text-sm font-semibold text-emerald-950 hover:bg-emerald-50 aria-[current=page]:bg-emerald-100 lg:justify-start lg:px-3">
                {t(taskLabels[link.label] || link.label)}</Link>;
        }
        const secondary = navigation.filter(link => !mobileLabels.includes(link.label));
        const tab = 'flex min-h-15 min-w-11 flex-auto flex-col items-center justify-center gap-0.5 whitespace-nowrap text-xs leading-tight font-semibold text-muted aria-[current=page]:text-brand';
        return <div className="workspace min-h-screen bg-page text-ink">
            <Head title={t(title, titleValues)} />
            <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:p-4">{t('catalogui.skip')}</a>
            <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col overflow-y-auto border-r border-stone-200 bg-white px-4 py-4 lg:flex">
                <Link href={accountRoutes.home} className="mb-4 text-xl font-semibold text-emerald-950">EthioNext Shop</Link>
                <nav aria-label={t('adminui.navigation')} className="flex flex-col gap-1">{navigation.filter(link => link.label === 'adminui.portal').map(navLink)}
                    {groups.map(([label, entries]) => {
                        const links = navigation.filter(link => entries.includes(link.label));
                        return links.length > 0 && <div key={label} className="mt-3 border-t border-stone-200 pt-2">
                            <p className="px-3 text-xs font-semibold text-stone-600">{t(label)}</p>{links.map(navLink)}
                        </div>;
                    })}</nav>
                <div className="mt-auto pt-6"><Help /></div>
                <Link href={accountRoutes.home} className="pt-3 text-sm text-emerald-800 underline">{t('authui.directory')}</Link>
            </aside>
            <div className="min-w-0 lg:ml-60">
                <header className={(bare ? 'max-lg:hidden ' : '') + 'flex items-center justify-between gap-4 border-b border-stone-200 bg-white px-4 py-3 sm:px-8'}>
                    <span className="min-w-0 wrap-anywhere font-semibold text-emerald-950">{workspace.name}</span>
                    <div className="hidden shrink-0 flex-wrap items-center justify-end gap-x-4 py-4 lg:flex">{language}{calendarChoice}{accountControls}</div>
                </header>
                <WaitingSales />
                <PlanEnded />
                {bare ? <main id="main-content" className="mx-auto min-w-0 max-w-3xl pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:py-6">{operationError}{children}</main> :
                <main id="main-content" className="mx-auto min-w-0 max-w-6xl px-3 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-8 lg:py-8">
                    <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-7">
                        <h1 className="mb-5 break-words text-2xl font-semibold tracking-tight text-emerald-950">{t(title, titleValues)}</h1>
                        {!operation && status && <p role="status" className={'mb-5 rounded-lg p-3 text-sm ' + (status.endsWith('not_sent') ? 'bg-amber-100 font-semibold text-amber-950' : 'bg-emerald-50 text-emerald-900')}>{t(status)}</p>}
                        {page.props.reportUrl && <Link href={page.props.reportUrl} className="mb-3 inline-flex min-h-11 items-center underline">{t('retail.back_report')}</Link>}{operationError}{children}
                    </section>
                </main>}
            </div>
            <nav aria-label={t('adminui.navigation')} className="fixed inset-x-0 bottom-0 z-10 flex justify-between gap-1 px-1 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
                {mobileLabels.map(label => navigation.find(link => link.label === label)).map(link => <Link key={link.url} href={link.url} aria-current={isCurrent(link) ? 'page' : undefined} className={tab}><Icon name={link.label} />{t(taskLabels[link.label])}</Link>)}
                <button type="button" aria-haspopup="dialog" aria-controls="portal-drawer" aria-current={secondary.some(isCurrent) ? 'page' : undefined}
                    onClick={() => drawer.current.showModal()} className={tab}><Icon name="more" />{t('owner.more')}</button>
            </nav>
            <dialog id="portal-drawer" ref={drawer} aria-label={t('work.menu')} className="overflow-y-auto fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-72 max-w-[calc(100%-2rem)] border-r border-stone-300 bg-white p-5 backdrop:bg-stone-900/40">
                <div className="mb-5 flex items-center justify-between"><strong>{t('work.menu')}</strong><button onClick={() => drawer.current.close()} className="min-h-11 rounded-lg border px-3">{t('catalogui.close')}</button></div>
                <nav className="mb-4 grid gap-1">{secondary.map(navLink)}</nav>{language}{calendarChoice}{accountControls}<Help />
                <Link href={accountRoutes.home} className="inline-flex min-h-11 items-center text-sm underline">{t('authui.directory')}</Link>
            </dialog>
        </div>;
    }
    if (navigation.some(link=>link.label==='adminui.platform') && (page.url.split('?')[0]==='/account' || page.url.startsWith('/platform'))) {
        const sections = [['/platform','work.overview'],['/platform/shops','work.shops'],['/platform/requests','adminui.requests'],['/platform/write','msg.write'],['/platform/plans','work.plans'],['/platform/activity','work.activity']];
        const path = page.url.split('?')[0];
        const tabs = <nav aria-label={t('adminui.navigation')} className="flex flex-wrap gap-1">{sections.map(([url,label])=>
            <Link key={url} href={url} aria-current={path===url || (['/platform/shops','/platform/requests','/platform/write'].includes(url) && path.startsWith(url+'/'))?'page':undefined} className="workspace-tab">{t(label)}</Link>)}</nav>;
        return <div className="workspace min-h-screen bg-page text-ink">
            <Head title={t(title)}/>
            <a href="#main-content" className="sr-only focus:not-sr-only">{t('catalogui.skip')}</a>
            <header className="border-b border-stone-300 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 py-2 sm:px-8">
                <Link href="/platform" className="inline-flex min-h-11 items-center gap-2 font-semibold"><span aria-hidden="true" className="market-mark">E</span>EthioNext Shop</Link>
                <div className="hidden flex-wrap items-center gap-x-4 lg:flex">{tabs}{language}{calendarChoice}{accountControls}</div><MobileMenu>{tabs}{language}{calendarChoice}{accountControls}</MobileMenu>
            </div></header>
            <main id="main-content" className="mx-auto max-w-6xl px-3 py-4 sm:px-8 sm:py-6">
                {path.startsWith('/platform/shops/') && <Link className="mb-2 inline-flex min-h-11 items-center underline" href="/platform/shops">{t('adminui.platform')}</Link>}
                <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6"><h1 className="mb-4 text-2xl font-semibold">{t(title)}</h1>
                    {status && !operation && <p role="status" className={'mb-4 rounded-lg p-3 ' + (status.endsWith('not_sent') ? 'bg-amber-100 font-semibold text-amber-950' : 'bg-emerald-50')}>{t(status)}</p>}{operationError}{children}
                </section>
            </main>
        </div>;
    }
    return <div className="account-shell min-h-screen bg-stone-50 text-stone-900">
        <Head title={t(title, titleValues)} />
        <header className="border-b border-stone-200 bg-white"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-5">
            <Link href={accountRoutes.home} className="text-xl font-semibold text-emerald-950">EthioNext Shop</Link>
            <div className="flex flex-wrap items-center gap-3">{language}{account && calendarChoice}</div>
        </div>{account && <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 px-5">
            {navigation.filter(link => link.label === 'adminui.platform').map(link => <Link key={link.url} href={link.url} className="text-sm text-emerald-900 underline">{t(link.label)}</Link>)}
            {accountControls}
        </div>}</header>
        <main className={`mx-auto ${wide ? 'max-w-5xl' : 'max-w-lg'} px-5 py-10 sm:py-16`}><section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"><h1 className="mb-6 break-words text-2xl font-semibold tracking-tight text-emerald-950">{t(title, titleValues)}</h1>
            {!operation && status && <p role="status" className={'mb-5 rounded-lg p-3 text-sm ' + (status.endsWith('not_sent') ? 'bg-amber-100 font-semibold text-amber-950' : 'bg-emerald-50 text-emerald-900')}>{t(status)}</p>}
            {operationError}
            {children}
        </section><Link href={accountRoutes.home} className="mt-6 inline-block text-sm text-emerald-800 underline">{t('authui.directory')}</Link></main>
    </div>;
}

/** "Need help?": a call or a text message to EthioNext. */
function Help() {
    const { t } = useTranslation();
    const { help } = usePage().props;
    if (!help) return null;

    return <section data-help className="rounded-xl bg-soft p-3"><p className="font-bold">{t('msg.need_help')}</p>
        <p className="flex gap-4"><a className="inline-flex min-h-11 items-center font-semibold underline" href={'tel:' + help}>{t('msg.call_us')}</a>
            <a className="inline-flex min-h-11 items-center font-semibold underline" href={'sms:' + help}>{t('msg.text_us')}</a></p>
    </section>;
}

/** What to do about a plan that ran out: the owner is told how to pay, and staff whom to ask. */
export function PlanEndedSteps() {
    const { t } = useTranslation();
    const { planEnded } = usePage().props;
    if (!planEnded) return null;

    return planEnded.owner ? <>
        <p>{t('buy.plan_ended_owner')}</p>
        {planEnded.pay && <p className="font-semibold whitespace-pre-line">{planEnded.pay}</p>}
        {planEnded.help && <a className="inline-flex min-h-11 items-center font-bold underline" href={'tel:' + planEnded.help}>{t('buy.call_us', { phone: planEnded.help })}</a>}
    </> : <p>{t('buy.plan_ended_staff')}</p>;
}

function PlanEnded() {
    const { t } = useTranslation();
    const page = usePage();
    // The "plan ended" screen says this itself, so the strip would repeat it.
    if (!page.props.planEnded || page.component === 'Shop/PlanEnded') return null;

    return <section role="alert" data-plan-ended className="space-y-1 border-b border-amber-300 bg-amber-100 px-4 py-3 text-ink">
        <p className="text-lg font-extrabold">{t('buy.plan_ended')}</p>
        <PlanEndedSteps />
    </section>;
}

export function Field({ name, label, error, type = 'text', ...props }) {
    const { t } = useTranslation();
    return <div><label htmlFor={name} className="mb-2 block text-sm font-medium">{t(label)}</label><input id={name} name={name} type={type} aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} className="w-full min-w-0 rounded-lg border border-stone-300 px-3 py-2.5 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-700" {...props} />{error && <p id={`${name}-error`} role="alert" className="mt-2 text-sm text-red-700">{t(/^(authui|catalogui|adminui|apply|keep)\./.test(error) ? error : 'authui.invalid_input')}</p>}</div>;
}

export function Submit({ processing, label }) {
    const { t } = useTranslation();
    return <button type="submit" disabled={processing} className="w-full rounded-lg bg-emerald-900 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-700 disabled:opacity-50">{t(processing ? 'authui.working' : label)}</button>;
}
