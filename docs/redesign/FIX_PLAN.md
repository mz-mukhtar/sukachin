# Fix plan

This plan fixes every problem we found, in ten phases. Do them in order, because each one uses the one before. Build and test on a copy of the site, and move a phase to the live site only when its “finished when” line is true.

No dates are set yet. Add them when you know who will work on it.

## The ten phases

| Phase | What we do | Finished when |
| --- | --- | --- |
| 1. Get ready | Approval, backup, a test copy | The boss approved the mockups, and a backup was brought back on the test copy |
| 2. Fix what is broken | The bugs that stop real work | A new shop with one person can add, sell, correct and refund without help |
| 3. New sales screen | Tiles, QR scan, receipt | A sale of three items takes 6 taps or fewer on a cheap phone |
| 4. Payments and cash | telebirr, bank, checking the money | Each payment is marked as arrived or as a problem, and the cash box adds up |
| 5. Work without internet | Save a sale on the phone, send it later | A sale made with the internet off arrives once, and only once |
| 6. Products, stock and QR | Simple products, stickers, sharing | A printed sticker scans, and a shared link shows the photo |
| 7. Staff, sign-in and the log | Permissions, phone sign-in, who did what | The owner limits a seller, and sees what that seller did |
| 8. Buyers and new shops | Buyer pages, keep it for me, prices, asking for a shop | A buyer keeps a product for 2 hours, and a new owner asks for a shop, uses a free month, then pays |
| 9. Messages, reports and admin | Alerts, calendar, reports, old photos | A running-low message reaches a phone, and a test photo moves to the archive |
| 10. Test and open | Full test, a few shops first, then everyone | Two or three real shops work a full week without a serious problem |

## Phase 1: Get ready

- [ ] Get your boss’s approval for the [phone mockups](https://claude.ai/artifact/8QtPBSWrFRrpditjM6gvZF)
- [ ] Ask an accountant how long payment photos must be kept. The other questions are answered, in the first tab
- [ ] Change the two passwords that were shared, and the real passwords in the settings file
- [ ] Make a daily backup of the data and the photos, and bring one back as a test
- [ ] Set up a test copy of the site with made-up data
- [ ] Turn on timed jobs on the hosting. The archive, the 2-hour keep and the messages need them
- [ ] Run all the automated tests, and fix the one that failed without a known reason

## Phase 2: Fix what is broken

- [x] A sale below cost shows both numbers and lets the owner say “Sell anyway”
- [x] Adding the same item twice counts 2, not 1
- [x] A shop with one person can give money back
- [ ] A normal phone photo is accepted
- [ ] The owner can add the first stock and correct a wrong number, with a reason. The loss is what the shop paid for the item
- [ ] The running-low number can be set for each product
- [ ] Tax and shop type can be set on a screen
- [x] Start recording who did what, with the old and new price. What is not recorded now can never be shown later

## Phase 3: New sales screen

- [ ] Build one set of buttons, cards and lists, and use it on every screen
- [ ] Photo tiles with plus and minus, and the total always visible
- [ ] The ten best sellers of the last 30 days at the top of the Sell screen
- [ ] Scan the QR sticker with the phone camera, also for products hidden from buyers
- [ ] One question to start the day
- [ ] A receipt with the shop name, phone, seller, local time, a short number and “This is not a tax receipt”
- [ ] Share or print the receipt
- [ ] Search past sales by date, amount and payment type
- [ ] Make the price check faster. Eight items needed 69 database questions
- [ ] Watch one or two real sellers use it before you build the rest

## Phase 4: Payments and cash

- [ ] Cash, telebirr or bank on every sale
- [ ] A photo of the customer’s payment screen, and their phone number if they give it
- [ ] A sale without a photo stays on the check list
- [ ] Check the money: arrived, or a problem
- [ ] When money did not arrive: it came late, they paid again, the goods came back, or the money is lost
- [ ] Refunds that match how the customer paid
- [ ] Money out in one step, for expenses and for what the owner takes
- [ ] The closing sum shows sales, refunds and money taken out
- [ ] Payment photos are private. Only the owner and allowed staff can open them

## Phase 5: Work without internet

- [ ] Put the shop on the phone’s home screen like an app
- [ ] Keep an unfinished sale, even if the page is closed
- [ ] Save a paid sale on the phone, and show “1 sale waiting”
- [ ] Send it by itself when the internet is back, and never count it twice
- [ ] Do not allow closing the day or signing out while a sale is waiting
- [ ] Show both times in the log: when it was sold and when it was sent
- [ ] If two phones sell the last item without internet, keep both sales and ask the owner, or a person the owner allows, to correct the stock

## Phase 6: Products, stock and QR

- [ ] Add a product with only a name, a price and a photo
- [ ] One page for each product: price, stock, QR code and what happened
- [ ] Add new stock without needing a supplier
- [ ] Stop selling a product, and bring it back
- [ ] Print many QR stickers on A4 paper or on a label printer
- [ ] Make a picture to share, with the photo, price and QR code
- [ ] Make a Telegram bot for EthioNext Shop, and test that the hosting can reach Telegram
- [ ] The owner connects the shop’s channel once, then posts a product with one tap. If Telegram does not answer, the picture can still be shared from the phone
- [ ] Show the photo, name and price when a link is shared on Telegram or Facebook

## Phase 7: Staff, sign-in and the log

- [ ] Sign in with a phone number or an email, plus the password
- [ ] Each phone number belongs to one account only
- [ ] A longer sign-in time on a person’s own phone
- [ ] Reset a forgotten password by email
- [ ] My account: change the phone or password, and sign out other phones
- [ ] The owner adds staff and chooses what each person can do
- [ ] Staff see only the pages they are allowed to use
- [ ] A person with an open cash box hands it over before the account is turned off
- [ ] Show the owner who did what

## Phase 8: Buyers and new shops

- [ ] Products first, with large photos and in-stock items at the top
- [ ] Clear prices, such as 41,000 ETB
- [ ] A shop page with open or closed now, call, and a map
- [ ] Small photos that load fast on mobile data
- [ ] Keep an item for 2 hours, with a name and phone number
- [ ] The shop can say no, and both sides can cancel
- [ ] A limit on keeps for each phone number
- [ ] A privacy page
- [ ] A “Do you have a shop?” line on the home page, with links to About, Prices and Sign in
- [ ] An About page in simple words, for buyers and for shop owners
- [ ] Two plans in place of three: Basic for 300 ETB and Premium for 600 ETB, with a Prices page that shows only what each one really gives
- [ ] A short form to ask for a shop, with a limit against fake requests
- [ ] Admin: a list of requests to call, free now and said no, with a message when a new one comes
- [ ] Admin: open the shop with one button. The first month is free, once for each shop and phone number
- [ ] The owner gets an email to make a password, then sees the first steps
- [ ] Admin: save a shop’s payment, and the end date moves by itself
- [ ] When a month ends without payment, selling stops but nothing is deleted

## Phase 9: Messages, reports and admin

- [ ] Phone messages: running low, a new kept item, a payment problem, and the free month or plan ending in 7 days. The last one also goes to the owner by email
- [ ] An evening summary for the owner when the cash box is closed, or at closing time if nobody closed it
- [ ] Move payment photos to the archive after a year. No deleting until an accountant says when it is allowed
- [ ] Reports for today, week, month, 3 months and year, with best sellers. The year starts on 1 Meskerem
- [ ] The Ethiopian calendar, with a switch
- [ ] Admin: shops with a problem come first, with a call button, and a new shop needs a shorter form
- [ ] Admin: write an email or a phone message to all owners, a group or one shop, check it first, and see what did not arrive
- [ ] Send each owner a separate email, so addresses stay private
- [ ] Admin: change an owner’s email after checking who is asking
- [ ] A help button that calls or messages you

## Phase 10: Test and open

- [ ] Finish every test at the end of the Feature checklist tab
- [ ] Test on a cheap Android phone, an iPhone and slow mobile data
- [ ] Have a native speaker read the Amharic and Afaan Oromo
- [ ] Watch two or three real shop owners use it, and fix what confuses them
- [ ] Make a new backup before the change
- [ ] Open with two or three shops for a week
- [ ] Fix what they report, then open to everyone
- [ ] Start the “Soon after” items from the Feature checklist tab
