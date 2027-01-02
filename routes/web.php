<?php

use App\Http\Controllers\Auth\AccountController;
use App\Http\Controllers\Auth\InvitationController;
use App\Http\Controllers\Auth\RecoveryController;
use App\Http\Controllers\Auth\SessionController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\KeepController;
use App\Http\Controllers\OtpController;
use App\Http\Controllers\Platform\MessageController;
use App\Http\Controllers\Platform\RequestController;
use App\Http\Controllers\Platform\ShopController;
use App\Http\Controllers\ProductMediaController;
use App\Http\Controllers\PublicPageController;
use App\Http\Controllers\Shop\ActivityController;
use App\Http\Controllers\Shop\AlertController;
use App\Http\Controllers\Shop\CatalogController;
use App\Http\Controllers\Shop\CatalogImportController;
use App\Http\Controllers\Shop\DirectoryResourceController;
use App\Http\Controllers\Shop\InventoryController;
use App\Http\Controllers\Shop\KeptController;
use App\Http\Controllers\Shop\MoneyController;
use App\Http\Controllers\Shop\OfflineController;
use App\Http\Controllers\Shop\OldPhotoController;
use App\Http\Controllers\Shop\PaymentController;
use App\Http\Controllers\Shop\PortalController;
use App\Http\Controllers\Shop\ReceiptController;
use App\Http\Controllers\Shop\ReturnsController;
use App\Http\Controllers\Shop\SalesController;
use App\Http\Controllers\Shop\ShopRecordsController;
use App\Http\Controllers\Shop\StaffController;
use App\Http\Controllers\Shop\StockCountController;
use App\Http\Controllers\ShopPictureController;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RequireOfflineSelling;
use App\Http\Middleware\ShowPlanEnded;
use Illuminate\Support\Facades\Route;

Route::get('/offline-sell', fn () => view('app', ['page' => ['component' => 'Offline/Sell', 'props' => ['errors' => (object) [], 'offlineSelling' => true], 'url' => '/offline-sell', 'version' => app(HandleInertiaRequests::class)->version(request())]]))
    ->middleware(RequireOfflineSelling::class)->name('offline.shell');
// Proof that the server itself answers, not just the phone's Wi-Fi. No session: it is asked often.
Route::get('/ping', fn () => response()->noContent())->withoutMiddleware('web')->middleware(RequireOfflineSelling::class)->name('ping');
Route::get('/media/products/{id}', [ProductMediaController::class, 'publicImage'])->whereNumber('id')->name('public.product-image');
Route::get('/media/products/{id}/share.jpg', [ProductMediaController::class, 'publicShareImage'])->whereNumber('id')->name('public.product-share-image');

Route::get('/media/products/{id}/card.jpg', [ProductMediaController::class, 'publicCard'])->whereNumber('id')->name('public.product-card');
Route::get('/media/shops/{id}/picture.jpg', [ShopPictureController::class, 'publicImage'])->whereNumber('id')->name('public.shop-picture');

Route::get('/', [HomeController::class, 'index'])->name('home');

Route::controller(PublicPageController::class)->group(function (): void {
    Route::get('/about', 'about')->name('public.about');
    Route::get('/contact', 'contact')->name('public.contact');
    Route::get('/privacy', 'privacy')->name('public.privacy');
    Route::get('/apply', 'apply')->name('public.apply');
    Route::post('/apply', 'request')->middleware('throttle:shop.apply')->name('public.apply.store');
});
// Old links and shared messages still point here.
Route::permanentRedirect('/prices', '/contact');
Route::controller(KeepController::class)->group(function (): void {
    Route::get('/shops/{shop}/products/{item}/keep', 'create')->whereNumber(['shop', 'item'])->name('public.keep');
    Route::post('/shops/{shop}/products/{item}/keep', 'store')->whereNumber(['shop', 'item'])->middleware('throttle:keep')->name('public.keep.store');
    Route::get('/kept/{token}', 'show')->where('token', '[A-Za-z0-9]{40}')->name('public.kept');
    Route::post('/kept/{token}/cancel', 'cancel')->where('token', '[A-Za-z0-9]{40}')->middleware('throttle:keep')->name('public.kept.cancel');
});

Route::get('/shops/{shop}', [HomeController::class, 'profile'])->whereNumber('shop')->name('directory.shop');
Route::get('/shops/{shop}/products/{item}', [HomeController::class, 'profile'])->whereNumber(['shop', 'item'])->name('directory.product');

Route::post('/otp/send', [OtpController::class, 'send'])->middleware('throttle:otp.send')->name('otp.send');
Route::post('/otp/verify', [OtpController::class, 'verify'])->middleware('throttle:otp.verify')->name('otp.verify');

Route::middleware('guest')->group(function (): void {
    Route::get('/login', [SessionController::class, 'create'])->name('login');
    Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:account.login');
    Route::get('/forgot-password', [RecoveryController::class, 'create'])->name('password.request');
    Route::post('/forgot-password', [RecoveryController::class, 'store'])->middleware('throttle:account.recovery');
    Route::get('/reset-password', [RecoveryController::class, 'edit'])->name('password.reset');
    Route::post('/reset-password', [RecoveryController::class, 'update'])->middleware('throttle:account.reset');
});
Route::middleware('auth')->group(function (): void {
    Route::post('/logout', [SessionController::class, 'destroy'])->name('logout');
    Route::get('/account/verify-email', [AccountController::class, 'verification'])->name('verification.notice');
    Route::post('/account/verification-code', [AccountController::class, 'send'])->middleware('throttle:otp.send')->name('verification.send');
    Route::post('/account/verify-email', [AccountController::class, 'verify'])->middleware('throttle:otp.verify')->name('verification.verify');
    Route::get('/account', [AccountController::class, 'show'])->middleware('verified')->name('account.show');
    Route::post('/account/name', [AccountController::class, 'name'])->middleware(['verified', 'throttle:account.reset'])->name('account.name');
    Route::post('/account/password', [AccountController::class, 'password'])->middleware(['verified', 'throttle:account.reset'])->name('account.password');
    Route::post('/account/phone', [AccountController::class, 'phone'])->middleware(['verified', 'throttle:account.reset'])->name('account.phone');
    Route::post('/account/password-link', [AccountController::class, 'passwordLink'])->middleware(['verified', 'throttle:account.recovery'])->name('account.password-link');
    Route::post('/account/sign-out-others', [AccountController::class, 'signOutOthers'])->middleware(['verified', 'throttle:account.reset'])->name('account.sign-out-others');
});

Route::middleware('guest')->group(function (): void {
    Route::get('/invitation', [InvitationController::class, 'show'])->name('invitation.show');
    Route::post('/invitation', [InvitationController::class, 'store'])->middleware('throttle:account.reset')->name('invitation.accept');
    Route::post('/invitation/who', [InvitationController::class, 'peek'])->middleware('throttle:account.reset')->name('invitation.who');
});
Route::middleware(['auth', 'verified', 'platform', 'can:platform.tenants.manage'])->prefix('platform')->name('platform.')->group(function (): void {
    Route::get('/', [ShopController::class, 'overview'])->name('overview');
    Route::get('/activity', [ShopController::class, 'activity'])->name('activity');
    Route::controller(MessageController::class)->group(function (): void {
        Route::get('/write', 'create')->name('write');
        Route::post('/write', 'store')->middleware('throttle:administration.write')->name('write.store');
        Route::get('/write/{message}', 'show')->whereNumber('message')->name('write.show');
        Route::post('/write/{message}/again', 'again')->whereNumber('message')->middleware('throttle:administration.write')->name('write.again');
    });
    Route::get('/requests', [RequestController::class, 'index'])->name('requests.index');
    Route::get('/requests/{shopRequest}', [RequestController::class, 'show'])->whereNumber('shopRequest')->name('requests.show');
    Route::post('/requests/{shopRequest}/open', [RequestController::class, 'open'])->whereNumber('shopRequest')->name('requests.open')->middleware('throttle:administration.write');
    Route::post('/requests/{shopRequest}/decline', [RequestController::class, 'decline'])->whereNumber('shopRequest')->name('requests.decline')->middleware('throttle:administration.write');
});

Route::prefix('platform/shops')->name('platform.shops.')->middleware(['auth', 'verified', 'platform', 'can:platform.tenants.manage'])->group(function (): void {
    Route::get('/', [ShopController::class, 'index'])->name('index');
    Route::get('/create', [ShopController::class, 'create'])->name('create');
    Route::post('/', [ShopController::class, 'store'])->name('store')->middleware('throttle:administration.write');
    Route::get('/{tenant}', [ShopController::class, 'show'])->name('show');
    Route::post('/{tenant}/status', [ShopController::class, 'status'])->name('status')->middleware('throttle:administration.write');
    Route::post('/{tenant}/plan', [ShopController::class, 'plan'])->name('plan')->middleware('throttle:administration.write');
    Route::post('/{tenant}/payments', [ShopController::class, 'pay'])->name('pay')->middleware('throttle:administration.write');
    Route::post('/{tenant}/owner-email', [ShopController::class, 'ownerEmail'])->name('owner-email')->middleware('throttle:administration.write');
    Route::post('/{tenant}/owner-invitation', [ShopController::class, 'invitation'])->name('invitation')->middleware('throttle:administration.write');
});
Route::prefix('shop')->name('shop.')->middleware(['auth', 'verified', 'tenant'])->group(function (): void {
    Route::get('/', [PortalController::class, 'index'])->name('home');
    Route::controller(ShopPictureController::class)->group(function (): void {
        Route::get('/page/picture', 'show')->name('page.picture');
        Route::post('/page/picture', 'store')->middleware('throttle:administration.write')->name('page.picture.store');
        Route::delete('/page/picture', 'destroy')->middleware('throttle:administration.write')->name('page.picture.delete');
    });
    Route::get('/settings/returns', [ReturnsController::class, 'settings'])->name('returns.settings');
    Route::post('/settings/returns', [ReturnsController::class, 'save']);
    Route::get('/returns', [ReturnsController::class, 'index'])->name('returns.index');
    Route::post('/returns/quote/{id}', [ReturnsController::class, 'quote'])->whereNumber('id');
    Route::post('/returns/{action}/{id}', [ReturnsController::class, 'act'])->whereIn('action', ['request', 'edit', 'approve', 'post', 'refund', 'finish'])->whereNumber('id');
    Route::controller(ShopRecordsController::class)->group(function (): void {
        Route::get('/customers', 'customers')->name('customers.index');
        Route::get('/customers/lookup', 'customers')->name('customers.lookup');
        Route::get('/customers/export', 'customers')->name('customers.export');
        Route::post('/customers/{id?}', 'customer')->whereNumber('id');
        Route::get('/expenses', 'expenses')->name('expenses.index');
        Route::post('/expenses/{id?}', 'expense')->whereNumber('id');
        Route::get('/reports', 'reports')->name('reports.index');
        Route::get('/reports/export', 'reports')->name('reports.export');
    });
    Route::prefix('payments')->name('payments.')->controller(PaymentController::class)->group(function (): void {
        Route::get('/', 'index')->name('index');
        Route::post('/checkers', 'checkers')->name('checkers');
        Route::get('/{sale}', 'show')->whereNumber('sale')->name('show');
        Route::get('/{sale}/photo', 'photo')->whereNumber('sale')->name('photo');
        Route::post('/{sale}/photo', 'upload')->whereNumber('sale')->name('upload');
        Route::post('/{sale}/check', 'check')->whereNumber('sale')->name('check');
        Route::post('/{sale}/resolve', 'resolve')->whereNumber('sale')->name('resolve');
        Route::post('/{sale}/undo', 'undo')->whereNumber('sale')->name('undo');
    });
    Route::controller(OfflineController::class)->name('offline.')->middleware(RequireOfflineSelling::class)->group(function (): void {
        Route::get('/offline', 'index')->name('index');
        Route::get('/offline/pack', 'priceList')->name('pack');
        Route::post('/offline/sales', 'receive')->name('receive');
        Route::post('/offline/fixers', 'fixers')->name('fixers');
        Route::post('/offline/{record}/accept', 'accept')->whereNumber('record')->name('accept');
        Route::post('/offline/{record}/seen', 'seen')->whereNumber('record')->name('seen');
        Route::post('/shortages/{shortage}/take', 'take')->whereNumber('shortage')->name('take');
    });
    Route::get('/money', [MoneyController::class, 'index'])->name('money.index');
    Route::post('/money/owner/{id?}', [MoneyController::class, 'owner'])->whereNumber('id')->name('money.owner');
    Route::prefix('sales')->name('sales.')->controller(SalesController::class)->group(function (): void {
        Route::get('/', 'index')->name('index');
        Route::get('/lookup', 'lookup')->name('lookup');
        Route::get('/scan', 'scan')->name('scan');
        Route::get('/cash', 'cash')->name('cash');
        Route::get('/history', 'history')->name('history');
        Route::post('/quote', 'quote')->name('quote');
        Route::post('/checkout', 'post')->name('post');
        Route::get('/drawer/{id}', 'entries')->whereNumber('id')->name('entries');
        Route::post('/drawer/{action}', 'drawer')->whereIn('action', ['till.create', 'cash.open', 'cash.close', 'cash.review', 'cash.in', 'cash.out'])->name('drawer');
        Route::get('/{id}', 'receipt')->whereNumber('id')->name('receipt');
    });
    Route::get('/inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::get('/inventory/{product}', [InventoryController::class, 'show'])->name('inventory.show');
    Route::get('/inventory/{product}/correct', [InventoryController::class, 'correct'])->name('inventory.correct');
    Route::post('/inventory/{product}/correct', [InventoryController::class, 'saveCorrection'])->middleware('throttle:administration.write');
    Route::get('/products/{product}/stock', [InventoryController::class, 'restock'])->name('products.stock');
    Route::post('/products/{product}/stock', [InventoryController::class, 'saveRestock'])->name('products.stock.save')->middleware('throttle:administration.write');
    Route::get('/stock-movements', [InventoryController::class, 'movements'])->name('movements.index');
    Route::get('/receipts', [ReceiptController::class, 'index'])->name('receipts.index');
    Route::get('/receipts/create', [ReceiptController::class, 'create'])->name('receipts.create');
    Route::post('/receipts', [ReceiptController::class, 'store'])->name('receipts.store')->middleware('throttle:administration.write');
    Route::get('/receipts/lookup/{kind}', [ReceiptController::class, 'lookup'])->whereIn('kind', ['products', 'suppliers'])->name('receipts.lookup');
    Route::get('/receipts/{receipt}/edit', [ReceiptController::class, 'edit'])->name('receipts.edit');
    Route::patch('/receipts/{receipt}', [ReceiptController::class, 'update'])->name('receipts.update')->middleware('throttle:administration.write');
    Route::post('/receipts/{receipt}/cancel', [ReceiptController::class, 'cancel'])->name('receipts.cancel')->middleware('throttle:administration.write');
    Route::get('/receipts/{receipt}', [ReceiptController::class, 'show'])->name('receipts.show');
    Route::post('/receipts/{receipt}/post', [ReceiptController::class, 'post'])->name('receipts.post')->middleware('throttle:administration.write');
    Route::get('/receipts/{receipt}/fix', [ReceiptController::class, 'fix'])->name('receipts.fix');
    Route::post('/receipts/{receipt}/fix', [ReceiptController::class, 'saveFix'])->name('receipts.fix.save')->middleware('throttle:administration.write');
    Route::get('/stock-counts', [StockCountController::class, 'index'])->name('counts.index');
    Route::post('/stock-counts', [StockCountController::class, 'store'])->name('counts.store')->middleware('throttle:administration.write');
    Route::get('/stock-counts/{count}', [StockCountController::class, 'show'])->name('counts.show');
    Route::post('/stock-counts/{count}/submit', [StockCountController::class, 'submit'])->name('counts.submit')->middleware('throttle:administration.write');
    Route::post('/stock-counts/{count}/review', [StockCountController::class, 'review'])->name('counts.review')->middleware('throttle:administration.write');
    Route::get('/settings', [PortalController::class, 'edit'])->name('settings');
    Route::patch('/settings', [PortalController::class, 'update'])->name('settings.update')->middleware('throttle:administration.write');
    Route::get('/settings/tools', [PortalController::class, 'tools'])->name('tools');
    Route::patch('/settings/tools', [PortalController::class, 'saveTool'])->name('tools.save')->middleware('throttle:administration.write');
    Route::get('/activity', [ActivityController::class, 'index'])->name('activity');
    Route::controller(AlertController::class)->group(function (): void {
        Route::get('/alerts', 'index')->name('alerts');
        Route::post('/alerts/phone', 'subscribe')->middleware('throttle:administration.write')->name('alerts.phone');
        Route::delete('/alerts/phone', 'unsubscribe')->middleware('throttle:administration.write')->name('alerts.phone.off');
        Route::get('/summary', 'summary')->name('summary');
        Route::post('/summary/setting', 'setting')->middleware('throttle:administration.write')->name('summary.setting');
    });
    Route::get('/payments/old', [OldPhotoController::class, 'index'])->name('payments.old');
    Route::get('/payments/old/{month}/copies', [OldPhotoController::class, 'copies'])->where('month', '[0-9]{4}-[0-9]{2}')->name('payments.copies');
    Route::get('/page', [PortalController::class, 'page'])->name('page');
    Route::get('/kept', [KeptController::class, 'index'])->name('kept.index');
    Route::post('/kept/{keep}/back', [KeptController::class, 'putBack'])->whereNumber('keep')->name('kept.back');
    Route::get('/staff', [StaffController::class, 'index'])->name('staff.index');
    Route::get('/staff/add', [StaffController::class, 'create'])->name('staff.create');
    Route::get('/staff/{staff}', [StaffController::class, 'show'])->name('staff.show');
    Route::post('/staff', [StaffController::class, 'store'])->name('staff.store')->middleware('throttle:administration.write');
    Route::patch('/staff/{staff}', [StaffController::class, 'update'])->name('staff.update')->middleware('throttle:administration.write');
    Route::post('/staff/{staff}/invitation', [StaffController::class, 'invitation'])->name('staff.invitation')->middleware('throttle:administration.write');
    Route::prefix('products')->name('products.')->controller(CatalogController::class)->group(function (): void {
        Route::get('/', 'index')->name('index');
        Route::get('/create', 'create')->name('create')->middleware(ShowPlanEnded::class.':catalog.manage');
        Route::post('/', 'store')->name('store')->middleware(['throttle:administration.write', ShowPlanEnded::class.':catalog.manage']);
        Route::post('/add', 'add')->name('add')->middleware(['throttle:administration.write', ShowPlanEnded::class.':catalog.manage']);
        Route::get('/stickers', 'stickers')->name('stickers');
        Route::get('/{product}', 'show')->name('show');
        Route::get('/{product}/label', 'label')->name('label');
        Route::get('/{product}/preview', 'preview')->name('preview');
        Route::patch('/{product}/publication', 'publication')->name('publication')->middleware('throttle:administration.write');
        Route::get('/{product}/edit', 'edit')->name('edit');
        Route::patch('/{product}', 'update')->name('update')->middleware('throttle:administration.write');
        Route::post('/{product}/lifecycle', 'lifecycle')->name('lifecycle')->middleware('throttle:administration.write');
        Route::get('/{product}/image', [ProductMediaController::class, 'show'])->name('image');
        Route::get('/{product}/thumb', [ProductMediaController::class, 'thumbnail'])->name('thumb');
        Route::post('/{product}/image', [ProductMediaController::class, 'store'])->name('image.store')->middleware('throttle:administration.write');
        Route::delete('/{product}/image', [ProductMediaController::class, 'destroy'])->name('image.delete')->middleware('throttle:administration.write');
    });
    foreach (['categories' => 'category', 'suppliers' => 'supplier'] as $path => $parameter) {
        Route::prefix($path)->name($path.'.')->controller(DirectoryResourceController::class)->group(function () use ($parameter): void {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->name('store')->middleware('throttle:administration.write');
            Route::patch('/{'.$parameter.'}', 'update')->name('update')->middleware('throttle:administration.write');
            Route::post('/{'.$parameter.'}/lifecycle', 'lifecycle')->name('lifecycle')->middleware('throttle:administration.write');
        });
    }
    Route::prefix('catalog-imports')->name('imports.')->controller(CatalogImportController::class)->group(function (): void {
        Route::get('/', 'index')->name('index');
        Route::get('/template', 'download')->name('template');
        Route::get('/export', 'download')->name('export');
        Route::post('/preview', 'preview')->name('preview')->middleware('throttle:administration.write');
        Route::post('/{preview}/commit', 'commit')->name('commit')->middleware('throttle:administration.write');
    });

});
