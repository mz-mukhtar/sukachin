<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Support\Exact;
use Database\Seeders\DemoShopSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class Phase3ReviewTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_returns_finds_a_sale_by_its_short_number_or_long_reference_and_shows_date_and_total(): void
    {
        $this->travelTo('2026-12-26 22:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->sell($this->open($owner, $owner), $item);
        $long = DB::table('sales')->value('reference_no');

        foreach (['27-0001', '27-1', ' 27-0001 ', $long] as $typed) {
            $this->get('/shop/returns?reference='.urlencode($typed))->assertInertia(fn (Assert $page) => $page->where('sale.reference', '27-0001')
                ->where('sale.sold_at', '27/12/2026 01:00')->where('sale.total_minor', 10000));
        }
        foreach (['26-0001', '27-0002', '0001', 'S-unknown'] as $typed) {
            $this->get('/shop/returns?reference='.$typed)->assertOk()->assertInertia(fn (Assert $page) => $page->where('sale', null));
        }
        $other = User::factory()->owner()->create();
        $this->loginAs($other);
        $this->get('/shop/returns?reference=27-0001')->assertInertia(fn (Assert $page) => $page->where('sale', null));
    }

    public function test_an_owner_whose_only_cash_box_is_taken_can_add_one_and_start(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $this->open($owner, $cashier);
        $this->loginAs($owner);

        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('start.can', false)->where('boxes', 1)->where('canManage', true));
        $this->postJson('/shop/sales/drawer/till.create', ['operation_key' => (string) Str::uuid(), 'name' => 'Cash box 2'])->assertOk();
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('start.can', true));

        $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'manager']));
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('canManage', false));
    }

    public function test_only_thumbnails_may_be_kept_by_the_phone(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $path = "tenants/{$owner->tenant_id}/products/".Str::uuid().'.png';
        Storage::disk('local')->put($path, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
        DB::table('products')->where('id', $item->id)->update(['image_path' => $path]);
        $this->loginAs($owner);

        $thumbnail = $this->get('/shop/products/'.$item->id.'/thumb')->assertOk()->headers->get('Cache-Control');
        $this->assertStringContainsString('private', $thumbnail);
        $this->assertStringContainsString('max-age=31536000', $thumbnail);
        $this->assertStringNotContainsString('no-store', $thumbnail);
        foreach (['/shop/products/'.$item->id.'/image', '/shop/sales', '/shop/products/999999/thumb'] as $url) {
            $this->assertStringContainsString('no-store', $this->get($url)->headers->get('Cache-Control'), $url);
        }
    }

    public function test_half_a_kilogram_can_be_typed_without_the_leading_zero(): void
    {
        $this->assertSame(500, Exact::quantity('.5', 'kg'));
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner, 'kg');
        $session = $this->open($owner, $owner);

        $this->postJson('/shop/sales/quote', ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '.5', 'unit' => 'kg']]])
            ->assertOk()->assertJsonPath('total', '50.00');
    }

    public function test_demo_shops_can_sell_their_products(): void
    {
        $this->seed(DemoShopSeeder::class);

        $this->assertSame(0, DB::table('products')->whereNull('selling_price_minor')->count());
        $this->assertDatabaseCount('sales', 2);
        foreach (['owner@abdi-pumps.local', 'owner@selam-shop.local'] as $email) {
            $owner = User::query()->where('email', $email)->firstOrFail();
            $this->loginAs($owner);
            $session = $this->postJson('/shop/sales/drawer/cash.open', ['operation_key' => (string) Str::uuid(), 'amount' => '0'])->assertOk()->json('id');
            foreach ($this->withinTenant($owner->tenant, fn () => Product::query()->get()) as $product) {
                $this->postJson('/shop/sales/quote', ['session' => $session, 'lines' => [['product_id' => $product->id, 'quantity' => '1', 'unit' => $product->unit]]])
                    ->assertOk()->assertJsonStructure(['token']);
            }
        }
    }

    private function sell(int $session, Product $item): void
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');
        $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '100'])->assertOk();
    }
}
