import { BRAND } from '../brand';
import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { birr } from '../format';
import MobileMenu from './MobileMenu';
import { Icon, iconClass, inputClass, Mark, quietClass, sellClass } from './ui';

export const wrap = 'mx-auto w-full max-w-7xl px-4 sm:px-8';

/** The three languages, each in its own letters. `full` writes their names out, for the menu. */
export function Language({ full = false }) {
    const { t, locale, changeLocale } = useTranslation();

    return <div role="group" aria-label={t('home.language')} className={'flex shrink-0 rounded-control bg-soft p-0.5 ' + (full ? 'w-full' : '')}>
        {(full ? [['en', 'English'], ['am', 'አማርኛ'], ['om', 'Afaan Oromo']] : [['en', 'EN'], ['am', 'አማ'], ['om', 'OM']]).map(([code, label]) => <button key={code} type="button" aria-pressed={locale === code} onClick={() => changeLocale(code)}
            className={'rounded-[0.5rem] px-2 text-[0.9375rem] font-semibold ' + (full ? 'h-12 flex-auto ' : 'h-10 min-w-10 ') + (locale === code ? 'bg-white text-ink shadow-card' : 'text-muted hover:text-ink')}>{label}</button>)}
    </div>;
}

const places = [['/', 'public.find', 'search'], ['/about', 'buy.about', 'info'], ['/contact', 'buy.contact', 'phone']];
const menuLink = 'flex min-h-13 items-center gap-3 rounded-control px-3 text-lg font-medium hover:bg-soft aria-[current=page]:bg-tint aria-[current=page]:font-semibold';

/**
 * The top of every page buyers see: a bar that stays in reach, then whatever the page puts under it.
 * `list` shows the languages as a list, where a page is about something else.
 */
export function SiteHeader({ list = false, children, skip = '#main' }) {
    const { t, locale, changeLocale } = useTranslation();
    const page = usePage();
    const { account, accountRoutes } = page.props;
    const path = page.url.split('?')[0];
    useEffect(() => { document.documentElement.lang = locale; }, [locale]);
    const mine = account && accountRoutes ? (account.verified === false ? accountRoutes.verification : accountRoutes.account) : accountRoutes?.login ?? '/login';
    const current = href => (path === href ? 'page' : undefined);
    const you = t(account ? 'authui.account' : 'authui.login');

    return <>
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-md print:hidden">
            <a href={skip} className="sr-only focus:not-sr-only">{t('catalogui.skip')}</a>
            <div className={wrap + ' flex min-h-16 items-center gap-2 lg:min-h-19 lg:gap-6'}>
                <Link href="/" className="mr-auto flex min-h-11 min-w-0 items-center gap-2 text-base leading-tight font-bold sm:gap-2.5 sm:text-lg lg:mr-4"><Mark size={32} /><span>{BRAND}</span></Link>
                <nav aria-label={t('adminui.navigation')} className="mr-auto hidden items-stretch gap-1 lg:flex">
                    {places.map(([href, label]) => <Link key={href} href={href} aria-current={current(href)} className="flex min-h-19 items-center whitespace-nowrap border-b-2 border-transparent px-3 font-medium text-muted hover:text-ink aria-[current=page]:border-forest aria-[current=page]:font-semibold aria-[current=page]:text-ink">{t(label)}</Link>)}
                </nav>
                <div className="hidden lg:block">{list ? <select aria-label={t('home.language')} value={locale} onChange={event => changeLocale(event.target.value)} className="min-h-10 max-w-32 rounded-control bg-white px-2 text-[0.9375rem] font-medium text-ink shadow-card">
                    <option value="en">English</option><option value="am">አማርኛ</option><option value="om">Afaan Oromo</option></select> : <Language />}</div>
                <Link href={mine} className="hidden min-h-11 items-center gap-2 rounded-control px-3 font-semibold whitespace-nowrap hover:bg-soft lg:flex"><Icon name="person" />{you}</Link>
                <span className="hidden shrink-0 whitespace-nowrap xl:block"><Link href="/apply" className={quietClass}><Icon name="store" size={19} />{t('public.open_shop')}</Link></span>
                <PublicMenu />
            </div>
        </header>
        {children && <div className="border-b border-line bg-white">{children}</div>}
    </>;
}

/** On a phone everything that is not the name of the site is in here. */
export function PublicMenu() {
    const { t } = useTranslation();
    const page = usePage();
    const { account, accountRoutes } = page.props;
    const path = page.url.split('?')[0];
    const mine = account && accountRoutes ? (account.verified === false ? accountRoutes.verification : accountRoutes.account) : accountRoutes?.login ?? '/login';
    const current = href => (path === href ? 'page' : undefined);

    return <MobileMenu id="site-menu">
        <nav aria-label={t('adminui.navigation')} className="grid gap-0.5">
            {places.map(([href, label, icon]) => <Link key={href} href={href} aria-current={current(href)} className={menuLink}><Icon name={icon} />{t(label)}</Link>)}
            <Link href="/privacy" aria-current={current('/privacy')} className={menuLink}><Icon name="shield" />{t('public.privacy_title')}</Link>
            <Link href={mine} aria-current={current(mine)} className={menuLink}><Icon name="person" />{t(account ? 'authui.account' : 'authui.login')}</Link>
        </nav>
        <div className="mt-3 border-t border-line pt-3"><p className="mb-2 px-3 text-sm font-semibold text-muted">{t('home.language')}</p><Language full /></div>
        <Link href="/contact" className={sellClass + ' mt-3 w-full'}>{t('public.try_free')}</Link>
    </MobileMenu>;
}

/** The foot of every public page. `sell` puts the word to shop owners on top of it. */
export function SiteFooter({ sell = false }) {
    const { t } = useTranslation();
    const columns = [
        ['public.for_buyers', [['/', 'public.find'], ['/#how', 'buy.how']]],
        ['public.for_shops', [['/contact', 'buy.contact'], ['/apply', 'public.open_shop'], ['/login', 'authui.login']]],
        ['public.company', [['/about', 'buy.about'], ['/privacy', 'public.privacy_title']]],
    ];

    return <footer className="on-dark mt-auto deep print:hidden"><div className={wrap + ' pt-10 pb-6 lg:pt-14'}>
        {sell && <section className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-white/15 pb-10">
            <div className="max-w-xl"><h2 className="text-3xl leading-tight font-bold sm:text-4xl">{t('buy.have_shop')}</h2><p className="mt-2 text-lg text-white/80">{t('buy.shop_reasons')}</p></div>
            <Link href="/contact" className={sellClass + ' w-full px-7 sm:w-auto'}>{t('public.try_free')}</Link>
        </section>}
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
            <div className="col-span-2 lg:col-span-1">
                <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 text-xl font-bold"><span className="rounded-[0.6rem] ring-1 ring-white/25"><Mark size={34} /></span>{BRAND}</Link>
                <p className="mt-2 text-2xl leading-snug font-semibold text-balance">{t('public.slogan')}</p>
                <p className="mt-1 text-white/70">{t('home.eyebrow')}</p>
            </div>
            {columns.map(([title, links]) => <nav key={title} aria-label={t(title)}>
                <h2 className="text-base font-bold text-sun">{t(title)}</h2>
                <ul className="mt-1">{links.map(([href, label]) => <li key={href}><Link className="flex min-h-11 items-center text-white/85 hover:text-white hover:underline" href={href}>{t(label)}</Link></li>)}</ul>
            </nav>)}
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
            <span className="text-[0.9375rem] text-white/70">© {BRAND}</span>
            <div className="text-ink"><Language /></div>
        </div>
    </div></footer>;
}

const widths = { narrow: 'max-w-xl', middle: 'max-w-5xl', wide: 'max-w-7xl' };
/** A public page with a way back, a title, and its words. `width` says how much room it takes on a computer. */
export default function PublicPage({ title, back = '/', width = 'narrow', children }) {
    const { t } = useTranslation();

    return <div className="flex min-h-screen flex-col">
        <Head title={t(title)} />
        <SiteHeader />
        <main id="main" className={'mx-auto w-full px-4 pt-5 pb-14 sm:px-8 lg:pt-10 ' + widths[width]}>
            <div className="mb-5 flex items-center gap-1 lg:mb-8"><Link href={back} aria-label={t('buy.back')} className={iconClass + ' -ml-2.5'}><Icon name="back" size={26} /></Link>
                <h1 className="min-w-0 text-[1.75rem] leading-tight font-bold wrap-anywhere lg:text-4xl">{t(title)}</h1></div>
            {children}
        </main>
        <SiteFooter />
    </div>;
}

/** A large labelled box for the public forms, with the server's complaint under it. */
export function Box({ label, help, name, form, ...props }) {
    const { t } = useTranslation();
    const error = form.errors[name];

    return <label className="block text-[0.9375rem] font-semibold">{t(label)}
        <input name={name} value={form.data[name]} onChange={event => form.setData(name, event.target.value)} aria-invalid={!!error} className={inputClass + ' mt-1.5 min-h-14 text-lg font-normal'} {...props} />
        {help && <span className="mt-1.5 block text-sm font-normal text-muted">{t(help)}</span>}
        {error && <span role="alert" className="mt-1.5 block text-sm font-medium text-berbere">{t(error)}</span>}
    </label>;
}

export const amount = value => birr(value) + ' ETB';
