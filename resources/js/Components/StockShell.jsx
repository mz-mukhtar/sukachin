import AccountLayout from './AccountLayout';
import { InventoryLinks } from './Inventory';

/**
 * The frame of "Stock": one title and one row of tabs that stay put, so that choosing a tab only changes what
 * is under them. No page animation, which would look like leaving.
 */
export default function StockShell({ links, actions, children }) {
    return <AccountLayout title="inventory.title" wide>
        <div className="relative">
            <InventoryLinks links={links} />
            {/* On a computer the button sits on the title's line. On a phone it comes under the tabs, so the tabs never move. */}
            {actions && <div className="mb-4 flex flex-col sm:flex-row sm:justify-end lg:absolute lg:-top-19 lg:right-0 lg:mb-0">{actions}</div>}
            {children}
        </div>
    </AccountLayout>;
}
