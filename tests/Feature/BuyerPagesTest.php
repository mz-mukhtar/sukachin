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
        $this->get('/apply')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/Apply'));
        // No price is written anywhere: the page says how to reach us.
        config(['ethionext.help_phone' => '+251911000000']);
        $this->get('/contact')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Public/Contact')->where('help', '+251911000000')->missing('plans'));
        $this->get('/prices')->assertStatus(301)->assertRedirect('/contact');
    }

    public function test_public_pages_know_where_a_signed_in_person_works_and_nothing_for_a_buyer(): void
    {
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('account', null)->where('workplace', null));

        $owner = User::factory()->owner()->create();
        $this->withSession(['auth_version' => $owner->session_version])->actingAs($owner)->get('/')
            ->assertInertia(fn (Assert $page) => $page->where('workplace.label', 'public.my_shop')->where('workplace.url', route('shop.home')));
    }

    public function test_buyers_narrow_products_by_area_price_and_stock_and_sort_them_by_price(): void
    {
        $owner = User::factory()->owner()->create();
        $owner->tenant->forceFill(['is_public_in_directory' => true, 'address' => 'Main road', 'city' => 'harar', 'area' => 'Jugol'])->save();
        $stocked = $this->stock($owner);
        $cheap = $this->withinTenant($owner->tenant, fn () => Product::factory()->create(['selling_price' => '40.50', 'selling_price_minor' => 4050]));
        DB::table('products')->update(['is_published_publicly' => true]);
        $found = fn (string $query): array => array_column($this->get('/?'.$query)->assertOk()->viewData('page')['props']['items']['data'], 'id');

        $this->assertSame([$stocked->id, $cheap->id], $found('area=jugol'));
        $this->assertSame([$stocked->id, $cheap->id], $found('area=main'));
        $this->assertSame([], $found('area=Bole'));
        $this->assertSame([$stocked->id, $cheap->id], $found('city=harar'));
        $this->assertSame([], $found('city=adama'));
        // A shop that has not chosen a town is found by the town in its address.
        $owner->tenant->forceFill(['city' => null, 'address' => 'Kebele 4, Adama'])->save();
        $this->assertSame([$stocked->id, $cheap->id], $found('city=adama'));
        $owner->tenant->forceFill(['city' => 'harar'])->save();
        $this->assertSame([$cheap->id], $found('max=40.50'));
        $this->assertSame([$stocked->id], $found('min=40.51'));
        $this->assertSame([$stocked->id], $found('stock=1'));
        $this->assertSame([$cheap->id, $stocked->id], $found('sort=price_asc'));
        $this->assertSame([$stocked->id, $cheap->id], $found('sort=price_desc'));
        // Nonsense in the address is left out, not an error.
        $this->assertCount(2, $found('min=abc&max=-1&sort=drop&stock=0'));
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('areas', ['Jugol']));
    }
}
