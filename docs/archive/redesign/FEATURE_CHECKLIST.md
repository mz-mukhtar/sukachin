# Feature checklist

This lists what the shop system does today, what it lacks and what to add. It comes from reading the real code and every [phone mockup](https://claude.ai/artifact/8QtPBSWrFRrpditjM6gvZF). “Drawn” means a mockup exists. The real code has not been changed.

## The biggest gaps

- **Old payment photos had no end.** They now follow one rule: a year in Check the money, then the archive. Nobody can delete them until an accountant says when that is allowed.
- **Nothing in the system runs by itself.** There are no timed jobs in the code. The photo archive, the 2-hour keep, running-low messages and plan reminders all depend on them.
- **The owner cannot see who did what.** Price changes are not recorded at all, and the stock history does not show the person.
- **There is no backup in the app.** The hosting company must do it, and someone must test bringing the data back.
- **The receipt does not show the shop’s name.** It also lacks the phone number and the seller.
- **A shared link shows no picture.** Facebook and Telegram need extra information that the pages do not give today.
- **Signed-in people cannot change their own phone or password.**
- **Owners are not warned before their plan ends.** Selling stops on that day.
- **The site admin cannot record that a shop paid.**

## Selling and money

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Sell | Pick products from a list, one by one, for cash only | Photo tiles, plus and minus, QR scan. Drawn | Before launch |
| Best sellers first | Nothing | The ten products that sold most in the last 30 days sit at the top of the Sell screen. The system chooses them. A new shop sees its newest products there. Drawn | Before launch |
| Telebirr and bank | Nothing | A payment type and a photo on each sale. Drawn | Before launch |
| Photo missing | Nothing | If the photo cannot be taken, the sale is saved as “no photo” and stays on the check list | Before launch |
| Check the money | Cash counts only | A list of photos to mark as arrived or a problem. Drawn | Before launch |
| A payment that did not arrive | Nothing | Call the customer, then choose: it came late, they paid again, the goods came back, or the money is lost. Drawn | Before launch |
| Old photos | Nothing | Archive after 1 year, with a way to save copies. No deleting for now. Drawn | Before launch: the rule. The first photos reach the archive a year later |
| Same photo used twice | Nothing | A warning when the same picture is uploaded again | Soon after |
| Start the day | The seller chooses a cash box and types the starting cash | One question on the seller’s first screen. Drawn | Before launch |
| Close the day | Count the cash, see the difference, and the owner reviews it | Show money given back and money taken out in the sum. Drawn | Before launch |
| Expenses | Name, reason, amount and date. A wrong one can be reversed | A cash expense must be typed twice today: as an expense and as cash taken out. Make it one step. Drawn | Before launch |
| Receipt | Items, tax, total and change. It prints | Shop name, phone, seller, local date, a way to share it, and the words “This is not a tax receipt”. Drawn | Before launch |
| Past sales | A list of sales with no search | Search by date, amount or payment type. Drawn in part | Before launch |
| Give money back | Works from the original sale. Normally a second person approves | One simple screen for the owner. Drawn | Before launch |
| Change a price in a sale | The owner and manager can | Keep it. The seller asks the owner | Ready |
| Internet goes down | The open sale stays on the page and can be tried again without counting twice, but it cannot be finished | Save a paid sale on the phone and send it by itself later. The log shows both times. Drawn | Before launch |
| Dube | Nothing | Leave it out of the first version, as decided | Later |

### How long payment photos stay

1. **First year:** the photo is in Check the money.
2. **After a year:** it moves to the archive by itself. It stays there, and nobody can delete it for now.
3. **When an accountant says it is allowed:** the owner is asked, month by month: keep, save copies or delete. Only the owner can delete.
4. **The sale itself always stays** in the reports. Only the picture goes.

**Check this with an accountant first.** [PwC’s Ethiopia tax guide](https://taxsummaries.pwc.com/ethiopia/corporate/tax-administration) gives at least five years for tax documents, and ten for company books. A payment photo may count as such a document, so deleting stays off until an accountant answers.

## Products and stock

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Add a product | Name, code, price, unit and more. The photo comes after saving | Name, price and photo only. The code is made by itself. Drawn | Before launch |
| Product photo | One photo, up to 2 MB, so many phone photos are refused | Make the photo smaller on the phone first | Before launch |
| One product’s page | Separate pages for details, stock and label | One page with price, stock, QR code and what happened. Drawn | Before launch |
| Stop selling a product | It can be archived and brought back | One clear button. Drawn | Before launch |
| Price history | Not recorded | Save the old price, the new price, the person and the date. Drawn | Before launch |
| QR code | One label on an A4 page | Many stickers on a page, sharing with the photo, and scanning in the shop. Drawn | Before launch |
| Share a product | Copy the product link | One “Share” button opens the phone’s share menu with the picture and a short text. Every staff member and every buyer can use it on a product buyers can see. No Telegram bot | Before launch |
| First stock | Only through a delivery from a supplier | “How many do you have now?” when adding a product. Drawn | Before launch |
| New stock | Supplier, cost, transport and labour are all recorded | Ask for quantity and cost first. The supplier can be skipped. Drawn | Before launch |
| Correct the stock | A count can be written and approved, but the stock does not change | A new number and a reason. The loss is what the shop paid for the item. Drawn | Before launch |
| Running low | The warning number cannot be set | A number for each product and a phone message. Drawn | Before launch |
| Categories | Add, change and archive | Ready-made groups to choose from | Soon after |
| Suppliers | Name, phone, address and notes | Keep it out of the main menu. Add a call button | Soon after |
| Many products at once | Upload a CSV file, up to 200 products, no photos or stock | Let the site admin do this for a new shop | Soon after |
| Expiry dates | Nothing | Useful for food and medicine shops | Later |

## Owner, staff and settings

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Sign in | Email and password | Phone or email, plus password. Drawn | Before launch |
| Stay signed in | The standard setting signs people out after 2 hours without use | A longer time on the person’s own phone. Check the live setting | Before launch |
| Forgot password | A link by email | Simple words. The owner helps staff who lost their email. Drawn | Before launch |
| My account | Shows name and email only | Change phone and password, and sign out other phones. Drawn | Before launch |
| Add staff | The owner invites by email and picks a role | The owner chooses what each person can do. Drawn | Before launch |
| Remove staff | The owner can turn an account off | Hand over an open cash box first | Before launch |
| What a seller sees | A page for the working day | Only selling, own sales and kept items. Drawn | Before launch |
| Who did what | Only the site admin sees some staff and settings changes | A list for the owner that nobody can edit. Drawn | Before launch |
| Reports | Any dates up to a year, with profit and a CSV file | Today, week, month, 3 months, year and best sellers. The year starts on 1 Meskerem. Drawn | Before launch |
| Evening summary | Nothing | One message to the owner when the cash box is closed: sales, profit, missing cash, payments to check and what is running low. If nobody closes the box, it comes at closing time and says so. The owner can turn it off. Drawn | Before launch |
| Send a report | Download only | Share it as a PDF or a picture | Soon after |
| Ethiopian calendar | Nothing | Default, with a switch. Drawn | Before launch |
| Tax | It exists in the calculation, but there is no screen for it | On or off, and the rate. Drawn | Before launch |
| Shop page and hours | Name, text, contact, address and hours | Shop type, one shop photo and holidays. Drawn in part | Before launch, holidays soon after |
| Customers | Name and phone. A customer can be linked to a sale | What each person bought, and a way to remove a person | Soon after |
| Phone messages | Nothing | Running low, a new kept item, a payment problem, plan ending | Before launch |
| Plan and limits | Shows how many products and staff are used | The end date, and a warning 7 days before, by phone message and email | Before launch |
| Help | Nothing | Call or message you, from the More page. Drawn | Before launch |

## Buyers

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Find a product | Search and shop type. Shops and products are sorted by name | Photos first, in-stock items first. Drawn | Before launch |
| Product page | Price, stock status, call and text message | The photo at the top. Drawn | Before launch |
| Shop page | Products, contact, address and hours | Open or closed now, search in the shop, and a map. Drawn | Before launch |
| Sold out | The status is shown | Let the buyer ask when it comes back | Later |
| Keep it for me | Nothing | 2 hours, name and phone, and the shop can say no. Drawn | Before launch |
| Too many keeps | Nothing | A limit for each phone number, so nobody can block a shop’s stock | Before launch |
| Cancel a keep | Nothing | The buyer and the shop can both cancel, and the stock returns | Before launch |
| Share a product | The link works but has no picture | Photo, name and price in the preview, and the same “Share” button on the public product page. Inside Telegram or Facebook it offers “Copy link” and “Save picture” | Before launch |
| Privacy page | Nothing | Say what is saved: name, phone and payment photo, for how long and who sees it | Before launch |
| Report a problem | Nothing | “Wrong price” or “shop does not exist”, sent to the site admin | Soon after |

## Site admin

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Shops | Search, filter, open one shop | Problems first, with a call button. Drawn | Before launch |
| New shop | Creates the shop and emails the owner | A shorter form. Drawn | Before launch |
| Pause a shop | Works | Tell the owner why | Soon after |
| Plans | They can be given to a shop, but not edited | Change the price and limits on a screen | Soon after |
| Shop payments | Nothing | Save each payment, and the new end date follows. Drawn | Before launch |
| Write to shop owners | Nothing. The system only sends sign-in codes and links | The admin writes an email or a phone message to all shops, to shops in the free month, to shops ending soon, or to one shop. Ready words to start from, a check before sending, and a list of what was sent and what did not arrive. Drawn | Before launch |
| Income | Nothing | Paid this month, and who has not paid | Soon after |
| History | Shows what happened, but not who did it | Names and simple words | Soon after |
| Owner lost the email | No way to change it | The admin changes it after checking who is asking | Before launch |
| Payment photos | Nothing | The admin cannot open them. Only the shop can | Before launch |
| A shop leaves | It can only be paused | Give the owner a copy of the data, then close the shop | Later |

## How a new shop joins

Today only the site admin can start a new shop, and a shop owner has no way to ask for one. These are the new steps, all in the [mockups](https://claude.ai/artifact/8QtPBSWrFRrpditjM6gvZF).

1. **The home page asks “Do you have a shop?”** Buyers still see products first.
2. **The About page explains it in simple words:** what a buyer can do, and what a shop owner gets.
3. **The Prices page shows the plans** and the four steps to start.
4. **The owner asks for a shop** with a name, phone number, shop name and place. They pay nothing here, and no account is made yet.
5. **The site admin sees the request** with the phone number, and calls.
6. **They agree on a plan.** The owner pays nothing yet, because the first month is free.
7. **The admin opens the shop.** The free month starts that day.
8. **The owner gets an email** to make a password, then adds the first products.
9. **Seven days before the end, the owner gets a phone message and an email, and the admin gets a message.** If the owner pays, the admin saves the payment and the shop goes on.

| Feature | Works today | What to add | When |
| --- | --- | --- | --- |
| Way in for shop owners | Plans are hidden in a closed list at the bottom of the home page | A clear line near the top. Drawn | Before launch |
| About page | Nothing | One page in simple words. Drawn | Before launch |
| Prices | Name, a short line and price only | People and products in each plan. Drawn | Before launch |
| Ask for a shop | Nothing | A short form. Drawn | Before launch |
| Requests for the admin | Nothing | To call, free now, said no. Drawn | Before launch |
| Tell the admin | Nothing | A phone message when a new request comes | Before launch |
| Fake requests | Nothing | A limit, and a warning when the same phone asks twice | Before launch |
| Open the shop | The owner must first make a password, then the admin turns the shop on | One button after the call. The shop opens when the owner makes the password | Before launch |
| First month free | The admin can set an end date, but nothing says it is a free month | The end date sets itself to 30 days. One free month for each shop and phone number, and a phone message and an email 7 days before it ends. Drawn in part | Before launch |
| Owner without an email | Not possible, because the link goes by email | The admin helps the owner make one during the call | Before launch |

### The two plans

There are two plans, Basic and Premium. Everything a small shop needs every day is in Basic. Premium is for bigger shops.

|  | Basic | Premium |
| --- | --- | --- |
| Price a month | 300 ETB | 600 ETB |
| People | 3 | 15 |
| Products | 500 | 5,000 |
| Sell, receipts, QR stickers, scanning and sharing | Yes | Yes |
| telebirr, bank, payment photos and cash checking | Yes | Yes |
| Stock, running-low messages and the evening summary | Yes | Yes |
| Shop page and keep it for me | Yes | Yes |
| Expenses and profit | Yes | Yes |
| Staff permissions and who did what | Yes | Yes |
| Reports | Today, week and month | Also 3 months and year |
| Save reports as a file for an accountant | No | Yes |
| Customer list | No | Yes |
| Add many products at once from a file | No | Yes |

**The first month is free** on both plans. If the owner does not pay after it, the shop can no longer sell and buyers no longer see it, but the owner can still look at everything. Nothing is deleted, and paying later opens the shop again.

**Safety is never an extra.** Checking payments, staff permissions and the log stay in Basic, because a small shop can lose money too. Year reports are only hidden in Basic, so they appear at once if the shop moves to Premium.

**Why these prices.** Similar Ethiopian apps show these monthly prices on their own sites:

- [Suke](https://www.suke.et/): 399, 599 and 960 ETB, with the first 30 days free
- [Bileh Tracker](https://www.bileh.com/en): free for 20 products, then 400 and 600 ETB
- [Hulu Tracker](https://hulutrack.pro.et/): 1,000 and 2,500 ETB
- [Shega](https://afran.et/): from 2,500 ETB

Basic is below the cheapest paid plan in this list. Check that 300 ETB still covers your hosting and the time you spend on calls.

### The three plans in the code today

| Plan | Price a month | People | Products | What is missing in it |
| --- | --- | --- | --- | --- |
| Basic | 250 ETB | 3 | 100 | Expenses, the profit report, and limits for each staff member |
| Standard | 500 ETB | 8 | 500 | Limits for each staff member |
| Business | 900 ETB | 25 | 5,000 | The home page says it is for shops with many branches, but branches do not exist yet |

The two new plans replace these three. A shop that already paid keeps its plan until the end date, then chooses Basic or Premium. The names, prices and limits are written in the code, so changing them later needs the plan screen for the site admin.

## Before you open the site

Tick each one on the live site with a test shop.

- [ ] Ask for a shop as a new owner, call, open it with a free month, and sign in. Then let the free month end, and save a payment
- [ ] Share a product from a staff phone and from a signed-out phone, and open its link from the message
- [ ] Close a day and check that the evening summary shows the same numbers as the report
- [ ] Send one message to two test shops, and check that neither can see the other’s email
- [ ] Sell with cash, telebirr and bank, and see all three in the report
- [ ] Mark one payment as arrived and one as a problem
- [ ] Start and close a day with a refund and an expense in it
- [ ] Print QR stickers on real paper and scan them with a cheap phone
- [ ] Share a product to Telegram and Facebook and see its photo
- [ ] Sign in as a seller and check that hidden pages stay hidden
- [ ] Keep an item, let the 2 hours pass, and see the stock return
- [ ] Receive a running-low message on Android and on iPhone
- [ ] Reset a password with a real email
- [ ] Turn off the internet during a sale and see what happens
- [ ] Check that timed jobs run on the hosting
- [ ] Make a backup, then bring the data and photos back in another place
- [ ] Let one plan end and see what the owner and buyers see
- [ ] Have a native speaker read the Amharic and Afaan Oromo
- [ ] Watch two real shop owners use it without help
