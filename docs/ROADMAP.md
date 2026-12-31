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

## The name "Sukachin"

The product was renamed from **EthioNext Shop** to **Sukachin** in the source code. Internal names (saved browser keys, `config/ethionext.php`, `ETHIONEXT_*` variables, the release package folders) were kept on purpose: changing them loses data and gains nothing.

Still to do on a real installation:

- Set `APP_NAME` and `MAIL_FROM_NAME` to Sukachin in `.env` (or `.shop-settings.json`). The session cookie and cache prefix come from `APP_NAME`, so everyone is signed out once unless `SESSION_COOKIE` and `CACHE_PREFIX` keep the old values.
- A new domain or sender address, if wanted. Printed QR stickers and shared links hold the old address, so keep it redirecting with the same paths. Set up SPF and DKIM for a new sender.
