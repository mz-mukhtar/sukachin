<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

/** The names shops pick their categories from, and which of them buyers are shown. */
class ReadyCategoryTest extends TestCase
{
    use BuildsCashSales, LazilyRefreshDatabase;

    public function test_a_shop_picks_a_ready_name_once_and_may_write_its_own(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->post('/shop/categories', ['name' => 'ቀለም', 'standard_key' => 'paint'])->assertSessionHasNoErrors();
        $this->post('/shop/categories', ['name' => 'Paint', 'standard_key' => 'paint'])->assertSessionHasErrors(['name' => 'catalogui.duplicate']);
        $this->post('/shop/categories', ['name' => 'pumps and motors'])->assertSessionHasNoErrors();
        $this->post('/shop/categories', ['name' => 'Saddles'])->assertSessionHasNoErrors();
        $this->post('/shop/categories', ['name' => 'Other', 'standard_key' => 'nothing'])->assertSessionHasErrors('standard_key');

        $this->assertSame(['Saddles' => null, 'pumps and motors' => 'pumps', 'ቀለም' => 'paint'],
            DB::table('categories')->where('tenant_id', $owner->tenant_id)->orderBy('name')->pluck('standard_key', 'name')->all());
        $this->get('/shop/categories')->assertInertia(fn (Assert $page) => $page->where('added', fn ($added) => collect($added)->sort()->values()->all() === ['paint', 'pumps']));
    }

    public function test_a_product_put_under_a_ready_name_makes_the_category_the_first_time_only(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);
        $save = function (Product $item) {
            $item = $item->fresh();

            return $this->patch('/shop/products/'.$item->id, ['name' => $item->name, 'sku' => $item->sku, 'unit' => $item->unit, 'selling_price' => '100', 'lock_version' => $item->lock_version,
                'category_id' => null, 'category_key' => 'coffee_tea', 'category_name' => 'Coffee and tea']);
        };

        $save($product)->assertSessionHasNoErrors();
        $save($product)->assertSessionHasNoErrors();

        $category = DB::table('categories')->where('tenant_id', $owner->tenant_id)->where('standard_key', 'coffee_tea')->get();
        $this->assertCount(1, $category);
        $this->assertSame((int) $category[0]->id, (int) $product->fresh()->category_id);
    }

    public function test_buyers_see_only_categories_with_products_and_one_name_across_shops(): void
    {
        $shops = [];
        foreach (['First' => 'Pumps and motors', 'Second' => 'Water pumps'] as $name => $category) {
            $owner = User::factory()->owner()->create();
            $owner->tenant->forceFill(['is_public_in_directory' => true, 'name' => $name, 'category' => 'hardware'])->save();
            $product = $this->stock($owner);
            $this->withinTenant($owner->tenant, function () use ($product, $category): void {
                $filled = Category::factory()->create(['name' => $category]);
                $filled->forceFill(['standard_key' => 'pumps'])->save();
                Category::factory()->create(['name' => 'Nothing in it']);
                $product->forceFill(['category_id' => $filled->id, 'is_published_publicly' => true])->save();
            });
            $shops[] = [$owner, $product];
        }
        // A product buyers cannot see does not fill a category.
        $this->withinTenant($shops[0][0]->tenant, function (): void {
            $hidden = Category::factory()->create(['name' => 'Private']);
            Product::factory()->create(['category_id' => $hidden->id, 'is_published_publicly' => false]);
        });

        $this->get('/')->assertInertia(fn (Assert $page) => $page->has('sections', 1)->where('sections.0.key', 'pumps')->where('sections.0.count', 2)
            ->where('kinds', ['hardware']));
        $this->get('/?section=pumps')->assertInertia(fn (Assert $page) => $page->has('items.data', 2)->has('shops.data', 2));
        $this->get('/?section=paint')->assertInertia(fn (Assert $page) => $page->has('items.data', 0)->has('shops.data', 0));
    }
}
