<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Services\InventoryQuery;
use App\Services\ProductHistory;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class DeliveryFixTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private User $owner;

    private Product $product;

    /** A shop whose one delivery of the product under test is 10 at 60 each, with 50 transport. */
    private function delivered(): int
    {
        $this->owner = User::factory()->owner()->create();
        $this->product = $this->withinTenant($this->owner->tenant, fn () => Product::factory()->create(['unit' => 'pcs', 'selling_price_minor' => 10000]));
        $this->loginAs($this->owner);
        $this->post('/shop/products/'.$this->product->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '10', 'unit_cost' => '60', 'transport' => '50'])->assertSessionHasNoErrors();

        return (int) DB::table('inventory_receipts')->value('id');
    }

    /** @param list<array{string, string}> $lines quantity and price, in the order of the delivery */
    private function input(int $receipt, string $mode, array $lines = [], string $transport = '50'): array
    {
        $items = DB::table('inventory_batch_items')->where('batch_id', DB::table('inventory_receipts')->where('id', $receipt)->value('batch_id'))->orderBy('id')->pluck('id');

        return ['operation_key' => (string) Str::uuid(), 'mode' => $mode, 'transport' => $transport,
            'lines' => collect($lines)->map(fn (array $line, int $index): array => ['item' => $items[$index], 'quantity' => $line[0], 'unit_cost' => $line[1]])->all()];
    }

    private function stockNow(): int
    {
        return $this->withinTenant($this->owner->tenant, fn (): int => app(InventoryQuery::class)->balance($this->product)['quantity_milli']);
    }

    /** What is in stock cost this much, in ten-thousandths of a birr. */
    private function worth(): int
    {
        return (int) DB::table('inventory_batch_items')->sum(DB::raw('purchase_remaining_cost4 + transport_remaining_cost4 + labor_remaining_cost4'));
    }

    private function lastPrice(): ?int
    {
        return $this->withinTenant($this->owner->tenant, fn (): ?int => app(InventoryQuery::class)->latestUnitCost4($this->product->id));
    }

    /** @return array<string, mixed> */
    private function today(): array
    {
        $totals = [];
        $this->loginAs($this->owner);
        $this->get('/shop/reports?period=today')->assertOk()->assertInertia(function (Assert $page) use (&$totals): void {
            $totals = $page->toArray()['props']['totals'];
        });

        return $totals;
    }

    private function sell(int $session, string $quantity): int
    {
        return $this->pay($session, $this->product, 'cash', $quantity);
    }

    private function bringBack(int $sale, int $session, string $quantity): void
    {
        $line = DB::table('sale_lines')->where('sale_id', $sale)->value('id');
        $data = ['reason' => 'Returned at counter', 'evidence' => 'Inspected sealed product', 'session' => $session, 'items' => [['line' => $line, 'quantity' => $quantity, 'disposition' => 'resellable']]];
        $id = $this->act('returns/request/'.$sale, $data)->assertOk()->json('id');
        $this->act('returns/approve/'.$id, ['version' => 1])->assertOk();
        $this->act('returns/post/'.$id, ['version' => 1])->assertOk();
    }

    public function test_before_anything_is_sold_the_wrong_delivery_is_taken_out_and_the_right_one_entered(): void
    {
        $receipt = $this->delivered();
        $batch = DB::table('inventory_batches')->first();
        $this->get('/shop/receipts/'.$receipt.'/fix')->assertInertia(fn (Assert $page) => $page->component('Shop/Inventory/ReceiptFix')
            ->where('untouched', true)->where('lines.0.quantity', '10')->where('lines.0.unit_cost', '60.00')->where('transport', '50.00'));
        $input = $this->input($receipt, 'replace', [['8', '55']], '40');

        $this->post('/shop/receipts/'.$receipt.'/fix', $input)->assertSessionHasNoErrors()->assertSessionHas('status', 'inventory.fix_done');
        $this->post('/shop/receipts/'.$receipt.'/fix', $input)->assertSessionHasNoErrors();

        $this->assertSame(8000, $this->stockNow());
        $this->assertSame(8 * 550000 + 400000, $this->worth());
        $this->assertSame(600000, $this->lastPrice() ?? 0);
        $this->assertDatabaseCount('inventory_receipts', 2);
        $right = DB::table('inventory_receipts')->where('id', '!=', $receipt)->sole();
        $corrected = DB::table('inventory_batches')->where('id', $right->batch_id)->sole();
        $this->assertSame([$batch->received_date, $batch->available_at], [$corrected->received_date, $corrected->available_at], 'it keeps its place in the selling order');
        $this->assertDatabaseHas('delivery_fixes', ['receipt_id' => $receipt, 'replacement_receipt_id' => $right->id, 'kind' => 'replaced', 'difference_cost4' => 0]);
        $this->assertDatabaseHas('shop_activity', ['event' => 'delivery.fixed', 'subject_id' => $receipt]);
        $this->get('/shop/receipts/'.$receipt)->assertInertia(fn (Assert $page) => $page->where('fixed.kind', 'replaced')->where('fixed.id', $right->id)->where('fixUrl', null));
        $this->get('/shop/receipts/'.$right->id)->assertInertia(fn (Assert $page) => $page->where('fixed.kind', 'replaces')->where('fixed.id', $receipt));
        $this->get('/shop/receipts')->assertInertia(fn (Assert $page) => $page->where('receipts.data.1.status', 'replaced'));
        $history = $this->withinTenant($this->owner->tenant, fn (): array => app(ProductHistory::class)->recent($this->owner, $this->product));
        $this->assertEqualsCanonicalizing(['+10', '-10', '+8'], array_column($history, 'quantity'));
        // The replaced delivery cannot be corrected a second time.
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'remove'))->assertSessionHasErrors(['operation' => 'inventory.conflict']);
        $this->assertSame(8000, $this->stockNow());
    }

    public function test_a_delivery_entered_twice_is_removed(): void
    {
        $receipt = $this->delivered();

        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'remove'))->assertSessionHas('status', 'inventory.fix_removed_done');

        $this->assertSame(0, $this->stockNow());
        $this->assertSame(0, $this->worth());
        $this->assertNull($this->lastPrice(), 'a removed delivery says nothing about prices');
        $this->assertSame('posted', DB::table('inventory_receipts')->value('status'));
        $this->get('/shop/receipts/'.$receipt)->assertInertia(fn (Assert $page) => $page->where('fixed.kind', 'removed')->where('fixUrl', null));
    }

    public function test_after_some_is_sold_only_the_price_changes_and_the_difference_counts_today(): void
    {
        $receipt = $this->delivered();
        $session = $this->open($this->owner, $this->owner);
        $this->sell($session, '4');
        $before = $this->today();
        $this->get('/shop/receipts/'.$receipt.'/fix')->assertInertia(fn (Assert $page) => $page->where('untouched', false)->where('lines.0.gone', '4')->where('lines.0.left', '6'));
        // A screen opened before the sale cannot replace the delivery.
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'replace', [['8', '55']]))->assertSessionHasErrors(['operation' => 'inventory.fix_changed']);
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '60']]))->assertSessionHasErrors(['lines' => 'inventory.fix_same']);
        $sale = DB::table('sale_batch_allocations')->first();

        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '70']]))->assertSessionHasNoErrors();

        $this->assertSame(6000, $this->stockNow());
        $this->assertSame(6 * 700000 + 300000, $this->worth(), 'what is left takes the new price and keeps its share of the transport');
        $this->assertSame(750000, $this->lastPrice());
        $this->assertDatabaseHas('delivery_fixes', ['kind' => 'price', 'difference_cost4' => 400000]);
        $this->assertEquals($sale, DB::table('sale_batch_allocations')->first(), 'the posted sale keeps what it recorded');
        $after = $this->today();
        $this->assertSame(40 * 100, $after['delivery_fix']);
        $this->assertSame($before['after_expenses'] - 4000, $after['after_expenses']);
        $this->assertSame($before['gross_profit'], $after['gross_profit']);
        $this->get('/shop/receipts/'.$receipt)->assertInertia(fn (Assert $page) => $page->where('fixed.kind', 'price')->whereNot('fixUrl', null));

        // Sold out, then corrected again: everything has gone, so all of the change counts today.
        $this->loginAs($this->owner);
        $this->sell($session, '6');
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '65']]))->assertSessionHasNoErrors();
        $this->assertSame(0, $this->worth());
        $this->assertSame(700000, $this->lastPrice());
        $this->assertSame(-500000, (int) DB::table('delivery_fixes')->orderByDesc('id')->value('difference_cost4'));
        $this->assertSame(-10 * 100, $this->today()['delivery_fix']);
    }

    public function test_goods_brought_back_after_a_price_correction_return_at_the_right_price(): void
    {
        $receipt = $this->delivered();
        $session = $this->open($this->owner, $this->owner);
        $sale = $this->sell($session, '4');
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '70']]))->assertSessionHasNoErrors();
        $this->loginAs($this->owner);

        $this->bringBack($sale, $session, '2');

        $this->assertSame(8000, $this->stockNow());
        $this->assertSame(8 * 700000 + 400000, $this->worth());
        $this->assertDatabaseHas('delivery_fixes', ['kind' => 'return', 'difference_cost4' => -200000]);
        $this->assertSame(20 * 100, $this->today()['delivery_fix'], 'only the two that stayed sold cost more');
        // The rest is sold from the corrected lots, so all ten are with buyers when it is corrected once more.
        $this->loginAs($this->owner);
        $this->sell($session, '8');
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '80']]))->assertSessionHasNoErrors();
        $this->assertSame(100000 * 10, (int) DB::table('delivery_fixes')->orderByDesc('id')->value('difference_cost4'));
    }

    public function test_only_the_owner_corrects_and_only_in_their_own_shop(): void
    {
        $receipt = $this->delivered();
        $input = $this->input($receipt, 'remove');
        foreach (['manager', 'storekeeper', 'accountant', 'cashier'] as $role) {
            $this->loginAs($this->staff($this->owner, $role));
            $this->get('/shop/receipts/'.$receipt.'/fix')->assertForbidden();
            $this->post('/shop/receipts/'.$receipt.'/fix', $input)->assertForbidden();
        }
        $this->loginAs(User::factory()->owner()->create());
        $this->get('/shop/receipts/'.$receipt.'/fix')->assertNotFound();
        $this->post('/shop/receipts/'.$receipt.'/fix', $input)->assertNotFound();
        $this->assertDatabaseCount('delivery_fixes', 0);
        $this->assertSame(10000, $this->stockNow());
    }

    public function test_restocking_shows_what_was_paid_before_as_corrected(): void
    {
        $receipt = $this->delivered();
        $history = fn (array $prices) => $this->get('/shop/products/'.$this->product->id.'/stock')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('sells', '100.00')->where('history', fn ($rows) => collect($rows)->pluck('price')->all() === $prices));

        $history(['60.00']);
        $this->travel(1)->day();
        $this->post('/shop/products/'.$this->product->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '1', 'unit_cost' => '65', 'supplier_name' => 'Abebe Trading'])->assertSessionHasNoErrors();
        $history(['65.00', '60.00']);
        $this->getJson('/shop/receipts/lookup/products')->assertJsonPath('items.0.history.0.price', '65.00')->assertJsonPath('items.0.history.0.supplier', 'Abebe Trading')->assertJsonPath('items.0.sells', '100.00');

        // A delivery entered by mistake says nothing about prices any more.
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'replace', [['10', '62']]))->assertSessionHasNoErrors();
        $history(['65.00', '62.00']);
    }

    public function test_numbers_that_make_no_sense_change_nothing(): void
    {
        $receipt = $this->delivered();
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'replace', [['10', '0']]))->assertSessionHasErrors(['lines.0.unit_cost' => 'inventory.price_needed']);
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'replace', [['1.5', '60']]))->assertSessionHasErrors(['lines.0.quantity' => 'inventory.whole_pieces']);
        $this->post('/shop/receipts/'.$receipt.'/fix', $this->input($receipt, 'price', [['10', '70']]))->assertSessionHasErrors(['operation' => 'inventory.fix_changed']);
        $this->assertDatabaseCount('delivery_fixes', 0);
        $this->assertDatabaseCount('inventory_receipts', 1);
        $this->assertSame(10000, $this->stockNow());
        $this->assertSame(10 * 600000 + 500000, $this->worth());
    }
}
