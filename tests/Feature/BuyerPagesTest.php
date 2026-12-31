<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

/** What a buyer meets first: products, the shop's page, and the pages about the service. */
class BuyerPagesTest extends TestCase
{
    use BuildsCashSales, LazilyRefreshDatabase;

    public function test_the_home_page_shows_what_is_in_stock_first_with_the_shop_it_is_in(): void
    {
        $owner = User::factory()->owner()->create();
        $owner->tenant->forceFill(['is_public_in_directory' => true, 'name' => 'Corner', 'address' => 'Bole Road'])->save();
        $stocked = $this->stock($owner);
        $empty = $this->withinTenant($owner->tenant, fn () => Product::factory()->create());
        DB::table('products')->update(['is_published_publicly' => true]);

        $this->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Welcome')->has('items.data', 2)
            ->where('items.data.0.id', $stocked->id)->where('items.data.0.availability', 'in_stock')->where('items.data.0.shop', 'Corner')->where('items.data.0.price', '100.00')
            ->where('items.data.1.id', $empty->id)->where('items.data.1.availability', 'out_of_stock'));
        $this->assertStringNotContainsString('cost', json_encode($this->get('/')->viewData('page')['props']['items']));
        $this->get('/shops/'.$owner->tenant_id)->assertInertia(fn (Assert $page) => $page->where('products.data.0.id', $stocked->id)->where('shop.open', null)
            ->where('shop.map', 'https://www.google.com/maps/search/?api=1&query=Corner%2C%20Bole%20Road'));
    }

    public function test_about_prices_privacy_and_the_form_need_no_account(): void
    {
        $this->seed(SubscriptionPlanSeeder::class);

        $this->get('/about')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/About'));
        $this->get('/privacy')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/Privacy'));
        $this->get('/apply?plan=premium')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/Apply')->where('plan', 'premium'));
        $this->get('/prices')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/Prices')->has('plans', 2)
            ->where('plans.0.price', 300)->where('plans.0.people', 3)->where('plans.1.price', 600)->where('plans.1.people', 15));
    }
}
