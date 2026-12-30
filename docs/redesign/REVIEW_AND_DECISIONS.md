# EthioNext Shop review and plan

Dec 27, 2026 · @Mahi

## The short version

Keep the engine and rebuild the screens. The stock, cash and access rules in the code are solid, but the screens expose accounting steps that a shop owner on a phone should never see.

- **Selling is blocked in the test shop.** The only product in stock is refused at the total, even for the owner.
- **The sales screen is slow.** Three items took 10 actions on a page about 2.4 phone screens long.
- **Everyday needs are missing.** Owners cannot correct wrong stock, record a telebirr payment, record credit (dube) or upload a normal phone photo.

This covers the [live site](https://shop.ethionext.com.et/), the source code and a full test sale on a private copy.

## What the first version does

Shops sell in person. Buyers find a shop, contact it or ask it to keep an item, then pay when they come. The [phone mockups](https://claude.ai/artifact/8QtPBSWrFRrpditjM6gvZF) show the main screens.

| Topic | Decision | What the code needs |
| --- | --- | --- |
| Cash | Works as it does today, with fewer steps | The new sales screen |
| QR codes | Each product has one QR label. The shop scans it to sell or check stock, and a buyer scans it to see the product page | A camera scanner on the sales screen and a label for every product |
| QR stickers and posts | The owner prints stickers for many products at once, or shares a picture with the product photo, price, QR code and link | A page of 24 stickers, a label-printer size and a shareable picture. Today one label prints alone on an A4 page and is cut out by hand. The printed QR code scanned correctly in a computer test, not yet on paper |
| Sharing | One “Share” button opens the phone’s own share menu with a picture and a short text. There is no Telegram bot | A share button on the product page for staff and on the public product page for buyers |
| Best sellers first | The ten products that sell most are at the top of the Sell screen | A count of what sold in the last 30 days, refreshed each day |
| telebirr and bank | The cashier photographs the customer’s payment screen. Nothing connects to telebirr or a bank | A payment type on each sale, and private storage for the photos |
| Checking the money | One place keeps every payment photo and each day’s cash count. The owner, or a person the owner allows, marks each payment as arrived or as a problem | A new permission, a status for each photo, and a record of who checked it and when. A checked photo cannot be swapped or deleted by the cashier |
| Old payment photos | A photo stays for a year, then moves to the archive. Nobody can delete it until an accountant says when that is allowed. After that, only the owner can agree to delete | A timed job on the hosting, an archive, and a way to save copies. The sale itself is never deleted |
| No internet | A paid sale is saved on the phone and sent later. If two phones sell the last item, both sales stay, and the owner or a person the owner allows corrects the stock | Saving on the phone, sending each sale only once, and a rule for stock that goes below zero. Today the system refuses such a sale |
| New shops | An owner reads About and Prices, then asks for a shop. The site admin calls, agrees on a plan and opens the shop. The first month is free, then the owner pays each month | Three public pages, a list of requests, and a record of shop payments. Today only the admin can start a shop |
| Plans | Two plans. Basic is 300 ETB a month and has everything for daily work. Premium is 600 ETB, with longer reports, report files, a customer list, many products at once, and more people | Replace the three plans in the code. Move expenses, profit and staff permissions into Basic |
| Writing to owners | The site admin writes his own emails and phone messages to all shop owners, a group or one shop | A page in the admin area, one email for each owner, and a record of each message |
| Tax | The owner turns it on or off in settings | A settings screen. Today no screen can change tax |
| Staff | The owner creates each account and turns permissions on or off | Permissions that can be added. Today four can only be taken away from a role |
| Sign-in | People confirm their email once and add a phone number. After that they sign in with phone or email, plus their password. No text messages are sent | Each phone number may belong to only one account, saved in one format. A forgotten password is reset by email only |
| Stock corrections and refunds | Only the owner, unless the owner allows someone else | A correction screen, and refunds that one person can finish |
| Keep it for me | A buyer asks the shop to keep an item for 2 hours and pays at the shop | New work: kept items must not be sold to others, and must go back on the shelf by themselves |
| Running low | The owner gets a phone message when a product is almost finished | A warning number for each product, then phone messages |
| Evening summary | The owner gets one message each evening with sales, profit, missing cash, payments to check and what is running low | A phone message or email, sent when the cash box is closed, and a timed job for days when nobody closes it |
| Reports | One tap for today, week, month, 3 months or year: sales, profit, a simple chart, best sellers, how people paid and expenses. Dates use the Ethiopian calendar, with a setting to switch | Ready-made periods, Ethiopian dates, the chart, best sellers and a comparison with the period before. Today the owner picks two dates, up to a year apart |
| Dube | Not in the first version | Nothing yet |

Two of these need care:

- **Payment photos can be faked.** The cashier or owner should also check that the money arrived.
- **Anyone could ask to keep items and never come.** Limit how many one phone number can ask for, and let the shop put an item back at any time.

## Fix first: bugs and blockers

These stop real work or lose money, so they come before any redesign.

| Problem | What happens | Fix | Where |
| --- | --- | --- | --- |
| Sale refused below cost | “Test” sells at 1,245 ETB but cost 4,443. The app says “This price needs owner approval and a reason”, and the approval box is hidden under “Change unit price”. | Warn when the price or cost is saved. At the sale, show both numbers and a clear “Sell anyway” for the owner. | `CashCheckout.php`, `Sales/Index.jsx` |
| Second scan ignored | Scanning the same item twice leaves the quantity at 1, so the customer is undercharged. | Add 1 on each scan or tap. | `select()` in `Sales/Index.jsx` |
| QR label cannot be used to sell | The label holds the product’s public web address, but the sales screen only looks for an item code or barcode, so scanning the label finds nothing. Products that are not shown to buyers get no label at all. | Read the product from the scanned address, check it belongs to this shop, then add it. Allow labels for hidden products too. | SalesController.php, CatalogController.php, Products/Label.jsx |
| Wrong stock cannot be corrected | Counts can be recorded but never change stock. There is no opening-stock step either; stock only enters through a supplier receipt. | Add “Correct stock” with a reason. The loss is what the shop paid for the item. | Decision P-05, `StockCountService.php` |
| Phone photos rejected | The limit is 2 MB and 4 million pixels. A 12-megapixel phone photo is over it. | Shrink the photo on the phone before upload. | `ProductMedia.php`, `Products/Show.jsx` |
| One-person shops cannot refund | New shops start in “two people” mode, which needs a second authorized account. | Start in one-person mode when the shop has one user. | `CustomerReturns.php` |
| Low-stock alert cannot be set | New products get a limit of 0 and no screen can change it, so the alert only appears at zero. | Add “Warn me when below” to the product form. | `CatalogService.php`, `Products/Form.jsx` |
| Shop category and tax cannot be set | No screen sets either one. The public category filter has nothing to show, and sales use the tax mode stored for the shop. | Add both to shop settings. | `Settings.jsx`, `AdministrationRequest.php` |

## The sales steps

A three-item cash sale should take about 6 taps on one screen. Today it takes 10 actions, not counting opening the till.

| Step | Today | Target |
| --- | --- | --- |
| Start the day | Create a till, then open it with a cash amount | One “Start selling” button with a starting-cash box |
| Add items | Open a dropdown that says “Select a record”, then pick; repeat for each item | Tap a photo tile, search, or scan the QR label with the phone camera |
| Change quantity | Type in a box | Plus and minus buttons, with typing for kilograms |
| See the total | Press “Review total” | Total always visible in a bar at the bottom |
| Take payment | Type the cash amount, then “Complete cash sale” | Tap Cash, telebirr or Bank. For cash, tap Exact or a suggested amount. For the others, photograph the customer’s payment screen |
| Finish | A receipt numbered like S-01MAWC7Q6ZN9HZ6V1NGQYNT6V4 | Change due in large text, then “New sale” and “Share receipt” |

The receipt also needs work. It has no shop name, shows raw UTC time (2026-12-27T18:29:33.000000Z), and its long number has to be typed for a later return. Use a short daily number such as 27-0014.

## What similar systems do

Good phone sales apps share one pattern: tiles, a cart that never disappears, and one main button.

| System | What it does | What to copy |
| --- | --- | --- |
| [Loyverse](https://help.loyverse.com/help/make-sales) | Tap items, tap Charge, choose a payment type, tap a suggested cash amount, see change due, tap New sale | The whole sale flow |
| [Shopify POS](https://apps.apple.com/app/id686830644) | Keeps the cart visible through checkout and [scans barcodes with the phone camera](https://apps.apple.com/us/app/-/id686830644) | Visible cart, camera scan |
| [OkCredit](https://okcredit.in/en/) | Three steps for shop credit: record, remind, collect | A simple dube page per customer, in a later version |
| [Erefta](https://mwm.ai/apps/erefta-sales-inventory/6770171303) | Ethiopian shop app with tap or scan selling, profit, and owner and staff roles, in Amharic and English | The local standard to match |

The local facts support a phone-first design:

- Android has [94.8% of phones](https://gs.statcounter.com/os-market-share/mobile-operating-system/ethiopia) in Ethiopia (web traffic, September 2026), so test on low-cost Android first.
- telebirr reports [60.6 million users and 440,100 merchants](https://techafricanews.com/2026/11/09/ethiopia-gdp-rebase-captures-growth-in-digital-financial-services/). A cash-only sale screen does not match how shops are paid.
- [CBE Mobile Banking](https://www.thereporterethiopia.com/50386/) is the main provider for 83.2% of digital merchants, so bank transfer needs its own button.
- Buying on credit is a [traditional practice known as dube](https://shega.co/news/dashen-bank-introduces-dube-ale-a-buy-now-pay-later-scheme).
- Touch targets should be about [48 pixels](https://web.dev/articles/accessible-tap-targets?hl=en). Some checkboxes in your app are 13 and some links are 20 to 24.

## Buyer side

The public site reads as a plain directory, not a place to shop.

- **Photos come last on a phone.** The product page shows the picture below the text and buttons. Put it first.
- **Show products first.** Use a two-column photo grid with a call button on each item, and in-stock items at the top. The code sorts only by name today.
- **Categories:** show them as buttons once shops can set one. Hide the empty dropdown until then.
- **Prices:** “41000.00 ETB” should read “41,000 ETB”.
- **Contact:** four links do nearly the same job. Keep three buttons fixed at the bottom of the product page: Keep it for me, Message and Call shop.
- **Dead end:** a shop with no phone says “Visit the shop to ask”, even when no address is shown. Require a phone or address before listing a shop.
- **Heavy images:** photos are re-saved as PNG and never cached, so phones download them again on each visit. In one test the PNG was about 7 times larger than a JPEG. Save small WebP copies and allow caching.

## Shop owner side

The owner needs five places, not twelve: Home, Sell, Products, Reports and More.

- **Home:** show today’s sales, profit, low stock and recent sales. The “first sale” steps do not tick off as they are done; make them a checklist that does.
- **Products and Stock:** merge them. One list with photo, price and quantity, and actions to add, restock or correct.
- **Add a product:** needs only a name, price and photo. The photo can only be added after saving today, and the item code is required. Generate the code automatically.
- **Receive stock:** a supplier is required and the form is over two phone screens long. Offer a quick restock with product, quantity and cost, and keep the full form under More.
- **Returns:** the form has seven fields, including stock lot and inspection evidence. Start from a recent sale: choose the item, quantity and whether it can be sold again.
- **Reports:** show sales, profit and best sellers with a simple chart, for today, week, month, 3 months or year. Move the accounting lines to a detailed view.
- **Layout bug on computers:** the green sidebar stops partway down long pages.

Plain words matter as much as layout:

| Today | Use instead |
| --- | --- |
| Select a record | Choose a product |
| Insufficient eligible stock | Only 39 left |
| Posted on hand / Available to sell | In stock |
| Quarantined | Not for sale |
| Open drawers | Open cash boxes |
| COGS rounding difference | Hide from owners |

Ask native speakers to check the Amharic and Afaan Oromo versions of these.

## Easy for people who are not technical

A new owner should be able to sell on the first day without training. Every screen follows these rules:

- **One main button.** It is large, at the bottom, and says what happens, such as “Give back 135 ETB”.
- **Words beside every icon.** A picture alone is not enough for the main actions.
- **Tap before typing.** Use photo tiles, plus and minus, and ready choices.
- **Show the result first.** “Stock goes from 4 to 24” appears before saving.
- **Say what is wrong and what to do.** Write “Only 4 left”, not an error name.
- **Three steps to start.** Shop details, first product, first sale. Each one ticks off.
- **Language on the first screen.** English, Amharic and Afaan Oromo are one tap away.
- **Help is a phone call.** Settings has a “Need help?” line.

Test this with people who have never seen the app. If someone stops for more than a few seconds, change that screen.

## Admin side

The admin area counts shops but does not help run the platform.

- **Overview:** only shop counts. Add subscription income, unpaid or expiring plans and new shops per month.
- **Shop list:** no owner name, phone, join date or last activity.
- **Plans:** I saw no way to change a price or add a plan.
- **Activity:** the history on a shop’s page says “By account #1” and “Employee #2” instead of names.
- **Time zones:** activity uses UTC, while owner reports use Addis Ababa time.
- **Noisy history:** just opening a shop adds “Platform reviewed shop”.
- **Consistency:** admin uses a top bar, owners use a sidebar and the account page has a third header.

## Code and architecture

Do not rewrite the back end. It is one Laravel and React application with clear services, and that suits this product.

**Strong today**

- Each shop’s data is separated, and every action checks the user’s role. The cashier was correctly refused the reports page.
- Money and stock use exact whole-number arithmetic, and a repeated checkout request cannot post the same sale twice.
- The project has 313 automated tests. On my copy 277 passed and 31 were skipped. Of the 5 that failed, 4 need to start other programs, which my test setup could not do. I did not trace the fifth, a local-setup test, so run it on your machine.

**Needs work**

- **Many database queries:** pricing an 8-item cart ran 69 queries, and the number grows with each item. Load products and batches together.
- **Unfinished sales can be lost:** the cart and the retry key are kept only for that browser tab. Store them so they survive closing it.
- **No offline or home-screen support:** add an installable web app first. Offline selling needs its own design, because two phones could sell the same last item.
- **Payments:** the checkout code is written for cash. Recording telebirr and bank changes the cash-box and refund rules, so design all of it together. Payment photos show customers’ details, so only the shop may see them.
- **Shared design parts:** build one set of buttons, inputs, cards, lists and a bottom sheet, then use it on every screen.
- **Reusing the friend’s design:** the [prototype](https://ui-design-2-sigma.vercel.app/) is a demo. It has no server, and staff permissions are saved only in the browser. It uses React and Tailwind like this project, so parts of its screens can be reused. All 1,186 texts exist in English, Amharic and Afaan Oromo, and a native speaker should check them.

## Plan: what to build and in what order

The full plan is in the Fix plan tab: ten phases, from getting ready to opening the site. The Feature checklist tab explains each item. Every phase leaves the site better than before, so your boss can see progress.

## Decisions

Mahi decided these on 27 December 2026:

- **Mockups:** approved by Mahi.
- **Prices:** Basic is 300 ETB a month and Premium is 600 ETB. The first month is free.
- **Lost or broken stock:** the loss is what the shop paid for the item, not the selling price. This answers the open question in the project’s decision register (P-05).
- **Yearly report:** it starts on 1 Meskerem. The file for the accountant can use any dates, because the tax year starts on 1 Hamle.
- **Receipts:** they say “This is not a tax receipt”. Official ones need the government’s [e-invoicing system](https://www.vatupdate.com/2026/10/02/ethiopia-e-invoicing-and-e-reporting-framework/), which is a separate project.
- **Payment photos:** they move to the archive after a year, and nobody can delete them until an accountant says when it is allowed.

Mahi decided these on 30 December 2026:

- **No Telegram bot.** No token, no channel connecting and no posting from the server. The phone’s own share menu sends the picture and a short text.
- **Who can share:** every signed-in staff member (owner, manager, cashier, storekeeper and accountant) and every buyer, only for products buyers can see. It needs no permission of its own, also after Phase 7, and never shows cost.

Still to do:

- [ ] Show the mockups and the prices to your boss, and get his yes before anyone builds
- [ ] Ask an accountant how long payment photos must be kept. Tax documents must be kept for at least five years

## How this was checked

The full sale, a refused oversell, the return form and the cashier role were tested on a private copy with made-up data. On the live site, no sale was completed and nothing was deleted.

- **Not tested:** posting a return, closing a till, CSV import, email delivery, printing and real phones. Phone checks used a 360-pixel browser window.
- **Languages:** Amharic was viewed only on the home and sign-in pages, and Afaan Oromo was not viewed.
- **Security check page:** the hosting firewall (cPGuard) showed my browser a “Verify you are human” page. If real buyers see it, change that setting.
- **Passwords:** two account passwords were shared in chat, and the code archive included the `.env` settings file. Change both passwords, and any real passwords in that file.
