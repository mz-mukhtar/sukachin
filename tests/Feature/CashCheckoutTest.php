<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class CashCheckoutTest extends TestCase
{
    use BuildsCashSales;
    use LazilyRefreshDatabase;

    public function test_multibatch_sale_replay_cash_close_and_privacy(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $product = $this->stock($owner);
        $session = $this->open($owner, $cashier);
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => '3', 'unit' => 'pcs']]];
        $quote = $this->postJson('/shop/sales/quote', $cart)->assertOk()->assertJsonPath('total', '300.00')->assertDontSee('cost4')->json('token');
        $post = $cart + ['token' => $quote, 'operation_key' => (string) Str::uuid(), 'tender' => '350'];
        $this->postJson('/shop/sales/checkout', array_replace($post, ['tender' => '250']))->assertUnprocessable();
        $id = $this->postJson('/shop/sales/checkout', $post)->assertOk()->json('id');
        $this->postJson('/shop/sales/checkout', $post)->assertOk()->assertJsonPath('replay', true);
        $this->postJson('/shop/sales/checkout', array_replace($post, ['tender' => '351']))->assertConflict();
        $this->get('/shop/sales/'.$id)->assertOk()->assertDontSee('total_cogs_minor')->assertDontSee('purchase_cost4');
        $this->assertDatabaseHas('sales', ['total_minor' => 30000, 'total_cogs_minor' => 13000, 'gross_profit_minor' => 17000]);
        $this->assertDatabaseHas('cash_payments', ['change_minor' => 5000, 'retained_minor' => 30000]);
        $this->assertDatabaseCount('sale_batch_allocations', 2);
        $this->get('/shop')->assertInertia(fn ($page) => $page->component('Shop/Shift')->where('open', true)
            ->where('retained', 30000)->has('receipts', 1)->where('receipts.0.id', $id)->missing('receipts.0.total_cogs_minor'));
        $this->assertSame(2000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        $this->assertSame(1000000, (int) DB::table('inventory_batch_items')->sum('purchase_remaining_cost4'));
        $close = ['session' => $session, 'amount' => '399', 'operation_key' => (string) Str::uuid()];
        $this->postJson('/shop/sales/drawer/cash.close', $close)->assertOk();
        $this->assertDatabaseHas('cash_sessions', ['expected_minor' => 40000, 'variance_minor' => -100]);
        $this->postJson('/shop/sales/quote', $cart)->assertUnprocessable();
        $other = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $this->loginAs($other);
        $this->get('/shop')->assertInertia(fn ($page) => $page->where('open', false)->where('retained', null)->has('receipts', 0));
        $this->getJson('/shop/sales/drawer/'.$session)->assertForbidden();
        $this->getJson('/shop/sales/'.$id)->assertForbidden();
        $this->postJson('/shop/sales/drawer/cash.close', $close)->assertForbidden();
        $this->loginAs(User::factory()->owner()->create());
        $this->getJson('/shop/sales/'.$id)->assertNotFound();
    }

    public function test_reprice_and_payment_failure_leave_fractional_stock_intact(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner, 'kg');
        $session = $this->open($owner, $owner);
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => '4.125', 'unit' => 'kg']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');
        $post = $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '500'];
        DB::table('products')->where('id', $product->id)->update(['selling_price_minor' => 10100]);
        $this->postJson('/shop/sales/checkout', $post)->assertConflict();
        $post['token'] = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');
        DB::beforeExecuting(function ($sql): void {
            if (str_starts_with(strtolower($sql), 'insert into') && str_contains($sql, 'cash_payments')) {
                throw new \RuntimeException('Synthetic payment failure');
            }
        });
        $this->postJson('/shop/sales/checkout', $post)->assertStatus(500);
        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('stock_movements', 2);
        $this->assertSame(5000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        $this->assertDatabaseMissing('tenant_operations', ['kind' => 'sale.post']);
    }

    public function test_owner_sees_both_numbers_and_can_sell_below_cost_without_typing_a_reason(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        DB::table('products')->where('id', $product->id)->update(['selling_price_minor' => 3000]);
        $session = $this->open($owner, $owner);
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => '1', 'unit' => 'pcs']]];

        $this->postJson('/shop/sales/quote', $cart)->assertOk()->assertJsonMissingPath('token')
            ->assertJsonPath('below_cost.0.sell', '30.00')->assertJsonPath('below_cost.0.paid', '40.00');
        $cart['lines'][0]['below_cost'] = true;
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');
        $sale = $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '30'])->assertOk()->json('id');

        $event = DB::table('shop_activity')->where('event', 'sale.below_cost')->first();
        $this->assertSame([$owner->id, $sale], [(int) $event->actor_id, (int) $event->subject_id]);
        $this->assertEquals(['product_id' => $product->id, 'name' => $product->name, 'quantity_milli' => 1000, 'price_minor' => 3000, 'net_minor' => 3000, 'cost_minor' => 4000],
            json_decode($event->details, true)['lines'][0]);
    }

    public function test_staff_cannot_sell_below_cost_or_see_the_cost(): void
    {
        $owner = User::factory()->owner()->create();
        $manager = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'manager']);
        $product = $this->stock($owner);
        DB::table('products')->where('id', $product->id)->update(['selling_price_minor' => 3000]);
        $session = $this->open($owner, $manager);
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => '1', 'unit' => 'pcs', 'below_cost' => true]]];

        $this->postJson('/shop/sales/quote', $cart)->assertUnprocessable()->assertSee('retail.price_review')->assertDontSee('40.00');
        $this->assertDatabaseCount('sales', 0);
    }

    public function test_saving_a_price_below_cost_warns(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);
        $input = ['name' => $product->name, 'sku' => $product->sku, 'unit' => 'pcs', 'selling_price' => '49.99', 'lock_version' => 1];

        $this->patch('/shop/products/'.$product->id, $input)->assertSessionHas('status', 'catalogui.saved_below_cost');
        $this->patch('/shop/products/'.$product->id, array_replace($input, ['selling_price' => '50', 'lock_version' => 2]))->assertSessionHas('status', 'catalogui.saved');
    }
}
