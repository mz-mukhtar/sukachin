<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class StartAndFinishSaleTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_an_owner_without_a_cash_box_gets_one_from_the_single_question_once(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('start', ['can' => true, 'tills' => []])->where('catalog', null));
        $request = ['operation_key' => (string) Str::uuid(), 'amount' => '250', 'name' => 'ሳጥን'];

        $session = $this->postJson('/shop/sales/drawer/cash.open', $request)->assertOk()->json('id');
        $this->postJson('/shop/sales/drawer/cash.open', $request)->assertOk()->assertJsonPath('replay', true)->assertJsonPath('id', $session);

        $this->assertDatabaseCount('cash_tills', 1);
        $this->assertDatabaseHas('cash_tills', ['tenant_id' => $owner->tenant_id, 'name' => 'ሳጥን']);
        $this->assertDatabaseHas('cash_sessions', ['id' => $session, 'opening_minor' => 25000]);
        $this->postJson('/shop/sales/drawer/cash.open', ['operation_key' => (string) Str::uuid(), 'amount' => '1'])->assertConflict();
    }

    public function test_a_seller_cannot_make_a_cash_box_and_uses_the_free_one(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier', 'name' => 'Abel']);
        $this->loginAs($cashier);
        $open = fn (array $more = []) => $this->postJson('/shop/sales/drawer/cash.open', ['operation_key' => (string) Str::uuid(), 'amount' => '100'] + $more);

        $open()->assertConflict()->assertJsonPath('message', 'work.no_till');
        $this->assertDatabaseCount('cash_tills', 0);

        $till = DB::table('cash_tills')->insertGetId(['tenant_id' => $owner->tenant_id, 'name' => 'Counter']);
        $this->get('/shop')->assertInertia(fn (Assert $page) => $page->component('Shop/Shift')->where('name', 'Abel')->where('start.can', true)->where('start.tills.0.id', $till)->where('soldToday', 0));
        $second = DB::table('cash_tills')->insertGetId(['tenant_id' => $owner->tenant_id, 'name' => 'Back']);
        $open()->assertUnprocessable()->assertJsonPath('message', 'sell.choose_box');
        $open(['till' => $second])->assertOk();
    }

    public function test_receipts_get_a_short_number_that_counts_up_per_shop(): void
    {
        $this->travelTo('2026-12-26 22:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);

        // 22:00 UTC is already the 27th in Addis Ababa.
        $first = $this->sell($session, $item)->assertJsonPath('number', '27-0001')->assertJsonPath('total', '100.00')->assertJsonPath('change', '50.00')->json('id');
        $this->travel(1)->days();
        $this->sell($session, $item)->assertJsonPath('number', '28-0002');
        $this->get('/shop/sales/'.$first)->assertInertia(fn (Assert $page) => $page->where('sale.number', '27-0001'));

        $other = User::factory()->owner()->create();
        $this->sell($this->open($other, $other), $this->stock($other))->assertJsonPath('number', '28-0001');
        $this->assertSame(3, DB::table('sales')->where('reference_no', 'like', 'S-%')->count());
    }

    public function test_a_repeated_checkout_returns_the_same_receipt_and_records_one_sale(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs']]];
        $post = $cart + ['token' => $this->postJson('/shop/sales/quote', $cart)->json('token'), 'operation_key' => (string) Str::uuid(), 'tender' => '100.00'];

        $number = $this->postJson('/shop/sales/checkout', $post)->assertOk()->assertJsonPath('replay', false)->json('number');
        $this->postJson('/shop/sales/checkout', $post)->assertOk()->assertJsonPath('replay', true)->assertJsonPath('number', $number);
        $this->assertDatabaseCount('sales', 1);
    }

    public function test_added_tax_is_charged_on_top_and_the_change_is_worked_out_from_it(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['tax_mode' => 'vat_15', 'tax_inclusive' => false]);
        $session = $this->open($owner, $owner);

        $this->sell($session, $item)->assertJsonPath('total', '115.00')->assertJsonPath('change', '35.00');
        $this->assertDatabaseHas('sales', ['subtotal_minor' => 10000, 'tax_amount_minor' => 1500, 'total_minor' => 11500]);
    }

    private function sell(int $session, Product $item): TestResponse
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');

        return $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '150'])->assertOk();
    }
}
