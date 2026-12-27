<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class ScanAndStaffLabelTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_a_shelf_label_or_item_code_names_the_item_even_when_buyers_cannot_see_it(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        DB::table('products')->where('id', $item->id)->update(['is_published_publicly' => false, 'barcode' => 'ABC-1']);
        $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier']));
        $label = "https://shop.example.test/shops/{$owner->tenant_id}/products/{$item->id}";

        foreach ([$label, $label.'/', ' abc-1 ', $item->sku] as $code) {
            $this->getJson('/shop/sales/scan?code='.urlencode($code))->assertOk()
                ->assertExactJson(['item' => ['id' => $item->id, 'name' => $item->name, 'unit' => 'pcs', 'selling_price_minor' => 10000]]);
        }
    }

    public function test_another_shops_label_an_unknown_code_and_an_archived_product_say_why(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $foreignOwner = User::factory()->owner()->create();
        $foreign = $this->stock($foreignOwner);
        DB::table('products')->where('id', $foreign->id)->update(['barcode' => 'THEIRS']);
        $this->loginAs($owner);
        $scan = fn (string $code) => $this->getJson('/shop/sales/scan?code='.urlencode($code))->assertUnprocessable()->assertJsonMissingPath('item')->json('message');
        $url = fn (int $shop, int $product): string => "https://shop.example.test/shops/{$shop}/products/{$product}";

        $this->assertSame('sell.scan_other_shop', $scan($url($foreignOwner->tenant_id, $foreign->id)));
        // Their product number under this shop's address is still nothing here.
        $this->assertSame('sell.scan_unknown', $scan($url($owner->tenant_id, $foreign->id)));
        foreach (['THEIRS', 'https://example.test/anything', 'hello'] as $code) {
            $this->assertSame('sell.scan_unknown', $scan($code), $code);
        }
        DB::table('products')->where('id', $item->id)->update(['archived_at' => now()]);
        $this->assertSame('sell.scan_not_for_sale', $scan($url($owner->tenant_id, $item->id)));

        $this->loginAs(User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'storekeeper']));
        $this->getJson('/shop/sales/scan?code=hello')->assertForbidden();
    }

    public function test_a_hidden_product_has_a_staff_label_and_shows_buyers_nothing(): void
    {
        config(['app.url' => 'https://shop.example.test']);
        $owner = User::factory()->owner()->create();
        $item = $this->withinTenant($owner->tenant, fn () => Product::factory()->create(['is_published_publicly' => false]));
        $this->loginAs($owner);
        $canonical = "https://shop.example.test/shops/{$owner->tenant_id}/products/{$item->id}";

        $this->get('/shop/products/'.$item->id.'/label')->assertInertia(fn (Assert $page) => $page->where('url', $canonical)->where('visible', false));
        $this->get('/shop/products/'.$item->id)->assertInertia(fn (Assert $page) => $page->where('listing.publicUrl', null)->where('listing.needsOrigin', false)->whereNot('listing.labelUrl', null));
        $this->post('/logout');
        $this->get("/shops/{$owner->tenant_id}/products/{$item->id}")->assertNotFound()->assertDontSee($item->name);

        DB::table('products')->where('id', $item->id)->update(['archived_at' => now()]);
        $this->loginAs($owner);
        $this->get('/shop/products/'.$item->id.'/label')->assertNotFound();
    }
}
