# Status

As of 31 December 2026, on `main`.

**In one line:** the planned features are built and pass the automated tests on a developer machine. They have not been tried on a real host, on real phones or by real shop users.

## Where the live site stands

The last build reported as working on the host is commit `d394e58` (29 November 2026). Everything from the redesign, phases 2 to 9, is newer and has not been deployed. That report is from the person running the host; no host test record is in the repository.

## Built

- **Selling:** photo tiles, QR scan, cash, telebirr and bank, receipts that can be shared or printed, past sales, giving money back.
- **Money:** cash box open and close, money in and out, owner withdrawals, expenses, checking telebirr and bank payments with photos.
- **Products and stock:** add a product with a photo, receive stock, correct stock, stock counts, supplier receipts, CSV import, QR stickers, sharing pictures and link previews.
- **People:** invitations, sign in with email or phone, per-person rights, record of who did what.
- **Buyers:** shop and product pages, a shop picture and "Show the way" to the shop, "keep it for me" for two hours, contact and about pages.
- **Site admin:** shop requests, opening a shop with a free month, payments, messages to owners.
- **Messages and reports:** phone messages, evening summary, reports by day to year in the Ethiopian calendar, archive of old payment photos.
- **Without internet:** saving a sale on the phone and sending it later. Built, but switched off (`OFFLINE_SELLING=false`).

## Tested

All run on 31 December 2026 on one Linux machine.

| What | Result |
| --- | --- |
| PHPUnit on SQLite, PHP 8.4 and 8.5 | 563 tests: 525 passed, 38 skipped (they need MariaDB) |
| PHPUnit on MariaDB 11.4 (PHP 8.4 and 8.5) and 10.11 (PHP 8.5) | 563 of 563 passed |
| Eight browser suites in Chromium, PHP 8.5 | All passed, from the source and from the built package with a separate public folder |
| Web installer, three layouts, MariaDB 11.4, PHP 8.5 | All passed |
| New install: migrate, seed, demo shops (SQLite, MariaDB 11.4) | Worked |
| Upgrade from the version now on GitHub (before this handover), with sample data | Accounts, admin rights, shops, stock and sales unchanged. Price plans changed, see [DEPLOY.md](DEPLOY.md) |
| Upgrade from the first version, then the recovery steps, then restoring the backup | Worked as described in [DEPLOY.md](DEPLOY.md) |
| `composer audit`, `npm audit` | No advisories |

## Not tested

- The GitHub workflow has not run on this code. The same commands passed locally.
- The current code on a real cPanel host: PHP settings, ImageMagick, cron, HTTPS, real email delivery.
- Real Android and iPhone, slow mobile data, camera scanning on a cheap phone.
- Phone messages arriving on a real phone.
- Stickers printed on paper and scanned.
- Link previews on Telegram and Facebook.
- Amharic and Afaan Oromo read by a native speaker.
- Real shop owners or sellers using it.
- Restoring a backup on the host, including photos.

## Before opening to shops

Tick each on the live site with a test shop.

- [ ] Ask for a shop, open it with a free month, sign in. Let the month end, then save a payment.
- [ ] Sell with cash, telebirr and bank, and see all three in the report.
- [ ] Mark one payment arrived and one as a problem.
- [ ] Start and close a day with a refund and an expense in it.
- [ ] Check that the evening summary matches the report.
- [ ] Print QR stickers and scan them with a cheap phone.
- [ ] Share a product from a staff phone and a signed-out phone; check the preview on Telegram and Facebook.
- [ ] Sign in as a seller and check that hidden pages stay hidden.
- [ ] Keep an item, let two hours pass, and see the stock return.
- [ ] Receive a running-low message on Android and on iPhone.
- [ ] Reset a password with a real email.
- [ ] Turn the internet off during a sale.
- [ ] Check that the timed job runs.
- [ ] Back up, then restore data and photos somewhere else.
- [ ] Let one plan end and see what the owner and buyers see.
- [ ] Watch two or three real shop owners use it without help.

## Known problems

1. **Upgrading a database from the first version switches every account off** and removes admin rights. The app has no screen to switch them back on. See [DEPLOY.md](DEPLOY.md).
2. **Stock from the first version cannot be sold** or added to. Each item has to be added again and counted. Sales and expenses recorded by that version stay in the database but do not appear in Past sales or Reports.
3. Two account passwords were once shared in chat. Change them, and any real password that was in a settings file sent along with the code.
4. There is no backup inside the app. The host or a person must do it.
5. Nobody has decided how long payment photos must be kept. Ask an accountant. Until then none is deleted.
6. The main script is about 590 kB (190 kB compressed). It may be slow to load on cheap phones.
7. Some email subjects are in English only.
8. `public/favicon.ico` is an empty file, so browser tabs show no icon there.
9. The GitHub workflow does not run the web installer test (`tests/run-installer.py`), so run it before releasing.
10. The host's firewall was seen showing a "Verify you are human" page to a visitor. If buyers see it, change that setting at the host.
