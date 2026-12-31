# Roadmap

In order. What is built and tested today is in [STATUS.md](STATUS.md).

## 1. Go live

- [ ] Show the screens and prices to the decision maker and get a yes.
- [ ] Change the two passwords that were shared, and the real passwords in any settings file that left your computer.
- [ ] Set up a test copy of the site with made-up data.
- [ ] Back up the live data and photos every day, and restore one backup as a test.
- [ ] Deploy to the test copy by [DEPLOY.md](DEPLOY.md), then turn on cron.
- [ ] Work through [the list before opening to shops](STATUS.md#before-opening-to-shops).
- [ ] Ask an accountant how long payment photos must be kept.
- [ ] Have a native speaker read the Amharic and Afaan Oromo.
- [ ] Open with two or three shops for a week, fix what they report, then open to everyone.

## 2. Simplify payments

Today every telebirr and bank sale waits on "Check the money", where it is marked arrived or as a problem, and a problem is later closed as came late, paid again, goods returned or money lost. An owner can name staff who may check. Make this shorter for a shop with one or two people.

Screens: `resources/js/Pages/Shop/Payments/`, rules: `app/Services/PaymentService.php`.

## 3. Simplify selling and returning

Start with **"Give money back"**. Today the receipt opens a separate returns screen that asks for the item, quantity, inspection result, original stock lot, where the stock goes, a reason, "inspection evidence and disposal details" and the cash box, then has separate save, approve and post steps. A shop owner should be able to do it on one screen.

Screens: `resources/js/Pages/Shop/Returns/Index.jsx`, rules: `app/Services/CustomerReturns.php`.

## 4. Simplify product registration

The optional part of the product form has "Add property" (name and value pairs), an item code (filled in as `P0001`, `P0002` if left empty) and a barcode. Decide what a small shop needs, and remove or hide the rest.

Screens: `resources/js/Components/ProductDetails.jsx`, `resources/js/Pages/Shop/Products/Form.jsx`.

## 5. The two "Today" buttons

The owner's home page has both "Today" (opens reports) and "Today in short" (opens the evening summary). Keep one.

Screen: `resources/js/Pages/Shop/Home.jsx`.

## 6. The shop page's three text options

Buyers see "Text shop" (a message is filled in), "Copy message" and "Text without a draft", next to "Call shop". Keep one way to text.

Screen: `resources/js/Components/ShopContact.jsx`.

## Ideas for later

- Warn when the same payment photo is uploaded twice.
- Ready-made product categories.
- Let the site admin upload a new shop's product list.
- Share a report as a PDF or picture.
- Show what each customer bought, and allow removing a customer.
- Let buyers report a wrong price or a shop that does not exist, and ask to hear when an item returns.
- Let the site admin edit plan prices and limits on a screen, and see who has not paid.
- Tell the owner why a shop was paused, and give a leaving shop a copy of its data.
- Expiry dates for food and medicine.
- Selling on credit (dube).

## Planned change: the name "Sukachin"

The product may be renamed from **EthioNext Shop** to **Sukachin**. This is not final. **The source code has not been changed.** The GitHub repository is to be named `sukachin`.

Rename only what people see. Internal names (saved browser keys, config file, test variables) can stay; changing them risks data and gains nothing.

| Where the old name is | What to change | What it could break |
| --- | --- | --- |
| `APP_NAME` in `.env`, default in `config/app.php`, installer default in `resources/views/setup.php` | The new name | The session cookie name and cache prefix come from `APP_NAME`: everyone is signed out once and request limits reset. Set `SESSION_COOKIE` and `CACHE_PREFIX` to the old values to avoid that. On a web-installer site, `.shop-settings.json` wins over `.env` |
| `resources/js/app.jsx` (`VITE_APP_NAME` fallback) | New name, then rebuild | Page titles stay old until rebuilt |
| `resources/js/lang/en.json`, `am.json`, `om.json`: `app.title`, `public.about_title`, `public.about_intro` | All three. Amharic `app.title` is spelled ኢትዮኔክስት ሾፕ, so searching for "EthioNext" misses it | A missed file shows the old name in one language |
| Screens with the name typed in: `Pages/Welcome.jsx`, `Components/AccountLayout.jsx`, `Pages/Platform/Write.jsx` | New name | Browser tests look for "EthioNext Shop" in the title |
| Emails: `resources/views/mail/` `admin-message`, `email-changed` (three languages) and `plan-ending` have it typed in; the others use `APP_NAME`. `MAIL_FROM_NAME`, `MAIL_FROM_ADDRESS` | New name and sender | A new sender domain needs SPF and DKIM set up, or mail goes to spam |
| Installer page `resources/views/setup.php` | Heading and title | Nothing |
| Home-screen app: `public/manifest.webmanifest`, fallback title in `public/messages-sw.js` | New name | Phones that already added it may keep the old name for a while |
| Icons: `public/icons/icon-192.png`, `icon-512.png`, and the "E" mark in `Components/Storefront.jsx` | New art. `public/favicon.ico` is empty and should get one | Nothing |
| Domain: `APP_URL`, `PUSH_SUBJECT` | The new address | **The biggest risk.** Printed QR stickers and shared links hold the old address: keep it redirecting, with the same paths. Sign-ins, the home-screen app, saved browser data and phone message subscriptions belong to the old address and are lost. Sales saved offline but not yet sent are lost: send them first |
| Saved in browsers: `ethionext_locale`, `ethionext_calendar`, `ethionext-kept`, the `ethionext` database, `ethionext-owner`, the `ethionext-shell-v1` cache, `ethionext-queue`, `ethionext-send`, `ethionext:` events | **Keep them** | Renaming resets language and calendar, loses buyers' links to kept items and loses unsent offline sales |
| Config: `config/ethionext.php` and every `config('ethionext.…')` | Keep | A half-done rename silently switches features off |
| Demo data: two `@ethionext.et` addresses in `DemoShopSeeder.php` | `.test` addresses | Nothing |
| Package: folder and file names in `docs/operations/build-cpanel-release.py`, used by `.github/workflows/phase-zero.yml` and the installer | Keep, or change all together | A new folder name breaks the host's domain path, cron line and `index.php` shim |
| Docker: names in `deploy/docker/compose.yaml` | Optional | New names make new, empty volumes, so local data seems gone |
| Tests: many assert "EthioNext Shop"; `ETHIONEXT_*` variables; the test database prefix in `tests/bootstrap.php` | Update the assertions, keep the variables | Tests fail until updated |
| Documents, GitHub repository, git remote | New name | Old links stop working |
