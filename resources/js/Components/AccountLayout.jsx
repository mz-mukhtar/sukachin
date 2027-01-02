import { BRAND } from '../brand';
import { PublicMenu } from './Public';
import MobileMenu from './MobileMenu';
import NameMenu from './NameMenu';
import Tour, { onTheWalk, TourOffer } from './Tour';
import Jump from './Jump';
import WaitingSales from './WaitingSales';
import { useWaiting } from '../offlineQueue';
import { forgetOwner } from '../offlineStore';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { turnOff } from '../phoneMessages';
import { day, weekday } from '../dates';
import { useTranslation } from '../hooks/useTranslation';
import { bigClass, buttonClass, Icon, iconClass, inputClass, linkClass, Mark, Notice } from './ui';

const icons = {
    'adminui.portal': 'home', 'retail.sales': 'sell', 'catalogui.products': 'box', 'inventory.title': 'layers', 'retail.reports': 'chart',
    'keep.title': 'hold', 'retail.returns': 'undo', 'catalogui.categories': 'tag', 'catalogui.suppliers': 'truck', 'retail.customers': 'person', 'adminui.staff': 'people',
    'log.title': 'list', 'pay.check_title': 'shield', 'pay.money_out': 'out', 'retail.expenses': 'bill', 'adminui.settings': 'settings', 'msg.title': 'bell',
};
const taskLabels = { 'adminui.portal': 'owner.home', 'retail.sales': 'sell.title', 'inventory.title': 'owner.stock', 'retail.reports': 'sell.reports' };
const groups = [
    ['owner.counter', ['retail.sales', 'keep.title', 'retail.returns']],
    ['owner.stock', ['catalogui.products', 'inventory.title', 'catalogui.categories', 'catalogui.suppliers']],
    ['owner.money', ['retail.reports', 'pay.check_title', 'pay.money_out', 'retail.expenses']],
    ['owner.people', ['retail.customers', 'adminui.staff', 'log.title']],
    ['adminui.settings', ['adminui.settings', 'msg.title']],
];
const adminPlaces = [['/platform', 'work.overview', 'home'], ['/platform/shops', 'work.shops', 'store'], ['/platform/requests', 'adminui.requests', 'phone'],
    ['/platform/write', 'msg.write', 'message'], ['/platform/activity', 'work.activity', 'list']];
const quickSale = 'hidden min-h-10 items-center gap-2 rounded-control bg-sun px-4 text-[0.9375rem] font-bold whitespace-nowrap text-ink shadow-sun hover:bg-sun-dark xl:flex';
const quiet = 'min-h-10 max-w-36 rounded-control bg-white shadow-card px-2.5 text-[0.9375rem] font-medium';
const sideLink = 'flex min-h-10 items-center gap-3 rounded-control px-3 text-[0.9375rem] font-medium text-muted hover:text-ink aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-ink aria-[current=page]:shadow-card';
/** In the phone's menu every place is a tile, so the whole shop fits on one screen. */
const tile = 'flex min-h-14 items-center gap-1.5 rounded-tile bg-page px-2 py-2 text-[0.8125rem] leading-tight min-[23rem]:gap-2.5 min-[23rem]:px-3 min-[23rem]:text-[0.9375rem] font-medium aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark [&>svg]:text-muted';
const drawerLink = 'flex min-h-12 items-center gap-3 rounded-control px-3 font-medium hover:bg-soft aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark';

/**
 * The frame around every signed-in screen, and around signing in.
 *
 * On a phone: a slim top bar, the screen, and tabs under the thumb. On a computer: a sidebar, a top bar and a wide screen.
 * `wide` gives the screen the whole width, for tables and two columns; without it the screen is one comfortable column.
 * `bare` leaves out the title, for a screen that draws its own, such as selling. `back` and `actions` sit beside the title.
 */
export default function AccountLayout({ title, titleValues, children, wide = false, bare = false, back, actions, intro }) {
    const { t, locale, changeLocale, calendar, changeCalendar } = useTranslation();
    const { accountRoutes, status, navigation = [], account, workspace, errors = {}, operationRetryAfter } = usePage().props;
    const drawer = useRef(null);
    const side = useRef(null);
    const failure = useRef(null);
    const [touring, setTouring] = useState(onTheWalk);
    const operation = errors.operation ?? Object.values(errors).find(error => error && typeof error === 'object' && error.operation)?.operation;
    const page = usePage();
    const path = page.url.split('?')[0];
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
    // The sidebar starts again from the top on each screen, so bring the place you are on back into sight.
    useEffect(() => { side.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' }); }, [page.url]);
    useEffect(() => { document.documentElement.lang = locale; }, [locale]);
    useEffect(() => { if (operation) failure.current?.focus(); }, [operation, page.url, operationRetryAfter]);
    const operationError = operation && <Notice ref={failure} tone="bad" role="alert" tabIndex={-1} className="mb-5"><p>{t(operation)}</p>{operationRetryAfter && <p className="mt-1">{t('authui.retry_after', { seconds: operationRetryAfter })}</p>}</Notice>;
    const said = !operation && status && <Notice as="div" role="status" tone={status.endsWith('not_sent') ? 'wait' : 'good'} className="mb-5 font-medium">{t(status)}</Notice>;
    const language = <select aria-label={t('home.language')} value={locale} onChange={event => changeLocale(event.target.value)} className={quiet}>
        <option value="en">English</option><option value="am">አማርኛ</option><option value="om">Afaan Oromo</option>
    </select>;
    const calendarChoice = <select name="calendar" aria-label={t('msg.calendar')} value={calendar} onChange={event => { changeCalendar(event.target.value); router.reload(); }} className={quiet}>
        <option value="ethiopian">{t('msg.ethiopian')}</option><option value="gregorian">{t('msg.gregorian')}</option>
    </select>;
    const accountLinks = <nav aria-label={t('authui.account')} className="flex items-center gap-1">
        <Link href={accountRoutes.account} title={t('authui.account')} aria-current={path === '/account' ? 'page' : undefined} className="flex min-h-10 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium hover:bg-soft aria-[current=page]:bg-tint"><Icon name="person" size={19} /><span className="whitespace-nowrap max-2xl:sr-only">{t('authui.account')}</span></Link>
        <Link data-logout title={t('authui.logout')} href={accountRoutes.logout} method="post" as="button" onClick={signOut} className="flex min-h-10 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium text-muted hover:bg-soft hover:text-ink"><Icon name="leave" size={19} /><span className="whitespace-nowrap max-2xl:sr-only">{t('authui.logout')}</span></Link>
    </nav>;
    const nameMenu = onTour => <NameMenu onSignOut={signOut} onTour={onTour} />;
    /** The bottom of the phone's menu: how the app looks, the account, and leaving. */
    const menuEnd = <div className="space-y-3 border-t border-line pt-4">
        <div className="grid gap-2">{[['globe', 'switcher.label', language], ['calendar', 'msg.calendar', calendarChoice]].map(([icon, label, control]) =>
            <div key={label} className="flex items-center gap-3 px-3"><Icon name={icon} size={20} className="text-muted" /><span className="flex-1 text-[0.9375rem]">{t(label)}</span>{control}</div>)}</div>
        <nav aria-label={t('authui.account')} className="grid">
            <Link href={accountRoutes.account} aria-current={path === '/account' ? 'page' : undefined} className={drawerLink}><Icon name="person" size={20} />{t('authui.account')}</Link>
            {workspace && <Link href={accountRoutes.home} className={drawerLink}><Icon name="store" size={20} />{t('authui.directory')}</Link>}
            <Link data-logout href={accountRoutes.logout} method="post" as="button" onClick={signOut} className={drawerLink + ' text-berbere'}><Icon name="leave" size={20} />{t('authui.logout')}</Link>
        </nav><Help />
    </div>;
    const heading = <div className={'mb-5 flex flex-wrap items-center gap-x-3 gap-y-3 lg:mb-7 ' + (actions ? 'justify-between' : '')}>
        <div className="flex min-w-0 items-center gap-1">{back && <Link href={back} aria-label={t('buy.back')} className={iconClass + ' -ml-2.5'}><Icon name="back" size={26} /></Link>}
            <h1 className="min-w-0 text-[1.75rem] leading-[1.12] font-bold wrap-anywhere lg:text-4xl">{t(title, titleValues)}</h1></div>
        {actions && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:min-w-0 max-sm:[&>*]:flex-1 max-sm:[&>*]:basis-[40%]">{actions}</div>}
        {intro && <div className="-mt-1.5 basis-full"><p className="max-w-2xl text-muted">{intro}</p></div>}
    </div>;
    const column = wide ? 'max-w-7xl' : 'max-w-2xl';

    if (workspace) {
        const has = label => navigation.some(link => link.label === label);
        const mobileLabels = ['adminui.portal', 'catalogui.products', 'retail.sales', has('retail.reports') ? 'retail.reports' : 'inventory.title'].filter(has);
        // The owner has Shop staff inside Shop settings, so the menu does not list it a second time.
        const listed = navigation.filter(link => !(link.label === 'adminui.staff' && has('adminui.settings')));
        const owner = has('adminui.settings');
        const isCurrent = link => {
            const destination = new URL(link.url).pathname;
            if (path === destination) return true;
            if (link.label === 'adminui.portal') return false;
            if (link.label === 'adminui.settings' && (path === '/shop/page' || /^\/shop\/staff(\/|$)/.test(path))) return true;
            if (link.label === 'adminui.settings' && path === '/shop/catalog-imports') return true;
            if (link.label === 'inventory.title' && /^\/shop\/(receipts|stock-counts|stock-movements)(\/|$)/.test(path)) return true;
            return path.startsWith(destination + '/');
        };
        const navLink = look => link => <Link key={link.url} href={link.url} aria-current={isCurrent(link) ? 'page' : undefined} className={look} data-tour={link.label}><Icon name={icons[link.label]} size={20} className="opacity-90" /><span className="min-w-0 wrap-anywhere">{t(taskLabels[link.label] || link.label)}</span></Link>;
        const sections = (look, name, skip = []) => groups.map(([label, entries]) => {
            const links = entries.map(entry => listed.find(link => link.label === entry)).filter(link => link && !skip.includes(link.label));

            return links.length > 0 && <div key={label} className="mt-4"><p className={name}>{t(label)}</p>{links.map(navLink(look))}</div>;
        });
        const secondary = listed.filter(link => !mobileLabels.includes(link.label));
        const messages = navigation.find(link => link.label === 'msg.title');
        const selling = navigation.find(link => link.label === 'retail.sales' && !isCurrent(link) && path !== '/shop');
        const tab = 'relative flex min-h-16 min-w-11 flex-1 flex-col items-center justify-end gap-1 pb-2 text-[0.75rem] leading-tight font-medium whitespace-nowrap max-[25rem]:flex-auto max-[22rem]:text-[0.6875rem] text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand';

        return <div className="workspace flex min-h-screen flex-col lg:pl-62">
            <Head title={t(title, titleValues)} />
            <Skip />
            <aside className="stays-side fixed inset-y-0 left-0 z-20 hidden w-62 flex-col border-r border-line bg-page lg:flex">
                <Brand href={accountRoutes.home} />
                <nav ref={side} aria-label={t('adminui.navigation')} className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]">
                    {navigation.filter(link => link.label === 'adminui.portal').map(navLink(sideLink))}
                    {sections(sideLink, 'px-3 pb-1 text-[0.8125rem] text-muted')}</nav>
                <div className="space-y-1 border-t border-line p-3"><Help side />
                    <Link href={accountRoutes.home} className={sideLink}><Icon name="store" size={20} />{t('authui.directory')}</Link></div>
            </aside>
            <header className={(bare ? 'max-lg:hidden ' : '') + 'stays-top sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur-xl sm:px-8 lg:min-h-18 print:hidden'}>
                <Who icon="store" name={workspace.name} picture={workspace.picture} />
                <div className="hidden shrink-0 items-center gap-2 lg:flex"><Jump places={navigation.map(link => ({ url: link.url, label: taskLabels[link.label] || link.label, icon: icons[link.label] }))} />{selling && <Link href={selling.url} className={quickSale}><Icon name="sell" size={19} weight={2} />{t(taskLabels['retail.sales'])}</Link>}{language}{calendarChoice}<span aria-hidden="true" className="h-7 w-px bg-line" /></div>
                <div className="flex shrink-0 items-center gap-1">{messages && <Link href={messages.url} data-tour="msg.title" aria-label={t('msg.title')} className={iconClass + ' lg:hidden'}><Icon name="bell" /></Link>}
                    {nameMenu(owner ? () => setTouring(true) : null)}</div>
            </header>
            {touring && <Tour onClose={() => setTouring(false)} />}
            <WaitingSales />
            <PlanEnded />
            {bare ? <main id="main-content" className="min-w-0 pb-(--tabs)">{operationError}{children}</main>
                : <main id="main-content" className={'mx-auto w-full min-w-0 flex-1 px-4 pt-5 pb-12 sm:px-8 lg:pt-9 lg:pb-16 ' + column}>
                    {page.props.reportUrl && <Link href={page.props.reportUrl} className={linkClass + ' mb-1'}><Icon name="back" size={18} />{t('retail.back_report')}</Link>}
                    {heading}{said}{operationError}{owner && path === '/shop' && <TourOffer onStart={() => setTouring(true)} />}{children}
                </main>}
            {path === '/shop' && <AppFooter />}
            <nav aria-label={t('adminui.navigation')} className="stays-tabs fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
                {mobileLabels.map(label => navigation.find(link => link.label === label)).map(link => link.label === 'retail.sales'
                    ? <Link key={link.url} href={link.url} data-tour={link.label} aria-current={isCurrent(link) ? 'page' : undefined} className={tab + ' min-w-14! text-ink!'}><span className="-mb-0.5 grid h-8 w-13 place-items-center rounded-full bg-sun text-ink shadow-sun"><Icon name="sell" size={21} weight={2} /></span>{t(taskLabels[link.label])}</Link>
                    : <Link key={link.url} href={link.url} data-tour={link.label} aria-current={isCurrent(link) ? 'page' : undefined} className={tab}><Icon name={icons[link.label]} size={24} />{t(taskLabels[link.label] || link.label)}</Link>)}
                <button type="button" data-tour="more" aria-haspopup="dialog" aria-controls="portal-drawer" aria-current={secondary.some(isCurrent) ? 'page' : undefined}
                    onClick={() => drawer.current.showModal()} className={tab}><Icon name="menu" size={24} />{t('owner.more')}</button>
            </nav>
            <dialog id="portal-drawer" ref={drawer} aria-label={t('work.menu')} onClick={event => event.target === drawer.current && drawer.current.close()} className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-0">
                <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                    <div className="sticky top-0 z-10 flex items-center justify-between bg-white"><strong className="px-3 text-xl">{t('work.menu')}</strong><button type="button" aria-label={t('catalogui.close')} onClick={() => drawer.current.close()} className={iconClass}><Icon name="close" /></button></div>
                    <nav className="mt-1 mb-4 grid grid-cols-2 gap-2">{groups.flatMap(([, entries]) => entries).map(entry => listed.find(link => link.label === entry)).filter(link => link && !mobileLabels.includes(link.label)).map(navLink(tile))}</nav>{menuEnd}
                    <nav aria-label={t('public.company')} className="mt-2 flex flex-wrap gap-x-6 px-3 text-[0.9375rem] text-muted">
                        <Link href="/about" className="flex min-h-11 items-center gap-2 hover:underline"><Icon name="info" size={18} />{t('buy.about')}</Link>
                        <Link href="/privacy" className="flex min-h-11 items-center gap-2 hover:underline"><Icon name="shield" size={18} />{t('public.privacy_title')}</Link>
                    </nav>
                </div>
            </dialog>
        </div>;
    }
    if (navigation.some(link => link.label === 'adminui.platform') && (path === '/account' || path.startsWith('/platform'))) {
        const places = look => adminPlaces.map(([url, label, icon]) => <Link key={url} href={url} aria-current={path === url || (['/platform/shops', '/platform/requests', '/platform/write'].includes(url) && path.startsWith(url + '/')) ? 'page' : undefined} className={look}><Icon name={icon} size={20} />{t(label)}</Link>);

        return <div className="workspace flex min-h-screen flex-col lg:pl-62">
            <Head title={t(title)} />
            <Skip />
            <aside className="stays-side fixed inset-y-0 left-0 z-20 hidden w-62 flex-col border-r border-line bg-page lg:flex"><Brand href="/" />
                <nav aria-label={t('adminui.navigation')} className="grid gap-0.5 px-3">{places(sideLink)}</nav></aside>
            <header className="stays-top sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur-xl sm:px-8 lg:min-h-18 print:hidden">
                <Link href="/platform" className="flex min-h-11 min-w-0 items-center"><Who icon="shield" name={t('work.platform_role')} /></Link>
                <div className="hidden items-center gap-2 lg:flex"><Jump places={adminPlaces.map(([url, label, icon]) => ({ url, label, icon }))} />{language}{calendarChoice}<span aria-hidden="true" className="h-7 w-px bg-line" />{nameMenu()}</div>
                <MobileMenu><nav aria-label={t('adminui.navigation')} className="mb-4 grid gap-0.5">{places(drawerLink)}</nav>{menuEnd}</MobileMenu>
            </header>
            <main id="main-content" className={'mx-auto w-full min-w-0 flex-1 px-4 pt-5 pb-12 sm:px-8 lg:pt-9 lg:pb-16 ' + column}>{heading}{said}{operationError}{children}</main>
            <AppFooter />
        </div>;
    }

    // The account of someone who works in a shop: no menu of its own, so a way back to the shop.
    if (account && path === '/account') {
        return <div className="account-shell flex min-h-screen flex-col">
            <Head title={t(title, titleValues)} />
            <header className="sticky top-0 z-20 border-b border-line bg-white/92 backdrop-blur-md"><div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-8 lg:min-h-16">
                <Link href="/shop" className="flex min-h-11 items-center gap-2.5 font-bold"><Mark size={30} />{BRAND}</Link>
                <div className="hidden items-center gap-2 lg:flex">{language}{calendarChoice}{nameMenu()}</div>
                <MobileMenu>{menuEnd}</MobileMenu>
            </div></header>
            <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-5 pb-12 sm:px-8 lg:pt-9">{heading}{said}{operationError}{children}</main>
            <AppFooter />
        </div>;
    }

    // Signing in, a new password, a first visit: the form on one side and, where there is room, one deep surface on the other.
    return <div className="account-shell min-h-screen bg-white lg:grid lg:grid-cols-[minmax(26rem,5fr)_6fr]">
        <Head title={t(title, titleValues)} />
        <div className="flex min-h-screen flex-col">
            <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-10">
                <Link href={accountRoutes.home} className="flex min-h-11 items-center gap-2.5 text-lg font-bold"><Mark />{BRAND}</Link>
                {account ? <div className="flex items-center gap-2">{language}{calendarChoice}</div>
                    : <><div className="hidden lg:block">{language}</div><PublicMenu /></>}
            </header>
            {account && <div className="flex flex-wrap items-center gap-x-2 px-3 sm:px-8">
                {navigation.filter(link => link.label === 'adminui.platform').map(link => <Link key={link.url} href={link.url} className={linkClass + ' px-2'}>{t(link.label)}</Link>)}{accountLinks}</div>}
            <main className={'mx-auto w-full flex-1 px-5 pt-8 pb-12 sm:px-10 lg:flex lg:flex-col lg:justify-center lg:pt-4 ' + (wide ? 'max-w-3xl' : 'max-w-lg')}>
                <h1 className="mb-7 text-3xl leading-tight font-bold wrap-anywhere lg:text-4xl">{t(title, titleValues)}</h1>{said}{operationError}{children}
            </main>
            <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line px-5 py-3 text-[0.9375rem] text-muted sm:px-10">
                <span>© {BRAND}</span>
                <span className="flex gap-x-5">{[['/about', 'buy.about'], ['/privacy', 'public.privacy_title']].map(([href, label]) => <Link key={href} href={href} className="flex min-h-11 items-center hover:text-ink hover:underline">{t(label)}</Link>)}</span>
            </footer>
        </div>
        <aside className="deep on-dark hidden flex-col justify-end lg:flex">
            <div className="p-12 xl:p-16"><p className="max-w-md text-5xl leading-[1.05] font-bold tracking-tight text-balance">{t('public.slogan')}</p>
                <p className="mt-5 max-w-md text-lg text-white/75">{t('public.about_intro')}</p>
                <Link href={accountRoutes.home} className="mt-7 inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white"><Icon name="store" size={20} />{t('authui.directory')}</Link></div>
        </aside>
    </div>;
}

function Skip() {
    const { t } = useTranslation();

    return <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-white focus:p-4 focus:font-semibold">{t('catalogui.skip')}</a>;
}

function Brand({ href }) {
    return <Link href={href} className="mb-3 flex min-h-16 items-center gap-2.5 px-5 text-lg font-bold"><Mark size={30} />{BRAND}</Link>;
}

/** Whose pages these are, and today's date in the calendar chosen on this phone. */
function Who({ icon, name, picture }) {
    const { t } = useTranslation();
    const now = new Date().toISOString();

    return <span className="flex min-w-0 items-center gap-2.5">{picture ? <img src={picture} alt="" className="size-10 shrink-0 rounded-[0.7rem] bg-white object-cover ring-1 ring-line" />
        : <span className="grid size-10 shrink-0 place-items-center rounded-[0.7rem] bg-forest text-sun"><Icon name={icon} size={21} /></span>}
        <span className="min-w-0 leading-tight"><span className="block truncate font-bold">{name}</span><span className="block truncate text-sm text-muted">{t('adminui.' + weekday(now))}, {day(now)}</span></span></span>;
}

/** The foot of a signed-in page: where else to go, and how to reach Sukachin. */
function AppFooter() {
    const { t } = useTranslation();
    const { accountRoutes, help } = usePage().props;
    const look = 'flex min-h-11 items-center gap-2 hover:text-ink hover:underline';

    return <footer className="border-t border-line bg-white px-4 pt-6 pb-[calc(var(--tabs)+1.5rem)] sm:px-8 print:hidden">
        <div className="mx-auto flex max-w-7xl flex-col gap-x-10 gap-y-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3"><Mark size={36} /><p className="leading-tight"><span className="block font-bold">{BRAND}</span><span className="block text-sm text-muted">{t('public.slogan')}</span></p></div>
            <nav aria-label={t('public.company')} className="flex flex-wrap gap-x-6 text-[0.9375rem] font-medium text-muted">
                <Link href={accountRoutes.home} className={look}><Icon name="store" size={18} />{t('authui.directory')}</Link>
                <Link href="/about" className={look}><Icon name="info" size={18} />{t('buy.about')}</Link>
                <Link href="/privacy" className={look}><Icon name="shield" size={18} />{t('public.privacy_title')}</Link>
                {help && <><a href={'tel:' + help} className={look}><Icon name="phone" size={18} />{t('msg.call_us')}: {help}</a><a href={'sms:' + help} className={look}><Icon name="message" size={18} />{t('msg.text_us')}</a></>}
            </nav>
        </div>
    </footer>;
}

/** "Need help?": a call or a text message to Sukachin. */
function Help({ side = false }) {
    const { t } = useTranslation();
    const { help } = usePage().props;
    if (!help) return null;
    const look = 'flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-control px-2 text-center text-sm leading-tight font-semibold ' + 'bg-white shadow-card hover:bg-soft';

    return <section data-help className={side ? 'px-1 pb-2' : 'rounded-panel bg-soft p-3'}><p className={'px-2 pb-2 text-[0.9375rem] ' + (side ? 'text-muted' : 'font-semibold')}>{t('msg.need_help')}</p>
        <p className="flex gap-2"><a className={look} href={'tel:' + help}>{!side && <Icon name="phone" size={17} />}{t('msg.call_us')}</a>
            <a className={look} href={'sms:' + help}>{!side && <Icon name="message" size={17} />}{t('msg.text_us')}</a></p>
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
        {planEnded.help && <a className="inline-flex min-h-11 items-center font-bold underline underline-offset-4" href={'tel:' + planEnded.help}>{t('buy.call_us', { phone: planEnded.help })}</a>}
    </> : <p>{t('buy.plan_ended_staff')}</p>;
}

function PlanEnded() {
    const { t } = useTranslation();
    const page = usePage();
    // The "plan ended" screen says this itself, so the strip would repeat it.
    if (!page.props.planEnded || page.component === 'Shop/PlanEnded') return null;

    return <section role="alert" data-plan-ended className="border-b border-sun-dark bg-sun-soft"><div className="mx-auto max-w-7xl space-y-1 px-4 py-3 sm:px-8">
        <p className="text-lg font-bold">{t('buy.plan_ended')}</p>
        <PlanEndedSteps />
    </div></section>;
}

/** A labelled box with the server's complaint under it. */
export function Field({ name, label, error, hint, type = 'text', ...props }) {
    const { t } = useTranslation();

    return <div className="min-w-0"><label htmlFor={name} className="mb-1.5 block text-[0.9375rem] font-semibold">{t(label)}</label>
        <input id={name} name={name} type={type} aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} className={inputClass} {...props} />
        {hint && <p className="mt-1.5 text-sm text-muted">{t(hint)}</p>}
        {error && <p id={`${name}-error`} role="alert" className="mt-1.5 text-sm font-medium text-berbere">{t(/^(authui|catalogui|adminui|apply|keep)\./.test(error) ? error : 'authui.invalid_input')}</p>}</div>;
}

export function Submit({ processing, label }) {
    const { t } = useTranslation();

    return <button type="submit" disabled={processing} className={buttonClass + bigClass}>{t(processing ? 'authui.working' : label)}</button>;
}
