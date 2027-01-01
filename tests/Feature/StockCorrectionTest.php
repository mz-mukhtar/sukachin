<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class StockCorrectionTest extends TestCase
{
    use BuildsCashSales;
    use LazilyRefreshDatabase;

    /** What the owner's open page holds. */
    private function opened(Product $product): array
    {
        return $this->get('/shop/inventory/'.$product->id.'/correct')->assertOk()->viewData('page')['props']['stock'];
    }

    private function save(Product $product, array $data): TestResponse
    {
        return $this->postJson('/shop/inventory/'.$product->id.'/correct', $data + ['operation_key' => (string) Str::uuid()]);
    }

    private function sell(int $session, Product $product, string $quantity): int
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => $quantity, 'unit' => $product->unit]]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');

        return $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '1000'])->assertOk()->json('id');
    }

    private function saleable(Product $product): int
    {
        return (int) DB::table('inventory_batch_items')->where('product_id', $product->id)->sum('qty_remaining_milli');
    }

    public function test_owner_adds_the_first_stock_of_a_new_product_and_sells_it(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->withinTenant($owner->tenant, fn () => Product::factory()->create(['unit' => 'kg', 'selling_price_minor' => 10000]));
        $session = $this->open($owner, $owner);
        $page = $this->opened($product);
        $this->assertSame([true, '0.000', null], [$page['first'], $page['current'], $page['unit_cost']]);

        $this->save($product, ['count' => '2.5', 'seen' => $page['seen'], 'unit_cost' => '60'])->assertOk();
        $this->sell($session, $product, '1');

        $this->assertSame(1500, $this->saleable($product));
        $this->assertDatabaseHas('stock_corrections', ['reason' => 'first_stock', 'before_milli' => 0, 'after_milli' => 2500, 'added_cost4' => 1500000, 'loss_minor' => 0]);
        $this->assertDatabaseHas('sales', ['total_cogs_minor' => 6000]);
        $this->assertDatabaseHas('inventory_batches', ['source_kind' => 'opening_stock', 'supplier_id' => null]);
    }

    public function test_missing_stock_is_a_loss_of_what_the_shop_paid_oldest_first(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);

        $this->save($product, ['count' => '2', 'reason' => 'broken', 'seen' => $this->opened($product)['seen']])->assertOk();

        $this->assertSame(2000, $this->saleable($product));
        $this->assertDatabaseHas('stock_corrections', ['reason' => 'broken', 'before_milli' => 5000, 'after_milli' => 2000, 'loss_minor' => 13000, 'actor_id' => $owner->id]);
        $this->assertDatabaseHas('shop_activity', ['event' => 'stock.corrected', 'actor_id' => $owner->id, 'subject_id' => $product->id]);
        $this->get('/shop/reports')->assertInertia(fn ($page) => $page->where('totals.stock_loss', 13000)->where('totals.after_expenses', -13000));
        // A day in loss says what took the money, and the downloaded figure is still a number.
        $this->assertStringContainsString('after_expenses,-130.00,ETB', $this->get('/shop/reports/export')->assertOk()->streamedContent());
        $this->get('/shop/summary')->assertInertia(fn ($page) => $page->where('figures.profit_minor', -13000)->where('figures.taken', [['key' => 'stock_loss', 'minor' => 13000]]));
    }

    public function test_found_stock_is_added_at_the_price_the_shop_paid(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);
        $page = $this->opened($product);
        $this->assertSame('50.0000', $page['unit_cost']);

        $this->save($product, ['count' => '7', 'reason' => 'miscounted', 'seen' => $page['seen']])->assertUnprocessable();
        $this->save($product, ['count' => '7', 'reason' => 'miscounted', 'seen' => $page['seen'], 'unit_cost' => $page['unit_cost']])->assertOk();

        $this->assertSame(7000, $this->saleable($product));
        $this->assertDatabaseHas('stock_corrections', ['added_cost4' => 1000000, 'loss_minor' => 0]);
    }

    public function test_sale_during_a_correction_refuses_the_save_and_shows_the_new_number(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $page = $this->opened($product);
        $this->sell($session, $product, '1');

        $refused = $this->save($product, ['count' => '3', 'reason' => 'lost', 'seen' => $page['seen']])
            ->assertConflict()->assertJsonPath('message', 'retail.stock_changed')->assertJsonPath('current', '4');

        $this->assertSame(4000, $this->saleable($product));
        $this->assertDatabaseCount('stock_corrections', 0);
        $this->assertDatabaseMissing('tenant_operations', ['kind' => 'stock.correct']);
        $this->save($product, ['count' => '3', 'reason' => 'lost', 'seen' => $refused->json('seen')])->assertOk();
        $this->assertSame(3000, $this->saleable($product));
    }

    public function test_repeated_save_counts_once(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);
        $data = ['count' => '4', 'reason' => 'used', 'seen' => $this->opened($product)['seen'], 'operation_key' => (string) Str::uuid()];

        $this->save($product, $data)->assertOk()->assertJsonPath('replay', false);
        $this->save($product, $data)->assertOk()->assertJsonPath('replay', true);

        $this->assertSame(4000, $this->saleable($product));
        $this->assertDatabaseCount('stock_corrections', 1);
    }

    public function test_reason_is_required_and_unchanged_or_negative_numbers_are_refused(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);
        $seen = $this->opened($product)['seen'];

        foreach ([['count' => '4'], ['count' => '5', 'reason' => 'lost'], ['count' => '-1', 'reason' => 'lost'], ['count' => '1.5', 'reason' => 'lost']] as $data) {
            $this->save($product, $data + ['seen' => $seen])->assertUnprocessable();
        }

        $this->assertSame(5000, $this->saleable($product));
    }

    public function test_only_the_owner_of_the_shop_can_correct_stock(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $data = ['count' => '1', 'reason' => 'lost', 'seen' => str_repeat('a', 64)];
        foreach (['manager', 'storekeeper', 'cashier', 'accountant'] as $role) {
            $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => $role]));
            $this->get('/shop/inventory/'.$product->id.'/correct')->assertForbidden();
            $this->save($product, $data)->assertForbidden();
        }

        $this->loginAs(User::factory()->owner()->create());
        $this->save($product, $data)->assertNotFound();

        $this->assertSame(5000, $this->saleable($product));
    }
}
