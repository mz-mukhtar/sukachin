<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class ReceiptAndHistoryTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_the_receipt_names_the_shop_and_seller_and_shows_addis_ababa_time_without_costs(): void
    {
        $this->travelTo('2026-12-26 22:30:00');
        $owner = User::factory()->owner()->create(['name' => 'Hana']);
        $owner->tenant->update(['name' => 'Sample Shop', 'address' => 'Bole, main road', 'phone' => '0900000000']);
        $item = $this->stock($owner);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['tax_mode' => 'vat_15', 'tax_inclusive' => true]);
        $sale = $this->sell($this->open($owner, $owner), $item);

        $this->get('/shop/sales/'.$sale)->assertOk()->assertDontSee('cost')->assertDontSee('cogs')->assertInertia(fn (Assert $page) => $page->component('Shop/Sales/Receipt')
            ->where('shop', ['name' => 'Sample Shop', 'address' => 'Bole, main road', 'phone' => '0900000000'])
            ->where('sale.seller', 'Hana')->where('sale.time', '27/12/2026 01:30')->where('sale.number', '27-0001')
            ->where('sale.total_minor', 10000)->where('sale.tax_amount_minor', 1304)->where('sale.tax_rate', 15)->where('sale.tax_inclusive', true)
            ->where('payment.tender_minor', 20000)->where('payment.change_minor', 10000)->has('lines', 1));
    }

    public function test_past_sales_are_found_by_the_addis_ababa_day_and_the_exact_total(): void
    {
        $this->travelTo('2026-12-26 20:59:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $this->sell($session, $item);
        // 21:00 UTC is midnight in Addis Ababa: the next day starts.
        $this->travelTo('2026-12-26 21:00:00');
        $this->sell($session, $item, '2');
        $list = fn (string $query, array $numbers) => $this->get('/shop/sales/history'.$query)->assertInertia(fn (Assert $page) => $page->component('Shop/Sales/History')
            ->where('sales.data', fn ($sales) => collect($sales)->pluck('number')->all() === $numbers));

        $list('', ['27-0002', '26-0001']);
        $list('?date=2026-12-26', ['26-0001']);
        $list('?date=2026-12-27', ['27-0002']);
        $list('?date=2026-12-28', []);
        $list('?amount=200', ['27-0002']);
        $list('?amount=100.00', ['26-0001']);
        $list('?amount=100.01', []);
        $list('?date=2026-12-27&amount=100', []);
        $this->get('/shop/sales/history?amount=lots')->assertSessionHasErrors('amount');
        $this->get('/shop/sales/history?date=27-12-2026')->assertSessionHasErrors('date');
    }

    public function test_a_seller_sees_only_their_own_sales_and_no_shop_sees_another(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $sale = $this->sell($this->open($owner, $cashier), $item);
        $other = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $count = fn (User $user, int $expected) => tap($this, fn () => $this->loginAs($user))->get('/shop/sales/history')->assertOk()->assertInertia(fn (Assert $page) => $page->has('sales.data', $expected));

        $count($cashier, 1);
        $count($owner, 1);
        $count($other, 0);
        $this->loginAs($other);
        $this->get('/shop/sales/'.$sale)->assertForbidden();
        $foreign = User::factory()->owner()->create();
        $count($foreign, 0);
        $this->get('/shop/sales/'.$sale)->assertNotFound();
        $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'storekeeper']));
        $this->get('/shop/sales/history')->assertForbidden();
    }

    private function sell(int $session, Product $item, string $quantity = '1'): int
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => $quantity, 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');

        return $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '200'])->assertOk()->json('id');
    }
}
