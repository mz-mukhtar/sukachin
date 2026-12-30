<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Supplier;
use App\Models\User;
use App\Services\InventoryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class OfflineSalesTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['ethionext.offline_selling' => true]);
    }

    /** @return array{User, Product, int} an owner, a product with 5 in stock at 100.00, and an open box */
    private function counter(): array
    {
        $owner = User::factory()->owner()->create(['name' => 'Hana']);
        $item = $this->stock($owner);

        return [$owner, $item, $this->open($owner, $owner)];
    }

    /** @return array<string, mixed> the price list a phone keeps */
    private function priceList(): array
    {
        return $this->getJson('/shop/offline/pack')->assertOk()->json();
    }

    /**
     * What a phone saves when it sells without internet.
     *
     * @param  array<string, mixed>  $more
     * @return array<string, mixed>
     */
    private function saved(array $list, Product $item, string $quantity, string $total, array $more = []): array
    {
        return $more + ['operation_key' => (string) Str::uuid(), 'reference' => 'P-'.strtoupper(Str::random(5)), 'price_list' => $list['id'], 'sold_at' => now()->toIso8601String(),
            'method' => 'cash', 'total' => $total, 'tender' => $total, 'lines' => [['product_id' => $item->id, 'quantity' => $quantity]]];
    }

    private function send(array $sale): TestResponse
    {
        return $this->postJson('/shop/offline/sales', $sale);
    }

    private function boxTotal(): int
    {
        return (int) DB::table('cash_entries')->sum('amount_minor');
    }

    private function onShelf(): int
    {
        return (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli');
    }

    private function flags(int $sale): array
    {
        return json_decode(DB::table('offline_sales')->where('sale_id', $sale)->value('flags'), true);
    }

    public function test_the_price_list_is_this_shops_own_and_carries_no_costs(): void
    {
        [$owner, $item] = $this->counter();
        $foreign = $this->stock(User::factory()->owner()->create());
        $cheap = $this->stock($owner);
        DB::table('products')->where('id', $cheap->id)->update(['selling_price_minor' => 3000]);
        $this->loginAs($owner);

        $response = $this->getJson('/shop/offline/pack')->assertOk()->assertDontSee('cost')->assertDontSee($foreign->name);

        // Products come in name order, so they are looked up by id.
        $products = collect($response->json('products'))->keyBy('id');
        $this->assertEqualsCanonicalizing([$item->id, $cheap->id], $products->keys()->all());
        $this->assertFalse($products[$item->id]['ask_owner']);
        $this->assertTrue($products[$cheap->id]['ask_owner'], 'a price below what was paid cannot be sold without the owner online');
        $this->assertSame('5', $products[$item->id]['stock']);
        $this->assertSame($response->json('id'), $this->priceList()['id'], 'an unchanged list is not stored twice');
        $this->loginAs($this->staff($owner, 'storekeeper'));
        $this->getJson('/shop/offline/pack')->assertForbidden();
    }

    public function test_a_saved_sale_arrives_once_whatever_is_repeated(): void
    {
        [, $item] = $this->counter();
        $sale = $this->saved($this->priceList(), $item, '2', '200.00');

        $id = $this->send($sale)->assertOk()->assertJsonPath('replay', false)->json('id');
        $this->send($sale)->assertOk()->assertJsonPath('replay', true)->assertJsonPath('id', $id);
        $this->send($sale)->assertOk()->assertJsonPath('id', $id);

        $this->assertDatabaseCount('sales', 1);
        $this->assertSame(3000, $this->onShelf());
        $this->assertSame(30000, $this->boxTotal());
        $this->assertSame([], $this->flags($id));
        $this->assertDatabaseHas('sale_payments', ['sale_id' => $id, 'method' => 'cash']);
    }

    public function test_an_online_checkout_whose_reply_was_lost_is_not_sold_again_when_saved_on_the_phone(): void
    {
        [, $item, $session] = $this->counter();
        $list = $this->priceList();
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs']]];
        $key = (string) Str::uuid();
        $id = $this->postJson('/shop/sales/checkout', $cart + ['token' => $this->postJson('/shop/sales/quote', $cart)->json('token'), 'operation_key' => $key, 'tender' => '100'])->assertOk()->json('id');

        $this->send($this->saved($list, $item, '1', '100.00', ['operation_key' => $key]))->assertOk()->assertJsonPath('id', $id)->assertJsonPath('replay', true);

        $this->assertDatabaseCount('sales', 1);
    }

    public function test_the_money_comes_from_the_stored_price_list_and_a_different_phone_total_is_kept_and_flagged(): void
    {
        [$owner, $item] = $this->counter();
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['tax_mode' => 'vat_15', 'tax_inclusive' => false]);
        $list = $this->priceList();
        // Prices and tax change after the phone lost its connection.
        DB::table('products')->where('id', $item->id)->update(['selling_price_minor' => 12000]);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['tax_mode' => 'none']);

        $agreed = $this->send($this->saved($list, $item, '1', '115.00', ['lines' => [['product_id' => $item->id, 'quantity' => '1', 'price' => '1']]]))->assertOk()->json('id');
        $this->assertDatabaseHas('sales', ['id' => $agreed, 'total_minor' => 11500, 'tax_amount_minor' => 1500, 'subtotal_minor' => 10000]);
        $this->assertSame(['price_changed'], $this->flags($agreed));

        $different = $this->send($this->saved($list, $item, '1', '90.00'))->assertOk()->json('id');
        $this->assertDatabaseHas('sales', ['id' => $different, 'total_minor' => 9000, 'tax_amount_minor' => 1174, 'subtotal_minor' => 7826]);
        $this->assertDatabaseHas('offline_sales', ['sale_id' => $different, 'expected_total_minor' => 11500]);
        $this->assertContains('total_differs', $this->flags($different));
    }

    public function test_an_archived_product_and_a_below_cost_price_are_recorded_and_flagged(): void
    {
        [, $item] = $this->counter();
        $list = $this->priceList();
        DB::table('products')->where('id', $item->id)->update(['archived_at' => now()]);
        DB::table('inventory_batch_items')->where('product_id', $item->id)->update(['purchase_original_cost4' => 90000000, 'purchase_remaining_cost4' => 90000000]);
        DB::table('stock_movements')->where('product_id', $item->id)->update(['purchase_delta_cost4' => 90000000]);

        $id = $this->send($this->saved($list, $item, '1', '100.00'))->assertOk()->json('id');

        $this->assertSame(['archived', 'below_cost'], $this->flags($id));
    }

    public function test_only_the_seller_it_was_given_to_can_use_a_price_list(): void
    {
        [$owner, $item] = $this->counter();
        $list = $this->priceList();
        $sale = $this->saved($list, $item, '1', '100.00');

        $this->loginAs($this->staff($owner));
        $this->send($sale)->assertNotFound();
        $this->loginAs(User::factory()->owner()->create());
        $this->send($sale)->assertNotFound();
        $this->loginAs($owner);
        $this->send(['lines' => [['product_id' => 999999, 'quantity' => '1']]] + $sale)->assertUnprocessable();
        $this->assertDatabaseCount('sales', 0);
    }

    public function test_cash_arriving_after_the_box_was_counted_waits_for_the_owner(): void
    {
        [$owner, $item, $session] = $this->counter();
        $list = $this->priceList();
        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '100'])->assertOk();

        $id = $this->send($this->saved($list, $item, '1', '100.00'))->assertOk()->json('id');

        $this->assertContains('box_closed', $this->flags($id));
        $this->assertDatabaseHas('cash_sessions', ['id' => $session, 'expected_minor' => 10000, 'variance_minor' => 0]);
        $this->assertSame(10000, $this->boxTotal(), 'nothing was added to the counted box');
        $this->get('/shop/sales/'.$id)->assertOk();
        $this->act('returns/request/'.$id, ['reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => DB::table('sale_lines')->value('id'), 'quantity' => '1', 'disposition' => 'resellable']]])
            ->assertConflict()->assertJsonPath('message', 'pay.cash_not_in_box');

        $record = (int) DB::table('offline_sales')->value('id');
        $this->act('offline/'.$record.'/accept')->assertConflict()->assertJsonPath('message', 'retail.open_box_first');
        $next = $this->act('sales/drawer/cash.open', ['amount' => '0'])->assertOk()->json('id');
        $this->act('offline/'.$record.'/accept')->assertOk();
        $this->act('offline/'.$record.'/accept')->assertConflict();
        $this->assertSame(10000, (int) DB::table('cash_entries')->where('session_id', $next)->sum('amount_minor'));
    }

    public function test_telebirr_saved_offline_waits_on_the_check_list_with_its_photo_added_after(): void
    {
        [, $item] = $this->counter();
        $id = $this->send($this->saved($this->priceList(), $item, '1', '100.00', ['method' => 'telebirr', 'phone' => '0911000000']))->assertOk()->json('id');

        $this->assertDatabaseHas('sale_payments', ['sale_id' => $id, 'method' => 'telebirr', 'status' => 'unchecked', 'phone' => '0911000000']);
        $this->assertSame(10000, $this->boxTotal());
        $this->post('/shop/payments/'.$id.'/photo', ['photo' => $this->screenshot(), 'operation_key' => (string) Str::uuid()], ['Accept' => 'application/json'])->assertOk();
    }

    public function test_two_phones_selling_the_last_item_keep_both_sales_without_stock_below_zero(): void
    {
        [, $item] = $this->counter();
        $list = $this->priceList();

        $first = $this->send($this->saved($list, $item, '5', '500.00'))->assertOk()->json('id');
        $second = $this->send($this->saved($list, $item, '2', '200.00'))->assertOk()->json('id');

        $this->assertDatabaseCount('sales', 2);
        $this->assertSame(0, $this->onShelf());
        $this->assertContains('short_stock', $this->flags($second));
        // Costed at the last price paid (50.00 each), until someone counts.
        $this->assertDatabaseHas('stock_shortages', ['sale_id' => $second, 'quantity_milli' => 2000, 'estimated_cost4' => 1000000, 'status' => 'open']);
        $this->assertDatabaseHas('sales', ['id' => $second, 'total_cogs_minor' => 10000]);
        $this->assertDatabaseHas('sales', ['id' => $first, 'total_cogs_minor' => 23000]);
    }

    public function test_a_counted_number_is_final_and_is_never_reduced_by_a_shortage_again(): void
    {
        [$owner, $item] = $this->counter();
        $this->send($this->saved($this->priceList(), $item, '7', '700.00'))->assertOk();
        $seen = $this->seen($owner, $item);

        $this->act('inventory/'.$item->id.'/correct', ['count' => '0', 'seen' => $seen, 'reason' => 'miscounted'])->assertOk();

        $this->assertDatabaseHas('stock_shortages', ['status' => 'counted', 'closed_by' => $owner->id]);
        $this->assertSame(0, $this->onShelf());
    }

    public function test_a_later_delivery_settles_nothing_until_someone_says_so(): void
    {
        [$owner, $item] = $this->counter();
        $this->send($this->saved($this->priceList(), $item, '7', '700.00'))->assertOk();
        $shortage = (int) DB::table('stock_shortages')->value('id');
        $this->act('shortages/'.$shortage.'/take')->assertConflict()->assertJsonPath('message', 'pay.not_enough_stock');

        $this->receive($owner, $item, '10', '60');
        $this->loginAs($owner);
        $this->assertSame(10000, $this->onShelf(), 'the delivery is all on the shelf');
        $this->assertDatabaseHas('stock_shortages', ['id' => $shortage, 'status' => 'open']);

        $this->act('shortages/'.$shortage.'/take')->assertOk();
        $this->act('shortages/'.$shortage.'/take')->assertConflict();
        $this->assertSame(8000, $this->onShelf());
        // Estimated 100.00, really 120.00: the difference shows on the day it is settled.
        $this->assertDatabaseHas('stock_shortages', ['id' => $shortage, 'status' => 'taken', 'difference_cost4' => 200000]);
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.stock_difference', 2000));
    }

    public function test_the_owner_names_who_may_fix_missing_stock(): void
    {
        [$owner, $item] = $this->counter();
        $this->send($this->saved($this->priceList(), $item, '7', '700.00'))->assertOk();
        $seller = $this->staff($owner);
        $this->loginAs($seller);
        $this->get('/shop/offline')->assertForbidden();
        $this->get('/shop/inventory/'.$item->id.'/correct')->assertForbidden();

        $this->loginAs($owner);
        $this->act('offline/fixers', ['staff' => [$seller->id]])->assertOk();
        $this->loginAs($seller->refresh());
        $this->get('/shop/offline')->assertOk()->assertInertia(fn (Assert $page) => $page->has('shortages', 1)->has('sales', 0));
        $this->get('/shop/inventory/'.$item->id.'/correct')->assertOk()->assertInertia(fn (Assert $page) => $page->where('stock.unit_cost', null)->where('stock.askCost', false));
        $this->act('inventory/'.$item->id.'/correct', ['count' => '1', 'seen' => $this->seen($seller, $item), 'reason' => 'miscounted'])->assertOk();
        $this->assertDatabaseHas('stock_shortages', ['status' => 'counted', 'closed_by' => $seller->id]);
        // Once nothing is missing, the permission gives no other way into stock.
        $this->get('/shop/inventory/'.$item->id.'/correct')->assertForbidden();
    }

    public function test_the_temporary_number_finds_the_sale_and_both_times_are_kept(): void
    {
        $this->travelTo('2026-12-28 09:00:00');
        [$owner, $item] = $this->counter();
        $list = $this->priceList();
        $this->travelTo('2026-12-28 10:00:00');
        $id = $this->send($this->saved($list, $item, '1', '100.00', ['reference' => 'P-7K3Q9', 'sold_at' => '2026-12-28T09:14:00Z']))->assertOk()->json('id');

        foreach (['P-7K3Q9', 'p-7k3q9'] as $typed) {
            $this->get('/shop/returns?reference='.$typed)->assertInertia(fn (Assert $page) => $page->where('sale.id', $id));
            $this->get('/shop/sales/history?number='.$typed)->assertInertia(fn (Assert $page) => $page->has('sales.data', 1)->where('sales.data.0.id', $id));
        }
        $this->get('/shop/sales/'.$id)->assertInertia(fn (Assert $page) => $page->where('offline.reference', 'P-7K3Q9')->where('offline.sold', '28/12/2026 12:14')->where('offline.sent', '28/12/2026 13:00'));
        $this->get('/shop/offline')->assertInertia(fn (Assert $page) => $page->where('sales.0.reference', 'P-7K3Q9')->where('sales.0.sold', '28/12/2026 12:14')->where('sales.0.sent', '28/12/2026 13:00'));
        $this->assertDatabaseHas('shop_activity', ['event' => 'sale.sent_later', 'actor_id' => $owner->id]);
    }

    public function test_the_app_shell_for_no_internet_holds_nobodys_data(): void
    {
        [$owner] = $this->counter();

        $this->loginAs($owner);
        $this->get('/offline-sell')->assertOk()->assertDontSee($owner->name)->assertDontSee($owner->tenant->name)->assertDontSee($owner->email)->assertSee('Offline');
    }

    /** Sells 5 recorded units and 2 that were not on record (50.00 each, the last price paid). */
    private function sellPastTheRecord(): array
    {
        [$owner, $item, $session] = $this->counter();
        $sale = $this->send($this->saved($this->priceList(), $item, '7', '700.00'))->assertOk()->json('id');

        return [$owner, $item, $session, $sale, (int) DB::table('sale_lines')->where('sale_id', $sale)->value('id')];
    }

    private function refund(int $sale, int $line, int $session, string $quantity, string $disposition = 'resellable'): TestResponse
    {
        $id = $this->act('returns/request/'.$sale, ['session' => $session, 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => $quantity, 'disposition' => $disposition]]])->assertOk()->json('id');
        $this->act('returns/approve/'.$id, ['version' => 1])->assertOk();

        return $this->act('returns/post/'.$id, ['version' => 1]);
    }

    /** @return array<string, array{string}> what happened to the shortage before the customer came back */
    public static function shortageEndings(): array
    {
        return ['still open' => ['open'], 'closed by counting' => ['counted'], 'taken from later stock' => ['taken']];
    }

    #[DataProvider('shortageEndings')]
    public function test_everything_bought_can_be_returned_once_and_goes_back_into_stock(string $ending): void
    {
        [$owner, $item, $session, $sale, $line] = $this->sellPastTheRecord();
        if ($ending === 'counted') {
            $this->act('inventory/'.$item->id.'/correct', ['count' => '0', 'seen' => $this->seen($owner, $item), 'reason' => 'miscounted'])->assertOk();
        }
        if ($ending === 'taken') {
            $this->receive($owner, $item, '2', '50');
            $this->loginAs($owner);
            $this->act('shortages/'.DB::table('stock_shortages')->value('id').'/take')->assertOk();
        }
        $this->assertSame(0, $this->onShelf());

        $this->refund($sale, $line, $session, '7')->assertOk();

        $this->assertSame(7000, $this->onShelf(), 'each unit is back once');
        // 5 units cost 230.00 and 2 cost 50.00 each, as the sale recorded them.
        $this->assertDatabaseHas('customer_returns', ['status' => 'posted', 'refund_minor' => 70000, 'reversed_cogs_minor' => 33000]);
        $this->assertSame(330000 * 10, (int) DB::table('inventory_batch_items')->sum(DB::raw('purchase_remaining_cost4 + transport_remaining_cost4 + labor_remaining_cost4')));
        $this->assertDatabaseMissing('stock_shortages', ['status' => 'open']);
        $this->act('returns/request/'.$sale, ['session' => $session, 'reason' => 'Again', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]])->assertConflict();
    }

    public function test_a_part_return_shrinks_an_open_shortage_and_damaged_goods_stay_out_of_stock(): void
    {
        [$owner, $item, $session, $sale, $line] = $this->sellPastTheRecord();

        $this->refund($sale, $line, $session, '1')->assertOk();
        $this->assertSame(1000, $this->onShelf());
        $this->get('/shop/offline')->assertInertia(fn (Assert $page) => $page->where('shortages.0.quantity', '1'));
        $this->refund($sale, $line, $session, '1', 'nonresellable')->assertOk();
        $this->assertSame(1000, $this->onShelf(), 'a damaged item does not go back');
        $this->assertDatabaseHas('stock_shortages', ['status' => 'returned']);
        $this->refund($sale, $line, $session, '5')->assertOk();
        $this->assertSame(6000, $this->onShelf());
        $this->get('/shop/returns?reference='.DB::table('offline_sales')->value('reference'))->assertInertia(fn (Assert $page) => $page->where('sale.lines.0.remaining_milli', 0));
    }

    public function test_after_a_part_return_only_what_is_still_missing_is_taken_from_later_stock(): void
    {
        [$owner, $item, $session, $sale, $line] = $this->sellPastTheRecord();
        $this->refund($sale, $line, $session, '1')->assertOk();
        $this->receive($owner, $item, '5', '60');
        $this->loginAs($owner);

        $this->act('shortages/'.DB::table('stock_shortages')->value('id').'/take')->assertOk();

        // One came back and one is taken from stock, which holds the returned one and the five delivered.
        $this->assertSame(5000, $this->onShelf());
        $this->assertDatabaseHas('sale_batch_allocations', ['sale_line_id' => $line, 'qty_allocated_milli' => 1000, 'sequence' => 3]);
        // Estimated at 50.00; the oldest stock now is the returned item, also at 50.00.
        $this->assertDatabaseHas('stock_shortages', ['status' => 'taken', 'difference_cost4' => 0]);
        $this->refund($sale, $line, $session, '6')->assertOk();
        $this->assertSame(11000, $this->onShelf());
    }

    public function test_goods_that_come_back_for_money_that_never_arrived_include_the_unrecorded_ones(): void
    {
        [, $item] = $this->counter();
        $sale = $this->send($this->saved($this->priceList(), $item, '7', '700.00', ['method' => 'telebirr']))->assertOk()->json('id');
        $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();

        $this->act('payments/'.$sale.'/resolve', ['outcome' => 'returned'])->assertOk();

        $this->assertSame(7000, $this->onShelf());
    }

    public function test_the_price_list_names_the_small_picture_and_the_server_answers_a_check(): void
    {
        [, $item] = $this->counter();
        DB::table('products')->where('id', $item->id)->update(['image_path' => 'tenants/1/products/'.Str::uuid().'.png']);

        $this->assertStringContainsString('/shop/products/'.$item->id.'/thumb?v=', $this->priceList()['products'][0]['image']);
        $this->get('/ping')->assertNoContent()->assertCookieMissing(config('session.cookie'));
    }

    private function seen(User $user, Product $item): string
    {
        return $this->get('/shop/inventory/'.$item->id.'/correct')->viewData('page')['props']['stock']['seen'];
    }

    private function receive(User $owner, Product $item, string $quantity, string $cost): void
    {
        $this->withinTenant($owner->tenant, function () use ($owner, $item, $quantity, $cost): void {
            $inventory = app(InventoryService::class);
            $draft = $inventory->draft($owner, ['operation_key' => (string) Str::uuid(), 'supplier_id' => Supplier::factory()->create()->id, 'received_date' => '2026-12-01', 'transport_total' => '0', 'labor_total' => '0',
                'lines' => [['product_id' => $item->id, 'unit' => 'pcs', 'quantity' => $quantity, 'unit_purchase_cost' => $cost, 'stock_status' => 'saleable']]]);
            $inventory->post($owner, $draft->id, 1, (string) Str::uuid());
        });
    }
}
