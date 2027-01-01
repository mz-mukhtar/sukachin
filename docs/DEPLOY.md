# Deploying on cPanel

> **Warning: upgrading an old database switches every account off and takes away admin rights.**
> This happens when these two migrations have not run yet:
>
> - `2026_11_15_000052_add_account_security_and_recovery_links` switches off **every** account.
> - `2026_11_15_004222_add_shop_administration_and_invitation_state` leaves **nobody** as site admin.
>
> Check before you upgrade, on the server, in the installed folder:
>
> ```bash
> php artisan migrate:status | grep -E '000052|004222'
> ```
>
> If both say **Ran**, accounts are not affected. The last build reported working on the host (`d394e58`) includes both.
> If either says **Pending**, read [After upgrading an old database](#after-upgrading-an-old-database) first.

The database steps (migrate, recovery, restore) were tested on a local machine with MariaDB. None of this has been run on a cPanel host. In the commands, `php` means the host's PHP 8.4.1 or later, often `/opt/cpanel/ea-php84/root/usr/bin/php`.

## What the host needs

- 64-bit PHP 8.4.1 or later (8.x) with ctype, curl, dom, fileinfo, filter, hash, json, libxml, mbstring, openssl, pcre, PDO, pdo_mysql, session, tokenizer and xml. PHP must be allowed to run programs.
- ImageMagick (`magick` or `convert`) with PNG, JPEG and WebP.
- MariaDB 10.11 or 11.4, InnoDB, a utf8mb4 database.
- HTTPS, an SMTP account for sending email, and cron.
- Terminal or SSH. Without it you can only do a new install with the [web installer](#new-site-without-a-terminal).

## 1. Back up

Do this before every change. Keep the files outside every web folder.

```bash
APP=/home/ACCOUNT/private/ethionext-shop
php $APP/artisan down
mariadb-dump --single-transaction --no-tablespaces -u DB_USER -p DB_NAME > ~/backup/database.sql
tar -czf ~/backup/storage.tgz -C $APP storage/app
cp $APP/.env ~/backup/env
cp $APP/.shop-settings.json ~/backup/ 2>/dev/null   # only on sites set up with the web installer
```

`down` shows visitors a maintenance page. It ends when you switch to the new folder (step 5), or when you run `php artisan up`.

(`mysqldump` works if `mariadb-dump` is missing.) Without `.env` and its `APP_KEY`, a restored database cannot be used properly.

## 2. Settings (`.env`)

Keep your existing file when upgrading. Never change `APP_KEY` on a live site. The names:

| Group | Keys |
| --- | --- |
| App | `APP_NAME`, `APP_ENV` (`production`), `APP_KEY`, `APP_DEBUG` (`false`), `APP_URL` (the HTTPS address) |
| Database | `DB_CONNECTION` (`mariadb` or `mysql`), `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` |
| Sessions and cache | `SESSION_DRIVER` (`database`), `SESSION_SECURE_COOKIE` (`true`), `SESSION_ENCRYPT`, `CACHE_STORE` (`database`), `QUEUE_CONNECTION` (`sync`) |
| Logs | `LOG_CHANNEL`, `LOG_LEVEL` |
| Email | `MAIL_MAILER` (`smtp`), `MAIL_SCHEME`, `MAIL_REQUIRE_TLS`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `MAIL_PER_MINUTE` |
| Shop | `CATALOG_IMAGE_BINARY` (full path to `magick` or `convert`), `HELP_PHONE`, `PAY_DETAILS`, `OFFLINE_SELLING` |
| Phone messages | `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`, `PUSH_SUBJECT` (`mailto:` your address) |

With `APP_ENV=production`, account emails are only sent when `APP_URL` starts with `https://`.

**Sites set up with the web installer** also have `.shop-settings.json` in the app folder. It holds the database, email, site name, address and image tool settings, and **wins over `.env`**. Carry it over with `.env`.

## 3. Build the package

On your own computer, not the host. Needs Git, Python 3.11 or later, Composer 2, PHP with pdo_mysql, and Node 24.

```bash
python3 docs/operations/build-cpanel-release.py --commit main --output release-artifacts
cd release-artifacts && sha256sum -c *.zip.sha256
```

It builds only committed files, with production PHP packages and compiled screens. Demo data, tests and `.env` are left out.

## 4. Upload

1. Upload the `.zip` and extract it into a **new** folder outside every web folder, for example `/home/ACCOUNT/private/new/`. It creates `ethionext-shop/`.
2. Copy `.env`, `.shop-settings.json` (if present) and `storage/app` from the old folder into the new one.
3. Make sure PHP can write to `storage/` and `bootstrap/cache/`.

For a new site, start with `.env` from the list above and run `php artisan key:generate` once.

The domain must point at `ethionext-shop/public`. If cPanel does not let you change it, copy **everything** in `public/` (including hidden files, `sw.js`, `messages-sw.js`, `manifest.webmanifest` and `icons/`) into the web folder, and replace the web copy of `index.php` with:

```php
<?php

require '/home/ACCOUNT/private/ethionext-shop/public/index.php';
```

Keep any PHP handler or access rules the host put in the web folder's `.htaccess`.

## 5. Migrate and switch over

Run these in the **new** folder while the old one is still down. For a new site, run them and stop there; there is nothing to swap.

```bash
php artisan config:clear
php artisan migrate --force
php artisan db:seed --class=SubscriptionPlanSeeder --force
```

Then swap the folders, so the path the domain and cron use stays the same:

```bash
cd /home/ACCOUNT/private
mv ethionext-shop ethionext-shop-old
mv new/ethionext-shop ethionext-shop
```

With a separate web folder, copy the new `public/` files there again (keep your `index.php`).

**What an upgrade changes in the plans:** there is now one plan with everything (15 people, 5,000 products). Shops that were on Basic or Premium move to it and keep their end dates. Shops on an older plan keep it until you record a payment or save a new end date.

## 6. Phone message keys (once)

```bash
php artisan messages:keys
```

Paste the two printed lines into `.env` and set `PUSH_SUBJECT`. Keep the private key secret. New keys turn every phone off.

## 7. Cron

One line, every minute:

```text
* * * * * /path/to/php /home/ACCOUNT/private/ethionext-shop/artisan schedule:run >> /dev/null 2>&1
```

`php artisan schedule:list` shows `shop:tasks`. Without cron there are no evening summaries, plan warnings, admin emails or photo archiving.

## 8. First site admin (new sites only)

```bash
php artisan platform:bootstrap-admin 'you@example.com' 'Your Name' --confirm-new-platform
```

It asks for a password (12 characters or more, upper and lower case, a number and a symbol). Sign in and confirm your email with the code that arrives.

## 9. Check

- `php artisan migrate:status` shows everything as **Ran**.
- `https://your-site/up` answers.
- `https://your-site/.env` and `/vendor/autoload.php` are not readable.
- You can sign in, and the admin pages open.
- A product photo uploads.
- "Forgot password" delivers a real email.
- A buyer page shows products.
- `php artisan accounts:check-phones` lists no shared numbers.

Then work through the list in [STATUS.md](STATUS.md#before-opening-to-shops).

## Roll back

Migrations only go forward. To go back, restore the backup from step 1. **Anything recorded since the backup is lost.**

1. `php artisan down`.
2. In cPanel, create a new **empty** database (or delete every table in the old one), and give the database user access.
3. `mariadb -u DB_USER -p NEW_DB < ~/backup/database.sql`
4. Put the old folder back: `mv ethionext-shop ethionext-shop-failed && mv ethionext-shop-old ethionext-shop`. Point `DB_DATABASE` at the restored database.
5. If `storage/app` changed, restore it from `storage.tgz`.
6. Put the old `public/` files back if you use a separate web folder, then `php artisan up`.

## After upgrading an old database

Accounts, passwords, shops, products and sales are all still there, but:

- nobody can sign in, and "Forgot password" sends nothing,
- there is no site admin,
- shops have no plan, so they are closed and hidden from buyers,
- old stock cannot be sold or added to,
- old sales and expenses do not appear in Past sales or Reports (they stay in the database).

To recover:

**1. Make a new site admin**, with an email address that no account uses yet (the old admin's address is refused):

```bash
php artisan platform:bootstrap-admin 'new-admin@example.com' 'Your Name' --confirm-new-platform
```

Sign in and confirm the email. Email sending must work.

**2. Switch the shop accounts back on.** In phpMyAdmin, look first, and only switch on people you know should still have access:

```sql
SELECT id, tenant_id, role, name, email FROM users ORDER BY tenant_id, role;

UPDATE users SET is_active = 1 WHERE email IN ('owner@their-shop.example', 'seller@their-shop.example');
```

Then run this once. It lets owners switch those people off and on again later:

```sql
INSERT INTO staff_invitations (tenant_id, user_id, email, role, status, expires_at, accepted_at, created_at, updated_at)
SELECT u.tenant_id, u.id, LOWER(u.email), u.role, 'accepted', NOW(), NOW(), NOW(), NOW() FROM users u
WHERE u.is_active = 1 AND u.tenant_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM staff_invitations i WHERE i.user_id = u.id);
```

Leave the old admin account off.

**3. Give each shop a plan:** Shops → open the shop → More about this shop → Assign plan.

**4. Tell each person** to sign in with their old password, or use "Forgot password".

**5. Stock:** each old item must be added again as a new product, with a photo, the counted quantity and what was paid. Then open the old item and choose "Stop selling this product".

## New site without a terminal

For an **empty** database only. Never use it on a site with data.

1. In cPanel, make an empty utf8mb4 database and user, a subdomain with HTTPS, and turn on **Directory Privacy** for its web folder. The installer refuses to run without both.
2. Upload and extract the package as in step 4.
3. In File Manager, create `storage/app/setup-secret` containing at least 32 random characters, with permissions `0600`.
4. Open the site. It goes to `/setup`; follow the screens. It checks the host, the database and a test email, creates the site admin and closes itself.
5. Then do steps 6, 7 and 9 above. Step 6 needs `messages:keys`; without a terminal, run it on your computer and paste the two lines into `.env`.

If the host's ImageMagick is in an unusual place, put its full path in `storage/app/setup-image-path` (permissions `0600`). If setup stops part way, reopen it with the same files; do not delete tables. More detail is in the [archived installer guide](archive/operations/WEB_INSTALLER.md).
