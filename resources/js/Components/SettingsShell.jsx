import { Link, usePage } from '@inertiajs/react';
import AccountLayout from './AccountLayout';
import { Icon } from './ui';
import { useTranslation } from '../hooks/useTranslation';

const places = [['/shop/settings', 'settings', 'adminui.settings_about'], ['/shop/page', 'store', 'buy.shop_page'], ['/shop/staff', 'people', 'adminui.staff'], ['/shop/settings/returns', 'undo', 'adminui.settings_refunds'], ['/shop/settings/tools', 'plus', 'tools.title']];

/**
 * The frame of "Shop settings": one title and one menu that stay put, so that choosing a place only changes
 * what is beside (on a phone, under) the menu. No page animation, which would look like leaving.
 */
export default function SettingsShell({ title, actions, children }) {
    const { t } = useTranslation();
    const page = usePage();
    const path = page.url.split('?')[0];
    // Someone who may see a screen here but may not change the shop gets the screen without the menu.
    if (!page.props.navigation?.some(link => link.label === 'adminui.settings')) return <AccountLayout title={title} actions={actions}>{children}</AccountLayout>;

    return <AccountLayout title="adminui.settings" wide>
        <div className="relative grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
            <nav aria-label={t('adminui.settings')} data-settings className="flex flex-wrap gap-1 rounded-panel bg-white p-1.5 shadow-card lg:sticky lg:top-24 lg:grid lg:grid-cols-1">
                {places.filter(([href]) => href !== '/shop/settings/returns' || page.props.tools?.returns !== false).map(([href, icon, label]) => <Link key={href} href={href} viewTransition={false} aria-current={path === href ? 'page' : undefined}
                    className="flex min-h-12 grow basis-[30%] flex-col sm:basis-0 items-center justify-center gap-1 rounded-control px-1.5 py-2 text-center text-[0.8125rem] leading-tight font-medium text-muted hover:bg-page aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-base">
                    <Icon name={icon} size={20} /><span className="min-w-0 wrap-anywhere">{t(label)}</span></Link>)}
            </nav>
            <div className="min-w-0">
                {/* On a computer the button sits on the title's line. On a phone it comes under the menu, so the menu never moves. */}
                {actions && <div className="mb-4 flex flex-col sm:flex-row sm:justify-end lg:absolute lg:-top-17 lg:right-0 lg:mb-0">{actions}</div>}
                {children}
            </div>
        </div>
    </AccountLayout>;
}
