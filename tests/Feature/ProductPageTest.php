<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class ProductPageTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    /** @return array<string, mixed> the page's data for one product */
    private function page(int $product): array
    {
        $props = [];
        $this->get('/shop/products/'.$product)->assertOk()->assertInertia(function (Assert $page) use (&$props): void {
            $props = $page->toArray()['props'];
        });

        return $props;
    }

    public function test_what_happened_names_who_and_when_and_never_shows_cost(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $session = $this->open($owner, $cashier);
        $this->travel(1)->minutes();
        $this->pay($session, $item, 'cash', '2');
        $this->travel(1)->minutes();
        $this->loginAs($owner);
        $this->post('/shop/products/'.$item->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '10', 'unit_cost' => '77'])->assertRedirect();
        $this->travel(1)->minutes();
        $this->patch('/shop/products/'.$item->id, ['name' => $item->name, 'sku' => $item->sku, 'unit' => 'pcs', 'selling_price' => '120', 'lock_version' => 1])->assertSessionHasNoErrors();

        $props = $this->page($item->id);
        $history = collect($props['history']);

        $this->assertSame('13', $props['stock']);
        $this->assertSame(['price', 'added', 'sold'], $history->pluck('what')->take(3)->all());
        $this->assertSame([12000, 10000], [$history[0]['price_minor'], $history[0]['old_price_minor']]);
        $this->assertSame(['+10', true], [$history[1]['quantity'], $history[1]['you']]);
        $this->assertSame(['-2', $cashier->name, false], [$history[2]['quantity'], $history[2]['by'], $history[2]['you']]);
        $this->assertStringNotContainsString('cost', strtolower(json_encode([$props['history'], $props['product'], $props['stock']])));

        $this->loginAs($cashier);
        $this->assertContains('sold', array_column($this->page($item->id)['history'], 'what'));
        $this->loginAs($this->staff($owner));
        $this->assertNotContains('sold', array_column($this->page($item->id)['history'], 'what'), 'another cashier’s sale is not theirs to see');
        $this->loginAs($this->staff($owner, 'storekeeper'));
        $this->assertNotContains('sold', array_column($this->page($item->id)['history'], 'what'));
    }

    public function test_a_corrected_count_appears_once_with_its_reason(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->loginAs($owner);
        $seen = '';
        $this->get('/shop/inventory/'.$item->id.'/correct')->assertInertia(function (Assert $page) use (&$seen): void {
            $seen = $page->toArray()['props']['stock']['seen'];
        });
        $this->travel(1)->minutes();
        $this->act('inventory/'.$item->id.'/correct', ['count' => '4', 'seen' => $seen, 'reason' => 'broken'])->assertOk();

        $history = $this->page($item->id)['history'];

        $this->assertSame(['corrected', 'broken', '-1'], [$history[0]['what'], $history[0]['reason'], $history[0]['quantity']]);
    }

    public function test_a_stopped_product_leaves_selling_and_buyers_and_old_sales_stay(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        DB::table('products')->where('id', $item->id)->update(['is_published_publicly' => true]);
        $session = $this->open($owner, $owner);
        $this->travel(1)->minutes();
        $sale = $this->pay($session, $item);
        $public = '/shops/'.$owner->tenant_id.'/products/'.$item->id;
        $this->get($public)->assertOk();
        $report = fn (): array => (array) DB::table('sales')->where('id', $sale)->first();
        $before = $report();

        $this->travel(1)->minutes();
        $this->post('/shop/products/'.$item->id.'/lifecycle', ['archived' => true, 'lock_version' => 1])->assertRedirect();

        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.products', []));
        config(['ethionext.offline_selling' => true]);
        $this->assertSame([], $this->getJson('/shop/offline/pack')->assertOk()->json('products'));
        $this->getJson('/shop/sales/scan?code='.urlencode('https://shop.example'.$public))->assertUnprocessable()->assertJsonPath('message', 'sell.scan_not_for_sale');
        $this->get($public)->assertNotFound();
        $this->assertSame($before, $report());
        $this->get('/shop/sales/'.$sale)->assertOk();

        $this->travel(1)->minutes();
        $this->post('/shop/products/'.$item->id.'/lifecycle', ['archived' => false, 'lock_version' => 2])->assertRedirect();
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.products.0.id', $item->id));
        $this->get($public)->assertNotFound();
        $this->assertSame(['selling', 'stopped', 'sold'], array_slice(array_column($this->page($item->id)['history'], 'what'), 0, 3));
    }

    public function test_an_item_of_a_stopped_product_goes_back_into_stock_and_the_product_stays_stopped(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item, 'cash', '2');
        $this->post('/shop/products/'.$item->id.'/lifecycle', ['archived' => true, 'lock_version' => 1])->assertRedirect();
        $line = DB::table('sale_lines')->where('sale_id', $sale)->value('id');

        $this->travel(1)->minutes();
        $return = $this->act('returns/request/'.$sale, ['session' => $session, 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]])->assertOk()->json('id');
        $this->act('returns/approve/'.$return, ['version' => 1])->assertOk();
        $this->act('returns/post/'.$return, ['version' => 1])->assertOk();

        $this->assertSame(4000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
        $this->assertNotNull(DB::table('products')->value('archived_at'));
        $this->assertSame('returned', $this->page($item->id)['history'][0]['what']);
    }
}
