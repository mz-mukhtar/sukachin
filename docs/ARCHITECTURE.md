# Architecture

One Laravel 13 application with React 19 pages served through Inertia 3, styled with Tailwind 4 and built with Vite. PHP 8.4.1 or later (64-bit). SQLite for local work and tests, MariaDB 10.11 or 11.4 for real shops. There is no queue worker and no Redis. One cron line runs the timed job.

## Folder map

| Folder or file | What is in it |
| --- | --- |
| `app/Http/Controllers` | `Auth/` sign-in, invitations, password recovery. `Platform/` the site admin's pages. `Shop/` everything a shop's staff use. The rest serve buyers |
| `app/Http/Middleware` | Shop selection (`ResolveTenantContext`), account session checks, shared page data |
| `app/Http/Requests` | Validation rules |
| `app/Services` | The business rules. Change behaviour here, not in controllers |
| `app/Support` | Rights (`Capabilities`, `AccessSwitches`), shop context, exact numbers (`Exact`), FIFO, plans, Ethiopian calendar, phone numbers |
| `app/Models` | Eloquent models. `Concerns/BelongsToTenant` separates shop data |
| `app/Console/Commands` | `shop:tasks`, `messages:keys`, `platform:bootstrap-admin`, `accounts:check-phones`, `shop:init-local` |
| `resources/js/Pages` | One React file per screen |
| `resources/js/Components`, `hooks`, `*.js` | Shared parts, translation, dates, offline selling |
| `resources/js/lang` | `en.json`, `am.json`, `om.json` |
| `resources/views` | The page shell, email templates, the web installer's page |
| `routes/web.php`, `routes/console.php` | All addresses, and the timed job |
| `database/migrations`, `seeders`, `factories` | Schema, price plans, demo shops |
| `bootstrap/install.php` | The browser installer for a new, empty cPanel site |
| `public/` | Web root: `index.php`, service workers (`sw.js`, `messages-sw.js`), app manifest, icons |
| `tests/` | PHPUnit (`Feature`, `Unit`), browser suites (`browser/`), runners (`run-*.py`) |
| `deploy/docker/` | Local Docker setup |
| `docs/operations/build-cpanel-release.py` | Builds the upload package. The GitHub workflow runs it |

## Roles and rights

**Site admin** (`super_admin` with `is_platform_admin`, no shop): opens shops, assigns plans, records payments, writes to owners. The pages are under `/platform`. A site admin has no ordinary access inside a shop.

**Shop accounts** belong to one shop: `owner`, `manager`, `cashier`, `storekeeper`, `accountant`.

A right is checked in `app/Support/Capabilities.php`, in this order:

1. The account is switched on and its email is confirmed.
2. The job gives the right (`Capabilities::ROLES`), plus or minus what the owner switched for that person (`AccessSwitches`, stored in `users.permissions_json`). Stored data that cannot be read gives no rights.
3. The person's own shop is selected, and that shop is `active` with a valid plan.
4. Cashiers see only their own sales and cash box.
5. An expired plan leaves the owner and accountant read access, and allows refunds and cash counting for sales already made. Selling and receiving stop.
6. The plan includes the feature.

Selling below cost, managing staff, shop settings, the activity record and taking money out for themselves stay with the owner. The owner can switch other things on for one person, including stock correction, refunds, checking money and reports. The default rights per job are listed in [ROLE_PERMISSION_MATRIX.md](architecture/ROLE_PERMISSION_MATRIX.md). A test reads that file, so change it together with `Capabilities::ROLES`.

## Money and stock rules

Do not use floating point for money or stock. `app/Support/Exact.php` holds the arithmetic.

| Value | Stored as | Column suffix |
| --- | --- | --- |
| Price, payment, total | Whole cents (1 ETB = 100) | `_minor` |
| What the shop paid, and its parts | Four decimals as a whole number (1 ETB = 10000) | `_cost4` |
| Quantity | Thousandths of a piece or kilogram | `_milli` |
| Tax rate | Percent × 10000 | `_percent4` |

- Rounding is half up. Each sale line is rounded, then the lines are added.
- Pieces are whole numbers. Kilograms take up to three decimals.
- Stock lives in batches. A sale takes the oldest batch first (`FifoAllocation`). Every change writes a row in `stock_movements`, and a sale refuses to post if a batch no longer matches its movements.
- Posted receipts and sales are not edited. Corrections and returns are new records.
- The owner can put a posted delivery right. While nothing of it has gone, the wrong one is taken out by movements and the right one posted in its place, keeping its date in the selling order; or it is only taken out. Once some has gone, only the price changes: what is left moves to a new batch at the right price, and the difference for what has gone is written in `delivery_fixes` and counts in reports on that day.
- Money and stock actions lock the shop row, and carry a one-time `operation_key` so a repeated tap or a retry is recorded once.
- A price other than the product's price needs the right to override and a written reason. Selling below cost is the owner's decision, with a confirmation.
- The owner, or a person the owner allows, corrects stock to a counted number. Lost stock is valued at what the shop paid, oldest first. Found stock and first stock are also valued at cost.
- A return uses the original sale's batches. "One person" is the default; a shop can require two.
- telebirr and bank payments are not checked with any bank. A person looks at their own account and marks "arrived" or "problem". Staff never check their own sale. Payment photos are private and are never deleted.
- A kept item is held for two hours and is not sold to anyone else meanwhile. Whether it ran out is worked out from the time, so it needs no timed job.
- A sale saved without internet (`OFFLINE_SELLING`, off by default) is recorded as it happened. Stock it could not cover is shown to the owner as a shortage.
- The owner switches cash box counting, stock counts, stock history, customers, suppliers and returns on or off (`app/Support/OptionalTools.php`, column `tools_off`). Every shop starts with all off and nothing is deleted by switching. With returns off, only the owner can use the return screen, to undo a wrong sale, and the two-person rule does not apply; a payment that never arrived can still be undone. Without counting, cash is still written to a box that is never opened or counted by hand and may go below zero.
- Stock brought over from the first version has status `legacy`. It cannot be sold, counted or added to, and there is no tool to convert it.

Codes such as P-04, Q-01, M-01 and S-01 in code comments refer to [the archived domain contracts](archive/architecture/DOMAIN_CONTRACTS.md) and the [decision register](architecture/ARCHITECTURE_DECISIONS.md).

## How shop data is separated

All shops share one database. Every shop-owned row has a `tenant_id`.

- Shop routes run through `ResolveTenantContext`, which takes the shop from the signed-in account, never from the request.
- Models using `BelongsToTenant` add `tenant_id` to every query, refuse to run without a selected shop, and refuse to save a row of another shop.
- **Queries written with `DB::table(...)` get none of that.** They must filter by `tenant_id` themselves.
- Product photos and payment photos are stored under `storage/app/private/tenants/{id}/` and served only through routes that check access. Buyers get photos of published products only.
- A shop's logo or picture (`tenants.logo`) is kept the same way, and buyers get it only while the shop is shown to them. Its place on the map (`tenants.map_location`) is two numbers or a Google Maps link; the server never fetches the link.
- Buyer pages read several shops through `PublicDirectoryQuery`. Only active shops with a valid plan that switched their page on appear, and only their published products. Exact stock numbers and costs are never sent to buyers.

## Languages

English, Amharic and Afaan Oromo. Screen words are in `resources/js/lang/*.json`, read with `useTranslation()`; add every new key to all three files. The server sends translation keys, not sentences. Text written on the server lives in `app/Support/MessageWords.php` (phone messages) and `resources/views/mail` (email). The choice is kept on the phone and copied into the `language` cookie. Some email subjects are in English only.

## Ethiopian calendar

Dates are stored as ordinary (Gregorian) UTC values. Only what is written on the screen changes, in Addis Ababa time. The calendar is Ethiopian unless the person switches it. There are two converters that must agree: `app/Support/EthiopianCalendar.php` for the server and `resources/js/dates.js` for the screen. Reports start the week on Monday and the year on 1 Meskerem.

## Messages

- **Email:** invitations, verification codes, password recovery, plan ending, a changed sign-in email, a new shop request, and the admin's own messages. Account email refuses the `log` mailer, so it needs real SMTP or a local mail catcher.
- **Phone messages (web push):** running low, a new kept item, a payment problem, plan ending, the evening summary and admin messages. They need HTTPS, the two keys from `php artisan messages:keys`, and each person switching them on. News is written to `phone_messages` first and sent after the response or by the timed job, so a failure never stops a sale.

## Timed job

`routes/console.php` runs `shop:tasks` every minute. The host needs one cron line for `php artisan schedule:run`. `app/Services/ShopTasks.php` then:

- queues running-low messages,
- sends evening summaries,
- warns owners seven days before a plan or free month ends (between 08:00 and 20:00),
- moves payment photos older than a year to the archive folder,
- removes buyers' names and phone numbers 90 days after their keep ended,
- sends the admin's waiting messages (`MAIL_PER_MINUTE`, default 20) and waiting phone messages.

Selling, keeping an item and signing in work without it.

## Sign-in and accounts

People sign in with an email or a phone number and a password. A phone number belongs to one account. "My own phone" keeps them signed in for 30 days. No text messages are sent. Accounts are created by invitation: an owner's link lasts 7 days, a staff member's 1 hour. Accepting it also confirms the email. There is no self-registration; a shop asks at `/apply` and the site admin opens it.

## Decisions that still apply

Recorded in the [decision register](architecture/ARCHITECTURE_DECISIONS.md) and, for late December 2026, in the [archived review](archive/redesign/REVIEW_AND_DECISIONS.md):

- There is one system. No price is written on the site: an owner contacts us, and the site admin records what was paid. The first month is free.
- Lost stock is valued at what the shop paid.
- Receipts say "This is not a tax receipt".
- Payment photos are archived after a year and not deleted until an accountant says it is allowed.
- No Telegram bot. Sharing uses the phone's own share menu.
