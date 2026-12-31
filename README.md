# EthioNext Shop

> **The name may change.** The product may be renamed to **Sukachin** (not final). The source code still says "EthioNext Shop"; do not change it yet. See [the planned rename](docs/ROADMAP.md#planned-change-the-name-sukachin).

A web app for small shops in Ethiopia, made for phones. A shop records what it sells, what it has in stock and where its money is. People can look up what nearby shops have and ask a shop to hold an item. Buying happens at the shop: there is no online payment and no delivery. In English, Amharic and Afaan Oromo, with the Ethiopian calendar.

**Where it stands:** built and tested on a developer machine, not yet deployed or tried by real shops. See [docs/STATUS.md](docs/STATUS.md).

## Who uses it

- **Shop owners** run the shop: products, stock, money, staff, reports.
- **Staff** (manager, seller, storekeeper, accountant) do what their job and the owner allow.
- **Buyers** browse without an account.
- **The site admin** opens shops, records their payments and writes to owners.

## What it does

- Sell with photo tiles or QR scan; take cash, telebirr or bank; share or print a receipt; give money back.
- Open and close a cash box; record expenses and money the owner takes; check telebirr and bank payments.
- Add products with a photo; receive, correct and count stock; print QR stickers; share a product.
- Invite staff, set what each may do, and see who did what.
- Buyer pages, "keep it for me" for two hours, and a form to ask for a shop.
- Phone messages, an evening summary, and reports by day, week and month; quarter and year reports with Premium.
- Saving sales without internet (built, switched off by default).
- Two plans, Basic and Premium, with a free first month.

## Run it on your computer

You need PHP 8.4.1 or later with SQLite, Composer 2, Node 24 and ImageMagick.

```bash
composer install
npm ci
cp .env.example .env
php artisan key:generate
touch database/database.sqlite
php artisan migrate
php artisan db:seed                              # the price plans
php artisan db:seed --class=DemoShopSeeder       # optional: two demo shops, on an empty database only
composer run dev
```

Open <http://localhost:8000>. The demo owners are `owner@abdi-pumps.local` and `owner@selam-shop.local`; their password is the one written in `database/seeders/DemoShopSeeder.php`.

- With ImageMagick 6 (only `convert`), set `CATALOG_IMAGE_BINARY=/usr/bin/convert` in `.env`.
- Invitations, codes and password links are not sent to the log. Run a local mail catcher such as Mailpit and set `MAIL_MAILER=smtp`, `MAIL_HOST=127.0.0.1`, `MAIL_PORT=1025`.
- To make a site admin: `php artisan platform:bootstrap-admin you@example.test "Your Name" --confirm-new-platform`.

**Or with Docker** (MariaDB and a mail catcher included): `bash deploy/docker/up.sh`, then <http://127.0.0.1:18094>. See [deploy/docker/README.md](deploy/docker/README.md).

## Test it

| Command | What it does | Needs |
| --- | --- | --- |
| `composer test` | PHPUnit on in-memory SQLite | nothing more |
| `python3 tests/run-mariadb.py` | The same tests, and the concurrency tests, on a throwaway MariaDB | Docker, after `docker pull mariadb:11.4`. Add `--mariadb 10.11.19` for the other version |
| `npm run build && python3 tests/run-browser.py` | Eight suites in Chromium with their own data | Chromium. Stop `composer run dev` first |
| `python3 tests/run-installer.py PACKAGE.zip` | The web installer (not in the GitHub workflow) | Docker, ChromeDriver, OpenSSL, a [built package](docs/DEPLOY.md#3-build-the-package) |
| `vendor/bin/pint` | Formats PHP | nothing more |

On ImageMagick 6, run the tests with `CATALOG_IMAGE_BINARY=/usr/bin/convert`.

## Read next

- [docs/STATUS.md](docs/STATUS.md): what is built, tested, not tested and broken
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it works and the rules it keeps
- [docs/DEPLOY.md](docs/DEPLOY.md): putting it on cPanel, upgrading and rolling back
- [docs/ROADMAP.md](docs/ROADMAP.md): what comes next
- [AGENTS.md](AGENTS.md): for AI agents and new developers
