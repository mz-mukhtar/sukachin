<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/**
 * Every job against every shop page and action, and one shop against another's records.
 * O owner, M manager, C cashier, S storekeeper, A accountant: the letters are the jobs that may.
 */
class JobAccessMatrixTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    private const JOBS = ['O' => 'owner', 'M' => 'manager', 'C' => 'cashier', 'S' => 'storekeeper', 'A' => 'accountant'];

    private const TABLES = ['users', 'products', 'categories', 'suppliers', 'customers', 'inventory_receipts', 'inventory_batches', 'inventory_batch_items', 'stock_movements', 'stock_counts', 'stock_corrections', 'delivery_fixes', 'delivery_fix_lots',
        'sales', 'sale_lines', 'sale_payments', 'payment_events', 'payment_photos', 'cash_tills', 'cash_sessions', 'cash_entries', 'expenses', 'owner_draws', 'customer_returns', 'keeps', 'offline_sales', 'staff_invitations', 'shop_activity', 'tenant_operations'];

    private function png(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('pixel.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAD0lEQVR4nGNgaHAAIQgFABQOAwFgC3rWAAAAAElFTkSuQmCC'));
    }

    /** One shop with something of every kind in it. @return array<string, mixed> */
    private function shop(): array
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $seller = $this->staff($owner);
        $this->loginAs($owner);
        $this->post('/shop/products/'.$item->id.'/image', ['image' => $this->png(), 'lock_version' => 1])->assertRedirect();
        $this->post('/shop/page/picture', ['image' => $this->png()])->assertRedirect();
        $category = $this->withinTenant($owner->tenant, fn () => Category::factory()->create())->id;
        $supplier = $this->withinTenant($owner->tenant, fn () => Supplier::factory()->create())->id;
        $customer = DB::table('customers')->insertGetId(['tenant_id' => $owner->tenant_id, 'name' => 'Regular', 'created_at' => now(), 'updated_at' => now()]);

        $session = $this->open($owner, $seller);
        $cashSale = $this->pay($session, $item);
        $problemSale = $this->pay($session, $item, 'telebirr');
        $arrivedSale = $this->pay($session, $item, 'bank');
        $this->loginAs($owner);
        $this->post('/shop/payments/'.$problemSale.'/photo', ['operation_key' => (string) Str::uuid(), 'photo' => $this->screenshot()])->assertOk();
        $this->act('payments/'.$problemSale.'/check', ['answer' => 'problem'])->assertOk();
        $this->act('payments/'.$arrivedSale.'/check', ['answer' => 'arrived'])->assertOk();

        $expense = $this->act('expenses', ['title' => 'Taxi', 'reason' => 'Taxi', 'amount' => '5', 'date' => now('Africa/Addis_Ababa')->toDateString(), 'source' => 'other'])->json('id');
        $draw = $this->act('money/owner', ['amount' => '1', 'reason' => 'Me', 'source' => 'other'])->json('id');
        $receipt = ['supplier_id' => $supplier, 'received_date' => '2026-12-01', 'transport_total' => '0', 'labor_total' => '0',
            'lines' => [['product_id' => $item->id, 'unit' => 'pcs', 'quantity' => '1', 'unit_purchase_cost' => '40', 'stock_status' => 'saleable']]];
        $this->post('/shop/receipts', $receipt + ['operation_key' => (string) Str::uuid()])->assertRedirect();
        $draft = DB::table('inventory_receipts')->where('tenant_id', $owner->tenant_id)->where('status', 'draft')->value('id');
        $this->post('/shop/stock-counts', ['products' => [$item->id]])->assertRedirect();
        $count = DB::table('stock_counts')->where('tenant_id', $owner->tenant_id)->value('id');
        $line = DB::table('sale_lines')->where('sale_id', $cashSale)->value('id');
        $return = $this->act('returns/request/'.$cashSale, ['session' => $session, 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]])->assertOk()->json('id');
        $this->act('returns/approve/'.$return, ['version' => 1])->assertOk();
        $this->post('/shop/staff', ['name' => 'Waiting', 'email' => 'waiting'.$owner->id.'@example.test', 'role' => 'cashier'])->assertRedirect();
        $invited = User::query()->where('email', 'waiting'.$owner->id.'@example.test')->value('id');

        // A sale sent from a phone for more than there was, so there is one to look at and stock to settle.
        $list = $this->getJson('/shop/offline/pack')->assertStatus(409)->json('message');
        $this->act('sales/drawer/till.create', ['name' => 'Back'])->assertOk();
        $this->act('sales/drawer/cash.open', ['amount' => '0'])->assertOk();
        $list = $this->getJson('/shop/offline/pack')->assertOk()->json('id');
        $offline = ['reference' => 'P-ABC12', 'price_list' => $list, 'sold_at' => now()->toIso8601String(), 'method' => 'cash', 'total' => '900.00', 'tender' => '900.00', 'lines' => [['product_id' => $item->id, 'quantity' => '9']]];
        $this->postJson('/shop/offline/sales', $offline + ['operation_key' => (string) Str::uuid()])->assertOk();
        $record = DB::table('offline_sales')->where('tenant_id', $owner->tenant_id)->value('id');
        $shortage = DB::table('stock_shortages')->where('tenant_id', $owner->tenant_id)->value('id');
        $closed = DB::table('cash_sessions')->where('tenant_id', $owner->tenant_id)->where('user_id', $owner->id)->value('id');
        $this->act('sales/drawer/cash.close', ['session' => $closed, 'amount' => '900'])->assertOk();

        $keep = DB::table('keeps')->insertGetId(['tenant_id' => $owner->tenant_id, 'product_id' => $item->id, 'number' => 1, 'token_hash' => hash('sha256', 'matrix'.$owner->id), 'name' => 'Hanna', 'phone' => '+251911000000',
            'device_hash' => str_repeat('a', 64), 'quantity_milli' => 1000, 'unit' => 'pcs', 'price_minor' => 10000, 'status' => 'kept', 'expires_at' => now()->addHours(2), 'created_at' => now()]);

        $posted = DB::table('inventory_receipts')->where('tenant_id', $owner->tenant_id)->where('status', 'posted')->value('id');

        return compact('posted', 'owner', 'keep', 'item', 'seller', 'category', 'supplier', 'customer', 'session', 'closed', 'cashSale', 'problemSale', 'arrivedSale', 'expense', 'draw', 'receipt', 'draft', 'count', 'line', 'return', 'invited', 'offline', 'record', 'shortage', 'list');
    }

    /**
     * Each page and action: route name => [method, address, what is sent, jobs that may].
     *
     * @param  array<string, mixed>  $s
     * @return list<array{string, string, string, array<string, mixed>, string}>
     */
    private function matrix(array $s): array
    {
        $item = $s['item']->id;
        $today = now('Africa/Addis_Ababa')->toDateString();
        $product = ['name' => 'Soap', 'sku' => 'SOAP-9', 'unit' => 'pcs', 'selling_price' => '10'];
        $cart = ['session' => $s['session'], 'lines' => [['product_id' => $item, 'quantity' => '1', 'unit' => 'pcs']]];
        $back = ['session' => $s['session'], 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $s['line'], 'quantity' => '1', 'disposition' => 'resellable']]];
        $staff = ['name' => 'Renamed', 'role' => 'cashier', 'is_active' => true, 'current_password' => 'password'];
        $drawer = fn (string $action, array $data): array => ['shop.sales.drawer', 'post', 'sales/drawer/'.$action, $data];
        $csv = UploadedFile::fake()->createWithContent('list.csv', "sku,barcode,category,name,description,unit,selling_price\nCSV-1,,,From a file,,pcs,5\n");

        return [
            ['shop.home', 'get', '', [], 'OMCSA'],
            ['shop.activity', 'get', 'activity', [], 'O'],
            ['shop.settings', 'get', 'settings', [], 'O'],
            ['shop.page', 'get', 'page', [], 'O'],
            ['shop.page.picture', 'get', 'page/picture', [], 'OMCSA'],
            ['shop.alerts', 'get', 'alerts', [], 'OMCSA'],
            ['shop.alerts.phone', 'post', 'alerts/phone', ['endpoint' => 'https://fcm.googleapis.com/x', 'p256dh' => 'abc', 'auth' => 'def'], 'OMCSA'],
            ['shop.alerts.phone.off', 'delete', 'alerts/phone', ['endpoint' => 'https://fcm.googleapis.com/x'], 'OMCSA'],
            ['shop.summary', 'get', 'summary', [], 'O'],
            ['shop.summary.setting', 'post', 'summary/setting', ['send' => false], 'O'],
            ['shop.payments.old', 'get', 'payments/old', [], 'O'],
            ['shop.payments.copies', 'get', 'payments/old/2019-04/copies', [], 'O'],
            ['shop.kept.index', 'get', 'kept', [], 'OMC'],
            ['shop.kept.back', 'post', 'kept/'.$s['keep'].'/back', [], 'OMC'],
            ['shop.settings.update', 'patch', 'settings', ['name' => 'New name'], 'O'],
            ['shop.tools', 'get', 'settings/tools', [], 'O'],
            ['shop.tools.save', 'patch', 'settings/tools', ['tool' => 'customers', 'on' => false], 'O'],
            ['shop.page.picture.store', 'post', 'page/picture', ['image' => $this->png()], 'O'],
            ['shop.page.picture.delete', 'delete', 'page/picture', [], 'O'],
            ['shop.returns.settings', 'get', 'settings/returns', [], 'O'],
            ['shop.', 'post', 'settings/returns', ['mode' => 'two'], 'O'],

            ['shop.staff.index', 'get', 'staff', [], 'OM'],
            ['shop.staff.create', 'get', 'staff/add', [], 'O'],
            ['shop.staff.show', 'get', 'staff/'.$s['seller']->id, [], 'O'],
            ['shop.staff.store', 'post', 'staff', ['name' => 'New', 'email' => 'new.person@example.test', 'role' => 'cashier'], 'O'],
            ['shop.staff.update', 'patch', 'staff/'.$s['seller']->id, $staff, 'O'],
            ['shop.staff.invitation', 'post', 'staff/'.$s['invited'].'/invitation', ['action' => 'cancel', 'current_password' => 'password'], 'O'],

            ['shop.products.index', 'get', 'products', [], 'OMCSA'],
            ['shop.products.create', 'get', 'products/create', [], 'OM'],
            ['shop.products.store', 'post', 'products', $product, 'OM'],
            ['shop.products.add', 'post', 'products/add', ['name' => 'Soap', 'selling_price' => '10', 'image' => $this->png()], 'OM'],
            ['shop.products.stickers', 'get', 'products/stickers', [], 'OM'],
            ['shop.products.show', 'get', 'products/'.$item, [], 'OMCSA'],
            ['shop.products.edit', 'get', 'products/'.$item.'/edit', [], 'OM'],
            ['shop.products.update', 'patch', 'products/'.$item, $product + ['lock_version' => 2], 'OM'],
            ['shop.products.label', 'get', 'products/'.$item.'/label', [], 'OM'],
            ['shop.products.preview', 'get', 'products/'.$item.'/preview', [], 'OM'],
            ['shop.products.publication', 'patch', 'products/'.$item.'/publication', ['published' => true, 'lock_version' => 2], 'OM'],
            ['shop.products.lifecycle', 'post', 'products/'.$item.'/lifecycle', ['archived' => true, 'lock_version' => 2], 'OM'],
            ['shop.products.image', 'get', 'products/'.$item.'/image', [], 'OMCSA'],
            ['shop.products.thumb', 'get', 'products/'.$item.'/thumb', [], 'OMCSA'],
            ['shop.products.image.store', 'post', 'products/'.$item.'/image', ['image' => $this->png(), 'lock_version' => 2], 'OM'],
            ['shop.products.image.delete', 'delete', 'products/'.$item.'/image', ['lock_version' => 2], 'OM'],
            ['shop.products.stock', 'get', 'products/'.$item.'/stock', [], 'OMS'],
            ['shop.products.stock.save', 'post', 'products/'.$item.'/stock', ['quantity' => '1', 'unit_cost' => '1'], 'OMS'],

            ['shop.categories.index', 'get', 'categories', [], 'OMCSA'],
            ['shop.categories.store', 'post', 'categories', ['name' => 'Drinks'], 'OM'],
            ['shop.categories.update', 'patch', 'categories/'.$s['category'], ['name' => 'Food', 'lock_version' => 1], 'OM'],
            ['shop.categories.lifecycle', 'post', 'categories/'.$s['category'].'/lifecycle', ['archived' => true, 'lock_version' => 1], 'OM'],
            ['shop.suppliers.index', 'get', 'suppliers', [], 'OMSA'],
            ['shop.suppliers.store', 'post', 'suppliers', ['name' => 'Wholesaler'], 'OMS'],
            ['shop.suppliers.update', 'patch', 'suppliers/'.$s['supplier'], ['name' => 'Renamed', 'lock_version' => 1], 'OMS'],
            ['shop.suppliers.lifecycle', 'post', 'suppliers/'.$s['supplier'].'/lifecycle', ['archived' => true, 'lock_version' => 1], 'OMS'],
            ['shop.imports.index', 'get', 'catalog-imports', [], 'OM'],
            ['shop.imports.template', 'get', 'catalog-imports/template', [], 'OM'],
            ['shop.imports.export', 'get', 'catalog-imports/export', [], 'OM'],
            ['shop.imports.preview', 'post', 'catalog-imports/preview', ['file' => $csv], 'OM'],
            ['shop.imports.commit', 'post', 'catalog-imports/999999/commit', ['confirm' => true], 'OM'],

            ['shop.inventory.index', 'get', 'inventory', [], 'OMCSA'],
            ['shop.inventory.show', 'get', 'inventory/'.$item, [], 'OMCSA'],
            ['shop.inventory.correct', 'get', 'inventory/'.$item.'/correct', [], 'O'],
            ['shop.', 'post', 'inventory/'.$item.'/correct', ['count' => '1', 'seen' => str_repeat('a', 64), 'reason' => 'lost'], 'O'],
            ['shop.movements.index', 'get', 'stock-movements', [], 'OMCSA'],
            ['shop.receipts.index', 'get', 'receipts', [], 'OMSA'],
            ['shop.receipts.create', 'get', 'receipts/create', [], 'OMS'],
            ['shop.receipts.lookup', 'get', 'receipts/lookup/products?q=a', [], 'OMS'],
            ['shop.receipts.store', 'post', 'receipts', $s['receipt'], 'OMS'],
            ['shop.receipts.show', 'get', 'receipts/'.$s['draft'], [], 'OMSA'],
            ['shop.receipts.edit', 'get', 'receipts/'.$s['draft'].'/edit', [], 'OMS'],
            ['shop.receipts.update', 'patch', 'receipts/'.$s['draft'], $s['receipt'] + ['lock_version' => 1], 'OMS'],
            ['shop.receipts.post', 'post', 'receipts/'.$s['draft'].'/post', ['lock_version' => 1, 'confirmed' => true], 'OMS'],
            ['shop.receipts.cancel', 'post', 'receipts/'.$s['draft'].'/cancel', ['lock_version' => 1], 'OMS'],
            ['shop.receipts.fix', 'get', 'receipts/'.$s['posted'].'/fix', [], 'O'],
            ['shop.receipts.fix.save', 'post', 'receipts/'.$s['posted'].'/fix', ['mode' => 'remove'], 'O'],
            ['shop.counts.index', 'get', 'stock-counts', [], 'OMS'],
            ['shop.counts.store', 'post', 'stock-counts', ['products' => [$item]], 'OMS'],
            ['shop.counts.show', 'get', 'stock-counts/'.$s['count'], [], 'OMS'],
            ['shop.counts.submit', 'post', 'stock-counts/'.$s['count'].'/submit', ['lock_version' => 1, 'quantities' => [['product_id' => $item, 'actual' => '1']]], 'OMS'],
            ['shop.counts.review', 'post', 'stock-counts/'.$s['count'].'/review', ['lock_version' => 1], 'OM'],

            ['shop.sales.index', 'get', 'sales', [], 'OMCA'],
            ['shop.sales.cash', 'get', 'sales/cash', [], 'OMCA'],
            ['shop.sales.history', 'get', 'sales/history', [], 'OMCA'],
            ['shop.sales.lookup', 'get', 'sales/lookup?q=a', [], 'OMC'],
            ['shop.sales.scan', 'get', 'sales/scan?code=NONE', [], 'OMC'],
            ['shop.sales.quote', 'post', 'sales/quote', $cart, 'OMC'],
            ['shop.sales.post', 'post', 'sales/checkout', $cart + ['token' => str_repeat('a', 64), 'tender' => '100'], 'OMC'],
            ['shop.sales.receipt', 'get', 'sales/'.$s['cashSale'], [], 'OMA'],
            ['shop.sales.entries', 'get', 'sales/drawer/'.$s['session'], [], 'OMA'],
            [...$drawer('till.create', ['name' => 'Third']), 'O'],
            [...$drawer('cash.open', ['amount' => '0']), 'OMC'],
            [...$drawer('cash.close', ['session' => $s['session'], 'amount' => '0']), 'OM'],
            [...$drawer('cash.in', ['session' => $s['session'], 'amount' => '1', 'reason' => 'Change']), 'OM'],
            [...$drawer('cash.out', ['session' => $s['session'], 'amount' => '1', 'reason' => 'Change']), 'OM'],
            [...$drawer('cash.review', ['session' => $s['closed']]), 'OA'],

            ['shop.payments.index', 'get', 'payments', [], 'O'],
            ['shop.payments.show', 'get', 'payments/'.$s['problemSale'], [], 'O'],
            ['shop.payments.photo', 'get', 'payments/'.$s['problemSale'].'/photo', [], 'O'],
            ['shop.payments.upload', 'post', 'payments/'.$s['arrivedSale'].'/photo', ['photo' => $this->screenshot('blue')], 'O'],
            ['shop.payments.check', 'post', 'payments/'.$s['problemSale'].'/check', ['answer' => 'arrived'], 'O'],
            ['shop.payments.resolve', 'post', 'payments/'.$s['problemSale'].'/resolve', ['outcome' => 'late'], 'O'],
            ['shop.payments.undo', 'post', 'payments/'.$s['arrivedSale'].'/undo', [], 'O'],
            ['shop.payments.checkers', 'post', 'payments/checkers', ['staff' => []], 'O'],

            ['shop.returns.index', 'get', 'returns', [], 'OM'],
            ['shop.', 'post', 'returns/request/'.$s['cashSale'], $back, 'OM'],
            ['shop.', 'post', 'returns/approve/'.$s['return'], ['version' => 1], 'O'],
            ['shop.', 'post', 'returns/post/'.$s['return'], ['version' => 1], 'O'],

            ['shop.money.index', 'get', 'money', [], 'OMA'],
            ['shop.money.owner', 'post', 'money/owner', ['amount' => '1', 'reason' => 'Me', 'source' => 'other'], 'O'],
            ['shop.money.owner', 'post', 'money/owner/'.$s['draw'], ['reason' => 'Back'], 'O'],
            ['shop.expenses.index', 'get', 'expenses', [], 'OMA'],
            ['shop.', 'post', 'expenses', ['title' => 'Tea', 'reason' => 'Tea', 'amount' => '1', 'date' => $today, 'source' => 'other'], 'OMA'],
            ['shop.', 'post', 'expenses/'.$s['expense'], ['reason' => 'Wrong'], 'OA'],
            ['shop.reports.index', 'get', 'reports', [], 'OMSA'],
            ['shop.reports.export', 'get', 'reports/export', [], 'OMA'],

            ['shop.customers.index', 'get', 'customers', [], 'OMCA'],
            ['shop.customers.lookup', 'get', 'customers/lookup?q=a', [], 'OMCA'],
            ['shop.customers.export', 'get', 'customers/export', [], 'OA'],
            ['shop.', 'post', 'customers', ['name' => 'Walk in'], 'OMCA'],

            ['shop.offline.index', 'get', 'offline', [], 'O'],
            ['shop.offline.pack', 'get', 'offline/pack', [], 'OMC'],
            ['shop.offline.receive', 'post', 'offline/sales', $s['offline'], 'OMC'],
            ['shop.offline.fixers', 'post', 'offline/fixers', ['staff' => []], 'O'],
            ['shop.offline.accept', 'post', 'offline/'.$s['record'].'/accept', [], 'O'],
            ['shop.offline.seen', 'post', 'offline/'.$s['record'].'/seen', [], 'O'],
            ['shop.offline.take', 'post', 'shortages/'.$s['shortage'].'/take', [], 'O'],
        ];
    }

    private function send(string $method, string $address, array $data): TestResponse
    {
        $url = '/shop'.($address === '' ? '' : '/'.$address);
        if ($method !== 'get') {
            $data += ['operation_key' => (string) Str::uuid()];
        }
        $files = array_filter($data, fn (mixed $value): bool => $value instanceof UploadedFile);

        return $files !== [] ? $this->call(strtoupper($method), $url, array_diff_key($data, $files), [], $files, ['HTTP_ACCEPT' => 'application/json'])
            : $this->{$method.'Json'}($url, ...($method === 'get' ? [] : [$data]));
    }

    /** @return array<string, string> */
    private function prepare(): void
    {
        Storage::fake('local');
        Mail::fake();
        $this->withoutMiddleware(ThrottleRequests::class);
        config(['ethionext.offline_selling' => true, 'app.url' => 'https://shop.example.test']);
    }

    public function test_each_job_reaches_exactly_its_pages_and_actions(): void
    {
        $this->prepare();
        $shop = $this->shop();
        $people = ['O' => $shop['owner']];
        foreach (self::JOBS as $letter => $job) {
            if ($job !== 'owner') {
                $people[$letter] = $this->staff($shop['owner'], $job);
            }
        }
        $matrix = $this->matrix($shop);

        $named = collect(Route::getRoutes()->getRoutes())->map(fn ($route): string => (string) $route->getName())->filter(fn (string $name): bool => str_starts_with($name, 'shop.') && $name !== 'shop.')->unique();
        $this->assertSame([], $named->diff(collect($matrix)->pluck(0))->values()->all(), 'every shop route is in the matrix');

        $wrong = [];
        foreach ($matrix as [, $method, $address, $data, $may]) {
            foreach ($people as $letter => $person) {
                DB::beginTransaction();
                $this->loginAs($person->fresh());
                $status = $this->send($method, $address, $data)->getStatusCode();
                DB::rollBack();
                $allowed = str_contains($may, $letter);
                // A saved sale is sent against the sender's own price list; someone who never had one is told there is none.
                $refused = $status === 403 || ($address === 'offline/sales' && $status === 404);
                if ($allowed ? in_array($status, [401, 403, 500], true) : ! $refused) {
                    $wrong[] = self::JOBS[$letter].' '.strtoupper($method).' '.$address.' → '.$status.($allowed ? ' (may)' : ' (may not)');
                }
            }
        }
        $this->assertSame([], $wrong);
    }

    public function test_each_switch_opens_and_closes_its_own_pages(): void
    {
        $this->prepare();
        $shop = $this->shop();
        $item = $shop['item']->id;
        $switches = [
            'sell' => ['sales/lookup?q=a'],
            'past_sales' => ['sales/history', 'customers'],
            'products' => ['products/create', 'products/stickers', 'catalog-imports'],
            'stock' => ['receipts/create', 'products/'.$item.'/stock', 'stock-counts'],
            'correct' => ['inventory/'.$item.'/correct'],
            'refunds' => ['returns'],
            'check_money' => ['payments', 'payments/'.$shop['problemSale']],
            'expenses' => ['expenses', 'money'],
            'reports' => ['reports', 'reports/export'],
        ];
        foreach ($switches as $switch => $pages) {
            $person = $this->staff($shop['owner']);
            foreach (['on' => 200, 'off' => 403] as $state => $expected) {
                $this->loginAs($shop['owner']->fresh());
                $this->patch('/shop/staff/'.$person->id, ['name' => $person->name, 'role' => 'cashier', 'is_active' => true, 'switches' => [$switch => $state], 'current_password' => 'password'])->assertSessionHasNoErrors();
                $this->loginAs($person->fresh());
                foreach ($pages as $page) {
                    $this->assertSame($expected, $this->get('/shop/'.$page)->getStatusCode(), $switch.' '.$state.' '.$page);
                }
                $costs = null;
                $this->get('/shop/inventory')->assertOk()->assertInertia(function ($inventory) use (&$costs): void {
                    $costs = $inventory->toArray()['props']['costs'];
                });
                $this->assertSame($state === 'on' && in_array($switch, ['stock', 'reports'], true), $costs, $switch.' '.$state.' cost');
                if ($switch === 'past_sales') {
                    // The seller's home offers past sales and recent receipts only to someone who may see them.
                    $this->assertSame($state === 'on', $this->get('/shop')->viewData('page')['props']['history']);
                }
            }
        }
    }

    public function test_nothing_crosses_between_two_shops(): void
    {
        $this->prepare();
        $first = $this->shop();
        $second = $this->shop();
        $kept = fn (): array => collect(self::TABLES)->mapWithKeys(fn (string $table): array => [$table => DB::table($table)->where('tenant_id', $first['owner']->tenant_id)->orderBy('id')->get()->map(fn (object $row): array => (array) $row)->all()])->all();
        $before = $kept();
        $this->loginAs($second['owner']->fresh());

        $reached = [];
        foreach ($this->matrix($first) as [, $method, $address, $data]) {
            // Addresses without one of the first shop's records are this shop's own pages.
            $carries = preg_match('~(^|/)\d+(/|$)~', $address) === 1;
            if (! $carries && $method === 'get') {
                continue;
            }
            DB::beginTransaction();
            $this->loginAs($second['owner']->fresh());
            $response = $this->send($method, $address, $data);
            $status = $response->getStatusCode();
            $changed = $kept() !== $before;
            DB::rollBack();
            if ($changed || ($carries && ! in_array($status, [403, 404, 409, 422], true))) {
                $reached[] = strtoupper($method).' '.$address.' → '.$status.($changed ? ' changed the other shop' : '');
            }
        }
        $this->assertSame([], $reached);

        $this->loginAs($second['owner']->fresh());
        foreach (['', 'products', 'staff', 'sales/history', 'sales/cash', 'activity', 'payments', 'expenses', 'customers', 'reports', 'inventory', 'receipts', 'suppliers', 'offline'] as $address) {
            $page = $this->get('/shop'.($address === '' ? '' : '/'.$address))->assertOk()->getContent();
            foreach ([$first['seller']->email, $first['seller']->name, $first['item']->name] as $secret) {
                $this->assertStringNotContainsString($secret, $page, $address);
            }
        }
    }
}
