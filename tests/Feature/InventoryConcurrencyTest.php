<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Supplier;
use App\Models\User;
use App\Services\CashCheckout;
use App\Services\CustomerReturns;
use App\Services\InventoryService;
use App\Services\RetailLedger;
use App\Services\StockCorrectionService;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Process\Process;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class InventoryConcurrencyTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'mysql') {
            $this->markTestSkipped('Inventory races require independent MariaDB processes.');
        }
        Artisan::call('migrate:fresh', ['--force' => true, '--no-interaction' => true]);
    }

    protected function tearDown(): void
    {
        RefreshDatabaseState::$migrated = false;
        RefreshDatabaseState::$inMemoryConnections = [];
        parent::tearDown();
    }

    /** @param list<array<string,mixed>> $inputs @return list<array<string,mixed>> */
    private function race(array $inputs): array
    {
        $start = storage_path('inventory-start-'.bin2hex(random_bytes(8)));
        $workers = [];
        $readyFiles = [];
        foreach ($inputs as $i => $input) {
            $ready = $start.'.ready-'.$i;
            $readyFiles[] = $ready;
            $worker = new Process([PHP_BINARY, base_path('tests/fixtures/inventory-worker.php')], base_path());
            $worker->setInput(json_encode($input + compact('ready', 'start'), JSON_THROW_ON_ERROR));
            $worker->setTimeout(25);
            $worker->start();
            $workers[] = $worker;
        }
        try {
            $deadline = microtime(true) + 20;
            while (count(array_filter($readyFiles, 'is_file')) !== count($inputs)) {
                if (microtime(true) > $deadline) {
                    throw new \RuntimeException('Inventory workers did not reach barrier.');
                }usleep(1000);
                clearstatcache();
            }touch($start);
            $results = [];
            foreach ($workers as $worker) {
                $worker->wait();
                $this->assertTrue($worker->isSuccessful(), $worker->getErrorOutput());
                $result = json_decode($worker->getOutput(), true, flags: JSON_THROW_ON_ERROR);
                $this->assertNull($result['context']);
                $results[] = $result;
            }

            return $results;
        } finally {
            foreach ($workers as $worker) {
                if ($worker->isRunning()) {
                    $worker->stop();
                }
            }foreach ([$start, ...$readyFiles] as $file) {
                if (is_file($file)) {
                    unlink($file);
                }
            }
        }
    }

    private function fixture(): array
    {
        $owner = User::factory()->owner()->create();
        $receiver = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'storekeeper']);
        $data = $this->withinTenant($owner->tenant, function (): array {
            $supplier = Supplier::factory()->create();
            $product = Product::factory()->create(['unit' => 'kg']);

            return ['operation_key' => (string) Str::uuid(), 'supplier_id' => $supplier->id, 'received_date' => '2026-11-15', 'transport_total' => '0.01', 'labor_total' => '0.02', 'lines' => [['product_id' => $product->id, 'unit' => 'kg', 'quantity' => '0.125', 'unit_purchase_cost' => '80', 'stock_status' => 'saleable']]];
        });
        $receipt = app(TenantContext::class)->runForUser($receiver, fn () => app(InventoryService::class)->draft($receiver, $data));
        $input = ['action' => 'post', 'actor' => $receiver->id, 'receipt' => $receipt->id, 'version' => 1, 'key' => (string) Str::uuid()];

        return [$owner, $receiver, $data, $input];
    }

    private function assertConserved(int $postings): void
    {
        $this->assertDatabaseCount('inventory_batches', $postings);
        $this->assertDatabaseCount('stock_movements', $postings);
        $this->assertSame($postings * 125, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        foreach (['purchase' => 100000, 'transport' => 100, 'labor' => 200] as $component => $expected) {
            $this->assertSame($postings * $expected, (int) DB::table('inventory_batch_items')->sum($component.'_remaining_cost4'));
            $this->assertSame($postings * $expected, (int) DB::table('stock_movements')->sum($component.'_delta_cost4'));
        }
        $this->assertSame($postings, DB::table('tenant_operations')->where('kind', 'receipt.post')->count());
    }

    public function test_edit_cancel_and_post_compete_for_one_version(): void
    {
        [, , $payload, $post] = $this->fixture();
        $payload['operation_key'] = (string) Str::uuid();
        $payload['lines'][0]['quantity'] = '2.125';
        $results = $this->race([$post, array_replace($post, ['action' => 'cancel', 'key' => (string) Str::uuid()]),
            array_replace($post, ['action' => 'edit', 'payload' => $payload])]);
        $this->assertCount(1, array_filter($results, fn ($result) => $result['ok']));
        $this->assertCount(2, array_filter($results, fn ($result) => ($result['status'] ?? null) === 409));
        $receipt = DB::table('inventory_receipts')->sole();
        $this->assertSame($results[0]['ok'] ? 'posted' : ($results[1]['ok'] ? 'cancelled' : 'draft'), $receipt->status);
        $this->assertSame(2, (int) $receipt->lock_version);
        $this->assertConserved($results[0]['ok'] ? 1 : 0);
    }

    #[DataProvider('retailRaces')]
    public function test_checkout_serializes_against_competing_writes(string $case): void
    {
        [$owner,$receiver,$data,$post] = $this->fixture();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $key = fn () => (string) Str::uuid();
        $this->withinTenant($owner->tenant, function () use ($owner, $receiver, $data, $post, $cashier, $case, $key): void {
            $inventory = app(InventoryService::class);
            $inventory->post($receiver, $post['receipt'], 1, $post['key']);
            $second = $inventory->draft($receiver, array_replace($data, ['operation_key' => $key()]));
            $inventory->post($receiver, $second->id, 1, $key());
            $product = $data['lines'][0]['product_id'];
            DB::table('products')->where('id', $product)->update(['selling_price_minor' => 20000]);
            $ledger = app(RetailLedger::class);
            $till = $ledger->drawer($owner, 'till.create', ['name' => 'Counter', 'operation_key' => $key()])['id'];
            $session = $ledger->drawer($cashier, 'cash.open', ['till' => $till, 'amount' => '100', 'operation_key' => $key()])['id'];
            $cart = ['session' => $session, 'lines' => [['product_id' => $product, 'unit' => 'kg', 'quantity' => '0.250']]];
            $token = app(CashCheckout::class)->quote($cashier, $cart)['token'];
            $sale = ['action' => 'sale', 'actor' => $cashier->id, 'payload' => $cart + ['tender' => '100', 'token' => $token, 'operation_key' => $key()]];
            $other = $sale;
            if ($case === 'last') {
                $other['payload']['operation_key'] = $key();
            }
            if ($case === 'changed') {
                $other['payload']['tender'] = '110';
            }
            if ($case === 'close') {
                $other = ['action' => 'close', 'actor' => $cashier->id, 'payload' => ['session' => $session, 'amount' => '100', 'operation_key' => $key()]];
            }
            if (in_array($case, ['disable', 'unsell'], true)) {
                $other = ['action' => $case, 'actor' => $owner->id, 'tenant' => $owner->tenant_id, 'target' => $cashier->id];
            }
            $results = $this->race([$sale, $other]);
            $sold = (int) DB::table('sales')->count();
            if (in_array($case, ['last', 'changed', 'retry'], true)) {
                $this->assertSame(1, $sold);
                $this->assertCount($case === 'retry' ? 2 : 1, array_filter($results, fn ($r) => $r['ok']));
            } elseif ($case === 'disable') {
                // The cash box is still open, so turning the account off is refused and the sale goes through.
                $this->assertSame(422, $results[1]['status'] ?? null);
                $this->assertSame(1, $sold);
                $this->assertTrue((bool) DB::table('users')->where('id', $cashier->id)->value('is_active'));
            } else {
                $this->assertTrue($results[1]['ok']);
                $this->assertSame((int) $results[0]['ok'], $sold);
            }
            $this->assertDatabaseCount('cash_payments', $sold);
            $this->assertDatabaseCount('sale_batch_allocations', 2 * $sold);
            $this->assertDatabaseCount('stock_movements', 2 + 2 * $sold);
            $this->assertSame(250 * (1 - $sold), (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
            $this->assertSame(200000 * (1 - $sold), (int) DB::table('inventory_batch_items')->sum('purchase_remaining_cost4'));
            $this->assertSame(10000 + 5000 * $sold, $ledger->expected($session));
        });
    }

    use BuildsCashSales;

    /** Five in stock: whoever comes second finds too few left, whether it is a buyer keeping or a seller selling. */
    #[DataProvider('keepRaces')]
    public function test_the_last_items_go_to_one_person(string $case): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $keep = fn (string $phone): array => ['action' => 'keep', 'actor' => $owner->id, 'shop' => $owner->tenant_id, 'device' => $phone,
            'product' => ['id' => $item->id, 'unit' => 'pcs', 'price' => '100.00'], 'buyer' => ['name' => 'Buyer', 'phone' => $phone, 'quantity' => '3']];
        $first = $keep('0911000001');
        if ($case === 'sale') {
            $first = $this->withinTenant($owner->tenant, function () use ($owner, $item, $session): array {
                $cart = ['session' => $session, 'lines' => [['unit' => 'pcs', 'quantity' => '3', 'product_id' => $item->id]]];

                return ['action' => 'sale', 'actor' => $owner->id, 'payload' => $cart + ['tender' => '300', 'token' => app(CashCheckout::class)->quote($owner, $cart)['token'], 'operation_key' => (string) Str::uuid()]];
            });
        }

        $results = $this->race([$first, $keep('0911000002')]);

        $this->assertCount(1, array_filter($results, fn (array $result): bool => $result['ok']));
        $this->assertSame(3000, (int) DB::table('keeps')->sum('quantity_milli') + (int) DB::table('sale_lines')->sum('qty_milli'));
    }

    public static function keepRaces(): array
    {
        return [['keep'], ['sale']];
    }

    #[DataProvider('refundRaces')]
    public function test_cash_refund_competes_under_tenant_lock(string $case): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $this->withinTenant($owner->tenant, function () use ($owner, $product, $session, $case): void {
            $key = fn () => (string) Str::uuid();
            $checkout = app(CashCheckout::class);
            $cart = ['session' => $session, 'lines' => [['unit' => 'pcs', 'quantity' => '3', 'product_id' => $product->id]]];
            $sale = $checkout->post($owner, $cart + ['operation_key' => $key(), 'token' => $checkout->quote($owner, $cart)['token'], 'tender' => '350'])['id'];
            $returns = app(CustomerReturns::class);
            $staff = $case === 'revoke' ? User::factory()->create(['role' => 'storekeeper', 'tenant_id' => $owner->tenant_id]) : null;
            $returns->manage($owner, $key(), ['mode' => 'one', 'staff' => $staff ? [$staff->id] : []]);
            $requester = $staff ?? $owner;
            $request = function () use ($returns, $requester, $sale, $session, $key): array {
                $id = $returns->act($requester, 'request', $sale, ['operation_key' => $key(), 'session' => $session, 'reason' => 'Return', 'evidence' => 'Inspected', 'items' => [['line' => DB::table('sale_lines')->value('id'), 'quantity' => '3', 'disposition' => 'resellable']]])['id'];
                $returns->act($requester, 'approve', $id, ['version' => 1, 'operation_key' => $key()]);

                return ['action' => 'refund', 'actor' => $requester->id, 'target' => $id, 'payload' => ['version' => 1, 'operation_key' => $key()]];
            };
            $a = $request();
            $b = match ($case) {
                'capacity' => $request(),
                'revoke' => ['action' => 'revoke', 'actor' => $owner->id, 'key' => $key()],
                'close' => ['action' => 'close', 'actor' => $owner->id, 'payload' => ['operation_key' => $key(), 'session' => $session, 'amount' => '400']],
                'withdraw' => ['action' => 'withdraw', 'actor' => $owner->id, 'payload' => ['operation_key' => $key(), 'session' => $session, 'amount' => '400', 'reason' => 'Bank']],
            };
            $results = $this->race([$a, $b]);
            $count = DB::table('customer_returns')->where('status', 'posted')->count();
            $this->assertSame($count, DB::table('cash_entries')->where('kind', 'refund')->count());
            $this->assertSame(2 * $count, DB::table('return_allocations')->count());
            $this->assertSame(2000 + 3000 * $count, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
            $this->assertSame(1000000 + 1300000 * $count, (int) DB::table('inventory_batch_items')->sum('purchase_remaining_cost4'));
            $this->assertSame(40000 - 30000 * $count - ($case === 'withdraw' && $results[1]['ok'] ? 40000 : 0), app(RetailLedger::class)->expected($session));
            if ($case === 'revoke') {
                $this->assertTrue($results[1]['ok']);
                $this->assertSame([], $returns->settings()['staff']);
                $this->assertSame((int) $results[0]['ok'], $count);
                if (! $results[0]['ok']) {
                    $this->assertSame(403, $results[0]['status']);
                }
            } elseif ($case === 'close') {
                $this->assertTrue($results[1]['ok']);
            } else {
                $this->assertCount(1, array_filter($results, fn ($r) => $r['ok']));
            }
        });
    }

    public static function refundRaces(): array
    {
        return [['capacity'], ['close'], ['withdraw'], ['revoke']];
    }

    public static function retailRaces(): array
    {
        return array_map(fn ($case) => [$case], ['last', 'retry', 'changed', 'close', 'disable', 'unsell']);
    }

    public function test_sale_and_stock_correction_of_the_same_product_cannot_both_save(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $session = $this->open($owner, $owner);
        [$sale, $correction] = $this->withinTenant($owner->tenant, function () use ($owner, $product, $session): array {
            $checkout = app(CashCheckout::class);
            $cart = ['session' => $session, 'lines' => [['unit' => 'pcs', 'quantity' => '3', 'product_id' => $product->id]]];
            $seen = app(StockCorrectionService::class)->state($product)['seen'];

            return [
                ['action' => 'sale', 'actor' => $owner->id, 'payload' => $cart + ['operation_key' => (string) Str::uuid(), 'token' => $checkout->quote($owner, $cart)['token'], 'tender' => '350']],
                ['action' => 'correct', 'actor' => $owner->id, 'target' => $product->id, 'payload' => ['operation_key' => (string) Str::uuid(), 'count' => '4', 'reason' => 'lost', 'seen' => $seen]],
            ];
        });

        $results = $this->race([$sale, $correction]);

        $this->assertCount(1, array_filter($results, fn ($result) => $result['ok']));
        $this->assertCount(1, array_filter($results, fn ($result) => ($result['status'] ?? null) === 409));
        $this->assertSame($results[0]['ok'] ? 2000 : 4000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        $this->assertSame((int) $results[1]['ok'], DB::table('stock_corrections')->count());
    }

    public function test_two_sales_at_the_same_moment_get_different_receipt_numbers(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $sessions = [$cashier->id => $this->open($owner, $cashier)];
        $till = DB::table('cash_tills')->insertGetId(['tenant_id' => $owner->tenant_id, 'name' => 'Second']);
        $this->loginAs($owner);
        $sessions[$owner->id] = $this->postJson('/shop/sales/drawer/cash.open', ['operation_key' => (string) Str::uuid(), 'till' => $till, 'amount' => '0'])->assertOk()->json('id');
        $sales = $this->withinTenant($owner->tenant, fn (): array => array_map(function (User $actor) use ($product, $sessions): array {
            $cart = ['session' => $sessions[$actor->id], 'lines' => [['unit' => 'pcs', 'quantity' => '1', 'product_id' => $product->id]]];

            return ['action' => 'sale', 'actor' => $actor->id, 'payload' => $cart + ['operation_key' => (string) Str::uuid(), 'token' => app(CashCheckout::class)->quote($actor, $cart)['token'], 'tender' => '100']];
        }, [$owner, $cashier]));

        $results = $this->race($sales);

        $this->assertCount(2, array_filter($results, fn ($result) => $result['ok']));
        $this->assertSame([1, 2], DB::table('sales')->orderBy('receipt_no')->pluck('receipt_no')->map(fn ($number) => (int) $number)->all());
    }

    public function test_two_answers_about_the_same_money_cannot_both_save(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $cart = ['session' => $session, 'lines' => [['unit' => 'pcs', 'quantity' => '1', 'product_id' => $product->id]]];
        $sale = $this->withinTenant($owner->tenant, fn (): int => app(CashCheckout::class)->post($owner, $cart + ['method' => 'telebirr', 'operation_key' => (string) Str::uuid(),
            'token' => app(CashCheckout::class)->quote($owner, $cart)['token'], 'tender' => '100.00'])['id']);

        $results = $this->race(array_map(fn (string $answer): array => ['action' => 'check', 'actor' => $owner->id, 'target' => $sale, 'key' => (string) Str::uuid(), 'answer' => $answer], ['arrived', 'problem']));

        $this->assertCount(1, array_filter($results, fn ($result) => $result['ok']));
        $this->assertCount(1, array_filter($results, fn ($result) => ($result['status'] ?? null) === 409));
        $this->assertSame(1, DB::table('payment_events')->count());
    }

    public function test_saved_sales_arriving_at_the_same_moment_are_each_recorded_once(): void
    {
        config(['ethionext.offline_selling' => true]);
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->open($owner, $owner);
        $this->loginAs($owner);
        $list = $this->getJson('/shop/offline/pack')->assertOk()->json('id');
        $sale = fn (string $reference, string $key): array => ['action' => 'offline', 'actor' => $owner->id, 'payload' => ['operation_key' => $key, 'reference' => $reference, 'price_list' => $list,
            'sold_at' => now()->toIso8601String(), 'method' => 'cash', 'total' => '400.00', 'tender' => '400.00', 'lines' => [['product_id' => $product->id, 'quantity' => '4']]]];
        $twice = $sale('P-AAAA1', (string) Str::uuid());

        // The same sale from two tabs.
        $this->assertCount(2, array_filter($this->race([$twice, $twice]), fn ($result) => $result['ok']));
        $this->assertSame(1, DB::table('sales')->count());
        // Two phones selling what is left, and more.
        $this->assertCount(2, array_filter($this->race([$sale('P-BBBB1', (string) Str::uuid()), $sale('P-CCCC1', (string) Str::uuid())]), fn ($result) => $result['ok']));
        $this->assertSame(3, DB::table('sales')->count());
        $this->assertSame(0, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        $this->assertSame(7000, (int) DB::table('stock_shortages')->sum('quantity_milli'));
        $this->assertSame([1, 2, 3], DB::table('sales')->orderBy('receipt_no')->pluck('receipt_no')->map(fn ($number) => (int) $number)->all());
    }

    public function test_duplicate_receipt_and_operation_key_commit_once(): void
    {
        [, , , $input] = $this->fixture();
        $results = $this->race([$input, $input]);
        $this->assertCount(2, array_filter($results, fn ($row) => $row['ok']));
        $this->assertConserved(1);
    }

    public function test_concurrent_receipts_for_one_product_preserve_all_component_values(): void
    {
        [, $receiver, $data, $input] = $this->fixture();
        $data['operation_key'] = (string) Str::uuid();
        $second = app(TenantContext::class)->runForUser($receiver, fn () => app(InventoryService::class)->draft($receiver, $data));
        $other = array_replace($input, ['receipt' => $second->id, 'key' => (string) Str::uuid()]);
        $results = $this->race([$input, $other]);
        $this->assertCount(2, array_filter($results, fn ($row) => $row['ok']));
        $this->assertConserved(2);
    }

    public function test_changed_payload_for_same_operation_key_conflicts(): void
    {
        [, , , $input] = $this->fixture();
        $results = $this->race([$input, array_replace($input, ['version' => 2])]);
        $this->assertCount(1, array_filter($results, fn ($row) => $row['ok']));
        $this->assertConserved(1);
    }

    public function test_receiving_and_platform_suspension_share_tenant_coordination(): void
    {
        [$owner, , , $input] = $this->fixture();
        $platform = User::factory()->superAdmin()->create(['is_platform_admin' => true]);
        $results = $this->race([$input, ['action' => 'suspend', 'actor' => $platform->id, 'tenant' => $owner->tenant_id]]);
        $this->assertTrue($results[1]['ok']);
        $this->assertConserved($results[0]['ok'] ? 1 : 0);
        $again = $this->race([$input]);
        $this->assertFalse($again[0]['ok']);
    }

    public function test_receiving_and_staff_disable_or_restriction_recheck_current_authority(): void
    {
        [$owner, $receiver, , $input] = $this->fixture();
        $results = $this->race([$input, ['action' => 'disable', 'actor' => $owner->id, 'tenant' => $owner->tenant_id, 'target' => $receiver->id]]);
        $this->assertTrue($results[1]['ok']);
        $this->assertConserved($results[0]['ok'] ? 1 : 0);
        $this->assertFalse($this->race([$input])[0]['ok']);
        $this->assertGreaterThan(1, (int) DB::table('users')->where('id', $receiver->id)->value('session_version'));
    }

    public function test_forced_failure_with_concurrent_retry_leaves_one_complete_posting(): void
    {
        [, , , $input] = $this->fixture();
        $failed = $this->race([array_replace($input, ['action' => 'fail'])]);
        $this->assertFalse($failed[0]['ok']);
        $this->assertSame(500, $failed[0]['status']);
        $this->assertConserved(0);
        $results = $this->race([$input, $input]);
        $this->assertTrue($results[0]['ok']);
        $this->assertTrue($results[1]['ok']);
        $this->assertConserved(1);
    }

    public function test_foreign_tenant_worker_cannot_read_or_post_another_receipt(): void
    {
        [, , , $input] = $this->fixture();
        $foreign = User::factory()->owner()->create();
        $results = $this->race([$input, array_replace($input, ['actor' => $foreign->id])]);
        $this->assertTrue($results[0]['ok']);
        $this->assertFalse($results[1]['ok']);
        $this->assertSame(404, $results[1]['status']);
        $this->assertConserved(1);
        $this->assertSame(0, DB::table('tenant_operations')->where('tenant_id', $foreign->tenant_id)->count());
    }
}
