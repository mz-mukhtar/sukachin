# EthioNext Shop redesign

Read this file first. It explains the plan and the mockups in this folder.

## Files

- `FIX_PLAN.md`: ten phases with tasks to tick. Work in this order.
- `FEATURE_CHECKLIST.md`: every feature, what works today, what to add, and tests before launch.
- `REVIEW_AND_DECISIONS.md`: the review of the current app, the bugs with file names, and the decisions made.
- `mockups/`: one file for each phone screen, 390 by 844.

If the files disagree, `REVIEW_AND_DECISIONS.md` (section "Decisions") wins.

## How to read a mockup

The mockups are templates, not finished pages, and they do not run in a browser. Read them as text.

- The markup inside `<x-dc>` is the layout, with exact colours, sizes and words.
- `{{ name }}` is a value that comes from `renderVals()` in the script below it.
- `<sc-for>` repeats a block, and `<sc-if>` shows a block only when the value is true.
- `<dc-import name="Main" start="pay">` shows another screen in one of its steps.
- Shop names, people, phone numbers and amounts are samples.

Build the screens with the React, Inertia and Tailwind code of this project. Do not copy the inline styles.

## Rules

1. Work on one phase at a time, on its own git branch. Stop when the phase is done and show what changed.
2. Phase 3 and later change the design. Do not start them until Mahi says the boss has approved the mockups.
3. Work only on the local copy. Never deploy, and never connect to the live site or its database.
4. Do not delete or rewrite existing data. Use new migrations only.
5. Keep the existing rules for exact money, stock batches, shop separation and safe repeated requests.
6. Write a test for every change, and run the related tests before saying it is done.
7. Every new text needs English, Amharic and Afaan Oromo.
8. Use simple words, large text, and touch targets of at least 44 pixels. The users are shop owners on phones.
9. Payment photos are private. Only the owner and staff with permission may open them.
10. Ask before adding a package. Do not add features that are not in the plan.
11. Tick a task in `FIX_PLAN.md` only when its test passes.

## Colours and type

| Use | Value |
| --- | --- |
| Main green | #0B6B4A |
| Dark green | #07533A |
| Yellow for the Sell button | #FFC93C |
| Text | #10201A |
| Page background | #F3F6F4 |
| Font | Figtree, with Noto Sans Ethiopic for Amharic |

## Screens

### Selling on a phone

- `Main.dc.html`: 1. Sell
- `SellCart.dc.html`: 2. Change the sale
- `SellPay.dc.html`: 3. Pay with cash
- `SellTransfer.dc.html`: 4. Pay with telebirr or bank
- `SellDone.dc.html`: 5. Finished
- `PastSales.dc.html`: Past sales
- `Scan.dc.html`: Scan a QR code
- `NoInternet.dc.html`: No internet during a sale
- `NoInternetSaved.dc.html`: Sale waiting for internet
- `Receipt.dc.html`: Receipt

### Running the shop

- `OwnerHome.dc.html`: Owner home
- `Products.dc.html`: Products and stock
- `AddProduct.dc.html`: Add a product
- `CorrectStock.dc.html`: Correct stock
- `ShopSettings.dc.html`: Settings and tax
- `OwnerStart.dc.html`: New shop, first day
- `StockIn.dc.html`: New stock
- `Reports.dc.html`: Reports and expenses
- `Refund.dc.html`: Give money back
- `CloseCash.dc.html`: Close the cash box
- `KeptItems.dc.html`: Kept for buyers
- `Alerts.dc.html`: Running low
- `QrLabel.dc.html`: QR label
- `PrintStickers.dc.html`: Print stickers
- `SharePost.dc.html`: Post on social media
- `ReportYear.dc.html`: Report for the year
- `CheckMoney.dc.html`: Check payment photos
- `CheckPhoto.dc.html`: One payment photo
- `CheckCash.dc.html`: Check the cash
- `ProductPage.dc.html`: One product
- `MoneyOut.dc.html`: Money out
- `OldPhotos.dc.html`: Old payment photos
- `PaymentProblem.dc.html`: Money did not arrive
- `TelegramSetup.dc.html`: not built. Sharing uses the phone’s share menu instead (decided 30 December 2026)
- `DaySummary.dc.html`: Evening summary

### Staff, sign-in and shop page

- `Staff.dc.html`: Staff
- `StaffAdd.dc.html`: Add a person
- `StaffAccess.dc.html`: What they can do
- `ShopPage.dc.html`: Shop page and hours
- `SetUpAccount.dc.html`: Their first time
- `SignIn.dc.html`: Sign in
- `ForgotPassword.dc.html`: Forgot password
- `MyAccount.dc.html`: My account
- `SellerHome.dc.html`: What a seller sees
- `WhoDidWhat.dc.html`: Who did what

### Buying, and opening a shop

- `BuyerHome.dc.html`: Buyer home
- `BuyerProduct.dc.html`: Product page
- `BuyerKeep.dc.html`: Ask to keep it
- `BuyerKept.dc.html`: Kept for you
- `BuyerShop.dc.html`: Shop page for buyers
- `About.dc.html`: About EthioNext Shop
- `Prices.dc.html`: Prices for shop owners
- `Apply.dc.html`: Ask for a shop

### Site admin

- `AdminShops.dc.html`: Shops
- `AdminNewShop.dc.html`: Add a shop
- `AdminShop.dc.html`: One shop and its payments
- `AdminRequests.dc.html`: New shop requests
- `AdminRequest.dc.html`: After the call: open the shop
- `AdminWrite.dc.html`: Write to shop owners
- `AdminWriteLook.dc.html`: Check before sending
- `AdminWriteSent.dc.html`: Messages sent
