<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class SellScreenTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_tiles_carry_price_and_stock_of_this_shop_only_and_no_costs(): void
    {
        $owner = User::factory()->owner()->create();
        $sold = $this->stock($owner);
        $foreign = $this->stock(User::factory()->owner()->create());
        $drinks = $this->withinTenant($owner->tenant, fn () => Category::factory()->create(['name' => 'Drinks']));
        DB::table('products')->where('id', $sold->id)->update(['category_id' => $drinks->id]);
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $this->open($owner, $cashier);

        $this->get('/shop/sales')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Shop/Sales/Index')
            ->has('catalog.products', 1)->where('catalog.products.0.id', $sold->id)->where('catalog.products.0.stock', '5')->where('catalog.products.0.selling_price_minor', 10000)
            ->where('catalog.categories.0.name', 'Drinks')->missing('catalog.products.0.cost'))->assertDontSee('cost4')->assertDontSee($foreign->name);
    }

    public function test_a_shop_without_sales_shows_its_newest_products_then_ranks_by_the_last_thirty_days(): void
    {
        $owner = User::factory()->owner()->create();
        $first = $this->stock($owner);
        $second = $this->stock($owner);
        $session = $this->open($owner, $owner);

        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.soldBefore', false)->where('catalog.top', [$second->id, $first->id]));

        $this->sell($session, $first, '1');
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.soldBefore', true)->where('catalog.top', [$first->id]));
        $this->sell($session, $second, '1');
        $this->sell($session, $second, '1');
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.top', [$second->id, $first->id]));

        $this->travel(31)->days();
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.soldBefore', false));
    }

    public function test_the_price_check_names_each_item_that_cannot_be_sold_and_still_totals_the_cart(): void
    {
        $owner = User::factory()->owner()->create();
        $short = $this->stock($owner);
        $cheap = $this->stock($owner);
        DB::table('products')->where('id', $cheap->id)->update(['selling_price_minor' => 3000]);
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $session = $this->open($owner, $cashier);

        $this->postJson('/shop/sales/quote', ['session' => $session, 'lines' => [['product_id' => $short->id, 'quantity' => '6', 'unit' => 'pcs'], ['product_id' => $cheap->id, 'quantity' => '1', 'unit' => 'pcs']]])
            ->assertUnprocessable()->assertJsonPath('total', '630.00')->assertJsonMissingPath('token')
            ->assertJsonPath('problems.0', ['product_id' => $short->id, 'problem' => 'inventory.insufficient_stock', 'name' => $short->name, 'available' => '5'])
            ->assertJsonPath('problems.1', ['product_id' => $cheap->id, 'problem' => 'retail.price_review', 'name' => $cheap->name])
            ->assertDontSee('40.00');

        $this->loginAs($owner);
        $this->postJson('/shop/sales/quote', ['session' => $this->openSecond($owner), 'lines' => [['product_id' => $cheap->id, 'quantity' => '1', 'unit' => 'pcs']]])
            ->assertOk()->assertJsonPath('total', '30.00')->assertJsonPath('below_cost.0.paid', '40.00')->assertJsonMissingPath('token');
    }

    public function test_the_cash_box_page_keeps_drawers_and_past_sales_to_their_roles(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);
        $this->sell($this->open($owner, $cashier), $item, '1');
        $other = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']);

        $this->get('/shop/sales/cash')->assertInertia(fn (Assert $page) => $page->component('Shop/Sales/CashBox')->has('drawers.data', 1)->has('drawers.data.0.opened_at')->where('canHistory', true));
        $this->loginAs($other);
        $this->get('/shop/sales/cash')->assertInertia(fn (Assert $page) => $page->has('drawers.data', 0));
        $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'storekeeper']));
        $this->get('/shop/sales/cash')->assertForbidden();
    }

    public function test_a_thumbnail_is_made_once_kept_and_only_shown_to_its_shop(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->loginAs($owner);
        $this->post('/shop/products/'.$item->id.'/image', ['image' => $this->photo(), 'lock_version' => $item->refresh()->lock_version])->assertSessionHasNoErrors();
        $url = '/shop/products/'.$item->id.'/thumb';

        $response = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control'));
        $thumbnail = Storage::disk('local')->allFiles("tenants/{$owner->tenant_id}/thumbs");
        $this->assertCount(1, $thumbnail);
        $this->assertSame([320, 240], array_slice(getimagesizefromstring(Storage::disk('local')->get($thumbnail[0])), 0, 2));

        // Kept: it is served again without the image tool.
        $binary = config('catalog.image_binary');
        config(['catalog.image_binary' => '/nonexistent/magick']);
        $this->get($url)->assertOk();

        $this->loginAs(User::factory()->owner()->create());
        $this->get($url)->assertNotFound();

        $this->loginAs($owner);
        config(['catalog.image_binary' => $binary]);
        $this->delete('/shop/products/'.$item->id.'/image', ['lock_version' => $this->withinTenant($owner->tenant, fn () => Product::query()->findOrFail($item->id))->lock_version])->assertSessionHasNoErrors();
        $this->assertSame([], Storage::disk('local')->allFiles("tenants/{$owner->tenant_id}/thumbs"));
    }

    public function test_selling_works_when_the_photo_or_the_image_tool_is_missing(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->open($owner, $owner);
        DB::table('products')->where('id', $item->id)->update(['image_path' => "tenants/{$owner->tenant_id}/products/".Str::uuid().'.png']);

        $this->get('/shop/products/'.$item->id.'/thumb')->assertNotFound();
        config(['catalog.image_binary' => '/nonexistent/magick']);
        $this->get('/shop/products/'.$item->id.'/thumb')->assertNotFound();
        $this->get('/shop/sales')->assertOk()->assertInertia(fn (Assert $page) => $page->has('catalog.products', 1));
    }

    private function sell(int $session, Product $item, string $quantity): void
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => $quantity, 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');
        $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '1000'])->assertOk();
    }

    private function openSecond(User $owner): int
    {
        $till = $this->postJson('/shop/sales/drawer/till.create', ['operation_key' => (string) Str::uuid(), 'name' => 'Owner box'])->assertOk()->json('id');

        return $this->postJson('/shop/sales/drawer/cash.open', ['operation_key' => (string) Str::uuid(), 'till' => $till, 'amount' => '0'])->assertOk()->json('id');
    }

    private function photo(): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'photo');
        exec(escapeshellarg(config('catalog.image_binary')).' -size 1200x900 xc:red '.escapeshellarg('png:'.$path), $output, $status);
        $this->assertSame(0, $status);

        return new UploadedFile($path, 'photo.png', 'image/png', null, true);
    }
}
